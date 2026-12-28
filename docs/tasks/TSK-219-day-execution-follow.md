# TSK-219 跟随现在并缩放日视图时间线

Status: done
Priority: P1
Area: 视图
Verification: verified
Closed: 2026-12-27
Related: TSK-215

## 目标与来源

跟随现在并缩放日视图时间线

来源 · R07 / TSK-215

## 验收

待确认验收范围与复现步骤

## 进展

- 2026-12-25 登记。

- 2026-12-25 · in-progress → in-progress · 真实宿主验收（构建 `F6FFE8CA`，`.sugar/outputs/verify/r07-final-F6FFE8CA/REPORT.md`）。A5 跟随与缩放 **62 项通过**：默认 96 px/h、现在线像素 = 分钟 × hourPx / 60、跟随跨 30s 刻度保持 35%、真实滚轮 / PageDown / ArrowUp / Home / End / Space 暂停、恢复回 35%、缩放 64–160 上下限禁用、暂停态缩放锚点误差 ≤ 0.14 分钟、过去 / 未来不跟随不抢位、回今天恢复、忙闲条 / 下一项 / 列表跳转定位。宿主恢复 + 分离窗口 **31/32**（唯一非通过项 Q1 `top≈followTop` 定位正确、`following:false` 为前序 P 段遗留标志，非缺陷）；零交互搬运 **11/11**（宽 leaf 搬入 popout 后缩到 480 → 117 ms 内变抽屉）。配置时区跨日专项 **17/17**（UTC+14 → 配置今天 = 12-26、系统今天为 review；UTC−14 → preview；UTC+0 与 UTC+5:45 同日 → execution、现在线与基线同一像素；恢复 null）。前轮台账所列「跨日跟随与现在线宿主未验」已由本轮关闭。记录：TSK-219 跟随 / 键盘 60/62 中 2 项为 21:5x 时点「现在」靠近画布底、跟随位置被钳制在 maxTop，R07-06 明确允许钳制，同一脚本 18:xx 为 62/62，非缺陷。D5 修复后切主题时缩放与暂停跟随保留（见 TSK-218），待宿主复验。未验：真实触控 / 触控板惯性滚动未在真实硬件实测。

- 2026-12-27 · in-progress → done · 终验关闭（证据汇总 `.sugar/outputs/verify/r08-d5d7-82F04D29/REPORT.md` §6）。通过条件逐条对证据：跟随 / 缩放 / 键盘 62 项、宿主恢复 + 分离窗口 31/32（唯一非通过为前序段遗留标志）、零交互搬运 11/11、配置时区跨日 17/17（`r07-final-F6FFE8CA/re219`、`tz`）；D5 修复后缩放 128 与暂停跟随跨明暗主题双向保留（本轮 `82F04D29`，`d5/results-d5.json`）。范围外：真实触控 / 触控板惯性滚动硬件。

规格 · [R07](../plans/2026-12-25-desktop-day-execution-spec.md) · [ADR-004](../adr/ADR-004.md)

## 验收与通过条件

覆盖 R07-06、R07-A5（跟随和缩放）。在现有日视图打开今天，默认 96 px/小时且把现在定位到可视高度约 35%。分别用滚轮、触控或键盘滚动暂停跟随，时钟推进时保持浏览位置；恢复后重新定位。程序定位不误触暂停，缩放保住锚点，过去/未来不跳到现在。画布端点和拖动落点在不同缩放下仍对应相同时间。

公开入口为日视图跟随、定位与缩放控件。扩展 [日视图挂载测试](../../tests/dayViewNarrowLayout.test.ts)，回归 [时间线手势测试](../../tests/timelineGestures.test.ts)。以模拟时钟和可测滚动容器验证上述结果。

## 实现与写入范围

负责日视图的滚动状态、缩放变换、日视图样式和对 [DayTimelineCanvas](../../src/ui/views/week/DayTimelineCanvas.tsx) 的局部参数传递。周视图、宿主侧栏画布保持当前参数默认值。若与 TSK-218 并行，分别限于画布与跟随和主外壳，DayView 根节点、公共测试及样式改动顺序合并。

## 前置和解除条件

无功能前置，现有日画布和滚动容器即可验收，待 TSK-218 集成时复验。缩放范围和跨重启持久化待核对，首轮可使用可逆的运行时参数。

