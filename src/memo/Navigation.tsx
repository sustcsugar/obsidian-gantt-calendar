import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../ui/components/Controls';
import { Icon } from '../ui/components/Icon';
import { layouts, tr, type Layout } from './model';
import { layoutNames } from './settings';

const modeIcons: Record<Layout, string> = {
	list: 'list', chat: 'messages-square', timeline: 'git-commit-vertical',
};

export function MemoModes({layout, change}: {layout: Layout; change: (mode: Layout) => void}) {
	const names = layoutNames();
	return <div data-memo-modes role="group" aria-label={tr('布局','Layout')}>
		{layouts.map(mode => <Button key={mode} data-memo-mode={mode} aria-pressed={layout === mode}
			onClick={() => change(mode)}>
			<Icon icon={modeIcons[mode]}/>{names[mode]}
		</Button>)}
	</div>;
}

const pageIcons: Record<string, string> = {
	all: 'notebook-pen', today: 'calendar-check', pin: 'pin', review: 'book-open',
	past: 'history', archive: 'archive', trash: 'trash-2',
};

export function MemoPages({page, allSelected, todaySelected, count, select}: {
	page: string; allSelected: boolean; todaySelected: boolean; count: string; select: (page: string) => void;
}) {
	const entries = [
		['all', tr('全部', 'All')], ['today', tr('今天', 'Today') + ' ' + count],
		['pin', tr('置顶', 'Pinned')], ['review', tr('复习', 'Review')],
		['past', tr('历史上的今天', 'On this day')], ['archive', tr('归档', 'Archive')],
		['trash', tr('回收站', 'Trash')],
	];
	return <div data-memo-tools data-memo-shortcuts role="group" aria-label={tr('常用入口', 'Common views')}>
		{entries.map(([value, label]) => <Button key={value} data-memo-page={value}
			aria-pressed={value === 'today' ? todaySelected : value === 'all' ? allSelected : page === value}
			onClick={() => select(value)}>
			<Icon icon={pageIcons[value]}/><span>{label}</span>
		</Button>)}
	</div>;
}

export function useMemoNavigation(sidebar: boolean, focus: boolean) {
	const root = useRef<HTMLElement>(null);
	const trigger = useRef<HTMLButtonElement>(null);
	const close = useRef<HTMLButtonElement>(null);
	const search = useRef<HTMLInputElement>(null);
	const restoreFocus = useRef(false);
	const [narrow, setNarrow] = useState(sidebar);
	const [collapsed, setCollapsed] = useState(false);
	const [drawer, setDrawer] = useState(false);
	const [searchRequested, requestSearch] = useState(false);
	const overlay = narrow || focus;
	const open = overlay ? drawer : !collapsed;

	useLayoutEffect(() => {
		const element = root.current;
		if (!element || sidebar || typeof ResizeObserver === 'undefined') return;
		const observe = () => setNarrow(element.clientWidth < 760);
		observe();
		const observer = new ResizeObserver(observe);
		observer.observe(element);
		return () => observer.disconnect();
	}, [sidebar]);
	useLayoutEffect(() => {
		if (!overlay) setDrawer(false);
		else if (drawer) close.current?.focus({preventScroll:true});
		if (!drawer && restoreFocus.current) {
			restoreFocus.current = false;
			trigger.current?.focus({preventScroll:true});
		}
	}, [overlay, drawer]);
	useEffect(() => {
		if (open && searchRequested) {
			search.current?.focus();
			requestSearch(false);
		}
	}, [open, searchRequested]);

	function dismiss() {
		restoreFocus.current = true;
		setDrawer(false);
	}
	function leaveForEditor() {
		setDrawer(false);
	}
	function find() {
		if (overlay) setDrawer(true);
		else setCollapsed(false);
		requestSearch(true);
	}
	function toggle() {
		if (overlay) setDrawer(!drawer);
		else setCollapsed(!collapsed);
	}
	return {root, trigger, close, search, open, overlay, dismiss, leaveForEditor, find, toggle};
}
