/**
 * 主解析函数
 *
 * 整合四步解析流程，提供完整的任务解析功能。
 * 这是对外暴露的主要入口点，被 TaskCacheManager 等上层模块调用。
 *
 * @fileoverview 任务解析主入口
 * @module tasks/taskParser/main
 */

import type { TaskStatus } from '../taskStatus';
import { TFile, ListItemCache } from 'obsidian';
import type { GCTask } from '../../types';
import type { TaskFormatType } from '../taskSerializerSymbols';

interface ParseOptions {
    enabledFormats: TaskFormatType[];
    globalTaskFilter?: string;
    statuses?: TaskStatus[];
}

// Keep positional callers compatible while passing one configuration between entry points.
type ParserArgs = [ParseOptions] | [enabledFormats?: TaskFormatType[], globalTaskFilter?: string, statuses?: TaskStatus[]];

function parserOptions([options, globalTaskFilter, statuses]: ParserArgs): ParseOptions {
    if (options && !Array.isArray(options)) return options;
    return { enabledFormats: options ?? ['tasks', 'dataview'], globalTaskFilter, statuses };
}

/**
 * 任务解析所需的文件元信息（结构子类型）。
 *
 * 使用该接口而非直接用 `TFile`，既能接收真实 `TFile`（结构兼容），
 * 也能在离线/测试场景下传入纯字面量对象，从而避免 `as unknown as TFile`
 * 类型断言（obsidianmd/no-tfile-tfolder-cast 规则禁止此类断言）。
 */
export interface TaskFileRef {
    path: string;
    basename: string;
}

// 导入各步骤的解析函数
import { indentationColumn, parseTaskLine, taskBodyLines } from './step1';
import { passesGlobalFilter, removeGlobalFilter } from './step2';
import { detectFormat } from './step3';
import { parseCheckboxStatus, parseDataviewDates, parseTaskAttributes } from './step4';
import { extractTaskDescription, extractTags, extractTicktick, findMetadataValue } from './utils';

// ==================== 主解析函数 ====================

/**
 * 从列表项缓存中解析任务
 *
 * 实现完整的四步解析流程：
 * 1. 识别任务行 - 使用 taskRegex 匹配
 * 2. 筛选任务行 - 根据 globalTaskFilter 过滤
 * 3. 判断格式 - 检测 Tasks 或 Dataview 格式
 * 4. 解析属性 - 提取优先级、日期等属性
 *
 * @param file - Obsidian 文件对象
 * @param lines - 文件的所有文本行
 * @param listItems - Obsidian 解析的列表项缓存
 * @param enabledFormats - 启用的任务格式列表
 * @param globalTaskFilter - 全局任务过滤器前缀（可选）
 * @returns 解析出的任务数组，按行号排序
 *
 * @example
 * ```ts
 * const tasks = parseTasksFromListItems(
 *   file,
 *   fileContent.split('\n'),
 *   metadataCache.getFileCache(file)?.listItems || [],
 *   ['tasks', 'dataview'],
 *   '🎯 '
 * );
 * ```
 */
export function parseTasksFromListItems(
    file: TaskFileRef,
    lines: string[],
    listItems: ListItemCache[] | undefined,
    ...args: ParserArgs
): GCTask[] {
    const tasks: GCTask[] = [];

    const options = parserOptions(args);
    const indexed = listItems && new Set(listItems.map(item => item.position.start.line));
    const parents: { indent: number; line: number }[] = [];
    let previous = -1;
    for (const i of taskBodyLines(lines)) {
        if (i !== previous + 1) parents.length = 0;
        previous = i;
        const indent = indentationColumn(lines[i]);
        while (parents.length && parents[parents.length - 1].indent >= indent) parents.pop();
        if (indexed && !indexed.has(i)) continue;
        const task = parseSingleTaskLine(lines[i], file.path, file.basename, i + 1, options);
        if (!task) continue;
        const parent = parents[parents.length - 1];
        if (parent && !task.parentTid) task.indentParentLine = parent.line;
        parents.push({ indent, line: i + 1 });
        tasks.push(task);
    }
    return tasks;
}

/**
 * 从文件内容中解析所有任务
 *
 * 便捷函数，自动处理文件读取和行分割。
 *
 * @param file - Obsidian 文件对象
 * @param fileContent - 文件的完整文本内容
 * @param listItems - Obsidian 解析的列表项缓存
 * @param enabledFormats - 启用的任务格式列表
 * @param globalTaskFilter - 全局任务过滤器前缀（可选）
 * @returns 解析出的任务数组
 *
 * @example
 * ```ts
 * const fileContent = await app.vault.read(file);
 * const listItems = metadataCache.getFileCache(file)?.listItems || [];
 * const tasks = parseTasksFromFile(file, fileContent, listItems, ['tasks', 'dataview'], '🎯 ');
 * ```
 */
export function parseTasksFromFile(
    file: TFile,
    fileContent: string,
    listItems: ListItemCache[],
    ...args: ParserArgs
): GCTask[] {
    const lines = fileContent.split('\n');
    return parseTasksFromListItems(file, lines, listItems, parserOptions(args));
}

