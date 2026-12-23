import { label as projectLabel } from '../../projects/model';
import { BaseBuilder } from './BaseBuilder';

export class ProjectSettingsBuilder extends BaseBuilder {
	render(): void {
		this.createSettingGroup(projectLabel('project'), group => {
			for (const [key, text] of [['projectFolder','folder'],['projectTemplate','template'],['projectHeading','heading']] as const) {
				group.addSetting(setting=>setting.setName(projectLabel(text)).addText(input=>input
					.setValue(this.plugin.settings[key]??'')
					.setPlaceholder(key==='projectHeading'?projectLabel('tasks'):'')
					.onChange(value=>{
						this.plugin.settings[key]=value.trim();
						void this.plugin.saveSettings();
					})));
			}

		});
	}
}
