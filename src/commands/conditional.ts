import type GanttCalendarPlugin from '../../main';
import { ProjectRegistry } from '../projects/registry';
import { registerProjectCommands } from '../projects/commands';
import { registerCalendarBlock } from '../projects/CalendarBlock';

export function registerConditionalCommands(plugin:GanttCalendarPlugin):void {
	plugin.projects=new ProjectRegistry(plugin);
	registerProjectCommands(plugin);
	registerCalendarBlock(plugin);
}