- 2026-12-25 · ready-for-agent → in-progress · 2026-12-25 接入记录（由 TSK-218 布局与集成负责人写入，未改动本票的 dayFollowZoom.ts、useDayFollowZoom.ts 及其专测）。本票模块已接入 DayView 与日画布：useDayFollowZoom 成为滚动位置与 hourPx 的唯一来源，DayView 删除了原竞争的 useLayoutEffect 滚动；DayTimelineCanvas 新增可选 hourPx 并统一块位置、画布高度、当前时间线、拖放与悬停换算，缺省回退 HOUR_PX 故周视图与宿主侧栏不变；工具栏提供缩放（64–160，步长 16）与回到现在入口，滚动容器可聚焦以支持键盘暂停。按本票验收条款的复验结果：默认 96 px/小时且今天把现在定位到可视高度约 35%（原子采样误差 ≤2px）；wheel 与键盘主动输入暂停跟随，时钟推进 30 分钟位置不变；恢复后重新定位；跟随时以现在为锚、暂停时以浏览位置 35% 处为锚缩放，锚点误差 ≤1 分钟；忙闲条跳转暂停并定位；过去与未来不跟随、不跳到现在且控件禁用；时钟越过午夜后停止跟随；拖放在 64/96/128/160 四种缩放下同一像素行对应同一时刻；缩放后时间刻度与画布等高对齐。自动化：新增 tests/dayCanvasZoom.test.ts 8 例、挂载测试 follow and zoom 5 例；全量 jest 117 套件 1350 用例通过（含本票专测）。浏览器替代验收 83 项 0 失败。接入时修复了两个与本票相关的缺陷：每小时像素的 CSS 变量原挂在画布上致沟槽刻度读不到而堆在顶部，改挂共同父容器；缩放按钮未继承工具栏最小高度而塌成 6px。说明：验证过程中曾因模拟时钟下 page.click 与 page.focus 的 scrollIntoView 副作用误判 3 条为缺陷，改用不滚动的 DOM 触发后转绿，hook 逻辑未改动。剩余：真实 Obsidian 宿主的真实滚轮与触控惯性滚动、休眠唤醒、分离窗口与跨重启缩放记忆均未实测；缩放范围为可逆运行时参数。故状态推进为 in-progress，Verification 记为 needs-regression，待真实宿主验收后再定。

- 2026-12-25 · in-progress → in-progress · 2026-12-25 D4 修复：真实宿主独立验收（`.sugar/outputs/verify/r07-host-219/run3/REPORT.md`）在 Obsidian 1.15.1 分离窗口内发现 D4（P2）：popout 内 resize / focus / visibilitychange 监听与跟随计时器滞留主窗口，调整 popout 大小、最小化还原或刚搬入时「现在」不回到 35%，最长偏离 30s；对照探针证实向主窗口派发 resize 反而能驱动 popout 重定位。根因与 TSK-218 的 D2 同一模式：Obsidian 搬运 leaf 不重建 React 树，scroller 引用不变，useDayFollowZoom 的三个窗口级 effect 只在首次运行时从 ownerDocument 求值一次。修法与 218 对齐：hook 新增可选入参 doc（缺省回退 scroller.ownerDocument），由 doc 解析出所属窗口 win；跟随计时器改登记在 win 上并在同一窗口清理，resize 监听与 focus 监听绑到 win、visibilitychange 绑到 doc，三个 effect 均以 doc / win 为依赖，搬运后先解绑旧窗口再绑新窗口；另增「跨窗口搬运」effect，doc 变化且仍为今天并在跟随时立即补一次定位，解决 Q1 瞬态（搬运使视口 385→347 后要等下一个 30s 刻度才归位），该 effect 以 followingRef 判定，暂停跟随时搬运或还原窗口都不抢位置。DayView 传入已有的 viewDoc（一行接入）。先红后绿：专测 src/ui/views/__tests__/dayFollowZoom.test.ts 新增「分离窗口」7 例——D4 对照探针（popout resize 生效、主窗口 resize 不再响应）、搬入即定位不等刻度、移回主窗口后旧窗口监听与计时器全部撤除且主窗口重新生效、暂停跟随下搬运与 popout 的 resize / focus / visibilitychange 都不抢位置且恢复后才定位、分离窗口内 focus / visibilitychange 按当前时间重定位而主窗口不响应、同文档多次重渲染不重复注册（每个事件 1 监听、1 计时器）、在分离窗口内卸载清理干净。修复前 7 例全红；局部回退 resize effect 的 win 依赖后 4 例转红（其余 3 例由 focus / 搬运 effect 分别守住），证明各用例独立有效。测试侧修正三处非产品问题：裸 scroll 在程序定位处会被正确视为程序定位故改用 WheelEvent 暂停；mount 返回的是首次渲染的 api 快照故改读模块级 api；jsdom 的 createHTMLDocument 文档 hidden=true（prerender）而真实可见 popout 为 false，桩按真实情形覆盖。连带补全 TSK-218 专测 tests/dayLeafNarrow.test.ts 的 popout 窗口桩（原仅有 ResizeObserver，缺 addEventListener / setInterval 与文档级 addEventListener / hidden），否则 DayView 把 viewDoc 传给跟随 hook 后该桩抛 TypeError；仅改测试桩，未改 218 产品代码。证据：全量 jest 118 套件 1371 用例通过；tsc 通过；lint 0 错误 49 警告与基线一致，本票文件 0 警告；check:rules 通过；build 通过（隔离 TEMP 与 esbuild 副本），新 main.js `6714BEF360FBB453FB3237483C326B8B3C61C883431A44DD2079506DDE7FA09F`（由 `8B87FEE1…` 变化，+87 字节），styles.css `5CACA6818A4455B96A34BF8266492AF39949595774236A0049D872F97FD896D0` 不变；产物中跟随计时器已是 `win.setInterval`（裸 window.setInterval 的 8 处属其他模块）。跨重启缩放记忆核对：不属本票硬性验收——规格 frontmatter 将「缩放偏好的记忆范围」列为归 TSK-215 的遗留项，正文 R07-06 只要求默认 96、可缩放、保锚点，本票前置条款明确「首轮可使用可逆的运行时参数」，ADR-004 未涉及；run3 报告「记录为事实、不计缺陷」口径正确。实现持久化需改设置类型、常量与双语文案并属产品决策，不在本票范围，留给 TSK-215 裁定。未做：真实宿主复验（由独立代理用 run3 的 verify-219-popout-recovery 与两个 binding 探针对新构建重跑，预期 Q1、Q9 转绿且 probe-resize-binding 第 4 步主窗口 resize 不再影响 popout），故 Verification 维持 needs-regression。

