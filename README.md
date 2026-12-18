# Obsidian Gantt Calendar

[简体中文](./README_zh.md)

<div align="center" style="padding: 20px; border: 2px solid #8b5cf6; border-radius: 12px; background: linear-gradient(135deg, rgba(139, 92, 246, 0.05) 0%, rgba(59, 130, 246, 0.05) 100%); margin: 20px 0;">

A powerful visual task management plugin for Obsidian.

**Multi-View Calendar** — Task / Year / Month / Week / Day / Gantt — six views with seamless switching

**Festival Display** — Solar festivals, lunar festivals, and 24 solar terms

**Data Visualization** — Task heatmap, daily task counts, 8 gradient palettes

**Smart Task Management** — Global filter, priority tags, 6 date fields, time precision (HH:mm), smart write-back with line drift protection

**Timeline Canvas** — Continuous minute-positioned timeline in Week/Day/Sidebar views: click-to-create, edge resize (15-min snap), WYSIWYG drag with landing preview

**Mobile** — Collapsible calendar, daily sidebar, task library and bottom sheet editor

**Instant Startup** — Skeleton screen renders immediately; the full-vault first scan runs asynchronously, so opening the layout is never blocked

**Daily Note Integration** — Embedded editor with edit/preview mode toggle

**Sidebar View** — Task search, filter & sort + daily timeline

**Highly Customizable** — Festival colors, heatmap palettes, task display count, and more

**Dual Format** — Full support for Tasks plugin (emoji) and Dataview plugin (inline field) formats

**Recurring Tasks** — daily/weekly/monthly/yearly repeat with virtual instances shown across all views (Year/Month/Week/Day/Task/Gantt)

**Feishu Sync** — Bidirectional task sync with Feishu (Lark) via OAuth 2.0

</div>

---

## Table of Contents

