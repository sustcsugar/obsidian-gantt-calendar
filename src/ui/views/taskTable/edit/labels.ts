import { isChineseLanguage } from '../../../../i18n/i18n';

export const tr = (zh: string, en: string) => isChineseLanguage() ? zh : en;

export function failureLabel(reason: FailureReason) {
	switch (reason) {
		case 'readonly': return tr('此行只读', 'Read-only row');
		case 'conflict': return tr('原文已变更、缺失或无法唯一定位，请核对来源', 'The task changed, is missing or is ambiguous. Check the source.');
		case 'projects': return tr('任务含多个项目标记，请先核对来源笔记', 'This task has multiple project links. Check the source note.');
		case 'format': return tr('无法完整保留原文，请在来源笔记中编辑', 'Edit the source note to preserve its formatting.');
		case 'invalid': return tr('请检查输入内容', 'Check your entry.');
		case 'order': return tr('截止时间不能早于开始时间', 'Due date cannot precede start date.');
		case 'children': return tr('此操作会改变缩进子项的归属，请先处理子项', 'This would move indented children. Handle them first.');
		case 'open': return tr('未能打开来源', 'Could not open the source.');
		case 'refresh': return tr('已保存，刷新失败，请重新加载', 'Saved. Refresh failed. Reload to see the change.');
		case 'write': return tr('保存失败，请核对权限后重试', 'Save failed. Check permissions and retry.');
	}
}
export type FailureReason = 'readonly' | 'conflict' | 'projects' | 'format' | 'invalid' | 'order' | 'children' | 'open' | 'refresh' | 'write';
