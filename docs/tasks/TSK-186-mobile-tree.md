# TSK-186 在移动任务库提供触控树形操作

Status: partial
Priority: P1
Area: 视图
Depends-On: TSK-184,TSK-195
Verification: needs-regression
Related: TSK-174

## 目标与来源

在移动任务库提供触控树形操作

来源 · TSK-174 · M2 C1 C2 C3 C5 C6 C7 S1 S2 P3 · T07 T05

## 验收

操作不串触，热区尽量 44px，长按可查看路径及递归操作，进度数字优先，手机主工作区零缩进且父项箭头位于行尾时的触控可用性通过，重启恢复偏好，减少动态效果生效；行结构与箭头位置由 TSK-195 提供

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → open · 拆票完成，尚未实施。等待前置票验收通过并附证据。

## 实施与验证

[规格与验收矩阵](../plans/2026-12-19-calendar-list-spec.md) · M2 C1 C2 C3 C5 C6 C7 S1 S2 P3 · T07 T05

写入范围包括 MobileLibrary、TaskRows、移动菜单及样式 及对应自动化测试。

验证入口为手机横竖屏搜索、点箭头、勾选、编辑、长按及批量开合。使用隔离合成数据，先记录现状再验证通过条件。将命令、环境、实际结果和未覆盖项回填本页，设备未测须单列。

- 2026-12-19 · open → partial · T07 mobileWorkspace 覆盖移动任务库折叠、长按菜单、排序恢复。尚无手机实测证据。

- 2026-12-20 · partial → partial · 范围修订：本票继续承担触控折叠、行尾箭头热区、长按路径与递归操作、偏好和减少动态效果；紧凑行高、零缩进及箭头移到行尾的位置由 TSK-195 交付，因此最终行尾触控验收依赖 TSK-195。

- 2026-12-20 · partial → partial · 用户反馈移动任务库也将提示移入行内：`MobileRow` 新增 `MobileRowStatus`，分支进度、关系异常、搜索命中片段与隐藏子项按钮统一渲染在 `.gc-mobile__status`，不再出现 `.gc-tree-info` 或任务下方信息行；搜索路径命中不显示来源文件名。`tests/mobileWorkspace.test.ts` 新增孤儿任务提示、无来源文件名和父项 `+N` 展开回归。`npm run verify` 全量通过（12 步，73 套件 929 项）。真实手机触屏与 Obsidian 重载未测，TSK-186 继续保持 partial，等待 TSK-195 结构与真机矩阵。

## 手机紧凑工作区专项交接 · 2026-12-20

- 规格与覆盖 · Q1 Q2 Q5 Q9 · REQ-2 REQ-6 REQ-9 · AC-2 AC-6 AC-9（触控命中、无串触、长按/递归、偏好与减少动态效果部分）。
- 范围修订 · 原验收中的“缩进受限”已由用户 Q2 替代：手机主工作区所有层级统一左缘、零缩进、无父子引用/连接线、无左侧 44px 箭头槽。TSK-195 交付紧凑行与零缩进结构、行尾箭头位置；本票交付并验证行尾箭头的触控折叠、长按路径/递归操作、热区不重叠、复选框/标题/旗帜/标签不串触、进度数字优先、偏好恢复和减少动态效果。`⋯` 中批量展开菜单及搜索/筛选入口由 TSK-147 负责；本票只验证这些操作不破坏触控无串触。
- 写入范围 · `src/ui/components/TreeList.tsx`（仅手机主工作区变体的行尾箭头事件、长按/递归菜单与可访问状态；不改桌面/侧栏）；`src/ui/mobile/MobileLibrary.tsx`、`src/ui/mobile/TaskRows.tsx`（仅触控动作与菜单接入，不重复定义行几何）；`src/styles/components/mobile.css`（仅热区与状态，不覆盖 TSK-195 的行高/缩进规则）；对应测试。共享 `MobileRow` 与手机右侧栏保持现状。
- 公开测试入口 · `tests/mobileWorkspace.test.ts`、`tests/calendarHierarchy.test.ts`（共享树行为回归）、`tests/listProjection.test.ts`（递归/筛选语义回归）、`npm run test:visual`、`npm run verify`；按 [验证清单](../agents/validation.md) 在真实手机验证触摸、长按、取消、旋转、读屏和减少动态效果。
- 可观察验收 · 在 TSK-195 交付的零缩进行上，父项行尾箭头与长按菜单可点，热区不与复选框/标题/旗帜/标签/滚动区域重叠；展开/折叠只改可见行；长按可查看路径并执行递归展开/折叠等操作；点箭头、勾选、编辑、长按互相不串触；叶子不出现箭头空位；进度数字优先显示；横竖屏、取消、多指、旋转后无残留菜单或捕获；重启恢复偏好；减少动态效果下无多余过渡。保留 TSK-174 的 M2 触控回归；共享 `MobileRow` 和桌面/侧栏按 ADR-003 原行为回归。最终必须真机取证，模拟不能替代。
- 真实前置 · 保留 `Depends-On: TSK-184`；新增 `Depends-On: TSK-195`：行尾箭头与零缩进结构必须由 TSK-195 先落地，最终本票的行尾触控验收才能执行。TSK-184、TSK-195 当前分别为 partial、ready-for-agent，故本票继续保持 partial，不能标记就绪或完成。与 TSK-147 共享部分文件时按合入顺序协调，不另造业务依赖。
- ADR 同步 · 需要修订 [ADR-003](../adr/ADR-003.md)：明确手机主工作区是零缩进、无引用/树线、无左侧箭槽、父项箭头行尾的例外；桌面任务视图、侧栏、平板与手机右侧栏继续遵守原文。该 ADR 修订由 TSK-195 在实施变更中同步完成，本轮只改任务票，不修改 ADR。
- 剩余阻塞及解除 · TSK-184 与 TSK-195 完成并附证据，且真机触控/读屏/减弱动画矩阵通过后回填本页。第一动作：在 TSK-195 新结构上补“行尾箭头热区/不串触/长按路径”失败测试，再实施触控调整。

- 2026-12-20 · partial → partial · 本会话实现已合入 `master` 未提交工作区并接入 TSK-195 的紧凑零缩进行：长按状态绑定 `pointerId`，忽略无关指针、多指取消、`pointercancel` 后清理消费状态；行尾箭头菜单在外部点击/Escape 时关闭并归还焦点，递归操作后重置交互，`resize`/`orientationchange` 清理长按、菜单、消费与多指状态；菜单隔离触摸/contextmenu 冒泡，避免触发外层行菜单。新增 `src/ui/utils/useTreeListHost.ts` 承载宿主监听并兼容弹出窗口。触控回归测试通过；`npm run verify` 沙箱外 12 步全通过（73 suites / 952 tests）。保持 partial / needs-regression：真实 Obsidian 手机端的触控、长按、取消、多指、旋转、读屏与减少动态效果仍未取证，TSK-184/195 最终设备验收尚未完成。