- [Screenshots](#screenshots)
- [Requirements](#requirements)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Task Syntax Reference](#task-syntax-reference)
- [Features](#features)
- [Settings Reference](#settings-reference)
- [FAQ & Troubleshooting](#faq--troubleshooting)
- [Development](#development)
- [Contributing](#contributing)
- [Roadmap](#roadmap)
- [License](#license)

---

## Screenshots

Year View
![YearView](./docs/images/gantt-calendar-YearView.png)

Gantt View
![GanttView](./docs/images/gantt-view.png)

Week Timeline View
![WeekTimeline](./docs/images/gantt-calendar-weekview-timeline.png)

Sidebar View (Task List + Daily Timeline)
![SidebarView](./docs/images/gantt-calendar-sidebar-timeline.png)

Day View with Embedded Editor
![DayViewEditor](./docs/images/gantt-calendar-day-view.png)

---

## Requirements

| Item | Requirement |
|------|-------------|
| Obsidian | **1.13.0** or later |
| Platform | Desktop **and** mobile (`isDesktopOnly: false`) |
| Optional | [Tasks](https://github.com/obsidian-tasks-group/obsidian-tasks) and/or [Dataview](https://github.com/blacksmithgu/obsidian-dataview) — the plugin parses both formats natively; installing them is **not** required |
| Optional | Obsidian core **Daily Notes** or the **Periodic Notes** community plugin, for the Day View embedded editor |
| Optional | A Feishu (Lark) account and a self-built Feishu app, for task sync |

> The plugin **only reads and writes standard Markdown task lines**. Your notes stay plain text — uninstalling it leaves your vault fully intact.

---

## Installation

### Option A — Community Plugin Store (recommended)

1. Open **Settings → Community plugins → Browse**
2. Search for **Gantt Calendar**
3. Click **Install**, then **Enable**

> Also available from the plugin directory: <https://community.obsidian.md/plugins/gantt-calendar>

### Option B — BRAT (beta builds, newest commits)

1. Install and enable the community plugin [BRAT](https://github.com/TfTHacker/obsidian42-brat)
2. Run the command `BRAT: Add a beta plugin for testing`
3. Enter the repository URL:
   `https://github.com/sustcsugar/obsidian-gantt-calendar`
4. Enable **Gantt Calendar** in **Settings → Community plugins**

### Option C — Manual

1. Download `main.js`, `manifest.json` and `styles.css` from the latest [Release](https://github.com/sustcsugar/obsidian-gantt-calendar/releases)
2. Create the folder `<your-vault>/.obsidian/plugins/gantt-calendar/`
3. Copy the three files into it — the folder name **must** be `gantt-calendar`
4. Restart Obsidian, then enable **Gantt Calendar** in **Settings → Community plugins**

> All three files are required. Copying only `main.js` leaves the plugin unstyled and it will not load.

### Updating

Re-run the same channel you installed with. For a manual install, overwrite the three files and disable/re-enable the plugin. Settings in `data.json` are preserved.

---

## Quick Start

Run `npm ci` once, then `npm run example` to build a fresh [GPGPU demo vault](example-vault/00%20从这里开始.md). Open the printed directory as a vault, enable Gantt Calendar and open **00 从这里开始**. The Chinese examples move with today's date. No other community plugins or accounts are needed.

### Create and edit tasks

Press Enter to create a task, or Ctrl / ⌘ + Enter to keep the dates, priority, tags and parent for another task. Paste several lines into an empty title to review them before creating tasks or merging the lines. The form saves one task at a time and keeps the remaining entries if interrupted.

In the title, type `#` followed by a tag, `!` for priority, `@` for dates or `/` for more actions. Alt + 1 through 6 select priorities from highest to lowest. Expand the form to see scheduling, parent and lifecycle fields. Closing a modified form prompts you to keep editing or discard changes.

Recurrence settings preview the next three dates. End dates are inclusive and totals include the current task. For example, `every day for 5 times (2/5)` marks the second occurrence. This count syntax is a plugin extension and may be incompatible with other plugins. Completing a recurring task in the editor generates the next occurrence unless the series has ended. If a field also changed in the note, review the values and choose which to keep before saving again.

In the task form, select a start or due date, then pick a second day to create a range in either order. Further clicks move the nearest endpoint. Select a tab to edit a specific endpoint. Scheduled stays independent. The time wheels use five-minute steps and you can type an exact time such as 14:37. Confirm to apply the dates to the form, or press Esc to discard the picker draft.

### 1. Open the view

Three equivalent entry points:

- **Ribbon icon** — click **Gantt Calendar** in the left sidebar
- **Command palette** — `Gantt Calendar: Open Calendar View` (defaults to Month), `Open Task View`, or `Open Sidebar`
- **Auto-open** — the right sidebar automatically activates on startup

Use the **view switcher** on the left of the toolbar to move between the six views.

#### Available commands

| Command | What it does |
|---------|--------------|
| `Gantt Calendar: Open Calendar View` | Opens the main view, switched to **Month** |
| `Gantt Calendar: Open Task View` | Opens the main view, switched to **Task** |
| `Gantt Calendar: Open Sidebar` | Opens the right-sidebar view |
| `Gantt Calendar: Feishu Task Bidirectional Sync` | Runs one Feishu sync immediately |

All commands are available in the command palette and can be bound to hotkeys.

### 2. Create your first task

Click **Add Task** (the `+` button, top-right of the toolbar) to open the create modal, or just type a task line into any Markdown file:

```markdown
- [ ] 🎯 Complete project documentation 📅 2025-12-20
```

The task appears in every view immediately — no reload needed.

### 3. Give it a time range (optional but recommended)

Tasks with a **start** and a **due** date become real Gantt bars and timeline blocks:

```markdown
- [ ] 🎯 Complete project documentation 🛫 2025-12-10 📅 2025-12-20
```

Add a time to the minute and the task lands on the timeline canvas:

```markdown
- [ ] 🎯 Daily standup 📅 2025-12-20 09:30
```

### 4. Try the interactions

| Action | Where | Result |
|--------|-------|--------|
| Drag a task card | Month / Week | Reschedules the task in the source file |
| Click empty canvas | Week / Day / Sidebar | Creates a task at that time (15-min snap) |
| Drag a block's top/bottom edge | Week / Day / Sidebar | Adjusts start/end; hold <kbd>Alt</kbd> for 5-min precision |
| Drag a scheduled leaf bar or endpoint | Gantt | Shift the range or change one date |
| Right-click a task card | Calendar / Tasks | Open available task commands |
| Click a task card | Configurable | Open the source or editor |

### 5. Wire up Daily Notes (Day View)

Enable Obsidian's core **Daily Notes** (or **Periodic Notes**) plugin, then open **Settings → Gantt Calendar → Daily Notes** and turn on **Use Obsidian daily note settings**. The Day View now loads that date's note in an embedded editor next to the task timeline.

Alternatively, switch off that toggle and set the folder / filename format / template path manually.

---

## Task Syntax Reference

### Tasks plugin format (emoji)

```markdown
- [ ] 🎯 Complete project documentation ⏫ ➕ 2025-01-10 🛫 2025-01-12 ⏳ 2025-01-14 📅 2025-01-15 #work
```

| Emoji | Meaning | Emoji | Meaning |
|-------|---------|-------|---------|
| `🎯` | Global filter marker | `🔺` | Highest priority |
| `⏫` | High priority | `🔼` | Medium priority |
| `🔽` | Low priority | `⏬` | Lowest priority |
| `➕` | Created date | `🛫` | Start date |
| `⏳` | Scheduled date | `📅` | Due date |
| `✅` | Completion date | `❌` | Cancelled date |
| `🔁` | Recurring task | `#tag` | Tag |

### Dataview plugin format (inline fields)

```markdown
- [ ] 🎯 Complete project documentation [priority:: high] [created:: 2025-01-10] [start:: 2025-01-12] [scheduled:: 2025-01-14] [due:: 2025-01-15] #work
```

| Field | Meaning | Field | Meaning |
|-------|---------|-------|---------|
| `priority::` | Priority | `created::` | Created date |
| `start::` | Start date | `scheduled::` | Scheduled date |
| `due::` | Due date | `completion::` | Completion date |
| `cancelled::` | Cancelled date | `repeat::` | Recurrence rule |

Which formats are parsed is configurable — **Tasks only**, **Dataview only**, or **Both** (default).

### Time precision

- Date only — `YYYY-MM-DD` (e.g. `2026-04-27`)
- Date + time — `YYYY-MM-DD HH:mm` (e.g. `2026-04-27 14:00`)

Timed tasks render as positioned blocks on the Week / Day / Sidebar timeline canvases. Date-only tasks and spans of 24 h or more land in the **all-day** row.

### Task statuses

The checkbox character drives the status. Built-in statuses:

| Symbol | Status | Symbol | Status |
|--------|--------|--------|--------|
| ` ` | Todo | `x` / `X` | Done |
| `!` | Important | `-` | Cancelled |
| `/` | In progress | `?` | Question |
| `>` | Started | — | — |

Custom statuses can be added in **Settings → Gantt Calendar → Tasks → Task status**, each with its own symbol, colours, and description.

Configured checkbox symbols are used during scans, filtering and edits. `[x]` and `[X]` both mean completed. Undoing a first postponement or cancellation removes the date that operation added. Deleting or restoring a task uses the latest note content. If the target is ambiguous, the operation stops.

Undoing a cancellation or its reversal preserves unrelated edits and restores the original checkbox symbol and time. Undo stops if the checkbox was edited again or the lines next to a deleted task have changed. It will not insert a task into note properties or a code block.

Undo restores the original text if the line has not changed since the operation. Removing the time from a date counts as an edit. If a deleted task has already been restored with the same `tid` or Feishu GUID, undo stops to prevent duplication.

When moving or resizing a time block, cancelling the gesture or returning a resize handle to its starting point leaves the note unchanged.

### Recurring tasks

```markdown
- [ ] 🎯 Weekly review 🔁 every week on Monday 📅 2026-01-05
- [ ] 🎯 Pay rent 🔁 every month on 1 📅 2026-01-01
- [ ] 🎯 Water the plants 🔁 every 3 days 📅 2026-01-05
- [ ] 🎯 Change filter 🔁 every 6 months when done 📅 2026-01-05
```

| Rule fragment | Meaning |
|---------------|---------|
| `every day` | Daily |
| `every 3 days` | Every N days |
| `every week on Monday` | Weekly on a given weekday |
| `every month on 15` | Monthly on the 15th |
| `every year on 01-01` | Yearly on Jan 1 |
| `every weekday` | Every Mon–Fri |
| `when done` | Next date is computed from the completion date instead of the scheduled date |

If the requested day is missing in the next month, the occurrence falls on that month's last day. For example, January 31 advances to February 28 or 29. Use `every month on the last` to stay on month ends.

The plugin renders **virtual instances** of recurring tasks across Year / Month / Week / Day / Task / Gantt views. How many future instances are shown is set by **Settings → Gantt Calendar → Tasks → Recurring instance count** (`0` disables them).

> Editing a recurring task edits the **source line**. Virtual instances are read-only projections — real instances are materialised by the Tasks plugin when you complete an occurrence.

### Putting it together

```markdown
# Project Phoenix

- [ ] 🎯 Kick-off meeting 🛫 2026-04-20 10:00 📅 2026-04-20 11:30 ##meeting
- [ ] 🎯 Write technical design ⏫ 🛫 2026-04-21 📅 2026-04-28 #design
- [ ] 🎯 Review with stakeholders 🔼 🛫 2026-04-29 📅 2026-04-30 #review
- [ ] 🎯 Ship v1.0 🔺 🛫 2026-05-01 📅 2026-05-15 #release
- [ ] 🎯 Weekly sync 🔁 every week on Friday 📅 2026-04-24 15:00 #meeting
```

---

## Features

### Layout

The plugin uses a **toolbar + content area** layout:

- **Toolbar Left** — View switcher (6 views)
- **Toolbar Center** — Current date range / title
- **Toolbar Right** — Functional buttons (sort, filter, navigation, add task, sync, refresh, settings)

On mobile, switch between **Agenda** and **Tasks** in the bottom bar. Pull down the week to expand the month and swipe up to collapse it. Swipe across the calendar to change weeks or months, or across the list to change days. Tap the heading to jump to a date. The sidebar keeps its own date until you expand it into Agenda. Gantt remains available on desktop.

The center + uses the selected day in Agenda and starts unscheduled in Tasks. Tap a description to edit or long-press for actions. Expand the sheet for recurrence, status, parent tasks, continuous capture and batch entry. Inline tags apply per line. New tasks go to today's daily note under the configured heading. Confirm before creating a missing note. Edits stay in the original file.

### Year View

- **Year Overview** — 12 month cards showing full-year task distribution
- **Task Heatmap** — 5-level color gradient for task density
  - 8 palette options: blue / green / red / purple / orange / cyan / pink / yellow
  - 3D heatmap effect (off / slight / prominent)
- **Responsive Layout** — Auto-switches between 4×3 / 3×4 / 2×6 / 1×12 grids
- **Task Count** — Optional per-day task total display
- **Lunar Calendar** — Chinese lunar dates in month cards
- **Click Navigation** — Click a date to switch to Day View

### Month View

- **Monthly Calendar** — Standard month grid layout with daily tasks
- **Week Numbers** — ISO week numbers shown in the first column
- **Task Display Limit** — Configurable per-day task count (1–10) with "+N more" overflow
- **Task Popup** — Click a date to view all tasks for that day
- **Festival Display** — Solar/lunar/solar-term festivals with distinct colors
- **Drag & Drop** — Drag task cards between days to reschedule
- **Recurring Tasks** — Virtual instances for repeating tasks
- **Week Start** — Configurable Monday or Sunday start

### Week View

- **Continuous Time Canvas** — Always-on 24-hour timeline (no more list/timeline mode switching); task blocks positioned by the minute (1h = 50px), hour + half-hour grid lines
- **Smart Task Blocks** — Blocks sized by actual duration:
  - Single-time tasks render as 1-hour point blocks anchored by field role (start-field → forward `[t, t+60)`, due-field → backward `[t-60, t)`)
  - Same-day intervals render at true size; overnight intervals (<24h) span columns with continuation arrows
  - Multi-day tasks (≥24h) move to the all-day row as spanning bars with time annotations (`"22:00 → 18:00"`)
  - Text wraps to multiple lines within block bounds (block is master, text is servant)
- **All-Day Row** — Date-only tasks + ≥24h spanning bars, unlimited lane rows with `+N` collapse beyond 3
- **Click-to-Create** — Click any empty canvas spot to create a task at that time (15-min snap); drag vertically to pre-select a range
- **Edge Resize** — Drag block top/bottom edges to adjust start/end (15-min snap, Alt = 5-min fine-tune); resizing a point task upgrades it to an interval
- **WYSIWYG Drag & Drop** — Landing anchored to block edges (not cursor) with drop preview; dropping a point task writes both start & end
- **Overlap Lanes** — Up to 3 side-by-side columns; 4th+ stacks with shadow
- **Mobile** — Agenda shows the selected week with tap and swipe navigation
- **Today Highlight** — Current day emphasized; current time indicator line
- **Lunar Info** — Lunar dates and festivals in day headers

### Day View

- **Continuous Time Canvas** — Same timeline semantics as Week View (minute-positioned blocks, edge resize, click-to-create, drop preview, multi-line text)
- **All-Day Section** — Date-only tasks + ≥24h spanning bars with time annotations; drop here to convert to all-day
- **Drag & Drop** — Block-edge-anchored with landing preview; point tasks upgrade to intervals on drop
- **Current Time Indicator** — Red line at the current time
- **Daily Note Integration**
  - Embedded full editor (WorkspaceSplit mode)
  - Edit / Preview mode toggle
  - Auto-loads daily note for the selected date
  - Supports Obsidian core daily notes, Periodic Notes plugin, and custom paths
- **Resizable Split** — Draggable divider between task and note panes (horizontal or vertical layout)
- **Lunar Info Bar** — Lunar date, festivals, and solar terms
- **Narrow Window** — At ≤520px width, switches to vertical split (timeline above, editor below) for comfortable use on small screens

### Task View

- **Task List** — Centralized display of all tasks
- **Date Range Filter** — All / Today / This Week / This Month / Custom range
- **Time Field Selector** — Filter by any of 6 date fields
- **Multi-dimensional Filtering** — Status, priority, and tags (AND/OR/NOT operators)
- **Sorting** — 7 sort fields with asc/desc toggle
- **Persistent State** — Filter and sort settings persist across refreshes
- **Recurring Tasks** — Virtual instances for repeating tasks are expanded and sorted by date

### Gantt View

These changes describe the current source tree. Installed releases may differ.

1. Open **…** (More actions) to add a child, select or change its parent, unlink it, edit the task or inspect its schedule. Day, Week, Month and Tasks expose relationship actions on task cards. In Year, open a date first.
2. Click a scheduled task title to reveal its bar. Search can expand a collapsed branch. Click the bar to open the source note. Titles without a bar and recurring previews open the source. Drag a leaf bar to shift both dates or drag an endpoint. Resize the divider to save your preferred width.
3. Check any real row independently. Progress counts completed leaves. With hierarchy enabled, the default **To do** filter keeps completed descendants under a pending root until the root is complete. Tags and the completed-only filter still apply individually.
4. A summary spans the parent plan and its descendants. A parent due on the 18th stays there for a child due on the 16th, extends to the 20th when that child slips, and returns to the 18th when it moves back. The parent note keeps its own dates.

An explicit reference works across notes. Indentation alone does not create a relationship.

```markdown
- [ ] 🎯 Launch 🛫 2026-12-12 📅 2026-12-18 %%[tid:: aaaaaaaa]%%
- [ ] 🎯 Review 🛫 2026-12-14 📅 2026-12-16 %%[parent:: aaaaaaaa]%%
```

### Sidebar View

Two-tab sidebar for quick task access:

**Task List Tab**
- Keyword search (debounced)
- Multi-dimensional filters: status, priority, tags (OR/AND), date range
- Sort by: priority / due date / start date
- Click a task card to jump to the source file or open the edit panel (Settings → General → Task Card Click)

**Daily Timeline Tab**
- 24-hour timeline for timed tasks (defaults to today)
- Date navigation on the right of the title row (previous / today / next)
- All-day task section
- Current time indicator line
- Drag & drop to adjust time
- Quick create on empty slots

### Context Menu

Right-click any task for:

- **Edit Task** — Full edit modal (description, priority, dates, repeat, tags)
- **Create Note** — Generate a wiki-linked note from the task (same name or alias)
- **Set Priority** — 6 levels: highest / high / medium / normal / low / lowest
- **Set Status** — Custom statuses (important, question)
- **Postpone** — Delay 1/3/7 days (from due date or from today)
- **Cancel / Restore** — Toggle cancelled state
- **Delete** — Remove task from markdown file

### Feishu (Lark) Sync

- **Bidirectional Sync** — Push local tasks to Feishu and pull Feishu tasks to Obsidian
- **OAuth 2.0** — Secure authentication with automatic token refresh
- **Push Filters** — Filter by file paths, completion status, and date
- **Conflict Resolution** — Multiple strategies: local-wins, remote-wins, newest-wins, manual
- **Auto Sync** — Configurable automatic sync interval
- **Sync Result Modal** — Detailed per-task sync results with statistics

> ⚠️ **Back up your vault before enabling sync.** The sync engine is under active development and pushes/pulls write directly into your Markdown files.

<details>
<summary><b>Setting up Feishu sync (click to expand)</b></summary>

1. Create a self-built app at <https://open.feishu.cn/app> and note its **App ID** and **App Secret**.
2. Under **Permissions & Scopes**, grant:
   `offline_access`, `calendar:calendar:readonly`, `task:task:read`, `task:task:write`, `task:tasklist:read`, `task:tasklist:write`
3. Under **Security Settings → Redirect URL**, add the callback used by the plugin:
   `https://open.feishu.cn/api-explorer/loading`
4. Publish a version of the app and have it approved.
5. In Obsidian, open **Settings → Gantt Calendar → Sync**, paste the App ID / App Secret, click **Authorize**, finish the flow in your browser, then paste the `code` parameter from the callback URL back into the plugin.
6. Click **Fetch task lists**, then pick the list that should act as the sync target.
7. Choose **Sync direction** (`bidirectional` / `import-only` / `export-only`), **Conflict resolution**, and optionally an **Auto sync interval** (minutes; `0` disables it).
8. Run `Gantt Calendar: Feishu Task Bidirectional Sync`, or press **Sync now** in settings.

**Test sync** writes real tasks. It uses the selected direction and takes up to five unsynced tasks with due dates per enabled direction, latest dates first. Import-only never pushes tasks. Export-only keeps the association in the sync state file and leaves note text unchanged.

A two-way test can write up to 10 real tasks, five in each direction. If a creation request times out or returns a server error, the next full sync checks the outgoing title, dates and task identity. Unconfirmed items pause with a conflict. Check the remote tasks before proceeding. Recovery excludes GUIDs that existed before creation and distinguishes all-day tasks from tasks timed at midnight. Writing a recovered GUID counts as one pull. Older pending records without pre-creation identity information remain in conflict for review. If adding a created task to a list fails, use the GUID in the error to find the task and add it manually.

Close any open code fence at the end of the target note before importing.

When both sides change, `newest-win` compares the Feishu update time with the note's modification time. Edits elsewhere in the same note can affect this comparison. Sync leaves the conflict unresolved if either time is missing, tied or no later than the previous sync.

Matching uses the GUID first. An export-only association checks the note path, title and any existing `tid`, so moving a line within a note is supported. Renaming or moving the note or renaming the task can break that association. A new title match requires a unique exact title on both sides. Resolve duplicate titles if sync reports an ambiguous match. If a linked task disappears on one side, its association is retained to avoid automatically recreating it or deleting its counterpart.
</details>

---

## Settings Reference

Settings live under **Settings → Gantt Calendar**, organised into five tabs.

### General

| Setting | Description |
|---------|-------------|
| Language | Follow system / English / 中文 |
| Default view | View shown when the plugin opens (Day/Week/Month/Year/Task/Gantt) |
| Task card click | Jump to the Markdown source file, or open the edit panel |
| Show nav button text | Show text labels next to the toolbar view-switch icons |
| Developer mode | Emit verbose debug logs instead of statistics + errors only |
| Timezone | Fixed UTC offset — affects "today" and calendar highlighting (DST is not auto-handled) |
| Time format | 24-hour (`14:30`) or 12-hour (`2:30 PM`) |

### Calendar

| Setting | Description |
|---------|-------------|
| Use Obsidian daily note settings | Read folder / format / template from core Daily Notes or Periodic Notes (recommended) |
| Daily Note folder | Manual mode only — folder holding the daily notes |
| Daily Note filename format | Manual mode only — e.g. `yyyy-MM-dd` |
| Daily Note template path | Manual mode only — template used when creating a note (blank = empty file) |
| Date filter field | Field used by calendar views to place tasks (Task View can switch this per-session) |
| Week start | Monday or Sunday |
| Show lunar dates | Lunar text in Year / Month / Week views |
| Show festivals & solar terms | Coloured highlight markers on lunar text |
| Festival colours | Separate colours for solar festivals, lunar festivals, and solar terms |

### Views

| Group | Settings |
|-------|----------|
| Day View | Show Daily Note; layout — side-by-side or stacked |
| Month View | Tasks per day (1–10, also caps spanning-bar lanes); lunar font size (8–18 px) |
| Year View | Show daily task count; lunar font size; enable heatmap; heatmap palette (8 options); 3D heatmap effect |
| Gantt | Start field & end field mapping (created / start / scheduled / due / completion / cancelled) |
| Task card display | Toggle checkbox, tags, priority, and extra content per view (Day / Week / Month / Sidebar) |

### Tasks

| Group | Settings |
|-------|----------|
| Task basics | **Global filter marker** (e.g. `🎯 `, `TODO `, `#task ` — ⚠ requires restart); enabled formats (Tasks / Dataview / Both); show global filter in task text; task note folder path |
| Task creation | Target heading for new tasks in the daily note; default priority; recurring instance count |
| Task status | Default statuses plus custom ones — each with symbol, description, and light/dark colours |

### Sync

See [Setting up Feishu sync](#feishu-lark-sync) above. Key items: task list selection, target file for pulled tasks (default `gantt-calendar-feishu-sync.md`), sync direction, conflict resolution, auto-sync interval, and push filters (paths / completion status / date).

---

## FAQ & Troubleshooting

**My tasks don't show up.**
1. Confirm the line is a real task: `- [ ]` followed by text.
2. If a **global filter marker** is configured, every task must carry it (`- [ ] 🎯 …`). Change or clear it in **Settings → Tasks → Global filter marker** — this requires an Obsidian restart.
3. Check that the enabled task format matches how you write tasks (Tasks emoji vs Dataview inline fields).
4. In calendar views, tasks are placed by the **date filter field** — a task with no such date simply has nowhere to appear. Task View shows everything regardless.

**I changed the global filter and nothing happened.**
That setting is read once at load. Fully restart Obsidian (not just toggle the plugin).

**Dragging a task in the calendar didn't change the file.**
Check that the target line was not edited in another pane meanwhile — the plugin detects line drift and refuses the write rather than corrupting your notes. Refresh the view and try again.

**Gantt view is empty.**
The Gantt start/end field mapping doesn't match your tasks. Set them in **Settings → Views → Gantt** — e.g. start = `start date`, end = `due date`.

**Recurring tasks show up many times.**
Those are virtual instances. Lower or zero the count in **Settings → Tasks → Recurring instance count**.

**Lunar dates disappeared.**
Lunar display is auto-disabled when the interface language is not Chinese; re-enable it manually under **Settings → Calendar**.

**The Day View has no editor.**
Either enable Obsidian's core **Daily Notes** (or **Periodic Notes**) and turn on *Use Obsidian daily note settings*, or switch it off and fill in the folder + filename format manually.

**"Today" is off by an hour.**
The timezone setting is a fixed UTC offset and does not follow DST. Set it to follow the system, or pick a region without DST.

**Feishu sync says authorization is required / expired.**
Re-authorize in **Settings → Sync**. Authorization codes expire in ~5 minutes — grab the `code` from the callback URL promptly.

**Sync overwrote my notes.**
Restore from a backup or Obsidian's File Recovery core plugin. Always back up before using sync.

---

## Development

See the [documentation guide](docs/README.md) for current work and the [technical timeline](docs/archive/timeline-2026-12-15.md#方案时间线) for earlier decisions and reviews.

### Prerequisites

- Node.js 24+ and Google Chrome (or set `CHROME_PATH` to a Chromium executable)
- npm

### Setup

```bash
git clone https://github.com/sustcsugar/obsidian-gantt-calendar.git
cd obsidian-gantt-calendar
npm ci
```

> `npm ci` runs a `postinstall` that removes a stray nested `obsidian` copy pulled in by `obsidian-daily-notes-interface`. This is expected.

### Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | esbuild watch build — rebuilds `main.js` on save |
| `npm run build` | Type-check (`tsc --noEmit`) + production bundle |
| `npm run lint` | ESLint (`eslint-plugin-obsidianmd` recommended config) |
| `npm test` | Jest test suite (verbose) |
| `npm run test:watch` | Jest in watch mode |
| `npm run bench` / `npm run bench:pipeline` | Model and sorter / data pipeline |
| `npm run version` | Bump `manifest.json` + `versions.json` via `version-bump.mjs` |
| `npm run verify` | Local and CI checks |
| `npm run bench:gantt` / `npm run bench:browser` | jsdom structure / Chrome timings |
| `npm run test:visual` | Chrome screenshots and geometry after build |
| `npm run check:docs` / `npm run check:tasks` | Links, commands, task indexes and history |
| `npm run check:rules` / `npm run check:tools` | Lint fixtures / tracker and vault lifecycle |
| `npm run tasks -- sync` | Refresh generated task indexes |

### Isolated test vault

Run `npm run build` then `npm run vault -- create`. Open the printed temporary folder as an Obsidian vault. Use synthetic notes only. See the [validation guide](docs/agents/validation.md) for reload, reset, cleanup and mobile checks.

### Architecture

```
main.ts                          Plugin entry — views, commands, settings tab, managers
src/
  GCMainView / GCSidebarView     Obsidian ItemView shells (React mounts)
  ui/
    App.tsx                      Mounts ModalProvider + TooltipProvider + 6 views
    views/                       Year / Month / Week / Day / Task / Gantt
    sidebar/                     SidebarApp + TaskListPanel + DailyTimelinePanel
    components/                  Icon, DropdownMenu, Modal, TooltipProvider,
                                 ContextMenu, TaskCard, Toolbar
    modals/                      TaskFormModal, ConfirmDialog, SyncResultDialog,
                                 modalHost (imperative bridge for non-React callers)
    store/calendarStore.ts       zustand store for view state + filters
  TaskStore.ts                   Facade consumed by views
  data-layer/                    TaskRepository, MarkdownDataSource, SyncManager
  tasks/                         Four-step parser + write-back (drift protection)
  gantt/wrappers/                Custom SVG Gantt renderer
  settings/                      Builder-pattern settings tab
  commands/                      Command registration (common / conditional / feishu)
  i18n/                          i18n runtime + en/zh locale JSON
tests/                           Jest suites (parser steps, drift, recurrence, …)
```

**Key conventions**

- DOM class names go through BEM constants in `src/utils/bem.ts` — no hard-coded strings
- Regexes live in `src/utils/RegularExpressions.ts` — no inline regex
- Tooltips reuse `src/utils/tooltipManager.ts` — do not reimplement
- Task edits go through `updateTaskProperties()` — never patch Markdown text directly
- Use declarative React for business UI. The SVG renderer and host bridges own their DOM lifecycle.

---

## Contributing

Contributions of all kinds are welcome — bug reports, feature requests, translations, and code.

### Reporting bugs & requesting features

Open an [Issue](https://github.com/sustcsugar/obsidian-gantt-calendar/issues) and include:

- Obsidian version, plugin version, OS, and whether it's desktop or mobile
- Clear reproduction steps
- Expected vs. actual behaviour
- Screenshots or a screen recording for visual bugs
- The exact Markdown task line involved, if task parsing is at fault

Please search existing issues first.

### Submitting a pull request

1. **Fork** the repository and create a topic branch: `git checkout -b fix/gantt-drag-jitter`
2. **Keep the diff focused** — one logical change per PR. Avoid unrelated reformatting.
3. **Follow the conventions** listed in [Architecture](#architecture) — BEM constants, shared regexes, `updateTaskProperties()`, declarative React.
4. **Add tests** for parser, date-utility, and data-layer changes under `tests/`.
5. Run `npm run verify`. Update both READMEs for visible behavior and [AGENTS.md](AGENTS.md) for workflow changes. Track work in the [task index](TODO.md). Explain internal-only changes in the PR.

6. **Commit messages** — short imperative subject, optional body explaining *why*. Reference issues with `#123`.
7. **Open the PR** with a description covering: what changed, why, how you tested it, and any UI screenshots.
8. Be responsive to review feedback — maintainers may ask for a rebase or changes.

> The repository's own rules: **never commit or push automatically**; commits are made deliberately by the author. Please keep commit history on your branch clean and rebase rather than merge from `master`.

### Translating

UI strings live in `src/i18n/locales/`. To add a language, copy `en.json`, translate the values, and register the locale in `src/i18n/i18n.ts`. Keep the key structure identical.

### Releasing (maintainers)

1. Bump the version in three places — `manifest.json`, `package.json`, and `versions.json` (`"<version>": "<minAppVersion>"`). `npm run version` handles `manifest.json` + `versions.json`.
2. Run `bash scripts/release.sh --verify-only` for local checks before any tag or release.
3. Commit, then create an annotated tag **without** a `v` prefix (e.g. `1.6.3`)
4. Push `master` and the tag
5. Create a GitHub Release whose assets are exactly `main.js`, `manifest.json`, and `styles.css` — the community plugin store pulls from there

---

## Roadmap

### Task Parsing
- [x] Tasks and Dataview dual-format parsing
- [x] Global filter markers
- [x] Task tags
- [x] Task description
- [x] 6 priority levels
- [x] 6 date fields with time precision (HH:mm)
- [x] Recurring task recognition and display
- [x] Recurring task virtual instances across all views (Year/Month/Week/Day/Task/Gantt)
- [x] Smart write-back (line drift protection, file-level locking, mixed-format preservation)
- [ ] Nested tag recognition
- [ ] Multi-line task recognition
- [x] Explicit parent and child references across notes (current source)
- [ ] Infer subtasks from Markdown indentation
- [ ] Task dependency relationships

### Views
- [x] Day View with Daily Note integration (embedded editor)
- [x] Day View timeline layout
- [x] Week View continuous time canvas
- [x] Week/Month View drag & drop
- [x] Year View heatmap and task count
- [x] Task View (multi-dimensional filter + date range + recurring task virtual instances)
- [x] Gantt View (drag + incremental refresh + navigation + recurring task virtual instances)
- [x] Sidebar View (task list + daily timeline)

### Toolbar
- [x] View switcher
- [x] Tag / status / priority filtering
- [x] Date navigation buttons
- [x] Time field selector
- [x] Add task button

### Interactions
- [x] Task cards (description, tags, priority)
- [x] Context menu (edit, create note, priority, status, postpone, cancel, delete)
- [x] Hover tooltips
- [x] Quick create on empty time slots

### Future Plans (v2.0.0)
- [ ] Third-party calendar subscription (Feishu Calendar, Outlook Calendar)
- [ ] Microsoft To Do sync
- [ ] Google / Apple Calendar via CalDAV

---

## License

[MIT](LICENSE)

---

<div align="center">

Found a bug or have a suggestion? Open an [Issue](https://github.com/sustcsugar/obsidian-gantt-calendar/issues)

Enjoying the plugin? Give it a ⭐!

</div>
