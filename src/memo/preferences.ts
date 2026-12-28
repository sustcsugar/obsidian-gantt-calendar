export const localDefaults={
 weekStart:'inherit',heatColor:'default',comments:true,tagFirst:false,tagNewLine:false,saveIcon:'send',
 openAtStartup:false,showRibbon:true,sharePrefix:'',shareSuffix:'',shareNewLine:false,
 serverPrefix:'',serverSuffix:'',serverNewLine:false,fsrsEnableShortTerm:false,fsrsWeights:[] as number[],
};
export type LocalPreferences=typeof localDefaults;
export function validWeights(value:unknown):value is number[]{
 return Array.isArray(value)&&[17,19,21].includes(value.length)&&value.every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=100);
}
export function captureText(text:string,options:Partial<LocalPreferences>,server=false){
 if(!text.trim())return text;
 return [server?options.serverPrefix:options.sharePrefix,text,server?options.serverSuffix:options.shareSuffix]
  .filter(Boolean).join((server?options.serverNewLine:options.shareNewLine)?'\n':'');
}
