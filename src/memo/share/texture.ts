/**
 * 材质与色彩工具：固定种子噪声、WCAG 对比度、主题材质描述。
 * 全部确定性，相同种子在预览与最终输出中产生相同纸纹。
 */

export type TextureKind='none'|'grain'|'fibre'|'grid'|'dot'|'rule'|'noise'|'glow';

export interface Texture {
	kind:TextureKind;
	/** 归一化强度 0～1。 */
	strength:number;
	/** 主题声明的材质种类。 */
	name:string;
}

/** FNV-1a 32 位哈希，返回非负整数。 */
export function hashSeed(text:string){
	let h=0x811c9dc5;
	for(let i=0;i<text.length;i++){
		h^=text.charCodeAt(i);
		h=Math.imul(h,0x01000193)>>>0;
	}
	return (h||1)>>>0;
}

/** 整数混合，产生确定性伪随机。 */
function mix(x:number){
	x=Math.imul(x^(x>>>16),0x45d9f3b)>>>0;
	x=Math.imul(x^(x>>>16),0x45d9f3b)>>>0;
	return (x^(x>>>16))>>>0;
}

/** 二维整数格点的确定性噪声，返回 [0,1)。 */
export function noise2(x:number,y:number,seed:number){
	return (mix(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(seed,982451653)>>>0)>>>0)/4294967296;
}
/** 一维确定性噪声，便于测试与条纹生成。 */
export function noiseAt(seed:number,i:number){ return noise2(i,0,seed); }

/** 平滑插值的二维值噪声，用于纤维与光晕。 */
export function smoothNoise(x:number,y:number,seed:number){
	const x0=Math.floor(x),y0=Math.floor(y);
	const fx=x-x0,fy=y-y0;
	const sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
	const a=noise2(x0,y0,seed),b=noise2(x0+1,y0,seed),c=noise2(x0,y0+1,seed),d=noise2(x0+1,y0+1,seed);
	return (a+(b-a)*sx)+((c+(d-c)*sx)-(a+(b-a)*sx))*sy;
}

/** 解析 #rgb 或 #rrggbb 为 0～1 的 rgb。 */
export function parseHex(hex:string):[number,number,number]{
	let h=hex.trim();
	if(h.startsWith('#'))h=h.slice(1);
	if(h.length===3)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
	const n=parseInt(h,16);
	if(!Number.isFinite(n))return [0,0,0];
	return [((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255];
}
/** 把 0～1 的 rgb 格式化为 #rrggbb。 */
export function toHex(r:number,g:number,b:number){
	const c=(v:number)=>Math.round(Math.min(1,Math.max(0,v))*255).toString(16).padStart(2,'0');
	return '#'+c(r)+c(g)+c(b);
}
function luminance(hex:string){
	const [r,g,b]=parseHex(hex);
	const f=(v:number)=>v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);
	return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b);
}
/** WCAG 2.x 对比度，范围 1～21。 */
export function contrastRatio(a:string,b:string){
	const la=luminance(a),lb=luminance(b);
	const hi=Math.max(la,lb),lo=Math.min(la,lb);
	return (hi+0.05)/(lo+0.05);
}
/** 在两种颜色间线性插值，t=0 返回 from。 */
export function mixHex(from:string,to:string,t:number){
	const a=parseHex(from),b=parseHex(to);
	return toHex(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t);
}
/** 半透明叠加：背景 out 上盖前景 over（alpha 0～1）。 */
export function overHex(out:string,over:string,alpha:number){ return mixHex(out,over,Math.min(1,Math.max(0,alpha))); }

const MATERIALS:Record<string,{kind:TextureKind;name:string}>={
	sticky:{kind:'grain',name:'paper'},
	study:{kind:'fibre',name:'xuan'},
	graphite:{kind:'grid',name:'engineering'},
	editorial:{kind:'dot',name:'poster'},
	midnight:{kind:'glow',name:'midnight'},
	minimal:{kind:'none',name:'plain'},
};

/** 按主题与强度给出材质。强度 0 时完全关闭，不产生任何绘制。 */
export function textureOf(theme:string,strength:number):Texture{
	const m=MATERIALS[theme]??MATERIALS.minimal;	const s=Math.min(100,Math.max(0,strength))/100;
	// 留白默认 0 即无纹理；用户显式调高时给最轻的细颗粒，强度与其他主题一致以便预期
	if(s<=0)return {kind:'none',name:m.name,strength:0};
	if(theme==='minimal')return {kind:'grain',name:'plain',strength:s};
	return {kind:m.kind,name:m.name,strength:s};
}
