export const localDefaults={
 weekStart:'inherit',heatColor:'default',comments:true,showReplies:true,tagFirst:false,tagNewLine:false,saveIcon:'send',
 openAtStartup:false,showRibbon:true,sharePrefix:'',shareSuffix:'',shareNewLine:false,
 serverPrefix:'',serverSuffix:'',serverNewLine:false,fsrsEnableShortTerm:false,fsrsWeights:[] as number[],
};
export type LocalPreferences=typeof localDefaults;
export function validWeights(value:unknown):value is number[]{
 return Array.isArray(value)&&[17,19,21].includes(value.length)&&value.every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=100);
}
export function localPreferences(raw:Record<string,unknown>){
 const result:Partial<LocalPreferences>&{mask?:boolean}={};
 if(['Sunday','Monday'].includes(String(raw.StartDate)))result.weekStart=String(raw.StartDate).toLowerCase();
 if(['default','green','blue','purple','orange'].includes(String(raw.HeatmapColorScheme)))result.heatColor=String(raw.HeatmapColorScheme);
 if(typeof raw.CommentOnMemos==='boolean')result.comments=raw.CommentOnMemos;
 if(typeof raw.ShowCommentOnMemos==='boolean')result.showReplies=raw.ShowCommentOnMemos;
 if(typeof raw.enableSecretMasking==='boolean')result.mask=raw.enableSecretMasking;
 if(typeof raw.addTagWithNewline==='boolean')result.tagNewLine=raw.addTagWithNewline;
 if(typeof raw.addTagPosition==='string')result.tagFirst=['start','beginning'].includes(raw.addTagPosition.toLowerCase());
 if(typeof raw.SaveMemoButtonIcon==='string'&&['','send','check','plus','save','pen-line'].includes(raw.SaveMemoButtonIcon))result.saveIcon=raw.SaveMemoButtonIcon;
 if(typeof raw.OpenMemosAutomatically==='boolean')result.openAtStartup=raw.OpenMemosAutomatically;
 if(typeof raw.NavbarButton==='boolean')result.showRibbon=raw.NavbarButton;
 if(typeof raw.fsrsEnableShortTerm==='boolean')result.fsrsEnableShortTerm=raw.fsrsEnableShortTerm;
 if(validWeights(raw.fsrsWeights))result.fsrsWeights=[...raw.fsrsWeights];
 if(raw.ShareToThinoWithText===true){
  if(typeof raw.ShareToThinoWithTextPrepend==='string')result.sharePrefix=raw.ShareToThinoWithTextPrepend;
  if(typeof raw.ShareToThinoWithTextAppend==='string')result.shareSuffix=raw.ShareToThinoWithTextAppend;
  result.shareNewLine=raw.ShareToThinoWithTextNewline===true;
 }
 if(raw.AppendOrPrependTextViaServer===true){
  if(typeof raw.PrependViaServer==='string')result.serverPrefix=raw.PrependViaServer;
  if(typeof raw.AppendViaServer==='string')result.serverSuffix=raw.AppendViaServer;
  result.serverNewLine=raw.WithNewLineViaServer===true;
 }
 return result;
}
export function captureText(text:string,options:Partial<LocalPreferences>,server=false){
 if(!text.trim())return text;
 return [server?options.serverPrefix:options.sharePrefix,text,server?options.serverSuffix:options.shareSuffix]
  .filter(Boolean).join((server?options.serverNewLine:options.shareNewLine)?'\n':'');
}
