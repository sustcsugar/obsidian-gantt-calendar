export function formatSelection(text:string,start:number,end:number,marker:string){
 const unwrap=start>=marker.length&&text.slice(start-marker.length,start)===marker&&text.startsWith(marker,end);
 const delta=unwrap?-marker.length:marker.length;
 const mid=text.slice(start,end);
 return {
  text:unwrap?text.slice(0,start+delta)+mid+text.slice(end-delta):
   text.slice(0,start)+marker+mid+marker+text.slice(end),
  start:start+delta,end:end+delta,
 };
}

export function tokenAt(text:string,at:number){
 // A remote draft or a successful save can replace text before the selection effect runs.
 if(!Number.isInteger(at)||at<0||at>text.length)return null;
 const prefix=text.slice(0,at);
 const link=prefix.lastIndexOf('[[');
 if(link>=0&&link>Math.max(prefix.lastIndexOf('\n'),prefix.lastIndexOf(']')))
  return {kind:'[[',from:link,query:prefix.slice(link+2)};
 let from=at;
 while(from>0&&text[from-1].trim())from--;
 const kind=text[from];
 if(from>=at||(kind!=='#'&&kind!=='@'))return null;
 return {kind,from,query:prefix.slice(from+1)};
}

export function countWords(text:string){
 let count=0,inWord=false;
 for(const char of text){
  const c=char.codePointAt(0)!;
  if(!char.trim())inWord=false;
  else if((c>=0x3400&&c<=0x9fff)||(c>=0x3040&&c<=0x30ff)||c>=0x20000){
   count++;
   inWord=false;
  }else if(!inWord){
   inWord=true;
   count++;
  }
 }
 return count;
}

const marks=[['**','strong'],['~~','s'],['==','mark'],['*','em'],['`','code']] as const;
export function drawRich(el:HTMLElement,text:string){
 const win=el.ownerDocument.defaultView ?? window;
 const fragment=win.createFragment();
 let start=0;
 for(let i=0;i<text.length;i++){
  if(text[i-1]==='\\')continue;
  for(const [marker,tag] of marks){
   if(!text.startsWith(marker,i))continue;
   const end=text.indexOf(marker,i+marker.length);
   if(end<=i+marker.length||text.slice(i,end).includes('\n'))break;
   const node=win.createEl(tag);
   node.dataset.marker=marker;
   node.textContent=text.slice(i+marker.length,end);
   fragment.append(text.slice(start,i),node);
   start=end+marker.length;
   i=start-1;
   break;
  }
 }
 fragment.append(text.slice(start));
 el.replaceChildren(fragment);
}

function marker(node:Node){
 return node.nodeType===1?(node as HTMLElement).dataset.marker??'':'';
}
export function readRich(node:Node):string{
 if(node.nodeType===3)return node.textContent??'';
 if(node.nodeName==='BR')return '\n';
 const mark=marker(node);
 return mark+Array.from(node.childNodes,readRich).join('')+mark;
}

// DOM offsets count child nodes in elements and UTF-16 units in text nodes.
function offsetOf(root:HTMLElement,node:Node,offset:number){
 let pos=node.nodeType===3?offset:Array.from(node.childNodes).slice(0,offset).map(readRich).join('').length+marker(node).length;
 for(let child:Node|null=node;child&&child!==root;child=child.parentNode){
  for(let prev=child.previousSibling;prev;prev=prev.previousSibling)pos+=readRich(prev).length;
  if(child.parentNode)pos+=marker(child.parentNode).length;
 }
 return pos;
}
export function visualSelection(el:HTMLElement){
 const selection=el.ownerDocument.getSelection();
 if(!selection?.rangeCount)return;
 const range=selection.getRangeAt(0);
 if(!el.contains(range.commonAncestorContainer))return;
 return {start:offsetOf(el,range.startContainer,range.startOffset),end:offsetOf(el,range.endContainer,range.endOffset)};
}

export function restoreVisual(el:HTMLElement,start:number,end:number){
 const position=(offset:number):[Node,number]=>{
  for(const node of Array.from(el.childNodes)){
   const size=readRich(node).length;
   if(offset<=size){
    const target=node.firstChild??node;
    return [target,Math.max(0,Math.min(offset-marker(node).length,target.textContent?.length??0))];
   }
   offset-=size;
  }
  return [el,el.childNodes.length];
 };
 const range=el.ownerDocument.createRange();
 range.setStart(...position(start));
 range.setEnd(...position(end));
 const selection=el.ownerDocument.getSelection();
 selection?.removeAllRanges();
 selection?.addRange(range);
}
