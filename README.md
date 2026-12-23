# Obsidian Gantt Calendar

**English** · [简体中文](README_zh.md)　|　[Install](#install) · [Screenshots](#screenshots) · [Sample vault](#sample-vault) · [Task syntax](#task-syntax) · [Feishu sync](#feishu-sync)

[![Obsidian 1.13+](https://img.shields.io/badge/Obsidian-1.13%2B-7C3AED?logo=obsidian&logoColor=white&style=flat-square)](https://obsidian.md)
[![Latest version](https://img.shields.io/badge/dynamic/json?label=version&query=%24.version&url=https%3A%2F%2Fraw.githubusercontent.com%2Fsustcsugar%2Fobsidian-gantt-calendar%2Fmaster%2Fmanifest.json&color=blue&style=flat-square)](https://github.com/sustcsugar/obsidian-gantt-calendar/releases)
[![Verify](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/verify.yml/badge.svg?branch=master)](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/verify.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-2EA44F?style=flat-square)](LICENSE)

**Plan in Markdown. See the whole project. Move the work.**

Keep tasks in their original notes. Bring scattered work into calendar, Gantt and mobile views — then drag, edit or complete a task and write the change straight back to its Markdown line.

![Full desktop Gantt view with nested tasks, progress summaries and date bars.](docs/images/desktop/gantt.png)

**Seven desktop views** · Task List & Daily Timeline sidebars · Mobile agenda & task library · Tasks + Dataview · Cross-note hierarchy · Recurrence · Optional Feishu sync

## What it does

| Capability | What you get |
| --- | --- |
| **Seven views** | Home summarizes task outcomes. Day, Week, Month, Year, Tasks and Gantt share one task index and write edits back to the original Markdown. |
| **Direct manipulation** | Drag, resize, complete or edit tasks in place. Quick create/edit adds batch paste, recurrence preview, stale-edit protection and snapshot undo. |
| **Two task syntaxes** | Use Tasks emoji, Dataview inline fields or both, with priorities, tags, custom statuses and recurring tasks. |
| **Cross-note hierarchy** | Parent and child tasks can live in different notes; Gantt shows parent rollups and progress without changing the stored dates. |
| **Desktop + mobile** | Floating Task List and Daily Timeline sidebars on desktop; agenda, a searchable task library with status, priority and tag filters, and the full editor on phones. Gantt is desktop-only. |
| **Tailored workspace** | Daily Notes, timezone and time format, lunar calendar and festivals, year heatmap, Gantt date fields, task-card display and status settings. |

## Home

Choose **Home** on the desktop toolbar or **More → Home** in the mobile calendar or task library. You can also run **Open home** or select Home as the default view in General settings.

- **Task review** shows weekly or monthly completions, tasks created, on-time rate and focus minutes. An ongoing week or month is compared with the same span of the previous period. The on-time rate counts only comparable deadlines. For a timed deadline, a same-day completion needs a recorded time to qualify.
- **Completion history** shows the selected period, all completions or undated items. Select a daily bar, month, best day or top tag to see the details. Search by title, tag or path and open the original note from a result.
- **Year in review** shows completions, active days, longest streak, monthly totals, a daily heatmap and top tags. Task statistics reflect the current task index. Editing, reopening or deleting a task changes the results. Checked tasks with no completion date appear only in All and Undated history. Cancelled items and recurrence previews are excluded from completion counts.
- **Pomodoro** uses 25-minute focus sessions followed by a 5-minute break, with a 15-minute break after every fourth session of the day. Start each interval manually, pause, resume or reset. Type a topic or search unfinished tasks to use a title. The timer continues across views and restores from timestamps on reopening. Only full focus sessions count toward the day they finish. Topics, timer state and sessions stay in local storage for this vault on this device. The timer leaves notes untouched and does not sync between devices. Alerts can be delayed while the system is suspended.

## Screenshots

Desktop captures use Obsidian 1.15.1 en-US with an isolated English sample vault at `1680 × 1050` (`week.png` is `1680 × 1600`, all at 1.5×). Phone captures use Obsidian desktop mobile emulation at `390 × 844`, not physical devices; physical touch validation remains pending. Click a thumbnail to open it full size.

### Desktop

| Day | Week | Month |
| :---: | :---: | :---: |
| [![Day view with an hourly timeline beside the daily note.](docs/images/desktop/day.png)](docs/images/desktop/day.png) | [![Week view with all-day tasks and a seven-column hourly grid.](docs/images/desktop/week.png)](docs/images/desktop/week.png) | [![Month view with multi-day bars and an overflow marker.](docs/images/desktop/month.png)](docs/images/desktop/month.png) |
| **Year** | **Tasks** | **Date range** |
| [![Year view with daily task counts and a heatmap.](docs/images/desktop/year.png)](docs/images/desktop/year.png) | [![Task view listing status, priority, dates and tags.](docs/images/desktop/tasks.png)](docs/images/desktop/tasks.png) | [![Task date range menu with All, Day, Week and Month.](docs/images/desktop/task-date-filter.png)](docs/images/desktop/task-date-filter.png) |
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

Use Node.js 24+, npm and Chrome. Run `npm ci`, `npm run build` and `npm run verify`; use `npm run dev` while iterating. Focused checks include `npm run test:visual`, `npm run bench:gantt`, `npm run bench:browser`, `npm run check:docs` and `npm run check:tasks`; create an isolated test vault with `npm run vault -- create`. See the [development guide](docs/agents/development.md) and [validation checklist](docs/agents/validation.md). Please write commit messages in English.

## Roadmap

- [x] Explicit parent and child tasks across notes
- [ ] Infer subtasks from Markdown indentation
- [ ] Schedule automatically from dependencies

Further directions include nested tags, multiline tasks, Outlook and Feishu calendar subscriptions, Microsoft To Do and CalDAV. See [current tasks](TODO.md) and the [documentation](docs/README.md).

[Documentation](docs/README.md) · [Sample vault](example-vault/00%20Start%20Here.md) · [Report an issue](https://github.com/sustcsugar/obsidian-gantt-calendar/issues) · [MIT license](LICENSE)

When reporting an issue, include Obsidian and plugin versions, platform, a minimal synthetic task, and expected versus actual behavior. Remove personal notes, tokens and sync credentials.
