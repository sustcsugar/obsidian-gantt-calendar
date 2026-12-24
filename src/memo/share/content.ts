import type { Entry, MemoSettings } from '../model';
import type { ShareOptions } from './types';

/** 内容块的展示形态。code 保留等宽与原样换行；image 是库内插图引用。 */
export type BlockKind='paragraph'|'quote'|'code'|'list'|'image'|'rule';

export interface ContentBlock {
	kind:BlockKind;
	/** code 保留原始文本（含 # 与 *），其余为去标记后的纯文本。 */
	text:string;
	/** 列表或引用的嵌套层级，从 0 开始。 */
	indent:number;
	/** 库内图片路径，仅 image 块。 */
	src?:string;
	alt?:string;
}

export interface ShareItem {
	index:number;
	date:string;
	time:string;
	/** 本次图片使用的标题；空串表示不单独显示标题。 */
	title:string;
	/** 已去掉自动抽取标题的正文块。 */
	blocks:ContentBlock[];
	/** 供纯文本回退的正文。 */
	body:string;
	/** 未经标题去重的原始纯文本（不含标签）。 */
	text:string;
	children:{kind:BlockKind;text:string;indent:number}[];
	tags:string[];
}

export interface ContentSnapshot {
	items:ShareItem[];
	/** 仅来自显式设置的显示名。 */
	signature:string;
}

const SENTENCE_END='。！？!?；;';
const IMAGE_EXT=['png','jpg','jpeg','webp','gif','avif','svg'];
const INLINE_MARK='*_~';
const NOT_WORD=' \t\n"\'“”‘’()[]{}<>，。！？、：;,.!?';

function countRun(src:string[],i:number,c:string){
	let n=0;
	while(src[i+n]===c)n++;
	return n;
}
/** 从 from 起找长度恰为 run 的 c 连续段起点。 */
function findRun(src:string[],from:number,c:string,run:number){
	for(let j=from;j<src.length;){
		if(src[j]===c){
			const n=countRun(src,j,c);
			if(n===run)return j;
			j+=n;
			continue;
		}
		j++;
	}
	return -1;
}
/** 从 from（指向 open）起找配对的闭合位置，支持嵌套。 */
function matchBracket(src:string[],from:number,open:string,close:string){
	let depth=0;
	for(let j=from;j<src.length;j++){
		if(src[j]===open)depth++;
		else if(src[j]===close){
			depth--;
			if(depth===0)return j;
		}
	}
	return -1;
}
/** 找紧邻的 close close 序列起点。 */
function indexOfPair(src:string[],from:number,close:string){
	for(let j=from;j<src.length-1;j++)if(src[j]===close&&src[j+1]===close)return j;
	return -1;
}
function isWord(c:string|undefined){ return !!c&&!NOT_WORD.includes(c); }
function linkLabel(inner:string){
	const bar=inner.indexOf('|');
	const label=(bar>=0?inner.slice(bar+1):inner).trim();
	const hash=label.indexOf('#');
	return (hash>=0?label.slice(0,hash):label).trim();
}
/** 图片语法的结束位置（不含）。无法识别时返回 -1。 */
function imageEnd(src:string[],from:number){
	if(src[from+2]==='['){
		const close=indexOfPair(src,from+3,']');
		return close>=0?close+2:-1;
	}
	const close=matchBracket(src,from+1,'[',']');
	if(close<0||src[close+1]!=='(')return -1;
	const end=matchBracket(src,close+1,'(',')');
	return end>=0?end+1:-1;
}

/**
 * 去掉行内 Markdown 标记，保留代码内容。不用正则，逐字符扫描。
 * `code` 保留内容；**粗** *斜* ~~删~~ ==高亮== 去定界符；[[Note|别名]] 取别名；
 * [文字](url) 取文字；图片语法整体透传，交给块级解析。
 */
