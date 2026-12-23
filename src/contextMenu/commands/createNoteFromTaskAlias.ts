import type { App } from 'obsidian';
import type { GCTask } from '../../types';
import { i18n } from '../../i18n/i18n';
import {
	createNoteFromTaskCore,
	checkExistingWikiLink,
	openExistingNote,
	cleanTaskDescriptionFromTask,
	sanitizeFileName,
	type CreateNoteOptions,
} from './createNoteFromTask';
import { promptForText } from '../../ui/modals/TextPrompt';

/**
 * 创建任务别名笔记
 * 先检查是否已存在双链，再弹窗输入别名，创建笔记
 */
export async function createNoteFromTaskAlias(
	app: App,
	task: GCTask,
	defaultPath: string,
	enabledFormats: string[] = ['tasks']
): Promise<void> {
	// 1) 先检查任务中是否已存在双链，如果有则直接打开
	const existingLink = checkExistingWikiLink(task, app);
	if (existingLink) {
		await openExistingNote(app, task, existingLink);
		return;
	}

	// 2) 弹窗输入别名
	const alias = await promptForText(i18n.t('contextMenu.commands.enterNoteName'), i18n.t('contextMenu.commands.noteNameHint'));
	if (!alias) return;

	// 清理原任务描述（用于显示文本）
	const baseDesc = cleanTaskDescriptionFromTask(task);
	const fileName = sanitizeFileName(alias);

	// wiki 链接内容（带别名的显示文本）
	const wikiLinkContent = `[[${fileName}|${baseDesc}]]`;

	// 创建选项
	const options: CreateNoteOptions = {
		wikiLinkContent,
		displayText: baseDesc,
	};

	await createNoteFromTaskCore(app, task, defaultPath, fileName, options, enabledFormats);
}
