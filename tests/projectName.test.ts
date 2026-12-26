import { projectIndex, projectName, label, type Project } from '../src/projects/model';

const projects: Project[] = [
	{ id: 'gantt', path: '200 project/Gantt calendar.md', status: 'active' },
	{ id: 'plain', path: 'notes/plain', status: 'active' },
];

describe('TSK-225 projectName shows last path segment without .md', () => {
	const index = projectIndex(projects);
	it('strips folder and .md', () => {
		expect(projectName(index, 'gantt')).toBe('Gantt calendar');
	});
	it('keeps name when no extension', () => {
		expect(projectName(index, 'plain')).toBe('plain');
	});
	it('keeps special labels', () => {
		expect(projectName(index, 'none')).toBe(label('none'));
		expect(projectName(index, ':conflict')).toBe(label('conflict'));
		expect(projectName(index, 'nope')).toBe(label('badLink'));
	});
});