export function plainBody(text:string):string{
	const src=Array.from(text);
	let out='';
	let i=0;
	while(i<src.length){
		const c=src[i];
		if(c==='!'&&src[i+1]==='['){
			const end=imageEnd(src,i);
			if(end>i+1){
				out+=src.slice(i,end).join('');
				i=end;
				continue;
			}
		}
		if(c==='`'){
			const run=countRun(src,i,'`');
			const close=findRun(src,i+run,'`',run);
			if(close>=0){
				out+=src.slice(i+run,close).join('');
				i=close+run;
				continue;
			}
			out+=src.slice(i,i+run).join('');
			i+=run;
			continue;
		}
		if(c==='['&&src[i+1]==='['){
			const close=indexOfPair(src,i+2,']');
			if(close>=0){
				out+=linkLabel(src.slice(i+2,close).join(''));
				i=close+2;
				continue;
			}
		}
		if(c==='['){
			const close=matchBracket(src,i,'[',']');
			if(close>=0&&src[close+1]==='('){
				const end=matchBracket(src,close+1,'(',')');
				if(end>=0){
					out+=src.slice(i+1,close).join('');
					i=end+1;
					continue;
				}
			}
		}
		const highlight=c==='='&&src[i+1]==='=';
		if(INLINE_MARK.includes(c)||highlight){
			const run=highlight?2:countRun(src,i,c);
			const close=findRun(src,i+run,c,run);
			const inner=close>=0?src.slice(i+run,close).join(''):'';
			const isIdentifier=c==='_'&&(isWord(src[i-1])||isWord(src[close+run]));
			const hasContent=close>=0&&inner.trim().length>0;
			if(hasContent&&!isIdentifier&&!(c==='_'&&inner.startsWith(' '))){
				out+=inner;
				i=close+run;
				continue;
			}
			out+=c.repeat(run);
			i+=run;
			continue;
		}
		out+=c;
		i++;
	}
	return out;
}

/** 抽取首个非空段的首句作为标题。无句读时整段作为标题，过长则不抽取。 */
export function deriveTitle(body:string):string{
	const first=body.split('\n').find(l=>l.trim()&&!l.trim().startsWith('```')&&!l.trim().startsWith('!'));
	if(!first)return '';
	const plain=plainBody(first).trim();
	const chars=Array.from(plain);
	let end=-1;
	for(let i=0;i<chars.length;i++){
		if(SENTENCE_END.includes(chars[i])){
			end=i+1;
			break;
		}
	}
	const title=(end>=0?chars.slice(0,end):chars).join('').trim();
	return Array.from(title).length<=40?title:'';
}

/** 从行中找出图片引用，返回路径与替代文字。 */
function imageOf(line:string){
	const s=line.trim();
	if(s.startsWith('![[')&&s.endsWith(']]')){
		const inner=s.slice(3,-2);
		const bar=inner.indexOf('|');
		return {src:(bar>=0?inner.slice(0,bar):inner).trim(),alt:bar>=0?inner.slice(bar+1).trim():''};
	}
	if(s.startsWith('![')){
		const close=s.indexOf('](');
		if(close>0&&s.endsWith(')'))return {src:s.slice(close+2,-1).trim(),alt:s.slice(2,close).trim()};
	}
	return null;
}
function isImagePath(src:string){
	const dot=src.lastIndexOf('.');
	return dot>=0&&IMAGE_EXT.includes(src.slice(dot+1).toLowerCase());
}
function leadingSpaces(s:string){
	let n=0;
	while(n<s.length&&(s[n]===' '||s[n]==='\t'))n++;
	return n;
}
/** 行首列表标记的长度：`- `、`* `、`+ `、`1. `、`1) `，非列表返回 0。 */
function listMarker(trimmed:string){
	if(trimmed.startsWith('- ')||trimmed.startsWith('* ')||trimmed.startsWith('+ '))return 2;
	let n=0;
	while(n<trimmed.length&&trimmed[n]>='0'&&trimmed[n]<='9')n++;
	if(n>0&&(trimmed[n]==='.'||trimmed[n]===')')&&trimmed[n+1]===' ')return n+2;
	return 0;
}

/**
 * 移除已识别的标签。tags 来自 Entry.tags，只匹配整词，
 * 不会碰到 URL 的 #frag、代码里的 # 或普通文字。标签永远从正文剥离，是否单独显示由 ShareItem.tags 决定。
 */
