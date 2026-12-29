/**
 * 任务稳定身份（stableId）
 *
 * 背景：任务在缓存与同步状态里用 `filePath:lineNumber` 做键——这是**协议键**，
 * 飞书同步状态（`obsidianTaskId`）与文件索引都依赖它，不能改格式。
 * 但同一个键也让 UI 遭罪：在任务上方插一行，下面所有任务的键一起漂移，
 * React 卡片全量卸载重挂、甘特图整图重建。
 *
 * 解法不是把哈希塞进键（那样每次改内容 ID 都会变，卡片照样重挂），
 * 而是给任务一个**独立于位置的稳定身份**：由解析器在「同文件上下两代任务」
 * 之间做匹配并沿用。位置变了但内容没变 → 沿用；内容改了但位置没变 → 沿用；
 * 两样都变 → 新身份。身份只存在于内存，不写进笔记。
 *
 * 匹配优先级（先精确后宽松，避免抢走本该属于别人的身份）：
 * 1. 行号 + 指纹都相同   —— 没动过
 * 2. 指纹相同（行号变了） —— 上方插/删行
 * 3. 行号相同（内容改了） —— 就地编辑
 * 4. 都没命中           —— 新任务
 */

import type { GCTask } from '../types';

let sequence = 0;

/** 生成一个会话内唯一、不写盘的稳定身份 */
export function nextStableId(): string {
	sequence += 1;
	return `t${sequence.toString(36)}`;
}

/**
 * 任务的轻量指纹：覆盖视图与写回实际读取的全部字段。
 *
 * 注意 content 只是去掉复选框前缀后的正文，不含 `- [x] ` 标记；
 * 因此 checkboxSymbol 必须单独参与指纹（TSK-154：`[X]` 改 `[x]` 时
 * completed/status 都不变，若只看 content 增量会漏发更新，仓库永远留着旧符号）。
 * datePrecision 影响时间显示；tags、tid、parentTid、feishuGuid 虽可从正文或
 * metadataFields 派生，也显式列入，避免派生规则调整后变化被静默吞掉。
 */
export function fingerprintTask(task: GCTask): string {
	return fingerprint(task, task.indentParentLine);
}

// A whole-list shift changes absolute parent lines but preserves each child’s relative position.
function identityFingerprint(task: GCTask): string {
	return fingerprint(task, task.indentParentLine ? task.lineNumber - task.indentParentLine : undefined);
}

function fingerprint(task: GCTask, parentPosition?: number): string {
	return [
		task.content,
		task.checkboxSymbol ?? '',
		task.completed ? '1' : '0',
		task.cancelled ? '1' : '0',
		task.status || '',
		task.priority || '',
		task.format || '',
		task.repeat || '',
		task.tags ? task.tags.join(',') : '',
		task.tid || '',
		task.parentTid || '',
		parentPosition ?? '',
		task.feishuGuid || '',
		task.createdDate?.getTime() ?? '',
		task.startDate?.getTime() ?? '',
		task.scheduledDate?.getTime() ?? '',
		task.dueDate?.getTime() ?? '',
		task.cancelledDate?.getTime() ?? '',
		task.completionDate?.getTime() ?? '',
		task.datePrecision ? JSON.stringify(task.datePrecision) : '',
		task.metadataFields ? JSON.stringify(task.metadataFields) : '',
	].join('|');
}

const sameLine = (a: GCTask, b: GCTask): boolean => a.lineNumber === b.lineNumber;

/**
 * 把上一代任务的 stableId 沿用到新一代任务上；新任务分配新身份。
 *
 * 就地写入 `next` 的元素（这些对象是本次解析新建的，不与仓库共享），
 * 返回同一个数组，方便调用方直接使用。
 */
export function assignStableIds(previous: GCTask[], next: GCTask[]): GCTask[] {
	if (next.length === 0) return next;

	// Preserve document order when a uniform shift lands on an identical sibling's old line.
	if (previous.length === next.length) {
		const shift = next[0].lineNumber - previous[0].lineNumber;
		if (shift && next.every((task, i) => task.lineNumber === previous[i].lineNumber + shift &&
			identityFingerprint(task) === identityFingerprint(previous[i]))) {
			next.forEach((task, i) => { task.stableId = previous[i].stableId ?? nextStableId(); });
			return next;
		}
	}

	const unclaimed = new Set(previous);
	const claimed = new Set<GCTask>();
	/** 已配对两代的行号差：用于"整个文件被上下移动过、个别任务又改了内容"的场景 */
	const deltas: number[] = [];

	const carry = (task: GCTask, from: GCTask): void => {
		task.stableId = from.stableId ?? nextStableId();
		deltas.push(task.lineNumber - from.lineNumber);
		unclaimed.delete(from);
		claimed.add(task);
	};

	// 1. 行号 + 指纹都相同
	for (const task of next) {
		const print = identityFingerprint(task);
		for (const old of unclaimed) {
			if (sameLine(old, task) && identityFingerprint(old) === print) {
				carry(task, old);
				break;
			}
		}
	}

	// 2. 指纹相同、行号不同（上方插/删行）
	for (const task of next) {
		if (claimed.has(task)) continue;
		const print = identityFingerprint(task);
		for (const old of unclaimed) {
			if (identityFingerprint(old) === print) {
				carry(task, old);
				break;
			}
		}
	}

	// 3. 内容改了：用已配对任务的行号差校正后再比对。
	//    只看"行号相同"会把下方任务的身份错配给上方任务（插行 + 编辑同时发生时），
	//    用整个文件的平均位移做参照，等于先还原"它原本在第几行"。
	const offset = deltas.length > 0
		? deltas.slice().sort((a, b) => a - b)[Math.floor(deltas.length / 2)]
		: 0;
	for (const task of next) {
		if (claimed.has(task)) continue;
		const expectedLine = task.lineNumber - offset;
		for (const old of unclaimed) {
			if (old.lineNumber === expectedLine) {
				carry(task, old);
				break;
			}
		}
	}

	// 4. 全新任务
	for (const task of next) {
		if (claimed.has(task)) continue;
		task.stableId = task.stableId ?? nextStableId();
		claimed.add(task);
	}

	return next;
}

/** 仅用于测试：重置计数器，保证身份可预期 */
export function resetStableIdSequence(): void {
	sequence = 0;
}
