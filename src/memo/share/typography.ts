/**
 * 排版引擎：字素分割、禁则处理、横排换行与竖排列布局。
 * 全部为纯函数，测量器由调用方注入，便于在无 canvas 的环境中测试。
 */

export type Measure=(text:string)=>number;

/** Intl.Segmenter 的最小结构描述；不依赖 lib 中的 Intl 命名空间类型，便于在 ES2019 lib 下类型检查。 */
interface GraphemeSegmenter {
	segment(input:string):Iterable<{segment:string}>;
}
interface SegmenterConstructor {
	new(locale:string,options:{granularity:'grapheme'}):GraphemeSegmenter;
}
type SegmenterHost={Segmenter?:SegmenterConstructor};

const segmenter:GraphemeSegmenter|null=(():GraphemeSegmenter|null=>{
	try{
		const host=Intl as unknown as SegmenterHost;
		return host&&host.Segmenter?new host.Segmenter('zh',{granularity:'grapheme'}):null;
	}catch{
		return null;
	}
})();

/** 按字素簇分割。优先 Intl.Segmenter；缺失时退回码点（仍正确处理代理对）。 */
export function graphemes(text:string):string[]{
	if(!text)return [];
	if(segmenter){
		const out:string[]=[];
		for(const s of segmenter.segment(text))out.push(s.segment);
		return out;
	}
	return Array.from(text);
}

const CLOSING='，。、；：！？）」』】〉》”’﹚﹜〗〕｝';
const OPENING='（「『【〈《“‘﹙﹛〖〔｛';
/** 西文闭标点：仅在非拉丁上下文中生效，避免粘住 URL 与小数。 */
const CLOSING_ASCII=',.;:!?)]}';
const OPENING_ASCII='([{';
const LATIN='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function isLatin(ch:string|undefined){
	if(!ch||ch.length!==1)return false;
	return LATIN.includes(ch)||ch==='-'||ch==='_';
}
function isSpace(ch:string){ return ch===' '||ch==='\t'; }

/**
 * 两个字符之间是否允许断行（禁则规则）。
 * CJK 闭标点不可行首、开标点不可行尾。
 * 西文标点需看后一个字符 next：`. , ; :` 后面仍是拉丁/数字时视为 URL 或小数的内部，不粘住；
 * 否则视为句末标点，不可与前面的词分开。`! ? ) ] }` 始终不可行首。
 */
export function canBreakBetween(left:string,right:string,next?:string):boolean{
	if(!left||!right)return false;
	if(CLOSING.includes(right))return false;
	if(OPENING.includes(left))return false;
	if(CLOSING_ASCII.includes(right)){
		if('.,;:'.includes(right)&&isLatin(next))return true;
		return false;
	}
	if(OPENING_ASCII.includes(left))return false;
	// 同一个拉丁词内部不可断（splitWords 已成词，此处兜底）
	if(isLatin(left)&&isLatin(right))return false;
	return true;
}

/**
 * 把文本切成可断行的单元：CJK 每个字素一单元，拉丁字母与数字连成一个词，
 * 空白独立成单元（作为可断点，行首空格丢弃）。
 */
export function splitWords(text:string):string[]{
	const g=graphemes(text);
	const units:string[]=[];
	let word='';
	const flush=()=>{
		if(word){
			units.push(word);
			word='';
		}
	};
	for(const ch of g){
		if(isLatin(ch)){
			word+=ch;
			continue;
		}
		flush();
		units.push(ch);
	}
	flush();
	return units;
}

/** 取行尾最后一个单元（拉丁词整体）。 */
function lastUnit(line:string){
	const g=graphemes(line.trimEnd());
	let word='';
	for(let i=g.length-1;i>=0;i--){
		if(isLatin(g[i]))word=g[i]+word;
		else break;
	}
	return word||g[g.length-1]||'';
}

/**
 * 横排换行。返回行数组；各行 trimEnd 后拼接（英文空格除外）等于原文。
 * 先按词/字素断，再用禁则回退断点：闭标点不可行首时把前一个单元一起带到下一行。
 * 单个单元本身超宽时（超长 URL 词）按字素硬断，保证每轮至少消费一个字素。
 */
export function layoutLines(text:string,width:number,measure:Measure):string[]{
	if(!text)return [''];
	const units=splitWords(text);
	const lines:string[]=[];
	let line='';
	let prev='';
	const push=()=>{
		lines.push(line.trimEnd());
		line='';
		prev='';
	};
	for(let i=0;i<units.length;i++){
		let unit=units[i];
		const next=units[i+1];
		// 单个拉丁词超宽：按字素硬断，逐段填入
		while(measure(unit)>width&&graphemes(unit).length>1){
			const g=graphemes(unit);
			let take=g[0];
			let n=1;
			while(n<g.length&&measure(take+g[n])<=width){
				take+=g[n];
				n++;
			}
			if(line){
				if(canBreakBetween(prev,take,take[1]??next))push();
				else{
					// 不能在此断：把行尾单元带到新行
					const last=lastUnit(line);
					line=line.slice(0,line.length-last.length);
					push();
					line=last;
				}
			}
			line=take;
			prev=take[take.length-1]??prev;
			push();
			unit=g.slice(n).join('');
		}
		if(!unit)continue;
		const candidate=line+unit;
		if(line&&measure(candidate.trimEnd())>width){
			if(!canBreakBetween(prev,unit,unit[1]??next)){
				if(graphemes(line).length<=1){
					// 行内只有一个字素，强行放入（允许轻微超宽）
					line=candidate;
					prev=unit[unit.length-1]??prev;
					continue;
				}
				const last=lastUnit(line);
				line=line.slice(0,line.length-last.length);
				push();
				line=last+unit;
				prev=unit[unit.length-1]??prev;
				continue;
			}
			push();
			if(isSpace(unit))continue;
			line=unit;
			prev=unit[unit.length-1]??prev;
			continue;
		}
		line=candidate;
		if(!isSpace(unit))prev=unit[unit.length-1]??prev;
	}
	push();
	return lines.length?lines:[''];
}

/**
 * 竖排列布局：从右向左排列，每列自上而下。返回列数组，索引 0 为最右列。
 * 拉丁与数字按组整体保留（渲染时直立/旋转由主题决定），不在组中间断开。
 */
export function layoutVertical(text:string,height:number,measure:Measure,advance?:(unit:string)=>number):string[]{
	if(!text)return [''];
	const units=splitWords(text);
	const cols:string[]=[];
	let col='';
	if(advance){
		let used=0;
		for(const unit of units){
			// 空白只分隔西文组，不占一个汉字行位。
			if(isSpace(unit)){if(col&&!col.endsWith(' '))col+=unit;continue;}
			const cost=Math.max(1,advance(unit));
			if(col&&used+cost>height){cols.push(col.trimEnd());col=unit;used=cost;continue;}
			col+=unit;used+=cost;
		}
		if(col)cols.push(col.trimEnd());
		const measured=cols.filter(Boolean);
		return measured.length?measured:[''];
	}
	for(const unit of units){
		if(col&&measure((col+unit).trimEnd())>height){
			cols.push(col.trimEnd());
			col=isSpace(unit)?'':unit;
			continue;
		}
		col+=unit;
	}
	if(col)cols.push(col.trimEnd());
	const out=cols.filter(Boolean);
	return out.length?out:[''];
}
