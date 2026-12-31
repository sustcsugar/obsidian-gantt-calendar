# Obsidian Gantt Calendar

**English** · [简体中文](README_zh.md)　 | 　[Take a tour](#a-look-inside) · [Try the sample vault](#try-it-in-flow-lab) · [Install](#get-started) · [Field guide](docs/README-advanced.md)

**Jot it down now. Make time for it later.**

Keep the action items in your meeting notes and the first line of an idea in your journal. Gantt Calendar brings tasks from across your Obsidian vault onto one calendar. When plans change, drag a time block and the date changes in the original note too.

[![Obsidian 1.13+](https://img.shields.io/badge/Obsidian-1.13%2B-7C3AED?logo=obsidian&logoColor=white&style=flat-square)](https://obsidian.md)
[![Latest version](https://img.shields.io/badge/dynamic/json?label=version&query=%24.version&url=https%3A%2F%2Fraw.githubusercontent.com%2Fsustcsugar%2Fobsidian-gantt-calendar%2Fmaster%2Fmanifest.json&color=blue&style=flat-square)](https://github.com/sustcsugar/obsidian-gantt-calendar/releases)
[![Desktop tests](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/desktop.yml/badge.svg?branch=master&event=push)](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/desktop.yml?query=branch%3Amaster)
[![Mobile tests](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/mobile.yml/badge.svg?branch=master&event=push)](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/workflows/mobile.yml?query=branch%3Amaster)
[![MIT license](https://img.shields.io/badge/license-MIT-2EA44F?style=flat-square)](LICENSE)

## A look inside

Select any image to open it at full size.

### From today’s schedule to the whole project

| A day in time blocks | Your week | Month at a glance |
| :---: | :---: | :---: |
| [![A day in time blocks](docs/images/desktop/day.png)](docs/images/desktop/day.png) | [![Your week](docs/images/desktop/week.png)](docs/images/desktop/week.png) | [![Month at a glance](docs/images/desktop/month.png)](docs/images/desktop/month.png) |
| **Project Gantt chart** | **Task list** | **Home** |
| [![Project Gantt chart](docs/images/desktop/gantt.png)](docs/images/desktop/gantt.png) | [![Task list](docs/images/desktop/tasks.png)](docs/images/desktop/tasks.png) | [![Home](docs/images/desktop/home.png)](docs/images/desktop/home.png) |

Right-click a task card and choose **Schedule**. Postponing adds days to the existing due date, or to today if there’s no due date. Setting a due date always counts from today. Use ↑ and ↓ within a menu and Esc to go back one level. On a touchscreen, press and hold a task card, then lift your finger and tap a menu item.

Open **Filters** in Home, Day, Week, Month, Gantt, the task table, the sidebar task list or the phone task library. Add **Project** as a condition and combine it with statuses, tags, dates or properties using nested AND, OR and NOT. Each view remembers its own rules, including an explicit clear. Manage projects from Home or use the command palette to manage or create projects.

Day and Week keep chronological placement. Month and Gantt each have one **Sort** panel for properties, direction, rule order, empty values and conditional sorts. Spans still follow calendar lanes and children stay under visible parents. The sidebar and phone library also have their own sort settings. Phone users can drag up to three rules.

The standalone **Task list** always uses a table. If you previously used cards, your column layouts, filters, sort order and tree settings carry over. Row numbers and task descriptions stay pinned as you scroll. In splits narrower than 276 px, the description column scrolls so you can still reach the other fields. Use **Columns and layouts** to show fields, reorder or resize columns, choose 32, 40 or 48 px rows, or save a named layout. Five presets cover daily work, projects, scheduling, completion review and vault cleanup. Layouts leave sorting and filters unchanged.

Show the **Status** column to see each status name and icon in your configured theme colors. A custom checkbox symbol uses its configured name and the bookmark icon. The table below the toolbar shows no hover tips. Hovering over a task description highlights the row and keeps the text in place. Hover over or focus an editable task description and choose **… (Task settings)** to open the same menu as a right-click.

The table uses the same priority arrows and colored tag pills as task cards. Normal priority has no arrow. Click a cell to edit it, including a blank priority cell. In a narrow column, **+N** counts the remaining tags. Open the cell to see them all. Turning off Priority, Tags or Project for Task View in **Task Card and Table Display** temporarily hides that column without changing your saved layouts.

Day, Week, Month and Gantt group Previous, Today and Next in one recessed strip. The three buttons sit edge to edge and each has the same click area as a standard toolbar action. Today expands to fit longer labels. Other actions, including Gantt search, keep separate buttons. The desktop toolbar uses the same vertical spacing across views and moves actions to a second row in narrow panes. Filter, Sort, Group by and List mode use icons. Hover or focus for details. The theme accent marks active settings and open menus. The sidebar task list shares the List mode menu and saves its own folds and mode. Use the horizontal dots on a day, week or sidebar task card to open its actions. In Gantt, right-click a task description to open actions at the pointer, or use the dots to open them beside the button.

Use the magnifying glass in the top toolbar to search. Esc clears the search and closes the box. **Filters** brings together status, tags, projects, quick dates, time ranges, task fields and inline properties. For filters, sorts and conditional sorts, choose a group and then a field. On narrow screens, tap the back arrow to switch groups. Esc goes back one level. Custom properties retain their original names. The effective schedule date uses the first available date in this order — due, scheduled, then start. Combine rules with AND or OR, nest groups and apply NOT to a rule or group. The expression preview and match count update as you edit. Empty groups and invalid rules are skipped. Existing filters appear here on first use. Clearing them leaves filters in other views intact.

Click a heading to sort, click again to reverse it, or Shift-click another heading to add a sort key. **Sort** lets you reorder keys, place empty values first or last, and add a conditional sort or copy the current filter. For example, filtering by (overdue OR high priority) AND NOT done shows only matching tasks and their tree context. Sorting by the same condition keeps all tasks and puts matches first or last. Later keys break ties. Tree mode sorts siblings together. Flat mode sorts across the list.

Open **List mode** and choose **Flat** or **Hierarchical**. Switching back to **Hierarchical** restores your previous folds. You can also choose a level, **Expand all** or **Collapse all** directly from the flat list. Level 1 shows only root tasks. Folds made during a search last only for that search.

Use **Group by** to group by project, status, priority, due date or tag. A task can appear in several tag groups. Grouping temporarily displays a flat list and disables **List mode**. Choose **No grouping** to restore your previous mode and folds. Filters, sorting and grouping are saved for the table. Search text and collapsed groups last for the current session.

Toolbar controls and other views use a single tooltip. When a task detail shows a project in a folder, the path appears alongside its name.

Click the text or blank space in **Task description** to edit it. You can also focus the description and press Enter or F2. Enter saves and Esc cancels. Links open their targets. Click a status, priority, date, tag or recurrence cell to edit that field.

Click a **Project** cell, including an empty one, to search for and select a project. **No project** explicitly opts the task out. **Inherit from note** removes the explicit link and uses the project of the source note, if any. The task stays in its original note. If a task has multiple project links, check the source note before editing its project.

Click row numbers to select tasks, Ctrl/Cmd-click to toggle them and Shift-click to select a range. Filtering or folding removes hidden tasks from the selection. Batch changes apply once per task. Review any conflicts in the source note and retry only failed items. Context rows and recurring previews are read-only.

When the desktop sidebar’s daily timeline has more than 200 all-day tasks, scroll inside the all-day section to browse the full list.

In card display settings, you can hide project names separately for each view and the sidebar. The open **+N** list in Month view updates in place. Task details still show the project when the card hides it.

Task cards and Gantt bars share one detail popup per window. Switching views or tabs, losing window focus, or scrolling the list containing the card closes the popup and cancels a pending preview.

### Capture a thought and find it again

When you type in the memo editor, a vertical line along the left edge indicates keyboard focus.

In List view, each memo gets its own bubble. Click a tag in a memo or focus it and press Enter or Space to filter by that tag and its subtags. Choose **Reset** to clear the filter. Switch to Compact to see more at once while keeping entries easy to tell apart.

Moved a memo to Trash by mistake? Open **Trash** and choose **Restore**. Only there can you **Delete permanently**, one memo at a time, after confirmation.

| List · Read and edit | Chat · Log thoughts | Timeline · Revisit a day |
| :---: | :---: | :---: |
| [![List · Read and edit](docs/images/memo/list.png)](docs/images/memo/list.png) | [![Chat · Log thoughts](docs/images/memo/chat.png)](docs/images/memo/chat.png) | [![Timeline · Revisit a day](docs/images/memo/timeline.png)](docs/images/memo/timeline.png) |
| **Heatmap · Pick a date** | **Search · Filter by tag** | **Share studio · Preview** |
| [![Heatmap · Pick a date](docs/images/memo/year.png)](docs/images/memo/year.png) | [![Search · Filter by tag](docs/images/memo/filters.png)](docs/images/memo/filters.png) | [![Share studio · Preview](docs/images/memo/studio.png)](docs/images/memo/studio.png) |

### One memo, six ways to share it

Choose **Export image** on a memo. Try warm paper for a reading note or a dark background for a late-night thought. These six cards use the same entry. Fonts depend on your device.

| Morning sticky | Pine soot study | Graphite draft |
| :---: | :---: | :---: |
| [![Morning sticky](docs/images/memo/sticky.png)](docs/images/memo/sticky.png) | [![Pine soot study](docs/images/memo/study.png)](docs/images/memo/study.png) | [![Graphite draft](docs/images/memo/graphite.png)](docs/images/memo/graphite.png) |
| **Social poster** | **Midnight monologue** | **Minimal** |
| [![Social poster](docs/images/memo/editorial.png)](docs/images/memo/editorial.png) | [![Midnight monologue](docs/images/memo/midnight.png)](docs/images/memo/midnight.png) | [![Minimal](docs/images/memo/minimal.png)](docs/images/memo/minimal.png) |

### Make a quick change on your phone

| Agenda | Month | Task library | Filter | Search |
| :---: | :---: | :---: | :---: | :---: |
| [![Mobile agenda with a collapsed week strip and overdue tasks.](docs/images/mobile/thumbs/agenda.png)](docs/images/mobile/agenda.png) | [![Mobile month grid with date dots and the selected day's tasks.](docs/images/mobile/thumbs/month.png)](docs/images/mobile/month.png) | [![Mobile task library with task rows and filter entry.](docs/images/mobile/thumbs/library.png)](docs/images/mobile/library.png) | [![Mobile filter popover with status, priority and tag filters.](docs/images/mobile/thumbs/filter.png)](docs/images/mobile/filter.png) | [![Mobile search results with matching text highlighted.](docs/images/mobile/thumbs/search.png)](docs/images/mobile/search.png) |
| **Sidebar** | **Task sheet** | **Full editor** | **Date picker** | |
| [![Mobile companion sidebar with its own date and overdue list.](docs/images/mobile/thumbs/sidebar.png)](docs/images/mobile/sidebar.png) | [![Compact mobile task sheet with title, date, tags and priority.](docs/images/mobile/thumbs/task-sheet.png)](docs/images/mobile/task-sheet.png) | [![Expanded mobile editor with dates, priority, tags, recurrence and parent task.](docs/images/mobile/thumbs/task-editor.png)](docs/images/mobile/task-editor.png) | [![Mobile date and time picker with quick picks and wheel controls.](docs/images/mobile/thumbs/date-picker.png)](docs/images/mobile/date-picker.png) | |

Phone views use Obsidian’s mobile emulator. Memo screenshots show the current development build in a separate sample vault. Released versions may differ.

<details>
<summary>More desktop controls and capture details</summary>

| Side by side | Create a task |
| :---: | :---: |
| [![Side by side](docs/images/desktop/sidebars.png)](docs/images/desktop/sidebars.png) | [![Create a task](docs/images/desktop/task-form.png)](docs/images/desktop/task-form.png) |
| **Filter by date** | **More tasks on a day** |
| [![Filter by date](docs/images/desktop/task-date-filter.png)](docs/images/desktop/task-date-filter.png) | [![More tasks on a day](docs/images/desktop/month-overflow.png)](docs/images/desktop/month-overflow.png) |

Home and Memo run in Obsidian 1.16.2 with 150 sample entries from Flow Lab. Other desktop views use Obsidian 1.15.1. The phone viewport is 390 × 844.

</details>

## From a passing thought to a finished talk

**Monday · Catch the opening line.** On the way to work, a question comes to mind. “If people remember one thing from this talk, what should it be?” Save it in Memo with `#talk`. It lands in today’s daily note. Switch to Chat to jot down examples as they come to you. It’s a running log of your own thoughts.

**Tuesday · Find an hour to write.** Add “Choose three examples” to your meeting notes and give it a time. Day view shows the overlap with your morning call. Drag the task into a free hour after lunch. The revised time sits right beside the discussion that prompted it.

In desktop Day view, recurring previews use your chosen start and end fields, including the creation date. They keep the original times and follow your filters and preview limit. Click a preview or its checkbox to open the original task. Previews are read-only.

**Thursday · Check the rehearsal date.** Group the draft, slides and rehearsal under one project. The Gantt chart shows how much time you’d have to rehearse if the draft slipped a day. If the venue changes your slot while you’re out, find the rehearsal on your phone and move it.

**After the talk · Keep what worked.** Search for `#talk`, browse Timeline by day and send a handful of entries to a retrospective note. The originals stay in your journal. Open Home to see what you finished this week and how much time you spent focusing.

## Try it in Flow Lab

[Flow Lab](example-vault/00%20Start%20Here.md) is a sample course with daily notes, projects and practice tasks. [Download the repository](https://github.com/sustcsugar/obsidian-gantt-calendar/archive/refs/heads/master.zip), unzip it and choose **Open folder as vault** in Obsidian. Select the `example-vault` folder, then install and enable Gantt Calendar in that vault.

Start with the [Plugin Tour](example-vault/Plugin%20Tour.md). Reschedule one task and open the original note to see what changed. Your everyday vault stays separate.

[![A Flow Lab course note alongside its daily timeline](docs/images/desktop/note.png)](docs/images/desktop/note.png)

## Get started

Requires **Obsidian 1.13.0 or later**. Go to **Settings → Community plugins → Browse**, search for **Gantt Calendar**, then install and enable it. See [manual installation and updates](docs/README-advanced.md#install) for other options.

On desktop, click the [purple calendar with three colored bars](brand/compact.svg) in the left ribbon to open Gantt Calendar.

1. Paste the line below into any note. Replace both dates with today’s date.
2. Open the command palette, search for **Gantt Calendar** and choose **Day**.
3. Drag “Choose three examples” to a different hour. Open your note again to see the new time.

```markdown
- [ ] 🎯 Choose three examples 🛫 2026-12-24 09:00 📅 2026-12-24 10:00
```

**Can’t see the task?** By default, Gantt Calendar looks for `🎯 ` at the start of the task, including the space after the emoji. Change or clear that prefix in the plugin’s **Tasks** settings. The Tasks and Dataview plugins are optional.

### Local task snapshot

On this device, each vault caches matching Markdown task lines, line numbers, paths and file revision information by default. The snapshot stays in Obsidian?s local storage. It excludes surrounding paragraphs and is never uploaded by the plugin. Use **Disable and clear local task snapshot** in the command palette to remove it, or **Enable local task snapshot on next scan** to turn it back on. The desktop month view labels partial results while indexing. Wait for indexing to finish before using totals.

## Make it your own

In **Home → Annual activity**, select a month to filter completion history by completion date or see plans by due date (falling back to scheduled date, then start date). Select another month to switch, or select the same month again to clear it.

In **Home → Edit layout**, add multiple copies of a module, configure each one, and drag the handle to move it. Drag the diagonal handle to resize it on a wide desktop. On a phone, the first layout inherits desktop order and then saves separately. **Done** saves the current device layout. **Cancel** discards changes, including a reset. Disable a module to keep its settings. Deleting a disabled module removes only that configuration.

In **Task review**, use the arrows in the title bar to change periods or select the date range to return to the current week or month. Select Total, Completed, Open or Focus minutes on the left to see details for that week or month in a dialog. The daily chart on the right still opens completion records on Home.

A subtle outline separates Home modules. In the desktop editor, dots mark 24-pixel squares. Move a module or drag its right edge, bottom edge or lower-right corner to snap to those dots. All four edges align when editing starts and when the pane changes size. Content rounds up to a whole row, and any spare width stays at the right. Leave space or place modules edge to edge. Hover over, focus or tap the grip in the upper-left corner to reveal Configure and Disable. The floating controls keep the card height unchanged. Cancel keeps the original layout. Done saves the draft. Press Escape while dragging a module to undo that gesture. The module panel opens at the right edge of the current tab. Drag its header to reposition it within the pane. It remembers the position until you leave edit mode. Drop a module into a gap to align it below the cards above it. Increasing the height of a card on the right leaves cards on the left unchanged. On desktop, choose Auto, One column or Two columns on the project board. Long names wrap. The clock can shrink to 240 × 300 px and project boards to 216 px wide (412 px for two columns), rounded up to the next grid line. In completion history, the title, filters and search stay above the list. Resize the module vertically to see more records. Keep scrolling at either end of the list to scroll Home. Task lists show as many whole rows as fit, with page controls only when needed. Choose **Edit layout** in the Home toolbar. Use the same toolbar to toggle the panel, reset the draft, cancel, or choose **Done** to save. Select any module row to add it. Restore disabled modules below the list. Press Escape to close the panel and return focus to its opener. Drag a lower-right corner or focus it and press the arrow keys to resize on desktop.

New installs start Home with today's tasks and a shared focus timer. Existing vaults keep their previous arrangement and startup view. **Follow Home** applies the saved Home filter alongside a card's own rules. Configure filters and task order in the layout editor. Date and period drill-downs are temporary. Focus history uses a single required project and its recorded dates. Memo activity keeps its own filters and masking. During indexing, task previews open the source note read-only. Timers continue when their cards are hidden.

| I want to… | Start here |
| --- | --- |
| Choose where memos go | [Memo settings](docs/README-advanced.md#workspace-and-memo) |
| Review my week or change my focus timer | [Home and focus sessions](docs/README-advanced.md#home) |
| Put a progress chart in a project note | [Project notes](docs/README-advanced.md#project-notes-and-embedded-views) · [Embed examples](docs/README-advanced.md#code-block-reference) |
| Repeat a task or break it into subtasks | [Task formats](docs/README-advanced.md#task-syntax) · [Sample note](example-vault/Projects/Task%20Workbench.md) |
| Sort and filter on my phone | [Mobile guide](docs/README-advanced.md#mobile-guide) |
| Connect Feishu Tasks | [Sync guide](docs/README-advanced.md#feishu-sync) · Turn on **Enable task sync** in Sync settings, then authorize on desktop. Sync defaults to off for new users. Turning it off hides sync details and preserves your settings. A test sync writes real tasks, so back up first and use a separate account. |

[Field guide](docs/README-advanced.md) · [Development](docs/README-advanced.md#development) · [Releases](https://github.com/sustcsugar/obsidian-gantt-calendar/releases) · [Report an issue](https://github.com/sustcsugar/obsidian-gantt-calendar/issues) · [MIT license](LICENSE)

When reporting a problem, include your Obsidian and plugin versions, device and a small example that reproduces it. Remove personal notes and account details first.

## Privacy and network access

Task and project indexes, memo search and link suggestions can list vault paths and read matching notes locally. Copy actions can put text, links, images or a selected token on the system clipboard. Paste uses the content you provide. Keep copied tokens private.

Task sync is off on new installs. Only Feishu Tasks is active. Older Microsoft and CalDAV settings are retained but cannot start requests. Startup makes no immediate sync request. With sync enabled and an authorized account, a positive interval schedules the first run after that interval.

Desktop authorization opens **accounts.feishu.cn** with the app ID, permissions, state and configured callback. The browser returns the code to that callback. The plugin uses HTTPS at **open.feishu.cn** to exchange the code or refresh token with the app ID and secret. Connection tests and list queries use the access token to read account and list data. Manual and scheduled sync can read or send task and list IDs, titles, descriptions, dates, completion and assignees. Test writes and clearing a list change real remote tasks. Protect plugin settings and backups containing saved credentials.

Turning sync off retains settings, cancels timers and blocks new requests and retries. Obsidian controls redirects and in-flight requests. The plugin rejects visible redirects and cannot recall sent data or control redirects followed internally by the host.

Desktop memo capture works independently of sync. The CLI accepts memo text and an optional retry ID. Starting the local HTTP listener manually allows writes on 127.0.0.1 with a temporary token until stopped or unloaded.

<details>
<summary>Roadmap and contributor checks</summary>

## Roadmap

- [x] Explicit parent and child tasks across notes
- [x] Infer subtasks within a continuous Markdown list from spaces or tabs. Explicit `parent` links take priority. Reading adds no IDs or metadata. Gantt remembers nested folds for anonymous parents during the session while their identity and title stay the same. Parents with a `tid` keep their fold state across restarts.
- [ ] Schedule automatically from dependencies

Further directions include nested tags, multiline tasks, Outlook and Feishu calendar subscriptions, Microsoft To Do and CalDAV. See [current tasks](TODO.md) and the [documentation](docs/README.md).

For build instructions, see the [developer guide](docs/README-advanced.md#development). Run the checks relevant to your change.

```sh
npm run verify
npm run test:visual
npm run bench:gantt
npm run bench:browser
npm run check:tasks
npm run check:docs
npm run vault -- create
```

</details>
