# TSK-197 手机任务完成确认与退场动画

Status: partial
Priority: P1
Area: 移动端
Related: TSK-195,TSK-147,TSK-146
Verification: needs-regression

## 目标与来源

手机主工作区与移动端侧边栏任务完成后的确认与退场动效：先看见复选框打勾和对号，再让当前行收起并由下一行上移覆盖，最后从列表移除。侧边栏保持共享行高，不切换为 44px 紧凑行；共享 MobileRow 无 Provider 时保留直接写回兼容路径。

来源 · 移动端 V3 · TSK-195/TSK-146/TSK-147 · 用户手机实测反馈 2026-12-20/2026-12-21

## 验收

手机主工作区与移动端侧边栏勾选任务时先立即显示已勾选与对号并阻止重复提交；写回成功且该行会离开当前投影时短暂停留后整行收起、下一行上移接管空间再移除；侧边栏继续使用共享行高（`data-compact-rows=false`）并以可变高度收起行，不套用主工作区紧凑行；失败恢复未勾选并提示；减少动态效果直接采用最终状态；日历和任务库未排期/逾期播放退场，任务库全部保留完成行；取消完成不播放退场；周期任务源行退场且新实例保留；日期、模式、任务库切换或卸载清理计时器与过期写回；不改变桌面与共享 MobileRow 的默认行高

## 进展

- 2026-12-21 登记。

- 2026-12-21 · needs-triage → in-progress · 开始实施：新增完成状态协调器（乐观勾选、写回确认、停留、退场、失败恢复与清理），并在日历容器上隔离宿主侧栏横滑。

- 2026-12-21 · in-progress → partial · 已实现手机完成确认与退场：`MobileCompletion.tsx` 协调乐观勾选、写回确认、180ms 停留、220ms 整行收起、失败恢复及切换/卸载清理；`MobileRow` 接入勾选/对号状态并阻止重复提交；`mobile.css` 收起紧凑行和树项，减少动态效果时直接采用最终态。`tests/mobileWorkspace.test.ts` 覆盖立即勾选、停留后收起再移除、重复点击、失败恢复与单次提示、减少动态效果、任务库全部/未排期/逾期 tab、模式与日期切换清理、过期写回、周期任务、200+ 虚拟列表及 CSS 过渡媒体条件。`npm run verify` 沙箱外 12 步全通过（73 suites / 966 tests，Chrome 159.0.8154.110；lint 0 error / 67 warning；build、test:visual、bench:gantt、bench:browser 均通过）。保持 partial / needs-regression：尚待真实 Obsidian 手机端验收勾选/对号后 180ms 停留、220ms 行收起与下一行接管、树层级与周期任务、200+ 虚拟列表、写回失败恢复、iOS/Android 减少动态效果；Chrome 视觉套件尚未覆盖该手机退场动效。

- 2026-12-21 · 侧栏补齐完成退场：`MobileWorkspace` 让侧栏完成动作进入协调器；`AgendaList` 增加默认 `display:contents` 的行壳，侧栏用单行网格轨道从内容高度收到 `0fr`，保持共享行高且不改为紧凑行；`tests/mobileWorkspace.test.ts` 覆盖侧栏立即勾选、180ms 停留、220ms 收起移除、写回失败恢复与单次提示、减少动态效果直接采用最终态、切换日期清理退场及 CSS 过渡媒体条件。

- 2026-12-21 · 侧栏验证：`npm run verify` 沙箱外 12 步全通过（73 suites / 971 tests，Chrome 159.0.8154.110；lint 0 error / 67 warning；build、test:visual、bench:gantt、bench:browser 均通过）。保持 partial / needs-regression：尚待真实 Obsidian 手机端验收侧栏共享行高（含换行高行）的 180ms 停留、220ms 网格轨道收起、下一行接管与 iOS/Android 减少动态效果。
