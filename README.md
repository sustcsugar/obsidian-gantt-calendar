# Obsidian Gantt Calendar

**English** · [简体中文](README_zh.md)　|　[Install](#install) · [Sample vault](#explore-the-sample-vault) · [Desktop tour](#desktop-tour) · [On your phone](#on-your-phone) · [Task syntax](#task-syntax) · [Settings](#settings) · [Feishu sync](#feishu-sync) · [Troubleshooting](#troubleshooting)

**Bring tasks from separate notes onto one schedule.** Capture a question while reading a paper, reserve lab time on the calendar, then follow the work across notes in Gantt. Moving, editing or completing a task updates its original Markdown line.

![Full desktop Gantt view with nested study and kernel-delivery tasks, progress summaries and date bars.](docs/images/desktop/gantt.png)

**Six desktop views + two sidebar workspaces** · Desktop-only Gantt · Mobile agenda and task library · Tasks and Dataview syntax · Cross-note hierarchy · Optional Feishu sync

## Explore the sample vault

[Flow Lab](example-vault/00%20Start%20Here.md) is an English-language course on general-purpose GPU computing. **46 notes, 88 marked tasks, four vector illustrations and ten Mermaid diagrams** take you from pixel operations to training clusters. Research claims link to sources. The project schedule is fictional. Open a screenshot for the full-size view.

![The vault home page beside the daily timeline, with study paths ranging from ten minutes to a semester.](docs/images/desktop/note.png)

| Goal | Reading path | Try in Gantt Calendar |
| --- | --- | --- |
| Trace the technology and the market | [Survey](example-vault/01%20Research/GPGPU%20Survey.md) · [Timeline](example-vault/01%20Research/Timeline.md) · [Market ledger](example-vault/01%20Research/Market%20Ledger.md) | Search the sidebar for `denominator` and schedule a data check |
| Start without a GPU | [Pixels and parallelism](example-vault/02%20Foundations/From%20Pixels%20to%20Parallelism.md) · [Python lab](example-vault/03%20Engineering/Experiments%20Without%20a%20GPU.md) | Capture the first failing case in the daily note |
| Plan a semester | [Learning map](example-vault/Learning%20Map.md) · [Books and courses](example-vault/05%20Study/Books%20and%20Courses.md) · [Review cards](example-vault/05%20Study/Review%20Cards.md) | Expand `Build parallel intuition` and move a leaf task to next week |
| Optimize a kernel | [Measurement protocol](example-vault/03%20Engineering/Measurement%20Protocol.md) · [Open source](example-vault/03%20Engineering/Open%20Source%20Reading%20Map.md) · [Capstone](example-vault/05%20Study/Capstone.md) | Follow implementation and validation under `Deliver the streaming compute kernel` |

> **What the screenshots show.** This page describes the current source tree; releases may differ. Desktop captures use Obsidian 1.15.1 en-US with an isolated English copy of the sample vault. Full windows are `1680 × 1050` logical pixels (`week.png` is `1680 × 1600`) at 1.5× scale. Phone captures use Obsidian's desktop mobile emulation at `390 × 844`, not a physical device; physical touch validation remains pending. Core task features work offline. Open the vault in Obsidian for wiki links, collapsible answers and embedded diagrams.

## Install

Requires **Obsidian 1.13.0 or later**. Go to **Settings → Community plugins → Browse**, search for **Gantt Calendar**, then install and enable it. Tasks and Dataview are optional; the plugin can parse either or both formats.

<details>
<summary>Manual installation, BRAT and updates</summary>

- Download `main.js`, `manifest.json` and `styles.css` from the same [release](https://github.com/sustcsugar/obsidian-gantt-calendar/releases). Put them in `.obsidian/plugins/gantt-calendar/` inside your vault. Reload Obsidian and enable the plugin.
- With [BRAT](https://github.com/TfTHacker/obsidian42-brat), add `sustcsugar/obsidian-gantt-calendar`.
- Back up your notes and settings before updating. For a manual update, replace only those three files and keep your local `data.json`.

</details>

### Schedule your first task

Paste these lines into a Markdown note and replace the dates with today's date. Open the command palette, search for **Gantt Calendar** and choose **Day**.

```markdown
- [ ] 🎯 Run the all-ones input #validation 🔺 🛫 2026-12-19 09:00 📅 2026-12-19 10:30
- [ ] 🎯 Spot-check the last column #validation #kernel ⏫ 🛫 2026-12-19 09:30 📅 2026-12-19 10:15
```

The two blocks overlap. Drag the second to **11:00**. Check the source line for **11:00–11:45**, the same tags and the same priority. Then pull its bottom edge to noon and check the due time again.

**Keep the 🎯 prefix.** A fresh installation reads Tasks syntax by default and matches the beginning of the task text. Under **Settings → Gantt Calendar → Tasks**, you can change or clear the prefix and enable Dataview fields. Restart Obsidian after changing the global filter.

## Try the sample vault

Start with the [plugin tour](example-vault/Plugin%20Tour.md). Read the [lab journal](example-vault/DailyNotes/2026-12-19.md) on GitHub, or build the plugin from the repository root with Node.js 24+ and npm.

```sh
npm ci
npm run build
```

In Obsidian, choose **Open folder as vault** and select **`example-vault`** directly. Enable community plugins only if you trust the source. Navigate to **December 19, 2026** to explore the sample schedule. The first build writes an English plugin configuration that enables both task formats, task hierarchy, the `DailyNotes` folder and five future recurring occurrences. Each successful build or `npm run dev` rebuild updates the plugin while preserving settings and notes. Reload the plugin in an open vault to pick up changes. Edits affect repository files. Keep credentials out of this vault.

| Time | Open | Try it |
| --- | --- | --- |
| 2 min | Day → Today | Separate the overlapping tests and record the first mismatch in the journal |
| 5 min | Gantt → Status filter | Include both Todo and In Progress. Search for `Deliver the streaming compute kernel` and expand two levels |
| 10 min | [Task Workbench](example-vault/Projects/Task%20Workbench.md) → Sidebar task list | Search for `bandwidth`, schedule an undated task and check the week |

## Desktop tour

All six desktop views share one task index, so a change made in any view is written back to the same Markdown line. The Gantt view at the top of this page shows the whole course plan; the captures below walk through the other views and the sidebars.

### Day

![Day view with an hourly timeline beside the open daily note.](docs/images/desktop/day.png)

The Day view keeps the daily note beside an hourly timeline. In **Settings → Views → Day View**, **Show Daily Note** toggles the note, and **Day View Layout** chooses **Split Left/Right (tasks left, note right)** or **Split Top/Bottom (tasks top, note bottom)**. With **Use Obsidian Daily Note Settings** on, folder and file-name format are read from the core Daily Notes or Periodic Notes plugin; otherwise set the **Daily Note Folder Path**, **Daily Note File Name Format** (for example `yyyy-MM-dd`) and **Daily Note Template Path** yourself.

### Week

![Week view with all-day tasks above a seven-column hourly grid.](docs/images/desktop/week.png)

Click an empty slot to create a task. Drag vertically to select a range; a single timestamp becomes a one-hour block. Drag a block to move it or its edges to resize: the grid snaps to 15 minutes, or 5 minutes while holding **Alt**. An overnight block shorter than 24 hours continues in the next column; date-only values or ranges of 24 hours or more go to the all-day row.

### Month

![Month view for December 2026 with multi-day bars and a +N overflow marker.](docs/images/desktop/month.png)

Multi-day tasks are packed so spans stay readable. Drag an eligible card to reschedule it, click empty space to open that day in Day view, and use **+N** to open the day's overflow. On a phone, tapping a date opens its agenda.

![The day overflow popover for 2026-12-19 listing tasks that did not fit in the month cell.](docs/images/desktop/month-overflow.png)

**+N** opens a popover with every task that did not fit in the cell, each with its status checkbox, priority and tags.

### Year

![Year view for 2026 with daily task counts and a heatmap.](docs/images/desktop/year.png)

Each day shows how many tasks fall on it (completed plus incomplete) and, with **Enable Task Heatmap** on, tints its background by count. Pick one of eight palettes — Blue, Green, Red, Purple, Orange, Cyan, Pink, Yellow — and a **Heatmap 3D Effect**: Off, Slight Raised or Obvious Raised. **Show Lunar Calendar** and **Show Festivals & Solar Terms** add lunar text and festival highlights in Year, Month and Week views, with 8–18 px font sizes for the month and year cards.

### Tasks

![Task view listing all marked tasks with status checkboxes, priority, dates and tags.](docs/images/desktop/tasks.png)

The Tasks view lists every matched task with a fixed sequence column. Filter by status, tags and priority, switch between flat list and hierarchy tree, and use the date range menu for **All**, **Day**, **Week** or **Month** only. In tree mode, connector lines, indentation, parent progress bars and relation warnings show how tasks relate across notes. Deleting asks for confirmation; a delete can be undone when the write snapshot is still safe.

![The task date range menu with All, Day, Week and Month and the six date fields.](docs/images/desktop/task-date-filter.png)

The range applies to whichever field you pick: Created, Start, Scheduled, Due, Completion or Cancelled.

### Gantt

![Full desktop Gantt view with nested study and kernel-delivery tasks, progress summaries and date bars.](docs/images/desktop/gantt.png)

The Gantt bar spans the **Gantt Start Field** to the **Gantt End Field**; both default to Start and Due and can be set to any of the six date fields in **Settings → Views → Gantt Chart**. Drag a leaf bar or either endpoint to reschedule, type in the search box to locate a bar, and use the row **⋯** menu for relationship actions: add a subtask, set or change a parent, open the parent note or open the source note. Completing a leaf is independent of its ancestors; leaf progress is shown in the row, and a summary bar is derived from its children's span. Relationships are explicit: `%%[tid:: id]%%` names the parent and `%%[parent:: id]%%` points a child at it. Markdown indentation alone has no effect, and hierarchy is not dependency scheduling.

### Sidebars

![The right sidebar with Task List and Daily Timeline tabs beside the Gantt view.](docs/images/desktop/sidebars.png)

**Task List** and **Daily Timeline** tabs can live in the right sidebar and in extra workspaces, and you can keep several instances open at once. Clicking a task card follows **Settings → General → Task Card Click**: **Jump to Markdown source file** or **Open edit panel**. Recurring instances and Gantt bars always jump to the source file.

## Create and edit

![The Create New Task modal over the Gantt view, with title, date, priority and tag fields.](docs/images/desktop/task-form.png)

The same form creates tasks from any view. Type a title and use quick tokens: `#` for tags, `!` for priority, `@` for dates and `/` for more. **Alt+1** through **Alt+6** set priority. **Enter** saves; **Ctrl+Enter** or **⌘+Enter** saves and continues with the current date, priority, tags and parent prefilled. Pasting several non-empty lines into the empty title of a single-line task opens a batch preview — **Add N tasks** or **Merge into one**. If some creations fail, only the remaining lines are retried.

| Area | Behavior |
| --- | --- |
| Dates | Created, Start, Scheduled and Due, plus Completion and Cancelled when present. A range can be entered in either order, but a due date earlier than Start is rejected. Scheduled is independent of Start and Due. A timestamp makes a timed task; a date alone makes an all-day task. |
| Recurrence | Set Repeat in the form or write a rule in the task. The form previews the next three dates. Virtual instances are shown as future occurrences, and a display limit of `0` hides them without touching the source line. |
| Conflicts | Before saving, the form re-reads the file and line. If the same field changed externally, a dialog offers **Use note value** or **Keep my change**. If the note changes during a pull or sync, the conflict is kept and the operation retries. Closing with unsaved edits asks **Discard** or **Keep editing**. |
| Duplicate | Copies the visible fields but never the status, completion, `tid`, parent, `guid` or recurrence identity, so a duplicate cannot collide with the original. |
| Undo | Moves, resizes, checkbox changes and relationship edits are undone from actual write snapshots. Restore is refused if the line or its context has changed or was already restored. Relationship undo tracks both `parent` and `tid`. |

## On your phone

> **Emulated captures.** The phone screenshots below come from Obsidian's desktop mobile emulation at a `390 × 844` viewport (captured at 1.5×), not from a physical device. Physical touch validation is still pending. Gantt is desktop-only; the phone has an agenda calendar and a task library.

### Agenda and month

![Mobile agenda: a collapsed week strip under 2026-12, overdue rows and the bottom navigation bar.](docs/images/mobile/agenda.png)

![Mobile month: the expanded month grid with date dots above the task list for the selected day.](docs/images/mobile/month.png)

The phone calendar opens as an **Agenda**. Drag the calendar down to expand the full month grid, or up to collapse it back to a week strip. When expanded, swiping the calendar changes month; when collapsed, it changes week. Swiping the task area changes day and keeps the anchor day. Each date remembers its own scroll position. Swipes begin only after a 10 px axis lock and 20 px edge guards; handles and taps work as non-swipe alternatives, pointer cancel and lost capture are handled, and reduced-motion settings skip the settle animation. Date dots mark days with active or finished tasks. The header shows `YYYY-MM` with previous, next, **Today** and **⋯**; the bottom bar offers day navigation, search, **+**, the task-list badge and the menu.

### Task library

![Mobile Tasks library with All, Unscheduled, Overdue, Done and Cancelled tabs and task rows.](docs/images/mobile/library.png)

![Mobile filter popover with status, tag and clear-filter controls.](docs/images/mobile/filter.png)

![Mobile search results highlighting matching text in the task library.](docs/images/mobile/search.png)

The **Tasks** library has **All**, **Unscheduled**, **Overdue**, **Done** and **Cancelled** tabs, plus priority and tag filters and **Clear filters**. Sort by **Date**, **Priority** or **Newest** (using Created). Switch between hierarchy tree and flat list and expand or collapse levels; tree rows draw connector lines, a 44 px arrow slot and indentation, parent progress, relation warnings and hidden counts. Search matches description, file path and tags, highlights results and stays active while you navigate. Rows are compact phone rows with 44 px touch targets. Long-press a row for context actions: source note, date, duplicate and delete. Completing a task is applied optimistically with a hold/exit animation; recurring completion and independent parent/child completion work as on desktop.

![Mobile companion sidebar showing a second workspace with its own date and overdue list.](docs/images/mobile/sidebar.png)

A companion sidebar workspace can be opened beside the agenda and keeps its own date. It expires and reverts after five minutes hidden or when the date changes.

### Task sheet and editor

![Compact mobile task sheet: title, date chip, tags, priority, More, Cancel and Add.](docs/images/mobile/task-sheet.png)

![Expanded mobile task editor with Start, Scheduled, Due, Priority, Tags, Recurrence, Parent task and lifecycle fields.](docs/images/mobile/task-editor.png)

Tapping **+** opens a bottom sheet. The compact form shows the title, date, priority and tags with **Cancel** and **Add** in the footer. Drag the grip or tap **More** to expand it: the full editor adds status, Start, Scheduled, Due, Priority, Tags, Recurrence, Parent task, Batch create, the **Created, completed and canceled** lifecycle, subtasks and a link to the source note. Only one field or panel receives focus at a time and the main scroll area is made `inert`. Drafts are transient; closing with unsaved changes prompts **Discard** or **Keep editing**. When the note changed externally, choose **Use note value** or **Keep my change** and retry. The footer offers **Less**, **Cancel**, **Add another** and **Add**; **Add another** keeps the date, priority, tags and parent.

![Mobile date and time picker with Start, Due and Scheduled tabs, quick picks and wheel controls.](docs/images/mobile/date-picker.png)

The date and time picker has **Start**, **Due** and **Scheduled** tabs, quick picks (Today, Tomorrow, In 2 days, +7), month and year navigation, **Clear date**, **Add time** and **Now**. Type a time to the minute (for example `14:37`) or use the hour (+1) and minute (+5) wheels; mobile quick times are 09:00, 12:00, 14:00 and 18:00, while desktop adds 20:00 and a custom time. A duration lock keeps the range length, and +30m, +60m and +90m appear when a timed start exists. **Esc** or **Cancel** discards the picker draft. Pick a date, then another for a range.

## Task syntax

Tasks emoji and Dataview inline fields can be used separately or together. Dates are written as `YYYY-MM-DD` or `YYYY-MM-DD HH:mm`.

| Field | Tasks emoji | Dataview inline field | Notes |
| --- | --- | --- | --- |
| Created | ➕ | `created::` | When the task was captured |
| Start | 🛫 | `start::` | Default Gantt start field |
| Scheduled | ⏳ | `scheduled::` | Independent of Start and Due |
| Due | 📅 | `due::` | Default Gantt end field |
| Completion | ✅ | `completion::` | Set when a task is completed |
| Cancelled | ❌ | `cancelled::` | Set when a task is cancelled |

The checkbox sets the status: `[ ]` Todo, `[/]` In Progress, `[x]` Done and `[-]` Cancelled, plus any custom statuses you define. Under **Settings → Tasks → Task Status**, each status has a symbol, key, name and description, with light and dark background and text colors. Todo and Done are core statuses and cannot be deleted.

Priorities are written with emoji or in the form: 🔺 highest, ⏫ high, 🔼 medium, none, 🔽 low and ⏬ lowest. Tags are ordinary `#tag` text. An optional description lives in a hidden comment, `%%[desc:: keep unit conversions and failing samples]%%`. Hierarchy uses two hidden fields: `%%[tid:: id]%%` names a task, and `%%[parent:: id]%%` attaches a child to the task with that id, even in another note.

```markdown
- [/] 🎯 Deliver the streaming compute kernel #project 🔺 ➕ 2026-12-05 🛫 2026-12-08 ⏳ 2026-12-19 📅 2027-01-08 %%[tid:: aaaabbbb]%%
- [/] 🎯 Implement shared-memory tiling #kernel ⏫ 🛫 2026-12-14 📅 2026-12-24 %%[tid:: ccccdddd]%% %%[parent:: aaaabbbb]%%
- [ ] 🎯 Validate tail-tile zero padding #validation [priority:: high] [created:: 2026-12-15] [start:: 2026-12-18] [scheduled:: 2026-12-19] [due:: 2026-12-21] %%[parent:: ccccdddd]%%
```

Those three lines come from the sample vault. The first two use Tasks emoji and the third uses Dataview inline fields. The third line is a child of the second, which is a child of the first; all three live in different notes. A parent task must be a single task, and a task cannot become its own parent or move under its own descendant.

### Recurrence

Add a repeat rule after the dates, with `🔁` or `repeat::`:

```markdown
- [ ] 🎯 Collect kernel exceptions #inspection 🔁 every day 📅 2026-12-19
- [ ] 🎯 Weekly bandwidth review #inspection [repeat:: every week] [due:: 2026-12-21]
- [ ] 🎯 Clean temporary outputs #inspection 🔁 every 3 days when done 📅 2026-12-20
- [ ] 🎯 Review public materials #inspection 🔁 every month on 15 📅 2027-01-15
```

Supported rules are `every day`, `every 3 days`, `every week on Monday`, `every month on the 15th`, `every month on the last`, `every year`, `every weekday` and `every weekend`, optionally followed by `when done`. Add `until YYYY-MM-DD` to end on an inclusive date. The plugin's own count extension looks like `every day for 5 times (2/5)`. The edit form previews the next three dates.

## Settings

Open **Settings → Gantt Calendar**. The settings pane has five tabs: **General**, **Calendar**, **Views**, **Tasks** and **Sync**.

| Tab | What you can change |
| --- | --- |
| General | Default view, task card click, developer mode, task hierarchy, navigation button text, language, timezone and time format |
| Calendar | Daily Notes source, week start, lunar calendar, festivals and solar terms, festival colors |
| Views | Day layout, month and year lunar size, year task count, heatmap palette and 3D effect, Gantt start and end fields, task card display |
| Tasks | Global task filter, enabled formats, filter display, task note folder, new-task defaults, recurrence limit, statuses |
| Sync | Feishu authorization, task list, target file, direction, conflicts, auto interval, manual sync, push filter |

### General

- **Default View**: Day, Week, Month, Year, Tasks or Gantt Chart.
- **Task Card Click**: Jump to Markdown source file or Open edit panel. Recurring instances and Gantt bars always jump to the source file.
- **Enable task hierarchy**: shows parents and subtasks in the hover tooltip and groups them in Gantt. Turning it off returns to a flat list and leaves `parent` and `tid` on disk untouched.
- **Developer Mode**: detailed debug logs; otherwise statistics and errors only.
- **Show Navigation Button Text**: text labels on the view navigation buttons; off shows icons only.
- **Language**: Follow System, English or 中文.
- **Timezone**: Follow System or a fixed offset. The fixed offset does not adjust for daylight saving time, so "today" can shift by an hour across a DST change.
- **Time Format**: 24-hour (14:30) or 12-hour (2:30 PM), applied to modals and views.

### Calendar

- **Use Obsidian Daily Note Settings** reads folder and file-name format (read-only) and the template from the core Daily Notes plugin or Periodic Notes. Turn it off to set **Daily Note Folder Path**, **Daily Note File Name Format** (for example `yyyy-MM-dd`, replaced with the current date in Day view) and **Daily Note Template Path** manually.
- **Calendar View**: **Week Start Day** Monday or Sunday.
- **Lunar & Festivals**: **Show Lunar Calendar** (Year, Month and Week views), **Show Festivals & Solar Terms**, and **Festival Colors** for solar festivals, lunar festivals and solar terms.

### Views

- **Day View**: **Show Daily Note**; **Day View Layout** as Split Left/Right (tasks left, note right) or Split Top/Bottom (tasks top, note bottom).
- **Month View**: **Month Lunar Font Size** from 8 to 18 px.
- **Year View**: **Show Daily Task Count**; **Lunar Font Size** 8–18 px; **Enable Task Heatmap**; **Heatmap Color Scheme** Blue, Green, Red, Purple, Orange, Cyan, Pink or Yellow; **Heatmap 3D Effect** Off, Slight Raised or Obvious Raised.
- **Gantt Chart**: **Gantt Start Field** and **Gantt End Field**, each chosen from Created Date, Start Date, Scheduled Date, Due Date, Completion Date or Cancelled Date.
- **Task Card Display**: turn **Checkbox**, **Tags**, **Priority** and **Extra Content** on or off for Day View, Week View, Month View, Task View and Sidebar independently.

### Tasks

- **Task Basics**: **Global Task Filter** (prefix symbol or text such as `🎯 `, `TODO ` or `#task `; empty disables the filter; restart Obsidian after changing it), **Enabled Task Formats** (Tasks Plugin Format, Dataview Plugin Format or Both), **Show Global Filter in Task Text**, and **Task Note Folder Path** (relative to the vault root).
- **Task Creation**: **New Task Heading** in Daily Notes (empty appends to the end of the file), **Default Task Priority** (🔺 Highest, ⏫ High, 🔼 Medium, none, 🔽 Low, ⏬ Lowest) and **Recurring Task Instance Display Limit** (`0` hides virtual instances).
- **Task Status**: **Default Status** and **Add Custom Status**. Each custom status has a symbol, key, name, description and light/dark background and text colors. Todo and Done are core statuses and cannot be deleted.

## Feishu sync

Feishu task sync is optional and stays disconnected until you authorize a Feishu app; every other feature works offline. **Sync is under active development** — back up your vault before using it.

<details>
<summary>Connect a Feishu app and run a sync</summary>

1. In the Feishu Open Platform, create a self-built app and copy its **App ID** and **App Secret** into **Settings → Gantt Calendar → Sync → Feishu Account**.
2. Set the redirect URL to `https://open.feishu.cn/api-explorer/loading` and request the scopes `offline_access`, `calendar:calendar:readonly`, `task:task:read`, `task:task:write`, `task:tasklist:read` and `task:tasklist:write`. Publish the app version and have it approved if your tenant requires it.
3. Complete OAuth in the browser, copy the `code` parameter from the callback URL and paste it as the **Authorization Code**, then get the token. The account section shows the authorized user, token and refresh-token status (Valid or Expired with expiry time), a **Test connection, get user info** action, **Refresh** and **Re-authorize** actions, and **Revoke Authorization**. OAuth is desktop-only: finish it on desktop before syncing from another device.
4. Click **Fetch Task Lists** and **Select** the target list. Each list card offers **Deselect**, **Test Write** (creates 5 test tasks in that list) and **Clear Tasks** (deletes all Feishu tasks in the list; irreversible). Switching lists triggers a full sync for the new list.
5. Configure **Feishu sync target file** (placeholder `gantt-calendar-feishu-sync.md`; folders and file are created when missing), **Sync Direction** — Bidirectional, Import Only (from Feishu) or Export Only (to Feishu) — **Conflict Resolution** — Local Wins, Feishu Wins or Newest Wins — and **Auto Sync Interval** in minutes (`0` disables it).
6. Run **Sync Now**, or the command **Feishu Task Bidirectional Sync**. **Test Sync** writes real tasks: up to 5 unsynced tasks per enabled direction, chosen by latest due date, with a maximum of 10 tasks in total.

</details>

<details>
<summary>Push filter and how conflicts are handled</summary>

**Push Filter** restricts which new tasks are pushed: **Enable Push Filter** (changes to already-synced tasks still sync), **Completion Status Filter** (All Tasks or Incomplete Only), **Date Filter** (All, 1 Week, 1 Month, 3 Months, 6 Months or 1 Year; a task matches when any date field matches), and **Path Filter** (one path per line; folders end with `/`).

- Close a trailing unclosed code fence in the target note before importing.
- When both sides changed, `Newest Wins` compares the Feishu task update time with the modification time of the whole note, so an unrelated edit to the same note can affect the decision. Missing or equal timestamps, or an endpoint not newer than the last sync, keep both sides and report a conflict.
- Matching prefers the GUID. Export-only finds the link by note path and title and checks the existing `tid`, so a task row can move inside the same note; moving or renaming the note, or renaming the task, can break the link. First-time title matching requires identical, unique titles on both sides; review duplicate titles by hand.
- A linked task that disappears on one side keeps its link instead of being recreated or deleting the other side.
- A creation timeout or server error keeps a pending-creation record. The next full sync checks outgoing title, dates and identity and reports a conflict and pauses the item when it cannot confirm. Recovery excludes GUIDs that existed before creation, distinguishes all-day from midnight timestamps, and counts a backfilled GUID as a pull.
- If adding a task to the chosen list fails, the error includes the GUID so you can check the task and add it to the list by hand.

</details>

## Troubleshooting

| Symptom | Check first |
| --- | --- |
| Notes have checkboxes but the views are empty | Check the global filter prefix, the enabled task formats, which date fields are in range, and the status and tag filters. The first scan runs in the background; wait until it is ready and refresh |
| A parent task is missing in Gantt | In the sample vault the root task is `[/]` (In Progress), so include In Progress in the status filter. With hierarchy on, Todo can keep completed descendants under an incomplete root; tag filters still apply item by item |
| The daily note does not open | Check the Day view daily-note toggle, folder, file-name format and template, and whether Obsidian Daily Notes or Periodic Notes settings are being followed |
| Dates look off by one day | Compare the system timezone with a fixed offset; fixed offsets do not follow daylight saving time. Also check the 12/24-hour time format |
| The interface feels crowded | General controls language, default view, navigation button labels and card click. Views → Task Card Display controls checkboxes, tags, priority and extra content per view |

## Roadmap

- [x] Explicit parent and child tasks across notes
- [ ] Infer subtasks from Markdown indentation
- [ ] Schedule automatically from dependencies

Other directions under exploration include nested tags, multiline tasks, Outlook and Feishu calendar subscriptions, Microsoft To Do and CalDAV. See the [current tasks](TODO.md) for details.

## Development and feedback

Use Node.js 24+, npm and Chrome. From the repository root run `npm ci`, listen for changes with `npm run dev`, build with `npm run build`, and run the full check with `npm run verify`. Before submitting, review desktop and touch behaviour against the [development guide](docs/agents/development.md) and the [validation checklist](docs/agents/validation.md). Please write commit messages in English.

<details>
<summary>Scripts and the isolated test vault</summary>

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | esbuild watch build — regenerates `main.js` on save |
| `npm run build` | Type-check (`tsc --noEmit`) and production bundle |
| `npm run lint` | ESLint with the recommended Obsidian plugin rules |
| `npm test` | Jest test suite (verbose) |
| `npm run test:watch` | Jest watch mode |
| `npm run bench` / `npm run bench:pipeline` | Model and sorting / data pipeline benchmarks |
| `npm run version` | Bump `manifest.json` and `versions.json` via `version-bump.mjs` |
| `npm run verify` | Full local and CI verification |
| `npm run bench:gantt` / `npm run bench:browser` | jsdom structure budget / Chrome measurements |
| `npm run test:visual` | Chrome pixel and geometry checks after a build |
| `npm run check:docs` / `npm run check:tasks` | Links, commands, task indexes and history |
| `npm run check:rules` / `npm run check:tools` | Static rule fixtures / task and vault lifecycle |
| `npm run tasks -- sync` | Regenerate task indexes from detail files |

### Isolated test vault

Run `npm run build` then `npm run vault -- create`. Open the printed temporary folder as an Obsidian vault. Use synthetic notes only. See the [validation checklist](docs/agents/validation.md) for reload, reset, cleanup and touch checks.

</details>

[Documentation](docs/README.md) · [Technical history](docs/archive/timeline-2026-12-15.md#方案时间线) · [Report an issue](https://github.com/sustcsugar/obsidian-gantt-calendar/issues) · [MIT license](LICENSE)

Include Obsidian and plugin versions, platform, a minimal synthetic task, reproduction steps and expected and actual behavior. Remove personal notes, tokens and sync credentials.
