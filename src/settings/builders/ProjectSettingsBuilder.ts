import { i18n } from '../../i18n/i18n';
import { projectPath } from '../../projects/lifecycle';
import { label } from '../../projects/model';
import { FileSuggest, FolderSuggest } from '../components';
import { BaseBuilder } from './BaseBuilder';

export class ProjectSettingsBuilder extends BaseBuilder {
	render(): void {
		const settings = this.plugin.settings;
		const t = (key: string) => i18n.t(`settings.compact.${key}`);
		this.createSettingGroup(t('defaults'), group => {
			group.listEl.dataset.gcGrid = 'project';
			for (const [key, name, hint] of [
				['projectFolder', label('folder'), t('root')],
				['projectHeading', label('heading'), label('tasks')],
				['projectTemplate', t('template'), t('builtin')],
			] as const) {
				group.addSetting(setting => {
					setting.settingEl.dataset.gcField = key;
					setting.setName(name).addText(input => {
						if (key === 'projectFolder') new FolderSuggest(this.plugin.app, input.inputEl);
						if (key === 'projectTemplate') new FileSuggest(this.plugin.app, input.inputEl);
						input.setValue(settings[key] ?? (key === 'projectFolder' ? 'Projects' : ''))
							.setPlaceholder(hint).onChange(value => {
								settings[key] = value.trim();
								update();
								void this.plugin.saveSettings();
							});
					});
				});
			}
			const preview = group.listEl.createDiv();
			preview.dataset.gcProjectPreview = '';
			preview.setAttribute('aria-label', t('preview'));
			const path = preview.createSpan();
			const heading = preview.createSpan();
			function update() {
				try {
					path.setText(projectPath(settings.projectFolder ?? 'Projects', t('example')));
					heading.setText('## ' + (settings.projectHeading?.trim() || label('tasks')));
				} catch {
					path.setText(label('badPath'));
					heading.setText('');
				}
			}
			update();
		});
	}
}