/**
 * 从文本行数组中解析任务
 *
 * 适用于需要自定义行来源的场景（如增量更新）。
 *
 * @param filePath - 文件路径
 * @param fileName - 文件名
 * @param lines - 文本行数组
 * @param listItems - Obsidian 解析的列表项缓存
 * @param enabledFormats - 启用的任务格式列表
 * @param globalTaskFilter - 全局任务过滤器前缀（可选）
 * @returns 解析出的任务数组
 *
 * @example
 * ```ts
 * // 增量更新场景：只解析变更的行
 * const changedLines = getChangedLines();
 * const tasks = parseTasksFromLines(
 *   'path/to/file.md',
 *   'file',
 *   changedLines,
 *   listItems,
 *   ['tasks', 'dataview'],
 *   '🎯 '
 * );
 * ```
 */
export function parseTasksFromLines(
    filePath: string,
    fileName: string,
    lines: string[],
    listItems: ListItemCache[],
    ...args: ParserArgs
): GCTask[] {
    // 离线解析场景：仅需 path/basename 元信息，无需真实 TFile。
    // 通过 TaskFileRef 结构类型直接传字面量，避免 `as unknown as TFile` 断言
    // （obsidianmd/no-tfile-tfolder-cast 规则禁止对 TFile/TFolder 做类型断言）。
    const fileRef: TaskFileRef = {
        path: filePath,
        basename: fileName,
    };

    return parseTasksFromListItems(fileRef, lines, listItems, parserOptions(args));
}

/**
 * 解析单个任务行
 *
 * 用于快速解析单行任务，适用于命令面板等交互场景。
 *
 * @param line - 任务行文本
 * @param filePath - 文件路径（可选）
 * @param fileName - 文件名（可选）
 * @param lineNumber - 行号（可选）
 * @param enabledFormats - 启用的任务格式列表
 * @param globalTaskFilter - 全局任务过滤器前缀（可选）
 * @returns 解析出的任务对象，如果行不是任务则返回 null
 *
 * @example
 * ```ts
 * const task = parseSingleTaskLine(
 *   "- [ ] 🎯 完成项目 ⏫ 📅 2024-01-15",
 *   'path/to/file.md',
 *   'file',
 *   10,
 *   ['tasks', 'dataview'],
 *   '🎯 '
 * );
 * ```
 */
export function parseSingleTaskLine(
    line: string,
    filePath?: string,
    fileName?: string,
    lineNumber?: number,
    ...args: ParserArgs
): GCTask | null {
    const { enabledFormats, globalTaskFilter, statuses } = parserOptions(args);
    const taskMatch = parseTaskLine(line);
    if (!taskMatch) return null;

    const { checkboxStatus, content: rawContent } = taskMatch;

    if (!passesGlobalFilter(rawContent, globalTaskFilter)) {
        return null;
    }

    const contentWithoutFilter = removeGlobalFilter(rawContent, globalTaskFilter);
    const { completed, cancelled, status } = parseCheckboxStatus(checkboxStatus, statuses);

    // 隐藏元数据中的日期、标签和周期只是字段值，不参与正文格式识别。
    const { metadataFields, contentWithoutTicktick } = extractTicktick(contentWithoutFilter);
    const detectedFormat = detectFormat(contentWithoutTicktick, enabledFormats);
    const format = detectedFormat === 'mixed' ? 'tasks' : detectedFormat;

    const task: GCTask = {
        filePath: filePath || '',
        fileName: fileName || '',
        lineNumber: lineNumber || 0,
        content: contentWithoutFilter,
        description: extractTaskDescription(contentWithoutTicktick),
        completed,
        cancelled,
        status,
        checkboxSymbol: checkboxStatus,
        priority: 'normal', // 默认优先级
        metadataFields: metadataFields.length > 0 ? metadataFields : undefined,
        feishuGuid: findMetadataValue(metadataFields, 'guid'),
        tid: findMetadataValue(metadataFields, 'tid'),
        parentTid: findMetadataValue(metadataFields, 'parent'),
    };

    // 解析标签
    const tags = extractTags(contentWithoutTicktick);
    if (tags.length > 0) {
        task.tags = tags;
    }

    if (format && enabledFormats.includes(format)) {
        const { priority, dates, datePrecisions, hasCancelledDate, repeat } = parseTaskAttributes(
            contentWithoutTicktick,
            format
        );

        task.format = format;
        task.priority = priority || 'normal'; // 确保有默认优先级
        Object.assign(task, dates);
        task.repeat = repeat;
        task.datePrecision = datePrecisions;

        if (hasCancelledDate && !task.completed) {
            task.cancelled = true;
        }
    }

    if (detectedFormat === 'mixed') {
        // Keep Tasks precedence for duplicate fields, but don't lose a complementary date.
        const { dates, precisions } = parseDataviewDates(contentWithoutTicktick);
        for (const field of ['dueDate', 'completionDate'] as const) {
            if (task[field] || !dates[field]) continue;
            task[field] = dates[field];
            (task.datePrecision ??= {})[field] = precisions[field];
            (task.dataviewDateFields ??= []).push(field);
        }
        task.warning = '混用任务格式，请修改';
    }

    return task;
}
