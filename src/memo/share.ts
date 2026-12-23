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

export async function shareMemo(entries:Entry[],config:MemoSettings) {
	const entry=entries[0];
	const doc = activeDocument;
	const canvas = doc.createElement('canvas');
	const context = canvas.getContext('2d');
	if (!context) throw Error(tr('无法生成图片','Image rendering unavailable'));
	const font = '32px system-ui';
	context.font = font;
	const lines = wrapLines(copyMemos(entries,config), 920, text => context.measureText(text).width);
	if (lines.length > 145) throw Error(tr('随想过长，请使用文本复制','Too long for an image. Copy as text.'));
	canvas.width = 1080;
	canvas.height = 240 + lines.length * 52;
	context.fillStyle = '#f8f7fc';
	context.fillRect(0,0,canvas.width,canvas.height);
	context.fillStyle = '#6651b3';
	context.font = '600 26px system-ui';
	context.fillText(tr('随想','Memo') + '   ·   ' + entries.length,80,92);
	context.fillStyle = '#252337';
	context.font = font;
	lines.forEach((line,i) => context.fillText(line,80,180 + 52*i));
	const blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve));
	if (!blob) throw Error(tr('导出失败','Export failed'));
	const name = 'Memo-' + entry.day + '-' + entry.time.split(':').join('') + '.png';
	const files = [new File([blob], name, {type:'image/png'})];
	if (navigator.canShare?.({files})) return navigator.share({files});
	const link = doc.createElement('a');
	link.href = URL.createObjectURL(blob);
	link.download = name;
	link.click();
	window.setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
