import type { App } from 'obsidian';
import { notifyTask } from '../ui/mobile/feedback';
import { openStudio } from './displayPreview';
import type { Entry } from './model';
import { tr,type MemoSettings } from './model';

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

/** 旧版自定义页脚的变量替换。渲染器绘制 shareCustom 页脚时复用，保持旧模板兼容。 */
export function shareFooter(template:string,rows:Entry[],name:string){
  const count=String(rows.length);
  return template.split('{MemosNum}').join(count).split('{ThinoNum}').join(count)
   .split('{UsedDay}').join(String(new Set(rows.map(row=>row.day)).size)).split('{UserName}').join(name);
}

/**
 * 导出图片：打开分享工作室。调用签名保持不变，单条菜单与多选栏共用。
 * 无可导出记录时提示并返回，不打开空工作室。源记录在关闭或取消后保持不变。
 */
export async function shareMemo(entries:Entry[],config:MemoSettings,app:App) {
  const rows=entries.filter(Boolean);
  if(!rows.length){
    notifyTask(tr('没有可导出的随想','No memos to export'));
    return;
  }
  openStudio({entries:rows,config,app,ownerDocument:activeDocument});
}
