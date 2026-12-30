/**
 * Shared controls live in controller and TaskQueryToolbar. Calendar and list adapters use viewQuery.
 *
 * Pass useTaskQuery the unmodified tasks, hierarchy and project index, viewFilters.task
 * as filter, and all unsorted tasks + previews as filtered. Hydrate preferences
 * with normalizeTaskQuery. Save onChange(preferences, sort) together, writing sort to
 * viewFilters.task.sort only when changed. The table mounts its controls in ToolbarSlot.
 *
 * Mount TaskQueryToolbar with visibleFields, TaskSortHeader in each sortable column and
 * append taskColumnActions to the column menu. Window query.items by item.key. Render
 * TaskGroupHeading for kind === 'group', else pass item.row to the regular renderer.
 * Tag groups may repeat a row. Only row.key identifies the task, never its slot or index.
 * The mountable example in tests/taskTableQueryUI.test.ts also covers search and folding.
 */
export * from './preferences';
export * from './projection';
export { taskProgress } from './fields';
export * from './controller';
export * from './headers';
export { TaskQueryToolbar } from './TaskQueryToolbar';
