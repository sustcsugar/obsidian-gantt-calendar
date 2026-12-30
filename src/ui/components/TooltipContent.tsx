import { Icon } from './Icon';
import { useLayoutEffect, useMemo } from 'react';
import type { GCTask, IPluginContext } from '../../types';
import { TooltipClasses } from '../../utils/bem';
import { TagPillSpan } from './TagPillSpan';
import {
	buildTooltipSections,
	type TooltipHierarchyContext,
	type TooltipSection,
} from '../../components/tooltip/tooltipSections';
import { projectSummary } from '../../projects/model';
import { useProjectIndex } from '../../projects/Scope';
import { useCalendarStore } from '../store/calendarStore';

interface Props {
	task: GCTask;
	plugin: IPluginContext | null;
	warning?: string;
	position: () => void;
}

export function TooltipContent({ task, plugin, warning, position }: Props) {
	const hierarchyEnabled = plugin ? plugin.settings?.enableTaskHierarchy !== false : false;
	const hierarchy = useCalendarStore((s) => s.hierarchy);
	const hierarchyContext = useMemo<TooltipHierarchyContext | undefined>(
		() => (hierarchyEnabled && hierarchy ? { index: hierarchy } : undefined),
		[hierarchy, hierarchyEnabled]
	);
	const projects = useProjectIndex(plugin?.projects);
	const projectContext = useMemo(() => projectSummary(task, plugin?.projects ? projects : undefined), [task, projects, plugin]);
	const sections = useMemo(
		() => buildTooltipSections(task, hierarchyContext, projectContext),
		[task, hierarchyContext, projectContext]
	);

	useLayoutEffect(position, [position, sections]);

	return (
		<>
			<div className={TooltipClasses.elements.description}>
				<strong>{task.description || ''}</strong>
				{warning && <div><Icon icon="alert-triangle"/> {warning}</div>}
			</div>
			<div className={TooltipClasses.elements.properties}>
				{sections.map((section: TooltipSection, idx: number) => (
					<div key={section.key}>
						{idx > 0 ? <div className={TooltipClasses.elements.propertyDivider} /> : null}
						<div className={TooltipClasses.elements.propertySection}>
							{section.key === 'tags' ? (
								<div className={TooltipClasses.elements.tags}>
									{(task.tags || []).map((t) => (
										<TagPillSpan key={t} label={t} showHash />
									))}
								</div>
							) : section.key === 'file' ? (
								<div className={TooltipClasses.elements.propertyRow}>
									<div className={TooltipClasses.elements.propertyLabel}>{section.rows[0].label}</div>
									<div className={`${TooltipClasses.elements.propertyValue} ${TooltipClasses.elements.fileLocation}`}>
										{section.rows[0].value}
									</div>
								</div>
							) : (
								section.rows.map((row, i) => (
									<div key={i} className={TooltipClasses.elements.propertyRow}>
										<div className={TooltipClasses.elements.propertyLabel}>{row.label}</div>
										<div
											className={[
												TooltipClasses.elements.propertyValue,
												row.valueClass,
												row.isOverdue ? TooltipClasses.modifiers.propertyValueOverdue : '',
											].filter(Boolean).join(' ')}
										>
											{row.icon && <Icon icon={row.icon}/>} {row.value}
										</div>
									</div>
								))
							)}
						</div>
					</div>
				))}
			</div>
		</>
	);
}