- 2026-12-25 · in-progress → in-progress · D4 真实宿主复验结论：独立验收在 Obsidian 1.15.1 以构建 `127BA7E6…AD24BB0` 复验（`.sugar/outputs/verify/r07-host-219/run4b-127BA7E6/REPORT.md`），D4 已修。决定性探针由 run3 的 ❌ 全部反转为 ✅：搬入 popout 即归位（`1120≈1121.1`，run3 为 `1087≠1102`）；popout 真实 resize 后归位（`1168.67≈1169.8`，run3 为不动）；向主窗口派发 resize 不再驱动 popout（run3 为重定位，即监听曾滞留主窗口）；popout 最小化→还原归位（`1142≈1143.2`）。verify-219-popout-recovery 完整 32/32（含宿主恢复 P0–P4），D4 专项 17/18：移入即刻跟随（≤600ms，dev −0.4）、popout 变高/变矮跟随时均归位、暂停态下 popout resize / 最小化还原 / focus / visibilitychange 均不恢复不抢位置、跟随态最小化跨 tick→还原归位、跟随态主窗口派发 resize 不影响 popout（`mainDispatchMovedPopout:false`）、暂停态移入 popout 位置完整保留（`810` 不变）。唯一 ❌ 为 M13「暂停态移回主窗口」，归因为工具假象而非缺陷：`workspace:move-to-main-window` 在 1.15.1+CDP 环境对插件 leaf 不生效，宿主无反向 API，工具兜底关闭 popout 后重开 leaf 会重建 React 树使 following 回初始 `true`；暂停态移入 popout 已在真实宿主证实不抢位置（P1、M12），移回方向不抢位置仅有 jsdom 证据（src/ui/views/__tests__/dayFollowZoom.test.ts 的「移回主窗口后…」与「暂停跟随时搬运…」用例）。结合 run3 的主流程 62/62，本票验收条款「跟随、定位与缩放」在真实宿主的条款现已全部通过。结论与边界（按真实标准，不虚报）：Verification 维持 needs-regression 而不标 verified，以下未覆盖范围明确移交 TSK-215 终验汇总——(1) Obsidian 1.16.2（用户实例实际版本）未实测；(2) 纯搬运方式「移回主窗口」在本环境无法验证，需人工或 1.16.2 环境补做；(3) 真实触控/触控板惯性滚动未在真实硬件实测，仅 jsdom 覆盖 touchmove；(4) 午夜跨越真实宿主无法等待，仅 jsdom 覆盖；(5) 休眠唤醒仅在主窗口实测（P0–P4），popout 内的最小化/还原不等同于系统休眠。跨重启缩放记忆：已核对不属本票硬性验收——规格 frontmatter 将「缩放偏好的记忆范围」列为归 TSK-215 的遗留项，R07-06 只要求默认 96、可缩放、保锚点，本票前置条款明确「首轮可使用可逆的运行时参数」；是否持久化属产品决策，交 TSK-215 裁定，若决定实现需另开票并补「重开 Obsidian 后 hourPx 保留」的宿主验收。Status 维持 in-progress：功能交付已完整，剩余仅为验收汇总，归档待 215 的 R07-A8 终验达标后进行。
