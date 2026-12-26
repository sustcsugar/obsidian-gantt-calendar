# TSK-222 日视图专注联动 · 接线说明

本系列只交付 `DayExecutionFocus*` 模块与专测，不改共享接线、`DayView`、注册表、语言包、
台账和构建产物。共享接入代理按下面顺序接线即可；所有公开入口均从
`src/ui/views/DayExecutionFocus.ts`、`DayExecutionFocusHook.ts`、`DayExecutionFocusPanel.tsx`、
`DayExecutionFocusSettlement.ts` 导出。

## 1. 创建并持有控制器（main.ts）

在 `this.pomodoro = new Pomodoro(...)` 之后、调用 `wireDayExecutionSlots` 之前创建一次：

```ts
import { createDayExecutionFocusController } from './src/ui/views/DayExecutionFocus';

this.dayExecutionFocus = createDayExecutionFocusController({
	clock: this.pomodoro,
	storage: this.app, // 复用 app.loadLocalStorage / saveLocalStorage 保存「会话 → 任务稳定键」
	// 可选：为关联会话补 Home 项目范围
	// projectIdForTask: (task) => membership(task, this.projects.snapshot()) 的 project id,
});
this.unwireDayExecution = wireDayExecutionSlots({
	settings: this.settings,
	focus: this.dayExecutionFocus.source, // 实现 DayExecutionFocusSource
});
// 区块注册方式见第 3 节；onunload 时 controller.dispose()（不要 stop 会话，会话归 Pomodoro 持有）
```

`source(context)` 只返回已关联的当前活动会话；Home 手动计时或未关联会话返回 `undefined`。
关联优先 `stableId`（`executionKeyOf(task)`），重启后 stableId 重新分配时以
`filePath:lineNumber` 兜底；绝不按标题/项目匹配，同名跨文件任务互不影响。

## 2. 让 TSK-220 选择面板响应专注变化（共享接入必做）

`wireDayExecutionSlots` 现有的 `focus` 回调只在选择面板自身重渲染时求值；控制器
`start/pause/resume/stop` 后 DayView 不会自动重渲染，选择面板会继续显示旧的固定/自动项。
需要让选择槽订阅控制器（控制器已提供 `subscribe` / `getSnapshot`）：

- 推荐：在 `DayExecutionSelectionSlot.tsx` 顶层无条件调用
  `useDayExecutionFocusLink(controller, context)`（`DayExecutionFocusHook.ts` 已导出；无控制器时传 `undefined`），
  或接受 `controller` 后调用 `useSyncExternalStore(controller.subscribe, controller.getSnapshot)`；
  并把得到的 `link` 传给 `useDayExecutionSelection({ focus: link })`。
- 也可只加订阅版本号触发重渲染、继续用 `overrides.focus(context)` 读取关联。

这样 R07-A1 的「开始/暂停专注仍优先于固定、结束后回到固定」在真实界面即时生效。
`tests/dayExecutionWiring.test.ts` 与 `src/ui/views/__tests__/DayExecutionFocusIntegration.test.ts`
分别守卫接线与带订阅后的行为。

## 3. 执行面板入口（二选一，避免重复按钮）

**A. 嵌入当前事项卡片（推荐，能拿到固定/自动解析后的当前项）**

在 `DayExecutionSelectionSlot.tsx` 的 `CurrentCard` 操作区渲染：

```tsx
<DayExecutionFocusTaskControls
	controller={controller}
	context={context}
	task={item.task}
/>
```

`DayExecutionFocusTaskControls` 已包含：实际专注累计读法、开始/暂停/继续/结束、占用提示
（关联其他任务时不重复开始、不干扰会话），以及「完成事项」按钮（复用
`updateTaskCompletion`，写回成功才结算；失败保留会话并提示重试）。若卡片已有自己的完成按钮，
传 `showComplete={false}` 并改用 `completeTaskAndSettleFocus` 或成功回调后
`controller.settleAfterWriteback(task, { ok: true })`。

**B. 独立区块（不改选择卡片）**

```ts
import { registerDayExecutionFocusSlot } from './DayExecutionFocusPanel';
const unregisterFocus = registerDayExecutionFocusSlot({
	controller,
	// 可选：传入含固定态的当前项解析，缺省按自动规则（不含 TSK-220 的 pin 状态）
	currentTask: (context) => /* 当前事项 */ undefined,
});
```

区块 id 为 `day-execution-focus`，默认 `order: 15`，今天执行模式或已有活动关联会话时显示；
过去/未来只显示已启动会话状态入口（R07-08）。若已用 A 嵌入并保留独立区块，请给独立区块传
`when: (context) => controller.hasActiveSession()` 以避免闲置时出现第二组开始/完成按钮。
日记内容区由 DayView 隐藏执行面板时，同一会话仍由专注服务持有；如需在日记里也显示状态卡，
可在日记面板顶部嵌入 `DayExecutionFocusStatus`（它只订阅控制器，不触发新的会话）。

## 4. 完成入口与排程面板

- `DayExecutionSchedulePanel` 注册处传 `onCompleted: (task) => controller.settleOnCompleted(task)`
  （或 `bindDayExecutionFocusCompletion(controller)`）。`onCompleted` 只在既有写回链路成功后调用；
  其他入口若自行调用 `updateTaskCompletion`，成功后再调用 `controller.settleAfterWriteback(task, { ok: true })`，
  失败不得调用。需要「写回成功即结算、刷新失败不回滚」时直接使用
  `completeTaskAndSettleFocus({ app, task, enabledFormats, refreshFile, refresh, controller })`。
- 提前结束使用 `clock.stop()`：记录留在 `records` / 日记（`summary.status: stopped`、
  `actualDurationMs` 为实际不含暂停时长），`sessions` 仍只含完整番茄，不虚计；Home 现有
  完整轮次统计不变，历史 `RoundLog` 已显示实际时长。`controller.actualFocusMsForTask(task, dayKey)`
  可按任务回读已保存的实际专注（含提前结束）。
- 共享的完成入口（日视图时间块 TaskCard 复选框、周/月/甘特等）若未经过上述封装，接入代理
  需在写回成功后补一次 `controller.settleAfterWriteback(task, { ok: true })`；当前系列不修改
  这些共享文件。

## 5. 样式与构建

在 `src/styles/main.css` 的 `day-projects.css` 之后加 `@import "DayExecutionFocus.css";`
（全部使用 `[data-day-focus-*]` 属性选择器，不新增 BEM block），由共享接入代理统一构建
`styles.css`/`main.js`。`DayExecutionContext.doc` 已是 `Document | null`；本系列 hook 以
它为依赖在分离窗口间重绑计时器与 `visibilitychange` 监听并清理旧窗口，无需额外接入。

## 6. 验收补充

本系列专测覆盖：控制器稳定关联/单一会话/重启/同名/提前结束/重复结算；合成笔记写回成功与
失败、连续提交；面板状态与任务控件；`context.doc` 跨窗重绑；DayView 接线（含日记切换与
Home 暂停/继续同一会话）。仍未做：真实桌面 Obsidian 宿主与 Home 专注历史界面复核、共享完成
入口（TaskCard 等）接线、以及共享测试文件 `tests/focusJournal.test.ts`、`tests/home.test.ts`、
`tests/dayViewNarrowLayout.test.ts` 的扩展（按本任务范围未改共享文件，交由父票/接入代理补充）。