export function stripTags(line:string,tags:string[]){
	if(!tags.length)return line;
	let out=line;
	for(const tag of tags){
		let from=0;
		for(;;){
			const at=out.indexOf(tag,from);
			if(at<0)break;
			const before=at===0?' ':out[at-1];
			const after=out[at+tag.length];
			const boundary=at===0||before===' '||before==='\t';
			if(boundary&&(!after||after===' '||after==='\t')){
				out=out.slice(0,at)+out.slice(at+tag.length);
				from=at;
				continue;
			}
			from=at+tag.length;
		}
	}
	let end=out.length;
	while(end>0&&(out[end-1]===' '||out[end-1]==='\t'))end--;
	return out.slice(0,end);
}

/**
 * 把一条记录的正文与子行解析为内容块。保留空行、列表缩进、引用与代码块。
 * 代码块内不做标签剥离，保证代码里的 # 原样保留。
 */
export function parseBlocks(body:string,children:string,tags:string[]):ContentBlock[]{
	// 正文与子行拼接；剔除首尾空行，避免产生多余的 rule 块
	const lines=((body?body+'\n':'')+children).split('\n');
	while(lines.length&&!lines[0].trim())lines.shift();
	while(lines.length&&!lines[lines.length-1].trim())lines.pop();
	const blocks:ContentBlock[]=[];
	let inCode=false;
	let codeBuffer:string[]=[];
	let codeIndent=0;
	for(const raw of lines){
		const probe=raw.trimStart();
		if(inCode){
			if(probe.startsWith('```')){
				blocks.push({kind:'code',text:codeBuffer.join('\n'),indent:codeIndent});
				inCode=false;
				continue;
			}
			codeBuffer.push(raw.slice(Math.min(leadingSpaces(raw),codeIndent*2)));
			continue;
		}
		const line=stripTags(raw,tags);
		const trimmed=line.trimStart();
		const indent=Math.min(4,Math.floor(leadingSpaces(line)/2));
		if(trimmed.startsWith('```')){
			inCode=true;
			codeBuffer=[];
			codeIndent=indent;
			continue;
		}
		if(!trimmed){
			blocks.push({kind:'rule',text:'',indent:0});
			continue;
		}
		const image=imageOf(trimmed);
		if(image&&isImagePath(image.src)){
			blocks.push({kind:'image',text:image.alt,indent,src:image.src});
			continue;
		}
		if(trimmed.startsWith('>')){
			blocks.push({kind:'quote',text:plainBody(trimmed.slice(1)).trim(),indent});
			continue;
		}
		const marker=listMarker(trimmed);
		if(marker){
			blocks.push({kind:'list',text:plainBody(trimmed.slice(marker)).trim(),indent});
			continue;
		}
		blocks.push({kind:'paragraph',text:plainBody(trimmed),indent});
	}
	if(inCode)blocks.push({kind:'code',text:codeBuffer.join('\n'),indent:codeIndent});
	// 连续空行折叠为一个 rule
	const merged:ContentBlock[]=[];
	for(const b of blocks){
		if(b.kind==='rule'&&merged[merged.length-1]?.kind==='rule')continue;
		merged.push(b);
	}
	return merged;
}

/** 冻结可见记录为只读内容快照。源笔记后续变化不影响结果。 */
export function contentSnapshot(rows:Entry[],config:MemoSettings,options:ShareOptions):ContentSnapshot{
	const items=rows.filter(r=>!r.deleted).map((row,index)=>{
		const full=parseBlocks(row.body,row.children,row.tags);
		const auto=!options.title;
		const title=auto?deriveTitle(row.body):options.title;
		let blocks=full;
		if(auto&&title){
			const hit=blocks.findIndex(b=>(b.kind==='paragraph'||b.kind==='list')&&b.text.startsWith(title));
			if(hit>=0){
				const rest=blocks[hit].text.slice(title.length).trim();
				blocks=rest?blocks.map((b,i)=>i===hit?{...b,text:rest}:b):blocks.filter((_,i)=>i!==hit);
			}
		}
		return {
			index,date:options.date?row.day:'',time:options.time?row.time:'',title,
			blocks,
			body:blocks.map(b=>b.text).join('\n'),
			text:full.map(b=>b.text).join('\n'),
			children:full.filter(b=>b.indent>0).map(b=>({kind:b.kind,text:b.text,indent:b.indent})),
			tags:options.tags?[...row.tags]:[],
		};
	});
	return {items,signature:options.signature?(config.signature??'').trim():''};
}
