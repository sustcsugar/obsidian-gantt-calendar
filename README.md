# Obsidian Gantt Calendar

**English** · [简体中文](README_zh.md)　|　[Install](#install) · [Home](#home) · [Code blocks](#code-block-reference) · [Projects](#creating-projects-and-saving-tasks) · [Screenshots](#screenshots) · [Sample vault](#sample-vault) · [Task syntax](#task-syntax) · [Feishu sync](#feishu-sync)

[![Obsidian 1.13+](https://img.shields.io/badge/Obsidian-1.13%2B-7C3AED?logo=obsidian&logoColor=white&style=flat-square)](https://obsidian.md)
[![Latest version](https://img.shields.io/badge/dynamic/json?label=version&query=%24.version&url=https%3A%2F%2Fraw.githubusercontent.com%2Fsustcsugar%2Fobsidian-gantt-calendar%2Fmaster%2Fmanifest.json&color=blue&style=flat-square)](https://github.com/sustcsugar/obsidian-gantt-calendar/releases)
[![Verify](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/verify.yml/badge.svg?branch=master)](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/verify.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-2EA44F?style=flat-square)](LICENSE)

**Plan in Markdown. See the whole project. Move the work.**

Keep tasks in their original notes. Bring scattered work into calendar, Gantt and mobile views — then drag, edit or complete a task and write the change straight back to its Markdown line.

![Full desktop Gantt view with nested tasks, progress summaries and date bars.](docs/images/desktop/gantt.png)

**Seven desktop views** · **Nine embedded views** · Task List, Daily Timeline and Memo sidebars · Mobile agenda & task library · Tasks + Dataview · Cross-note hierarchy · Recurrence · Optional Feishu sync

## What it does

| Capability | What you get |
| --- | --- |
| **Seven views** | Memo captures local notes. Home summarizes task outcomes and annual plans. Day, Week, Month, Tasks and Gantt share one task index and write edits back to the original Markdown. |
| **Direct manipulation** | Drag, resize, complete or edit tasks in place. Quick create/edit adds batch paste, recurrence preview, stale-edit protection and snapshot undo. |
| **Two task syntaxes** | Use Tasks emoji, Dataview inline fields or both, with priorities, tags, custom statuses and recurring tasks. |
| **Cross-note hierarchy** | Parent and child tasks can live in different notes; Gantt shows parent rollups and progress without changing the stored dates. |
| **Desktop + mobile** | Floating Task List and Daily Timeline sidebars on desktop; agenda, a searchable task library with status, priority and tag filters, and the full editor on phones. Open the standalone Gantt view from the desktop toolbar. |
| **Project notes** | Manage projects in Markdown, track progress and risk in Home, link tasks from daily notes or embed a dashboard with a [code block](#code-block-reference). |
| **Menus and undo** | Desktop and mobile share status, priority and date icons. Navigate desktop menus with the arrow keys, Home and End. Esc dismisses the top layer. Task messages, undo and sync progress appear separately. Undo is available for the latest reversible action for 8 seconds. |
| **Status colors** | In **Settings → Gantt Calendar → Tasks → Task Status** on desktop, choose a preset or click the round swatch to pick a custom color. Set the background and text separately for light and dark themes. |
| **Tailored workspace** | Daily Notes, timezone and time format, lunar calendar and festivals, annual heatmap in Home, Gantt date fields, task-card display and status settings. |

## Workspace and Memo

Select tiles in **General** and **Home** to toggle views and modules. A check marks each enabled item. **Projects** suggests folders and template notes and previews the default note path and task heading. Keep at least one enabled. Disabling the default selects the first available view. **Home** settings control the timer, project board, annual portrait and heatmap style. Filter projects on the right of the desktop Home and Tasks toolbars. Tree depth is also on the right. Select a project name directly in the task editor.

**Day** shows completion, scheduled time and conflicts. Select an hour or the next task to jump to it. Choose 30 or 60 minutes to prefill a new task in a free slot between 08:00 and 20:00.

Open **Memo** in the main view or sidebar, or run **Quick memo**. Check the date and destination before saving. The default is `## memos` in daily notes. Memo settings also support weekly, monthly, yearly, individual and single notes, Canvas, a floating button and optional Home and Day entries. Filter by tag, date or keyword, explore the activity heatmap and review spaced repetitions. Drafts, pins, archives and review progress are local to this device. Preview compatible Thino settings before import. Unmapped fields stay with the original plugin. Avoid concurrent edits to the same entry in both plugins.

Use filters such as `from:2026-01-01 type:task` or `prop:topic=books`. Try `type:reply`, `type:untagged` or `type:reference`. Save and pin a named filter to recall its source, dates, category and time order. Set a separate heading for memo tasks if needed. Select entries to copy, share as an image or send to a new or existing Markdown note. Preview the destination and choose text, quote, list or callout. Sending leaves the original intact. Exact tag replacement works on plain Markdown memos. A conflict stops later files and preserves changes already written.

Use the command palette to focus the editor, reference the current note, toggle task mode, save, search, open today, review, draw a random entry, or open the archive or trash. Choose list, gallery, chat, timeline, calendar or table. Markdown and visual inline editing support tag and note suggestions and local attachments.

In **Memo → Preview import**, choose the fields and resolve conflicting destinations. Compare the read-only scan with your notes before applying. A blank read heading includes timestamped lists from other sections. Restore preserves fields changed after import. Service credentials and cloud settings are skipped. **Review backup** exports local schedules with paths and memo text. Keep this JSON private. Restore accepts this plugin’s format, skipping ambiguous matches and existing progress. Thino private review data is unverified.

For plain Markdown memos, **Create and copy block reference** adds a block ID after confirmation and offers undo. **Move to note** verifies the destination before recycling originals. Tasks and referenced blocks are protected. If a conflict interrupts a batch, check the destination before retrying. The import preview lists legacy shortcut equivalents and explicit conflicts, leaving reassignment to Obsidian Hotkeys. Legacy date filters accept today, yesterday and N days ago.

Capture selected text or prefill a memo with `obsidian://gantt-memo?text=Hello`. On desktops with CLI support run `obsidian gantt-calendar:memo text="Hello" id=demo-1`. Local HTTP capture starts off. Enable it in Memo settings and POST `{"text":"Hello","id":"demo-2"}` to the displayed loopback address with `Content-Type: application/json` and `Authorization: Bearer <temporary token>`. The request limit is 32 KiB. The plugin remembers the last 256 request IDs per session for retries.

## Home

Choose **Home** on the desktop toolbar or **More → Home** in the mobile calendar or task library. You can also run **Open home** or select Home as the default view in General settings.

- **Task review** shows weekly or monthly completions, tasks created, on-time rate and focus minutes. The monthly chart fits every day in one row, with fewer date labels on narrow screens. An ongoing week or month is compared with the same span of the previous period. The on-time rate counts only comparable deadlines. For a timed deadline, a same-day completion needs a recorded time to qualify.
- **Completion history** shows the selected period, all completions or undated items. Select a daily bar, month, best day or top tag to see the details. Search by title, tag or path and open the original note from a result.
- **Year in review** shows completions, active days, longest streak, monthly totals, a daily heatmap and top tags. Task statistics reflect the current task index. Editing, reopening or deleting a task changes the results. Checked tasks with no completion date appear only in All and Undated history. Cancelled items and recurrence previews are excluded from completion counts.
- **Annual heatmap** defaults to completion dates. **Planned** uses one date per task, preferring due, then scheduled, then start. It includes open and completed tasks and recurrence previews up to the configured limit. Cancelled tasks are excluded. Both modes show tag activity using their respective dates. Select a month to expand its calendar, then a day to see completions or open Day view. Select the year to return to this year. Existing Year shortcuts and default view settings open **Home · Annual plans**. Embedded reviews show completions within their own scope.
- **Pomodoro** defaults to 25-minute focus sessions followed by a 5-minute break, with a 15-minute break after every fourth session of the day. Start each interval manually, pause, resume, stop or reset. Type a topic or search unfinished tasks to use a title. The timer continues across views and restores from timestamps on reopening. Only full focus sessions count toward the day they finish. Topics, timer state and sessions stay in local storage for this vault on this device. Local storage survives normal restarts but can be cleared. Alerts can be delayed while the system is suspended. Set each interval independently to 1–180 minutes while idle.
- **Home settings → Save focus history to Markdown** is on by default. An explicit off setting is preserved. Starting the first interval or having existing local history creates `Gantt Focus.md` at the vault root. Each focus or break interval has a JSON block with a stable ID, mode, topic and optional project ID. The `summary` contains status, local day, planned minutes, elapsed milliseconds excluding pauses, and start, update and end times. The `events` timeline includes pauses, resumes, manual stops, resets and timer expiry. Times use UTC ISO 8601. Duration is measured at the last event. Running and paused rounds have no end time. The plugin automatically upgrades valid v1 journals to v2 during sync. Older summaries keep unknown start times empty. Update the plugin on all devices before sharing a v2 journal. Set **History note path** on each device to the same vault-relative path, such as `Logs/Focus.md`, and click **Save**. Leave the field blank to restore the default. A new path merges local records into an empty note or a compatible journal and leaves the old file intact. Your vault sync service must sync this file. Keep it private and plugin-managed. Matching records are deduplicated. Deleting lines does not remove local history. Concurrent offline changes can cause sync conflicts. Turning this off keeps both copies. Synced history does not start a countdown on another device. Timer controls and interval settings stay local.
- **Pomodoro → Statistics** shows weekly or monthly minutes, rounds and active days. Select a day for topics, end times, projects and durations. Use **All sessions** above the chart to open the scrollable history to its right. Expand a round to inspect its timeline. Breaks and interrupted rounds are visible here but excluded from totals. Older completed rounds only have summaries. The annual portrait also breaks down completed tasks by tag and month.

## Project notes and embedded views

Run **Use current note as a project** in a Markdown note and confirm to add a unique `gc-project-id` property. You can also set a text property such as `gc-project-id: gc-170` yourself. Keep the ID when renaming the note to retain the same project command. Give copies a fresh ID.

### Code block reference

While editing a Markdown note, run **Insert calendar block**. The command inserts `view: calendar` in an ordinary note and `view: project` in a project note. You can also paste any example below and view it in Reading view or Live Preview. Use `gantt-calendar` for every block and write YAML inside the fence without `---` delimiters.

**Project dashboard** · Paste this into a project note to include tasks from that project, even those explicitly linked from daily notes.

```gantt-calendar
view: project
```

**Cross-note list** · Replace `gc-170` with the target note’s `gc-project-id` to see its open tasks by due date from any note.

```gantt-calendar
view: list
project: gc-170
status: open
sort: due
```

**Completion log** · In an ordinary note, list completed tasks across the vault from earliest to latest completion. In a project note, the same block automatically limits the list to that project.

```gantt-calendar
view: list
status: done
sort: completion
```

| `view` | Content and actions |
| --- | --- |
| `project` (default) | Progress and overdue count above a task list. Switch between list, calendar, Gantt and review. Requires a uniquely identified project. |
| `overview` | Completed and total counts, a progress bar and overdue count. Excludes cancelled tasks and counts only leaves when hierarchy is enabled. |
| `list` | Inspect, check off or edit individual tasks. Combine with `status` and `sort`. |
| `calendar` | Monthly grid with daily counts. Select a day to list its tasks and prefill the due date for a new task. |
| `gantt` | Gantt chart of the current scope with independent view state. |
| `review` | Weekly and monthly reviews, completion history, annual completion heatmap and tag statistics. |
| `home` | Review plus the Pomodoro timer and focus history. Open the full Home view for the project board, project statistics and annual planning mode. |
| `pomodoro` | Timer and focus history only. All blocks in this vault on this device share one timer. Project blocks filter history by project. |
| `memo` | Read-only feed of active memos. Click an entry to open its source. |

**Memo filters**

```gantt-calendar
view: memo
date: today
tag: "#work"
limit: 10
```

Use `today` or `YYYY-MM-DD` for `date`, or use `from` and/or `to` instead. Optional fields include `query`, `tag`, `source` (daily, week, month, year, single, notes, canvas) and `limit` (1–200, default 20). Memo blocks ignore the host note’s project and reject task-specific fields.

**Scope and ordering for the eight task views**

- Only `view`, `project`, `status` and `sort` are accepted. An empty block or omitted `view` defaults to `project`. Day, Week and Year have no separate block types.
- Set `project` to a unique project ID. If omitted, the block inherits the containing note’s project. In an ordinary note, `view: project` needs an explicit ID and the other seven views default to all indexed tasks in the vault. A missing or duplicated target ID displays a warning. Quote numeric IDs.
- `status` filters tasks. `all` (default) keeps everything, `open` excludes completed and cancelled tasks, `done` keeps completed tasks excluding cancellations, and `cancelled` keeps only cancellations. Filtering happens before aggregation. Omit this field for a full progress report or review.
- `sort` orders tasks by `due` date, `scheduled` date, `start` date, `completion` date or `description` in ascending order. Omit it to preserve input order. Missing dates sort last. Checked tasks without a completion date still appear in a `done` list and sort last by `completion`, regardless of their due dates. Charts retain their own timelines.
- Blocks exclude recurrence previews. Removing a block keeps the tasks intact. Editing a task in a block updates the source note.

### Project membership and status

- Tasks inherit their project note. Add `%%[gc-project:: gc-170]%%` to a task elsewhere to link it, or `%%[gc-project:: none]%%` to opt out. Use `none` only on a task line. The block’s `project` field requires an ID. The global task filter still applies.
- `gc-project-status` defaults to `active`. Older notes can still use `gc-status`. The new key takes precedence and saving project settings replaces the old key. Adding to a `paused` project requires confirmation. Completed and archived projects remain viewable. Duplicate IDs disable direct commands. If the project changes and saving stops, reselect the destination at the top of the form.

### Creating projects and saving tasks

Choose **New project** on Home, in the task list or in the command palette. The default creates a Markdown note with a project panel in `Projects`. Project settings let you change the folder, vault-relative template path and task heading (enter only the text of the level-two heading). Custom templates support `{{title}}` and `{{date}}`. Include a `view: project` block for a dashboard. Leave the project ID out of the template. For an existing file, change the name or confirm conversion of the ordinary note.

The highlighted project button shows the task’s project. When creating a task, use the button below to choose where to save it.

| Action | Where the Markdown goes |
| --- | --- |
| Global creation or sidebar plus with no project | Today’s daily note, using your daily heading setting |
| Choose A with automatic placement | The task section of A |
| Choose A and pin the daily note or another note | The pinned file, with A’s ID on the task line. Ordinary notes append at the end |
| Pin project note B without selecting a project | Inherits B. Choose no project to opt out |
| Reassign or unassign an existing task | Update the original line in place. Inheriting from the note removes the override |
| Move to project note… | Linked tasks move directly to their project. For unassigned tasks, select and confirm the destination to link and move together |

If a search finds no project, choose **New project**. Your draft and pinned location survive creation. Cancelling the task leaves the project intact. Save pending edits before moving. Moves check both files and stop for indented children, attached text or risky relative links. Undo is available while both files are unchanged. If prompted, inspect both notes before retrying.

Use **Manage projects** to edit a goal (`gc-goal`), pause, complete, archive or restore. Removing a project declaration removes only its ID. Explicit links then appear as missing. For duplicate IDs, select the copy and confirm a new ID. Existing explicit references retain the original ID. Filter or group the task list by project. Home review, history and annual charts use current ownership. Focus sessions retain the project at start. Older sessions without a project stay unassigned.

### Project plans and statistics

Choose dates when creating or editing a project, or add these optional dates to the project note’s YAML frontmatter.

```yaml
---
gc-project-id: gc-170
gc-project-status: active
gc-project-start: 2026-12-01
gc-project-due: 2026-12-31
---
```

- **Home → Projects** counts all project tasks across periods. Cards show project names and progress with actions to create tasks, edit properties and open notes. Saving a task due beyond the project deadline triggers a warning. Task dates remain independent. Progress excludes canceled and virtual tasks and counts only leaves when hierarchy is enabled. Confirm closure once all counted tasks in a nonempty project are done.
- **Project statistics** follow the selected review week or month. Completions use completion dates and minutes use session end dates. Deltas compare the equivalent previous period. Dated completions include parents and can differ from progress.
- **Bind by tag** in the project editor previews real, unassigned tasks without explicit exclusions. Confirm to keep tags and locations while adding ownership. A conflict stops the batch and retains saved rows.
- **Write protection** rechecks the daily note date, project and file. A daily note template that declares another project requires confirmation. Canceling leaves the new note intact. During a move local storage holds paths, fingerprints and insertion bounds. Interrupted moves pause Feishu sync. Check both notes in project management. Only a verified extra insertion with the original intact can be rolled back after confirmation. If either side changed, review both files manually before resuming.

### Commands and hotkeys

| Creation command | Default destination | Suggested shortcut |
| --- | --- | --- |
| Create task | Today’s daily note | Ctrl / ⌘ + Shift + J |
| Create task in current note | Pinned to the current Markdown note | Assign as needed |
| Create task in current project | Active project note | Ctrl / ⌘ + Shift + K |
| Create task in a project… | Search and choose a project | Ctrl / ⌘ + Shift + L |
| Create task in project · Project name | Specific project, even from another note | Assign individually |

Search for **Gantt Calendar** in **Settings → Hotkeys** to assign shortcuts. Existing bindings are preserved. Global creation and the sidebar plus button default to today’s daily note. Project panels preselect their project. Tasks append under `## Tasks` or `## 任务`. A missing heading is created and ambiguous headings stop the write. Switch projects or return to the daily note at the top of the creation form.

The palette also offers new, open and manage project commands, plus edit, archive, restore and remove project identity for the current note. On an indexed task line, edit, assign, unassign, move, open its project or start a focus session for it. Other commands open review or completion history and start, pause, resume or stop the timer. Availability depends on context.

## Screenshots

Desktop captures use Obsidian 1.15.1 en-US with an isolated English sample vault at `1680 × 1050` (`week.png` is `1680 × 1600`, all at 1.5×). Phone captures use Obsidian desktop mobile emulation at `390 × 844`, not physical devices; physical touch validation remains pending. Click a thumbnail to open it full size.

### Desktop

| Day | Week | Month |
| :---: | :---: | :---: |
| [![Day view with an hourly timeline beside the daily note.](docs/images/desktop/day.png)](docs/images/desktop/day.png) | [![Week view with all-day tasks and a seven-column hourly grid.](docs/images/desktop/week.png)](docs/images/desktop/week.png) | [![Month view with multi-day bars and an overflow marker.](docs/images/desktop/month.png)](docs/images/desktop/month.png) |
| **Annual heatmap in Home** | **Tasks** | **Date range** |
| [![Home with annual completion dates and monthly totals.](docs/images/desktop/year.png)](docs/images/desktop/year.png) | [![Task view listing status, priority, dates and tags.](docs/images/desktop/tasks.png)](docs/images/desktop/tasks.png) | [![Task date range menu with All, Day, Week and Month.](docs/images/desktop/task-date-filter.png)](docs/images/desktop/task-date-filter.png) |
| **Sidebars** | **Create task** | **Month overflow** |
| [![Right sidebar with Task List and Daily Timeline beside Gantt.](docs/images/desktop/sidebars.png)](docs/images/desktop/sidebars.png) | [![Create New Task modal with title, date, priority and tag fields.](docs/images/desktop/task-form.png)](docs/images/desktop/task-form.png) | [![Day overflow popover listing tasks that did not fit in the month cell.](docs/images/desktop/month-overflow.png)](docs/images/desktop/month-overflow.png) |

### Mobile

Dates below task titles use `YYYY-MM-DD`. The icon identifies the date or time. A calendar with a check means due, a calendar with a clock means scheduled, and a play circle means start. By default, the task library and overdue list show the due date first, falling back to the scheduled date and then the start date.

Tap **Today**, **Overdue**, or **Done** in the agenda or sidebar to collapse or expand each group independently. Completed tasks appear under **Done** on their completion day. The calendar dots and daily counts follow the same rule. Older checked tasks without a completion date still appear on their planned days.

The task editor opens at the bottom of the screen and leaves the workspace visible without dimming it. Tap the description and the whole sheet slides up as the keyboard appears. When you search for a parent task or tag, the search panel also moves above the keyboard. The panel returns to the bottom when you hide the keyboard. Tap **More** or **Less** beside the title to show or hide additional fields. In both compact and expanded modes, **Cancel** and **Save** stay in the top right as you scroll. The date, tag and recurrence panels also group **Cancel** and **OK** in the top right.

Tap a priority, status or recurrence control to open its menu above or below the spot you tapped. Scroll inside the menu if space is limited.

Expand the editor and tap the status beside the source note. Each status has an icon and a name. A check marks the current choice. Tap **Save** to write the change. After a reversible action, tap **Undo** in the compact notice within eight seconds. A newer action replaces the previous undo offer.

The agenda, sidebar, recurrence end date and sync date filter use the plugin calendar. On phones, tap a day to select it immediately in these pickers. Task scheduling still lets you set a range and time before confirming.

The sidebar groups the arrows and month on the left and the expand and more buttons on the right. Use the arrows to step one day at a time or tap the month to pick a date.

In the task library, **Done** filters by checkbox status. To see when tasks were completed, put **Completion Date** first in **Sort**. A circled check marks the completion date under each title. Tasks without a recorded date show **No completion date** and sort last in either direction. Tree view keeps children with their parents. Use flat view for a single chronological list.

Open **Sort** to add up to three rules. The top rule takes priority. Drag a handle to reorder, or focus it and press Space or Enter to pick up a rule. Move it with ↑ or ↓, then press Space or Enter to save the order. Esc cancels the move.

| Agenda | Month | Task library | Filter | Search |
| :---: | :---: | :---: | :---: | :---: |
| [![Mobile agenda with a collapsed week strip and overdue tasks.](docs/images/mobile/thumbs/agenda.png)](docs/images/mobile/agenda.png) | [![Mobile month grid with date dots and the selected day's tasks.](docs/images/mobile/thumbs/month.png)](docs/images/mobile/month.png) | [![Mobile task library with task rows and filter entry.](docs/images/mobile/thumbs/library.png)](docs/images/mobile/library.png) | [![Mobile filter popover with status, priority and tag filters.](docs/images/mobile/thumbs/filter.png)](docs/images/mobile/filter.png) | [![Mobile search results with matching text highlighted.](docs/images/mobile/thumbs/search.png)](docs/images/mobile/search.png) |
| **Sidebar** | **Task sheet** | **Full editor** | **Date picker** | |
| [![Mobile companion sidebar with its own date and overdue list.](docs/images/mobile/thumbs/sidebar.png)](docs/images/mobile/sidebar.png) | [![Compact mobile task sheet with title, date, tags and priority.](docs/images/mobile/thumbs/task-sheet.png)](docs/images/mobile/task-sheet.png) | [![Expanded mobile editor with dates, priority, tags, recurrence and parent task.](docs/images/mobile/thumbs/task-editor.png)](docs/images/mobile/task-editor.png) | [![Mobile date and time picker with quick picks and wheel controls.](docs/images/mobile/thumbs/date-picker.png)](docs/images/mobile/date-picker.png) | |

## Sample vault

[Flow Lab](example-vault/00%20Start%20Here.md) is a fully English GPGPU course built as a working vault: **46 notes, 88 marked tasks, four vector illustrations and ten Mermaid diagrams**. Start with [00 Start Here](example-vault/00%20Start%20Here.md) and the [Plugin Tour](example-vault/Plugin%20Tour.md). Schedules and answers are synthetic; research references point to their sources.

![Sample vault home beside the daily timeline.](docs/images/desktop/note.png)

## Install

Requires **Obsidian 1.13.0 or later**. Go to **Settings → Community plugins → Browse**, search for **Gantt Calendar**, then install and enable it. Tasks and Dataview are optional.

<details>
<summary>Manual install, BRAT and updates</summary>

- Download `main.js`, `manifest.json` and `styles.css` from one [release](https://github.com/sustcsugar/obsidian-gantt-calendar/releases) into `.obsidian/plugins/gantt-calendar/`.
- With [BRAT](https://github.com/TfTHacker/obsidian42-brat), add `sustcsugar/obsidian-gantt-calendar`.
- Back up notes and settings before updating. Manual updates replace only those three files and keep `data.json`.

</details>

## Quick start

Paste these lines into a note, replace the dates with today, then run **Gantt Calendar: Day** from the command palette:

```markdown
- [ ] 🎯 Run the all-ones input #validation 🔺 🛫 2026-12-19 09:00 📅 2026-12-19 10:30
- [ ] 🎯 Spot-check the last column #validation #kernel ⏫ 🛫 2026-12-19 09:30 📅 2026-12-19 10:15
```

Drag the second block to 11:00 and check its source line: the duration, tags and priority remain, and only the dates change. A fresh install reads Tasks syntax and expects the `🎯 ` prefix; change or clear it, or enable Dataview, under **Settings → Gantt Calendar → Tasks**. For a guided walkthrough, open the [Plugin Tour](example-vault/Plugin%20Tour.md).

## Task syntax

Dates use `YYYY-MM-DD` or `YYYY-MM-DD HH:mm`. Tasks emoji (`🛫`, `⏳`, `📅`, `➕`, `✅`, `❌`) and Dataview inline fields (`start::`, `scheduled::`, `due::`, `created::`, `completion::`, `cancelled::`) can be used separately or together. Checkboxes set status: `[ ]` Todo, `[/]` In Progress, `[x]` Done and `[-]` Cancelled. Priorities use `🔺 ⏫ 🔼 🔽 ⏬`; tags are ordinary `#tag` text.

Cross-note hierarchy uses the hidden fields `%%[tid:: id]%%` and `%%[parent:: id]%%`. Add recurrence with `🔁 every day` or `[repeat:: every week]`, optionally followed by `when done` or `until YYYY-MM-DD`. More working examples live in [Task Workbench](example-vault/Projects/Task%20Workbench.md).

## Feishu sync

Feishu sync is opt-in; OAuth authorization is desktop-only. It supports import, export and bidirectional sync with push filters, field-level conflict handling and retry-safe pending writes. **Back up your vault and test with an isolated account first** — Test Sync creates real tasks, and cross-device reliability is still under active development.

## Development

Use Node.js 24+, npm and Chrome. Run `npm ci`, `npm run build` and `npm run verify`; use `npm run dev` while iterating. Focused checks include `npm run test:visual`, `npm run bench:gantt`, `npm run bench:browser`, `npm run check:docs` and `npm run check:tasks`; create an isolated test vault with `npm run vault -- create`. See the [development guide](docs/agents/development.md), [UI component inventory](docs/agents/ui-components.md) and [validation checklist](docs/agents/validation.md). Please write commit messages in English.

## Roadmap

- [x] Explicit parent and child tasks across notes
- [ ] Infer subtasks from Markdown indentation
- [ ] Schedule automatically from dependencies

Further directions include nested tags, multiline tasks, Outlook and Feishu calendar subscriptions, Microsoft To Do and CalDAV. See [current tasks](TODO.md) and the [documentation](docs/README.md).

[Documentation](docs/README.md) · [Sample vault](example-vault/00%20Start%20Here.md) · [Report an issue](https://github.com/sustcsugar/obsidian-gantt-calendar/issues) · [MIT license](LICENSE)

When reporting an issue, include Obsidian and plugin versions, platform, a minimal synthetic task, and expected versus actual behavior. Remove personal notes, tokens and sync credentials.
