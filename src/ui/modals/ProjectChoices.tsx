import { useMemo } from 'react';
import { label, projectName, writable, type ProjectIndex } from '../../projects/model';
import type { Assignment } from '../../projects/routing';
import { Button } from '../components/Controls';
import { Icon } from '../components/Icon';

interface Choices {
	index: ProjectIndex;
	value: string;
	inherited: boolean;
	disabled: boolean;
	pick: (assignment: Assignment) => void;
	search: () => void;
}

export function ProjectChoices({ index, value, inherited, disabled, pick, search }: Choices) {
	const items = useMemo(() => Array.from(index.byId.values())
		.filter(project => writable(project) || project.id === value)
		.map(project => ({ project, name: project.path.slice(project.path.lastIndexOf('/') + 1, -3) }))
		.sort((a, b) => a.name.localeCompare(b.name)), [index, value]);
	const searchLabel = label('search') + ' · ' + label('newProject');
	return <div data-project-choices role="group" aria-label={label('assign')}>
		<Button data-project-target title={searchLabel} aria-label={searchLabel} onClick={search} disabled={disabled}>
			<Icon icon="folder-search"/>
		</Button>
		<div data-project-options>
			{value !== 'none' && !index.byId.has(value) && <small role="alert">{projectName(index, value)}</small>}
			<Button data-project-id="none" disabled={disabled} aria-pressed={value === 'none' && !inherited}
				onClick={() => pick('none')}>{label('none')}</Button>
			{items.map(({ project, name }) => <Button key={project.id} data-project-id={project.id}
				data-project-target disabled={disabled || !writable(project)} title={project.path}
				aria-label={name + ' · ' + project.path} aria-pressed={project.id === value}
				onClick={() => pick(project)}>{name}</Button>)}
			<Button disabled={disabled} aria-pressed={inherited}
				onClick={() => pick(undefined)}>{label('inherit')}</Button>
		</div>
	</div>;
}
