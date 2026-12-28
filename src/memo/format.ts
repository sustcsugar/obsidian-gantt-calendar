import { RegularExpressions as R } from '../utils/RegularExpressions';

export function validMemoDay(day:string){
 if(!R.memoDate.test(day))return false;
 const d=new Date(day+'T00:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===day;
}
export function validComposition(value:string){
 return !R.memoTask.test('- '+value)&&!value.endsWith('{TIME}{CONTENT}')&&value.endsWith('{CONTENT}')&&value.split('{CONTENT}').length===2&&value.split('{TIME}').length===2&&
  !value.includes('\n')&&!value.includes('\r')&&value.length<=256;
}
export function compositionPrefix(head:string,composition:string){
 if(!validComposition(composition))return;
 const pre=head.match(R.memoList)?.[0];
 if(!pre)return;
 const [left,right]=composition.slice(0,-9).split('{TIME}');
 if(!head.startsWith(pre+left))return;
 const rest=head.slice(pre.length+left.length);
 const time=rest.match(R.memoClock)?.[0];
 if(!time||!rest.startsWith(time+right)||!right)return;
 const prefix=pre+left+time+right;
 const matched=(pre+time+' '+head.slice(prefix.length)).match(R.memoLine);
 if(matched)matched[1]=prefix;
 return matched;
}
