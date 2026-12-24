import type { App } from 'obsidian';
import { localImage } from './display';
import { previewImage } from './displayPreview';
import type { Entry } from './model';
import { tr,copyMemos,type MemoSettings } from './model';

export function wrapLines(text: string, width: number, measure: (s:string)=>number) {
	const lines:string[] = [];
	for (const paragraph of text.split('\n')) {
		let line = '';
		for (const character of paragraph) {
			if (line && measure(line + character) > width) {
				lines.push(line);
				line = '';
			}
			line += character;
		}
		lines.push(line);
	}
	return lines;
}


export function shareFooter(template:string,rows:Entry[],name:string){
 const count=String(rows.length);
 return template.split('{MemosNum}').join(count).split('{ThinoNum}').join(count)
  .split('{UsedDay}').join(String(new Set(rows.map(row=>row.day)).size)).split('{UserName}').join(name);
}

export async function shareMemo(entries:Entry[],config:MemoSettings,app:App) {
 const entry=entries[0];
 const doc = activeDocument;
 const dark=doc.body.classList.contains('theme-dark');
 const canvas = doc.createElement('canvas');
 const context = canvas.getContext('2d');
 if (!context) throw Error(tr('无法生成图片','Image rendering unavailable'));
 const font = '32px system-ui';
 context.font = font;
 const lines = wrapLines(copyMemos(entries,config),920,text=>context.measureText(text).width);
 if(lines.length>145)throw Error(tr('随想过长，请使用文本复制','Too long for an image. Copy as text.'));
 const draw=async(clean:boolean)=>{
  const ctx=context;
  canvas.width=1080;
  canvas.height=Math.max(config.shareMin,(clean?160:300)+lines.length*52);
  const background=dark?'#22212d':'#f8f7fc';
  ctx.fillStyle=background;
  ctx.fillRect(0,0,canvas.width,canvas.height);
  const path=dark?(clean?config.cleanDarkBg:config.darkBg):(clean?config.cleanLightBg:config.lightBg);
  if(config.shareBackground&&path){
   const url=localImage(app,path);
   if(!url)throw Error(tr('未找到背景图片','Background image not found'));
   const img=doc.createElement('img');
   img.src=url;
   await img.decode();
   const scale=Math.max(canvas.width/img.naturalWidth,canvas.height/img.naturalHeight);
   const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
   ctx.globalAlpha=.25;
   ctx.drawImage(img,(1080-w)/2,(canvas.height-h)/2,w,h);
   ctx.globalAlpha=1;
  }
  if(!clean){
   ctx.fillStyle=dark?'#c2b7ff':'#6651b3';
   ctx.font='600 26px system-ui';
   ctx.fillText(tr('随想','Memo')+'   ·   '+entries.length,80,92);
   if(config.shareCustom){
    ctx.fillText(shareFooter(config.shareStart,entries,config.shareUser),80,canvas.height-68,450);
    ctx.textAlign='right';
    ctx.fillText(shareFooter(config.shareEnd,entries,config.shareUser),1000,canvas.height-68,450);
    ctx.textAlign='left';
   }
  }
  ctx.fillStyle=dark?'#faf9ff':'#252337';
  ctx.font=font;
  lines.forEach((line,i)=>ctx.fillText(line,80,(clean?100:180)+52*i));
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve));
  if(!blob)throw Error(tr('导出失败','Export failed'));
  return blob;
 };
 const normal=await draw(false),clean=await draw(true);
 const url=URL.createObjectURL(normal),plain=URL.createObjectURL(clean);
 try{
  const chosen=await previewImage(url,plain);
  if(!chosen)return;
  const name='Memo-'+entry.day+'-'+entry.time.split(':').join('')+'.png';
  const files=[new File([chosen===plain?clean:normal],name,{type:'image/png'})];
  if(navigator.canShare?.({files}))return await navigator.share({files});
  const link=doc.createElement('a');
  link.href=chosen;
  link.download=name;
  link.click();
 }finally{
  window.setTimeout(()=>{URL.revokeObjectURL(url);URL.revokeObjectURL(plain);},30000);
 }
}
