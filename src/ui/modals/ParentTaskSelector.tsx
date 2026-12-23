import { Button, TextInput } from '../components/Controls';
import { isMobileWorkspace } from '../utils/platform';
import { getTaskKey } from '../../tasks/hierarchy/taskHierarchy';
import { useRef, useEffect, useMemo, useState, type JSX } from 'react';
import type { GCTask } from '../../types';
import { i18n } from '../../i18n/i18n';
import { ParentSelectorClasses as C } from '../../utils/bem';

const recentParents: string[] = [];
export interface ParentTaskSelectorProps {
	/** 已过滤好的候选（排除自身、子孙、重复任务、远程任务） */
	candidates: GCTask[];
	focusOnOpen?: boolean;
	searchLabel?: string;
	/** 当前选中项的定位键（`filePath:lineNumber`）——任务可能尚未分配 tid */
	selectedTaskKey?: string | null;
	/** 选中/取消选中（取消时传 null） */
	onSelect: (task: GCTask | null) => void;
}

/** 结果列表上限：输入过滤后仍只渲染前 50 条，避免大库卡顿 */
const MAX_RESULTS = 50;

/**
 * 父任务选择器（React）
 *
 * 参照 TagSelector 的「搜索 + 列表」范式：输入即过滤，
 * 点击条目选中，再次点击已选条目取消。
 */
export function ParentTaskSelector({ candidates, selectedTaskKey, onSelect, focusOnOpen, searchLabel }: ParentTaskSelectorProps): JSX.Element {
	const [query, setQuery] = useState('');
	const input = useRef<HTMLInputElement>(null);
	useEffect(() => {
		if (!focusOnOpen) return;
		const frame = window.requestAnimationFrame(() => input.current?.focus());
		return () => window.cancelAnimationFrame(frame);
	}, [focusOnOpen]);

	const results = useMemo(() => {
		const q = query.trim().toLowerCase();
		const matches: GCTask[] = [];
		const ordered = isMobileWorkspace() && !q ? [
			...recentParents.flatMap(key=>candidates.filter(task=>getTaskKey(task)===key)),
			...candidates.filter(task=>!recentParents.includes(getTaskKey(task)))
		] : candidates;
		for (const task of ordered) {
			if (!q || (task.description + ' ' + getTaskKey(task)).toLowerCase().includes(q)) matches.push(task);
			if (matches.length === MAX_RESULTS) break;
		}
		return matches;
	}, [candidates, query]);

	return (
		<div className={C.block}>
			<TextInput
				ref={input}
				type="text"
				aria-label={searchLabel ?? i18n.t('taskForm.parentTask')}
				className={C.elements.searchInput}
				placeholder={searchLabel ?? i18n.t('taskForm.searchPlaceholder')}
				value={query}
				onChange={(e) => setQuery(e.target.value)}
			/>

			{results.length === 0 ? (
				<small className={C.elements.empty}>{i18n.t('taskForm.empty')}</small>
			) : (
				<div className={C.elements.list} role="listbox">
					{results.map((task) => {
						const taskKey = getTaskKey(task);
						const selected = Boolean(selectedTaskKey && taskKey === selectedTaskKey);
						const className = [
							C.elements.item,
							selected ? C.modifiers.itemSelected : '',
						].filter(Boolean).join(' ');

						return (
							<Button
								key={taskKey}
								type="button"
								role="option"
								aria-selected={selected}
								className={className}
								onClick={() => {
									if (isMobileWorkspace() && !selected) {
										const key=getTaskKey(task);
										recentParents.splice(0,recentParents.length,key,...recentParents.filter(k=>k!==key).slice(0,4));
									}
									onSelect(selected ? null : task);
								}}
							>
								<span className={C.elements.itemTitle}>{task.description}</span>
								<span className={C.elements.itemMeta}>{`${task.filePath}:${task.lineNumber}`}</span>
							</Button>
						);
					})}
				</div>
			)}
		</div>
	);
}
