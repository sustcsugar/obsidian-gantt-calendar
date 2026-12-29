import { home as homeClass } from '../views/home/shared';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { MemoActivity } from '../../memo/Activity';
import { quickMemo } from '../../memo/Composer';
import { settings, storeFor } from '../../memo/service';
import { keyOf, tr } from '../../memo/model';
import { availableViews } from '../../settings/views';
import { openFileInExistingLeaf } from '../../utils/fileOpener';
import { usePlugin } from '../pluginContext';
import { Button } from './Controls';
import { Icon } from './Icon';

type Props = { day: string; home?: boolean; dashboard?: import('../views/home/layout').Card };
export function MemoStrip(props: Props) {
	const config = usePlugin().settings;
	if (!availableViews(config).includes('memo') || !props.dashboard && !(props.home ? config.memo?.showHomeMemos : config.memo?.showDayMemos)) return null;
	return <Contents {...props} key={props.day}/>;
}

function Contents({day,home,dashboard}: Props) {
	const plugin = usePlugin();
	const store = storeFor(plugin);
	const {items,local} = useSyncExternalStore(store.subscribe,store.snapshot);
	const rows = useMemo(()=>items.filter(row=>!row.deleted&&!local.marks[keyOf(row)]?.archive),[items,local.marks]);
	const [selected,select] = useState(dashboard&&!dashboard.latest?'':day);
	const config = settings(plugin);
	const start=new Date(day+'T00:00:00');
	start.setDate(start.getDate()-(dashboard?.period==='month'?29:6));
	const active=dashboard&&dashboard.period!=='all'?rows.filter(row=>new Date(row.day+'T00:00:00')>=start):rows;
	const matches = (dashboard?.latest&&selected===day?active:active.filter(row=>row.day===selected)).slice(0,dashboard?.limit??rows.length);
	return <section data-memo-strip className={home?homeClass('card'):undefined}>
		<header>{!dashboard?.hideTitle&&!dashboard?.title&&<><Icon icon="notebook-pen"/>{tr('随想','Memos')} · </>} {selected||day} · {selected?matches.length:active.filter(row=>row.day===day).length}
			<Button aria-label={tr('速记随想','Quick memo')} onClick={()=>quickMemo(plugin,selected||day)}><Icon icon="plus"/></Button>
		</header>
		{home && <MemoActivity items={active} day={day} goal={config.goal} onSelect={select}/>}
		<div>{matches.map(row=><Button key={keyOf(row)} onClick={()=>void openFileInExistingLeaf(plugin.app,row.path,row.line+1)}>
			{row.time} · {config.mask?'••••':row.body}
		</Button>)}</div>
	</section>;
}
