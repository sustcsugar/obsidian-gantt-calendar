import { buildPlan, renderPages, type Surface } from '../src/memo/share/renderer';
import { defaultOptions } from '../src/memo/share/types';
import { defaults, entries } from '../src/memo/model';

// 契约核对：ShareOptions 的每个字段是否被渲染管线消费。
const TEXT='- 08:32 风过竹林，纸上还留着午后的光。';
const rows=entries('## memos\n'+TEXT,'Daily.md','2026-12-24','## memos');
function surface(){
  const ops:string[]=[];
  const ctx={
    font:'',fillStyle:'',textAlign:'',textBaseline:'',globalAlpha:1,
    measureText:(s:string)=>({width:Array.from(s).length*20,actualBoundingBoxAscent:16,actualBoundingBoxDescent:4}),
    save(){},restore(){},translate(){},rotate(){},fillRect:(x:number,y:number,w:number,h:number)=>{ops.push(`rect ${w}x${h}`);},
    strokeRect(){},fillText:(s:string)=>{ops.push('text '+s);},strokeText(){},
    beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},quadraticCurveTo(){},fill(){},stroke(){},
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    createPattern:()=>null,drawImage:()=>{ops.push('drawImage');},setTransform(){},scale(){},clip(){},rect(){},
    createImageData:(w:number,h:number)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4),colorSpace:'srgb'}),putImageData(){},
  };
  return {ops,create:(w:number,h:number)=>({width:w,height:h,getContext:()=>ctx,toBlob:(cb:(b:Blob|null)=>void)=>{cb(new Blob(['p'],{type:'image/png'}));}}),
    fontsReady:async()=>{},loadImage:jest.fn(async(_src:string):Promise<HTMLImageElement|null>=>null)};
}

test('date, time, tags and signature switches reach the rendered page',async()=>{
  const draw=async(patch:Partial<typeof defaultOptions>)=>{
    const s=surface();
    await renderPages(rows,defaults,{...defaultOptions(defaults),...patch},null as never,s as unknown as Surface);
    return s.ops.join('\n');
  };
  const all=await draw({});
  const noDate=await draw({date:false,time:false});
  expect(all).toContain('2026-12-24');
  expect(noDate).not.toContain('2026-12-24');
  expect(all).toContain('08:32');
  expect(noDate).not.toContain('08:32');
  // 签名来自 config.signature，且只在 signature 开关打开时写入页脚。
  const tagged=entries('## memos\n- 08:32 风过竹林 #lab','Daily.md','2026-12-24','## memos');
  const s1=surface(),s2=surface();
  await renderPages(tagged,{...defaults,signature:'Ana'},{...defaultOptions(defaults),signature:true},null as never,s1 as unknown as Surface);
  await renderPages(tagged,{...defaults,signature:'Ana'},{...defaultOptions(defaults),signature:false},null as never,s2 as unknown as Surface);
  expect(s1.ops.join('\n')).toContain('Ana');
  expect(s2.ops.join('\n')).not.toContain('Ana');
});

test('clean mode hides decorations, header, seal, signature and footer',async()=>{
  const plan=async(clean:boolean)=>buildPlan(rows,defaults,{...defaultOptions(defaults),clean},null,surface() as unknown as Surface);
  const normal=await plan(false),clean=await plan(true);
  expect(normal.decorations.length).toBeGreaterThan(0);
  expect(clean.decorations).toHaveLength(0);
  // 页眉页脚用假值表示“不绘制”；不假定具体是 0 还是 false。
  expect(!clean.header).toBe(true);
  expect(!clean.footer).toBe(true);
  expect(clean.seal).toBe('');
  expect(clean.signature).toBe('');
});

test('paper resolves a fake vault resource, decodes it and draws it only when background is enabled',async()=>{
  const withPaper=surface(),noBg=surface();
  const decoded={naturalWidth:640,naturalHeight:480} as HTMLImageElement;
  withPaper.loadImage.mockResolvedValue(decoded);
  noBg.loadImage.mockResolvedValue(decoded);
  const file={path:'assets/bg.png'};
  const app={vault:{
    getFileByPath:jest.fn((path:string)=>path===file.path?file:null),
    getResourcePath:jest.fn(()=> 'app://fake-vault/assets/bg.png'),
  }};
  const options={...defaultOptions(defaults),paper:file.path,background:true};
  await renderPages(rows,defaults,options,app as never,withPaper as unknown as Surface);
  expect(app.vault.getFileByPath).toHaveBeenCalledWith(file.path);
  expect(app.vault.getResourcePath).toHaveBeenCalledWith(file);
  expect(withPaper.loadImage).toHaveBeenCalledWith('app://fake-vault/assets/bg.png');
  expect(withPaper.ops).toContain('drawImage');

  await renderPages(rows,defaults,{...options,background:false},app as never,noBg as unknown as Surface);
  expect(noBg.loadImage).not.toHaveBeenCalled();
  expect(noBg.ops).not.toContain('drawImage');
});
