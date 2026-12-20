# Obsidian Gantt Calendar

**English** · [简体中文](README_zh.md)　|　[Install](#install) · [Try the sample vault](#try-the-sample-vault) · [Task syntax](#task-syntax) · [Feishu sync](#feishu-sync) · [Troubleshooting](#troubleshooting)

**Bring tasks from separate notes onto one schedule.** Capture a question while reading a paper, reserve lab time on the calendar, then follow the work across notes in Gantt. Moving, editing or completing a task updates its original Markdown line.

![Full desktop Gantt view with nested study and kernel delivery tasks, progress summaries and date bars.](docs/images/gantt-view.png)

**Six desktop views** · Daily notes · Sidebar timeline · Cross-note hierarchy · Mobile agenda and library · Tasks and Dataview syntax · Optional Feishu sync

## Explore a working knowledge base

[Flow Lab](example-vault/00%20从这里开始.md) is a Chinese-language course on general-purpose GPU computing. **46 notes, 87 marked tasks, four vector illustrations and ten Mermaid diagrams** take you from pixel operations to training clusters. Research claims link to sources. The project schedule is fictional. Open a screenshot for the full-size view.

![The vault home page beside the task list, with study paths ranging from ten minutes to a semester.](docs/images/atlas/start.png)

|Goal|Reading path|Try in Gantt Calendar|
|---|---|---|
|Trace the technology and the market|[Survey](example-vault/01%20研究/GPGPU%20调查报告.md) · [Timeline](example-vault/01%20研究/历史年表.md) · [Market data](example-vault/01%20研究/市场账本.md)|Search the sidebar for 分母 (denominator) and schedule a data check|
|Start without a GPU|[Pixels and parallelism](example-vault/02%20原理/从像素到并行.md) · [Python lab](example-vault/03%20工程/无显卡实验.md)|Capture the first failing case in the daily note|
|Plan a semester|[12-week path](example-vault/学习地图.md) · [Books and classes](example-vault/05%20研修/书架与网课.md) · [Flashcards](example-vault/05%20研修/复习卡片.md)|Expand 建立并行直觉 and move a leaf task to next week|
|Optimize a kernel|[Measurement protocol](example-vault/03%20工程/测量协议.md) · [Open source](example-vault/03%20工程/开源项目阅读地图.md) · [Capstone](example-vault/05%20研修/毕业设计.md)|Follow implementation and validation under 交付流光计算内核|

> This page describes the current source tree. Releases may differ. All screenshots show the entire 1680 × 1050 Obsidian 1.15.1 desktop window in an isolated vault. Core task features work offline. Open the vault in Obsidian for wiki links, collapsible answers and embedded diagrams.

## Install

Requires **Obsidian 1.13.0 or later**. Go to **Settings → Community plugins → Browse**, search for **Gantt Calendar**, then install and enable it. Tasks and Dataview are optional.

<details>
<summary>Manual installation, BRAT and updates</summary>

- Download `main.js`, `manifest.json` and `styles.css` from the same [release](https://github.com/sustcsugar/obsidian-gantt-calendar/releases). Put them in `.obsidian/plugins/gantt-calendar/` inside your vault. Reload Obsidian and enable the plugin.
- With [BRAT](https://github.com/TfTHacker/obsidian42-brat), add `sustcsugar/obsidian-gantt-calendar`.
- Back up your notes and settings before updating. For a manual update, replace only those three files and keep your local `data.json`.

</details>

### Schedule your first task

Paste these lines into a Markdown note and replace the dates with today's date. Open the command palette, search for **Gantt Calendar** and choose the day view.

```markdown
- [ ] 🎯 Run the all-ones test #validation 🔺 🛫 2026-12-19 09:00 📅 2026-12-19 10:30
- [ ] 🎯 Check the last column #validation #kernel ⏫ 🛫 2026-12-19 09:30 📅 2026-12-19 10:15
```

The two blocks overlap. Drag the second to **11:00**. Check the source line for **11:00–11:45**, the same tags and the same priority. Then pull its bottom edge to noon and check the due time again.

**Keep the 🎯 prefix.** A fresh installation reads Tasks syntax by default and matches the beginning of the task text. Under **Settings → Gantt Calendar → Tasks**, you can change or clear the prefix and enable Dataview fields. Restart Obsidian after changing the global filter.

## Try the sample vault

Start with the [plugin walkthrough](example-vault/插件体验路线.md). Read the [lab journal](example-vault/DailyNotes/2026-12-19.md) on GitHub or build the plugin from the repository root with Node.js 24+ and npm.

```sh
npm ci
npm run build
```

In Obsidian, choose **Open folder as vault** and select **`example-vault`** directly. Enable community plugins only if you trust the source. Navigate to December 19, 2026 to explore the sample schedule. The first build enables both task formats, task hierarchy and five future occurrences. Each successful build or `npm run dev` rebuild updates the plugin while preserving settings and notes. Reload the plugin in an open vault to pick up changes. Edits affect repository files. Keep credentials out of this vault.

| Time | Open | Try it |
| --- | --- | --- |
| 2 min | Day → Today | Separate the overlapping tests and record the first mismatch in the journal |
| 5 min | Gantt → Status filter | Include both To do and In progress. Search for `交付流光计算内核` and expand two levels |
| 10 min | [Task workbench](example-vault/项目/任务工作台.md) → Sidebar task list | Search for `带宽` (bandwidth), schedule an undated task and check the week |

## Six views of the same project

Open Day, Week, Month, Year, Tasks, Gantt or the sidebar from the command palette. On desktop, switch views at the top left. The toolbar offers date navigation, filters, sorting, creation, settings, sync and refresh according to the active view.

### Day · Edit the plan beside the journal

![Morning experiments on the left and the December 19 lab journal on the right.](docs/images/gantt-calendar-day-view.png)

Edit or preview the daily note next to the timeline. Drag the divider or stack the panes vertically. The default path is `DailyNotes/yyyy-MM-dd.md`. Set your own folder, filename format and template, or follow Daily Notes or Periodic Notes settings.

### Week · Spot overlaps and overnight work

![Saturday's parallel tests and the end of an overnight run at the top of Sunday's column.](docs/images/gantt-calendar-weekview-timeline.png)

- Click an empty slot to create a task or drag vertically to select a range. Preview the destination as you move a block. Resize either edge in 15-minute steps, or hold Alt while resizing for 5-minute steps.
- A single timestamp gets a one-hour display block. Start times extend forward and due times extend backward. Resize it to create a timed range.
- The sample overnight run starts at 23:30 and ends at 00:45 the next day. Overnight ranges shorter than a day continue in the next column. Date-only tasks and spans of at least 24 hours appear in the all-day area.

### Month and sidebar · Keep today in sight

![December calendar with week numbers and recurring tasks, alongside today's all-day items, completed work and timed tests.](docs/images/gantt-calendar-sidebar-timeline.png)

Month fits tasks to available space. Spans take priority in sort order. If a segment cannot fit across a week, each covered date counts it in **+N**. Select the count to see all tasks for that date, drag eligible cards out to reschedule or select empty space to open Day. On phones, select a date to see its agenda below.

Switch tree or flat mode from the right of the task-view toolbar, the sidebar filter bar or the mobile library controls; each place remembers its choice. Click an arrow to collapse, Alt-click for a whole branch or long-press on mobile. Light 1px tree lines mark parent-child branches: indent, card edge and lines derive from the same geometry variables, so each child's connector aligns with its parent's arrow column without shifting with the child, unfinished ancestor branches keep their vertical lines, the last item closes its branch, and every connector ends exactly at the indented card's left edge. Recurring previews dash only their own connector. Task-view numbers stay in a fixed 32px left column regardless of digit count, and a parent's progress bar sits inside its card after the description. Progress counts real leaves only. Dimmed ancestors provide context when filtering. Clearing search restores collapsed branches. Status colors update without toggling a task. Row-level hints—relation warnings, search-hit snippets and hidden-child expanders—stay inside the task card, mobile row or dimmed context row, never in a separate line below the task. Path matches filter results without displaying the source filename. Deleting a task removes only its own Markdown line: its children keep their `parent::` fields and subtrees, become warned roots once the parent ID is gone, and reconnect when the deletion is undone.

Keep the sidebar open beside any note. Use the daily timeline to change dates and check off work, or the task list to search by keyword and filter by date, tags, priority and status. Choose whether clicking a card opens the source note or the editor.

![Keep the task list beside the hardware comparison to track claims that still need checking.](docs/images/atlas/industry.png)

### Year · Find the busiest months

![Annual heatmap showing concentrated work in December and earlier milestones throughout the year.](docs/images/gantt-calendar-YearView.png)

Compare the [milestones](example-vault/项目/里程碑.md) across months and click a date to open that day. Toggle daily counts, heatmap shading, eight palettes and depth effects. Customize Chinese lunar dates, holidays and solar terms.

### Tasks · Narrow the vault to the next action

![Task cards ordered by date with status, tags, priority, due times and other dates.](docs/images/atlas/task.png)

Choose all dates, today, this week, this month or a custom range. Pick one of six date fields. Use **Scheduled** to plan the week and **Due** to check deadlines. Combine status and priority with tag filters (all, any or exclude). Filters and sort order persist.

### Gantt · Connect work across notes

- Bars use start and due dates by default. Map either end to another date field. Drag a leaf task to move the range or drag an endpoint to change one date. Column width and collapsed branches persist.
- Click a scheduled title to locate its bar and the bar to open the note. Titles without bars and recurring previews lead to the source. Search can reveal collapsed branches.
- Use **…** on a row to add a child, assign or change a parent, detach, edit or inspect the schedule. Day, week, month and task cards also offer relationship actions.
- Check parents and children independently. Progress counts completed leaves. The summary spans both the parent's plan and its descendants. A late child extends the summary without overwriting the parent's original deadline.

The screenshot connects the [release plan](example-vault/项目/发布列车.md), [tiled multiplication](example-vault/实验/分块矩阵乘.md) and [boundary tests](example-vault/实验/边界验证.md). These simplified lines reuse their IDs. Avoid pasting them back into the sample vault. Explicit IDs establish the relationship. Indentation alone has no effect, and a parent link does not schedule dependencies.

```markdown
- [/] 🎯 Ship the kernel 🛫 2026-12-08 📅 2027-01-08 %%[tid:: aaaabbbb]%%
- [/] 🎯 Implement tiling 🛫 2026-12-14 📅 2026-12-24 %%[tid:: ccccdddd]%% %%[parent:: aaaabbbb]%%
- [ ] 🎯 Verify zero padding 🛫 2026-12-18 📅 2026-12-21 %%[parent:: ccccdddd]%%
```

## Create and edit

![Expanded task editor showing start, scheduled and due dates, priority, tags, recurrence and parent selection.](docs/images/atlas/edit.png)

| Goal | Action |
| --- | --- |
| Capture quickly | Type `#` for tags, `!` for priority, `@` for dates or `/` for more actions. Alt + 1–6 selects a priority |
| Keep entering tasks | Enter creates a task. Ctrl / ⌘ + Enter keeps the dates, priority, tags and parent for the next one |
| Create a batch | Paste multiple lines into an empty title. Review the list or combine it into one task. If interrupted, only unfinished entries remain |
| Set a range | Pick two dates in either order. Set Scheduled separately. Use the five-minute wheel or type a time such as `14:37`. Esc discards the picker draft |
| Add context | Expand properties for notes, recurrence, parent and lifecycle dates. Configure the target heading in the daily note and the default priority |
| Change a task | Hover for details. Right-click to edit, create a linked note, set status, postpone by 1/3/7 days, cancel, restore or delete |

**Saving and undo.** The plugin checks the file and task line again before writing. If the same field changed in the note, compare the saved and draft values before saving. Undo preserves unrelated edits where possible. It stops if the checkbox changed again, the deletion context is ambiguous or the task has already been restored.

### On your phone

Pull down the week to expand the month, then slide up to collapse it. Swipe the calendar to change weeks or months and the task area to change days. Use the task library to find work across dates, the right sidebar for today and the bottom sheet to edit a description. The top title row uses a compact, slightly recessed two-icon calendar/list toggle to switch between the calendar and the task library, highlighting the active mode, with create right beside it; controls stay tightly grouped without stretching to fill the row (empty space is left between the left and right groups). Calendar mode shows the month as `YYYY-MM` fitted to its text with the previous and next arrows immediately beside it, and the library's filter, sort, flat/tree, search and `⋯` menu keys share the same row. **Gantt is desktop only.** The screenshots are from desktop. Phone gestures were not retested on a physical device for this guide.

## Task syntax

Enable either or both formats. Use `YYYY-MM-DD` for a date or `YYYY-MM-DD HH:mm` for a time. Pick one of these equivalent lines.

```markdown
- [ ] 🎯 Verify zero padding #validation ⏫ 🛫 2026-12-18 ⏳ 2026-12-19 📅 2026-12-21
- [ ] 🎯 Verify zero padding #validation [priority:: high] [start:: 2026-12-18] [scheduled:: 2026-12-19] [due:: 2026-12-21]
```

| Meaning | Created | Start | Scheduled | Due | Done | Cancelled | Repeat |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tasks | ➕ | 🛫 | ⏳ | 📅 | ✅ | ❌ | 🔁 |
| Dataview | `created::` | `start::` | `scheduled::` | `due::` | `completion::` | `cancelled::` | `repeat::` |

- **Status** comes from the checkbox. Common values are `[ ]` to do, `[/]` in progress, `[x]` or `[X]` done and `[-]` cancelled. Customize symbols, labels and colors for light and dark themes.
- **Priority** runs from 🔺 through ⏫, 🔼, unmarked, 🔽 and ⏬. Add `#tags` and a note such as `%%[desc:: Keep the failing sample]%%`.
- **Recurrence** supports rules like `every day`, `every week on Monday`, `every month on 15`, `every year on 01-01` and `every 3 days when done`. The last rule counts from actual completion.

```markdown
- [ ] 🎯 Collect kernel errors #checks 🔁 every day 📅 2026-12-19
- [ ] 🎯 Review bandwidth #checks [repeat:: every week] [due:: 2026-12-21]
```

Preview the next three dates in the editor. Setting the display limit to zero hides future projections while keeping the source task. Completing an occurrence generates the next one unless the series has ended. The end date is inclusive and the total includes the current occurrence. The plugin extension `every day for 5 times (2/5)` means the second of five occurrences.

## Feishu sync

**Optional. Back up your vault first.** Authorize a Feishu app, choose a task list and target note, then select import, export or both. Run manually or set an automatic interval. Push filters apply to creates and updates by path, completion and date. The results dialog reports counts and reasons for skipped tasks.

Independent edits to different fields merge automatically. For conflicting edits, prefer local, remote or the newest change. A pull stops short of overwriting a synchronized field edited locally during sync. Retry on the next run. Generic non-Feishu imports require an existing Markdown file explicitly configured as `markdownTargetFile`. Their association versions are stored separately.

> **Test sync writes real tasks.** It can write up to five per enabled direction, ten in total. Use an isolated list and test notes. The sample vault has no Feishu connection. Live writes were not tested for this guide.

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

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Checkboxes exist but the view is empty | Check the prefix, enabled formats, date field and range. Clear status and tag filters. The first scan runs in the background. Refresh when ready |
| A Gantt parent is missing | Include In progress for the sample root `[/]`. With hierarchy on, the default to-do filter can retain completed descendants until the root is done. Tags still filter individual tasks |
| The daily note is missing | Check the day view toggle, folder, filename pattern, template and whether another daily note plugin supplies the settings |
| Dates are off by a day | Check system time and fixed UTC offset. A fixed offset does not follow daylight saving time. Choose a 12- or 24-hour clock separately |
| The interface feels crowded | General settings control language, default view, button labels and card clicks. View settings control checkboxes, tags, priority and extra card details |

## Roadmap

- [x] Explicit parent and child references across notes
- [ ] Infer subtasks from Markdown indentation
- [ ] Schedule tasks by dependency

Other areas under consideration include nested tags, multiline tasks, Outlook and Feishu calendar subscriptions, Microsoft To Do and CalDAV. See [current work](TODO.md) for project status.

## Development and feedback

Use Node.js 24+, npm and Chrome. Run `npm ci` from the repository root, `npm run dev` to watch changes, `npm run build` to build and `npm run verify` for the full suite. Follow the [development guide](docs/agents/development.md) and [validation checklist](docs/agents/validation.md) for desktop and touch behavior.

<details>
<summary>Developer commands and isolated testing</summary>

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

</details>

[Documentation](docs/README.md) · [Technical history](docs/archive/timeline-2026-12-15.md#方案时间线) · [Report an issue](https://github.com/sustcsugar/obsidian-gantt-calendar/issues) · [MIT license](LICENSE)

Include Obsidian and plugin versions, platform, a minimal synthetic task, reproduction steps and expected and actual behavior. Remove personal notes, tokens and sync credentials.
