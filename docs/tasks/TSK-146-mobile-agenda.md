# TSK-146 移动日程折叠日历与分区滑动

Status: partial
Priority: P1
Area: 移动端
Verification: needs-regression

## 目标与来源

移动日程折叠日历与分区滑动

来源 · V3

## 验收

选中周、固定六行、日周月滑动、跨月与手势取消

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → partial · 已实现折叠、滑动、日期锚点和跨月归位，待手势实测。

- 2026-12-19 · partial → partial · 2026-12-19 · 修正子元素转移触摸捕获误取消。合成宿主 Chrome 320/390px 实测下拉月历、1 月 31 至 2 月 28 至 3 月 31、列表滑至 4 月 1。430px 列表上下滑动及前一天通过。待实机多指、旋转、边缘手势验收。

## 手机紧凑工作区专项交接 · 2026-12-20

- 规格与覆盖 · Q1 Q9 · REQ-8 REQ-9 · AC-8 AC-9（惯性、手势边界、旋转/取消与减少动态效果部分）。
- 写入范围 · `src/ui/mobile/MobileAgenda.tsx`（去掉纵轴自定义改写 `scrollTop` 的做法，保留横轴切日与月历收展的边界，把纵向滚动交给列表原生滚动）；`src/styles/components/mobile.css`（仅滚动容器、`touch-action`、`overscroll` 与惯性相关规则，不改任务行高度）；`src/ui/mobile/MobileWorkspace.tsx` 仅在日期/滚动位置接线需要时调整；对应测试。不得修改 Obsidian 宿主或自造惯性动画。
- 公开测试入口 · `tests/mobileV3.test.ts`（移动手势模型与日期移动）、`tests/mobileWorkspace.test.ts`（切日、滚动位置与任务库原生惯性回归）、`npm run test:visual`（仅布局）、`npm run verify`；按 [验证清单](../agents/validation.md) 在真实 Obsidian 手机端使用 50+ 合成任务记录快速上甩、慢拖、触摸停止、横竖轴定轴、月历边界、多指、`pointercancel` 和旋转。
- 可观察验收 · 快速上甩松手后列表同向继续滑行并平滑减速，不再立刻停住；慢拖松手不额外漂移；惯性中触摸可停止；纵向惯性不误触横向切日；横滑仍换日；折叠态顶部下拉展开月历，展开态上推先收月历再滚动；点按/长按行操作、复选框、标题、旗帜/标签不受影响；`pointercancel`、多指、边缘返回、旋转后无残留捕获或错位；任务库原生惯性不回归，切日返回保留原滚动位置。此条必须以真机结果为准。
- 真实前置 · 无新增 `Depends-On`；复用本票已交付的折叠日历、跨月与手势基础。与 TSK-195 在列表容器/`mobile.css` 重叠时按合入顺序串行并重跑手势回归，不构成业务前置。
- 剩余阻塞及解除 · 代码可先做，真机惯性证据尚未取得；完成对应真机矩阵并回填本页后关闭。不修改 ADR-003。

- 2026-12-20 · partial → partial · 本会话实现已合入 `master` 未提交工作区：日历任务列表恢复浏览器原生纵向滚动与触控惯性（`touch-action: pan-y`、`-webkit-overflow-scrolling: touch`），普通纵轴不再改写 `scrollTop` 或捕获指针；新增 `agendaTouchGuard.ts`，仅在折叠态顶部下拉展开月历、展开态顶部上推先收起月历时对 `touchmove` 做非被动拦截。横滑切日、跨日滚动位置、`pointercancel`、多指与宿主边缘保护保留。`npm run verify` 沙箱外 12 步全通过（73 suites / 952 tests）。保持 partial / needs-regression：真机惯性滑行、触摸停止、旋转、宿主边缘返回、软键盘与读屏仍未验证。

- 2026-12-21 · partial → partial · 2026-12-20 · 追加宿主侧栏手势隔离验收：手机主工作区日历视图横滑日历或任务列表时不得触发 Obsidian 左右侧栏；在 .gc-mobile__calendar 与 .gc-mobile__track 渲染 data-ignore-swipe=true 以终止宿主侧滑判定，保留插件自身横滑切日/切周/切月、纵向原生滚动与触控惯性、边缘保护、跨日滚动位置和手势取消。真机宿主手势矩阵仍待验收。

- 2026-12-21 · partial → partial · 追加宿主侧栏手势隔离证据：日历与任务列表容器 `.gc-mobile__calendar`、`.gc-mobile__track` 均带 `data-ignore-swipe=true`；已核对本机 Obsidian 客户端包在 `touchstart` 沿触摸目标祖先读取 `dataset.ignoreSwipe` 后退出宿主侧滑判定，插件自身的横滑切日/切周/切月仍保留。`tests/mobileWorkspace.test.ts` 断言容器与后代命中隔离属性且插件横滑仍切日；`npm run verify` 沙箱外 12 步全通过（73 suites / 966 tests，Chrome 159.0.8154.110；lint 0 error / 67 warning；build、test:visual、bench:gantt、bench:browser 均通过）。保持 partial / needs-regression：真机仍需确认左右滑日历或任务列表不再拉出 Obsidian 左右侧栏，并回归竖滑惯性、多指、旋转、边缘返回与不同宿主版本。

## 2026-12-23 · 完成日归组与今天折叠

- 复现 · 合成任务昨天到期、今天完成，旧日程漏列。反向样例昨天完成、今天到期，旧日程错误列入今天。原计算只看截止、计划、开始及区间。
- 行为 · 有完成记录的已完成任务只按完成日归入已完成组，日程、侧栏、滑动预览、进度及日历圆点一致。旧任务缺失完成日时保留排期。取消项排除，逾期逻辑不变。今天或所选日期默认展开，收起时保留计数，另外两组互不影响。
- 自动化 · tests/mobileV3.test.ts 复测跨日、无排期、旧记录、同日未完成圆点优先。tests/mobileWorkspace.test.ts 验证主日程和侧栏独立折叠与完成时刻。与排序、写回共三套 113 项通过。
- 桌面 · 本次未做桌面 Obsidian 手工复测。触屏 · Chrome 模拟 320、390、430px 轻触折叠和恢复通过。待真机复核跨日滑动和侧栏长列表折叠位置。

- 2026-12-25 · 473988a 稳定了手机日程点按回归。e10b372 的[移动工作流](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/runs/51586825942) 成功。真实设备惯性、旋转、多指、取消和边缘返回仍需按原清单验收。
