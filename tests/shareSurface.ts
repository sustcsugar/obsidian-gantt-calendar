import type { Surface } from '../src/memo/share/renderer';

/**
 * 分享渲染器的记录型假 Surface（测试辅助，不是测试）。
 *
 * ctx 用 Proxy 生成：任意 Canvas 方法与属性都存在并被记录到 log，
 * 实现新增绘制调用时桩不会缺方法。属性赋值保存在 state 中，可被读回。
 *
 * @param log 记录每条绘制调用，形如 `fillText "文字",96,120`、`create 1080x1080`
 * @param image 模拟已解码库内图片的自然尺寸；null 表示解码失败或无图
 * @param limit 模拟设备画布能力
 */
export function fakeSurface(log:string[],image:{w:number;h:number}|null=null,limit?:{side:number;area:number}):Surface{
	const make=(w:number,h:number)=>{
		const state:Record<string,unknown>={};
		const grad={addColorStop:()=>{}};
		const cache=new Map<string,unknown>();
		const ctx=new Proxy({} as CanvasRenderingContext2D,{
			get(_t,prop:string){
				if(prop in state)return state[prop];
				if(cache.has(prop))return cache.get(prop);
				let value:unknown;
				if(prop==='measureText')value=(s:string)=>({width:Array.from(s).length*20});
				else if(prop==='createLinearGradient'||prop==='createRadialGradient')value=()=>grad;
				else if(prop==='createPattern')value=(tile:unknown)=>{log.push('createPattern');return{tile};};
				else if(prop==='createImageData')value=(iw:number,ih:number)=>({data:new Uint8ClampedArray(iw*ih*4),width:iw,height:ih});
				else value=(...args:unknown[])=>{
					const line=prop+' '+args.map(a=>typeof a==='number'?String(Math.round(a*100)/100):typeof a==='string'?JSON.stringify(a):typeof a).join(',');
					log.push(line);
				};
				cache.set(prop,value);
				return value;
			},
			set(_t,prop:string,value){state[prop]=value;return true;},
		});
		return {width:w,height:h,getContext:()=>ctx,toBlob:(cb:(b:Blob|null)=>void)=>{cb(new Blob([`${w}x${h}`],{type:'image/png'}));}};
	};
	return {
		create:(w:number,h:number)=>{log.push(`create ${w}x${h}`);return make(w,h);},
		fontsReady:async()=>{},
		loadImage:async()=>image?{naturalWidth:image.w,naturalHeight:image.h} as never:null,
		limit,
	};
}

/** 从 log 中取出所有被绘制的文字（fillText 的第一个参数）。 */
export function drawnText(log:string[]):string[]{
	return log.filter(l=>l.startsWith('fillText ')).map(l=>l.slice('fillText '.length).split(',')[0].replace(/^"|"$/g,''));
}
/** 取出某前缀调用中的数值参数。 */
export function numbersOf(line:string,prefix:string):number[]{
	return line.slice(prefix.length).split(',').map(Number);
}
