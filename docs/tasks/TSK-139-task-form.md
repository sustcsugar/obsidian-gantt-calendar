# TSK-139 重设计快速创建与完整编辑任务面板

Status: partial
Priority: P1
Area: UI
Verification: needs-regression

## 目标与来源

重设计快速创建与完整编辑任务面板

来源 · V6 面板确认

## 验收

复用 TSK-138，快速创建与连续创建、编辑属性、重复规则及关闭保护通过合成任务回归，桌面与触屏验收

## 进展

- 2026-12-18 登记。

- 2026-12-18 · needs-triage → partial · 创建、编辑与属性浮层已接入。合成笔记覆盖批量中断、冲突、撤销和周期结束。待全量自动化和 Obsidian 桌面、触屏验收。

- 2026-12-18 · partial → partial · 基于 d1b6cfc 工作区，Git Bash npm run verify 全部通过，64 套 818 项单测，含父任务预选、批量中断重试、重复任务与写回保护。Chrome 模拟宿主 1140px 及 360px 实测属性浮层、输入快捷操作、同字段冲突保留草稿及完成预览和写回。尚未在真实 Obsidian 桌面及触屏设备核验主题、软键盘、读屏和重复规则跨插件兼容性。

- 2026-12-21 · partial → partial · 定位并修复任务表单输入时重复读取任务缓存：组件渲染阶段直接调用 cache.getAllTasks()，导致每次输入任务描述都触发缓存读取与日志；改为按 cache/tasks 依赖 useMemo 复用，并用 useMemo 过滤子任务候选。新增创建、编辑输入不重复读缓存且只在保存时写回的回归测试。npm run verify 全量通过（73 套 973 项单测，lint、构建、视觉与基准均通过）；尚未进行 Obsidian 桌面与触屏人工验收。

- 2026-12-22 · partial → partial · 修复手机编辑任务时点击描述输入框、软键盘弹出后底部抽屉被键盘完全遮挡，只剩覆盖全屏的灰色遮罩：根因是移动端抽屉规则 `align-items:flex-end;padding:0` 的优先级高于既有 `gc-kb-open` 顶部对齐补偿，键盘高度从未作用于抽屉。`src/ui/components/Modal.tsx` 在 visualViewport 缩小时额外写入 `--gc-kb-bottom` 键盘高度；`src/styles/components/mobile.css` 新增更高优先级的 `gc-kb-open` 手机抽屉规则，用 `padding-bottom` 把抽屉抬到键盘上沿，并把面板 `max-height` 钳到可视视口。桌面顶部对齐与 Android 布局视口缩放路径不变。新增键盘补偿与 CSS 优先级回归测试；390×800 静态预览实测面板底边停在 320px（即 800−480 键盘高度），描述框与按钮可见。`npm run verify` 全量 12 步通过（76 suites / 982 tests；lint 0 error / 64 warning）。保持 partial / needs-regression：待真机 iOS/Android 软键盘、安全区与旋转验收。

- 2026-12-22 · partial → partial · 定位并修复手机编辑任务时属性面板（标签/优先级）打开后整屏变灰：灰色层不是 React Modal 遮罩、inert 或键盘补偿，而是原生 `<dialog>` 的 `::backdrop`（`var(--background-modifier-cover)`）在 top layer 覆盖了编辑抽屉；移动端属性面板改为透明遮罩并补向上阴影，保留 `showModal` 的焦点约束与点击面板外关闭。新增 `tests/mobileWorkspace.test.ts` 行为测试（polyfill `showModal`/`ResizeObserver` 打开优先级面板并断言移动端 backdrop 规则）；`npm run verify` 全量 12 步通过（76 suites / 983 tests；lint 0 error / 64 warning）。保持 partial / needs-regression：待真机 iOS/Android 软键盘、标签搜索键盘、安全区与旋转验收。

- 2026-12-22 · partial → partial · 按用户反馈重设计手机标签/优先级属性面板右上角 Cancel/OK：从主题的大圆角胶囊改为 38px 高、8px 圆角、1px 边框的 Obsidian 风格圆角矩形，OK 用强调色实心，Cancel 用次级底色，焦点态改为 2px 半透明强调色外环，去除粗边框与胶囊感。新增 `tests/mobileWorkspace.test.ts` CSS 断言（圆角、1px 边框、高度、无 999px/50%、focus-visible 外环）；`npm run verify` 全量 12 步通过（76 suites / 984 tests；lint 0 error / 64 warning）。保持 partial / needs-regression：待真机浅深色主题与触屏验收。

- 2026-12-22 · partial → partial · 按用户反馈把手机编辑任务的优先级设置从属性面板改为自定义下拉菜单：点击优先级按钮在按钮下方弹出 `role=menu` 浮层，6 个 `menuitemradio` 选项复用 Obsidian 风格下拉容器，移动端 44px 行高、8px 圆角、14px 字号，选中项带勾，不使用系统 select。点击外部、Esc 或选择后关闭并把焦点还给触发按钮；`quickField=priority` 自动打开同一菜单。新增 `src/ui/modals/PriorityMenu.tsx`、`tests/mobileWorkspace.test.ts` 行为测试（打开/选中/关闭/aria）与 CSS 断言；`npm run verify` 全量 12 步通过（76 suites / 985 tests；lint 0 error / 64 warning）。保持 partial / needs-regression：待真机浅深色主题、触屏与键盘验收。

## 手机键盘遮挡复盘

2026-12-22 · 任务描述获得焦点后只剩灰色遮罩。用户截图中键盘顶边约在 512 CSS px，主工作区标题也被截断。截图无法提供实际 WebView 尺寸或事件序列。以下是可复现的故障路径和修复边界。

### 调用与布局

1. [TaskRows](../../src/ui/mobile/TaskRows.tsx) 点击非虚拟任务正文，调用 openEditTaskModal 并允许编辑正文。经 [modalHost](../../src/ui/modals/modalHost.ts) 和 ModalProvider 挂载 [TaskFormModal](../../src/ui/modals/TaskFormModal.tsx)。编辑模式打开时不自动聚焦描述框。
2. 描述为受控 textarea，聚焦本身不打开标签对话框。只有保存中、确认放弃或属性层打开才将表单滚动区设为 inert。输入法组词时跳过 Enter 提交。原生 dialog 的 backdrop 属于属性选择路径，在只有描述框聚焦的测试中没有打开的 dialog。
3. [Modal](../../src/ui/components/Modal.tsx) 把遮罩传送到 body。固定定位遮罩铺满布局视口，灰色来自背景遮罩。移动抽屉靠底对齐。实查 Obsidian 1.15.1 的 app.css，移动端用 --keyboard-height 缩小 .app-container，动画期间还有例外。body 下的抽屉不在那个容器里，不会随其自动缩短。
4. 旧算法只在 innerHeight − visualViewport.height − offsetTop 超过 120px 时应用补偿。当宿主报告键盘高度且 WebKit 仍报告原尺寸时，差值为零。窗口平移时差值也可能低于阈值。之前的测试只查变量和 CSS 声明，未测实际位置。此前处理属性遮罩、提高键盘样式优先级都不能解决该路径。

### 修复与证据

- [移动样式](../../src/styles/components/mobile.css) 由手机任务表单显式标记抽屉，直接继承宿主键盘变量，即使 WebKit 没有发 resize 也会重排。WebKit 可视窗口的上下边界随 resize 和 scroll 更新。底部留白取 0、宿主键盘高度减顶部偏移、布局高度减可视窗口下沿三者最大值。两路重叠时不累加；宿主变量缺失时回退到可视窗口。保留安全区，面板受可用高度限制，短屏使用内容区滚动。关闭时卸载监听并清理变量，桌面普通弹窗保留 120px 阈值。任务解析、保存及并发保护未变。
- 先在 [浏览器回归](../../scripts/browser.mjs) 用合成 Early 任务打开真实编辑组件。402×874，宿主键盘 362px、可视窗口尺寸不变。修复前描述框 685–729，面板底部 874，完全落在 512 以下。修复后描述框 323–367，面板底部 512。覆盖双信号、仅 WebKit、顶部偏移 280、键盘收起、输入与焦点保留、极短窗口滚动到保存。[组件测试](../../tests/mobileWorkspace.test.ts) 复现顶部偏移 400 后剩余 80px 被旧阈值丢弃。
- Windows Obsidian 1.15.1 独立合成库，官方 app.emulateMobile(true)，浅色、402×874。向宿主模拟注入 362px 和 472px 键盘高度，描述框分别为 319–363 和 209–253，保存按钮为 449–493 和 339–383。收起后面板底边恢复 874，输入焦点保留。模拟数据不能证明原 iPhone 的实际事件顺序。
- 依据 [Apple 键盘布局指南](https://developer.apple.com/documentation/uikit/adjusting-your-layout-with-keyboard-layout-guide) 动态跟随遮挡范围。UIKit 接口仅适用于原生应用。插件使用 [WebKit Visual Viewport](https://webkit.org/blog/9674/new-webkit-features-in-safari-13/) 及宿主 CSS 实测值。Obsidian 的 --keyboard-height 属于当前样式实现，不能当作跨版本保证。[Obsidian 移动开发指南](https://docs.obsidian.md/plugins/mobile) 给出模拟入口和 iOS 远程检查条件。
- 待 iPhone 实机复核。按[验收清单](../agents/validation.md#移动端)复测，特别是截图中的第三方九宫格和候选工具栏。若仍异常，使用 Mac Web Inspector 比较聚焦前、键盘动画结束、收起三时点的 innerHeight、visualViewport.height/offsetTop、遮罩计算出的 --keyboard-height 和输入框边界，只记录几何值，不收集笔记内容。
- 最终构建复验 · 展开表单后可视高度 254px 时，滚动到保存按钮后边界为 192–236px，收起键盘保留中英文草稿。宿主模拟截图保存在本地 artifacts/mobile-editor-keyboard.png。npm run verify 12 步全过（artifacts/verify-full.json，08c73113-f307-4d18-91a4-06ac5c945369，76 套 1001 项，lint 0 错误 64 警告）。体验库三个产物与根目录哈希一致。保留 partial / needs-regression。

### 2026-12-23 · 描述框聚焦时的灰块和整面板上移

- [浏览器回归](../../scripts/browser.mjs) 使用合成 Early 任务。前一版只核对静止位置，模拟样式未定义宿主遮罩色，且禁用了过渡。补上主题遮罩和动画后，实测宿主遮罩透明度 0.4 时编辑遮罩为 0.32，面板没有滑动过渡。另一个可复现路径是布局高度从 874 缩至 512 且宿主仍报告 362px，面板底边又被推到 150，留下 362px 空隙。无法从反馈单独判定设备采用哪条路径。
- 手机任务创建和编辑共用透明点击层，保留点外关闭与草稿保护。[Modal](../../src/ui/components/Modal.tsx) 在同宽下记录布局已经缩短的高度，宽度变化重建基准。[移动样式](../../src/styles/components/mobile.css) 从宿主高度扣除布局缩短和可视区上移量，再与可视区下方遮挡取较大值。面板底部对齐，按剩余遮挡整体平移，默认过渡 200ms。布局已缩短、视口已平移或开启减少动态效果时直接跟随。底部安全区不再随聚焦突然消失。可用高度不足时仍限制高度并允许内部滚动。
- 设备验收补充 · 检查点描述前、键盘过渡中、输入法候选栏变化后及收起时的工作区亮度、面板上沿和下沿。空间足够时，描述框、保存按钮、面板上下沿等距移动，面板与键盘之间没有额外空带。用外接键盘聚焦时不应凭空上移。桌面弹窗继续使用原遮罩和键盘阈值。
- 自动化 · npm run verify 全量 12 步通过（b938c1d4-6082-42d2-8ddc-4397ea7819a5，76 套 1001 项，lint 0 错误 64 警告），node scripts/check-evidence.mjs 通过。Chrome 检查透明背景、动画中间帧、34px 安全区、布局部分缩短至 700 或完全缩短至 512、可视区平移、减少动态效果、短屏滚动、焦点和草稿。体验库三份产物与根目录一致。
- 桌面 · Chrome 桌面网格回归通过。另用本机 Obsidian 1.15.1 样式在 Chrome 合成移动宿主检查浅深色、362/472px 键盘与点外关闭。未在 Obsidian 桌面手工验收。
- iOS 模拟 · 独立 iPhone 15 Pro 模拟器，iOS 17.5，WKWebView 加载同一合成表单和宿主样式，测试壳把系统键盘通知传给 --keyboard-height。程序聚焦描述后，系统中文键盘含工具栏高 380，先收到高度，随后 visualViewport.height 从 852 降到 472。面板底边采样 852 → 487.8 → 472，收起 472 → 588.1 → 852。面板上沿 535 → 155，描述框上沿 625 → 245，保存底边 799 → 419，均移动 380px。截图和几何值见本地 artifacts/ios17-sheet-keyboard.png、artifacts/ios17-sheet-geometry.txt。模拟器使用测试壳，未运行完整 Obsidian。触屏真机、第三方键盘与旋转仍待复核，保留 partial / needs-regression。

### 2026-12-23 · 软键盘上方的面板内部出现大块白色留白

- 截图按三倍像素折算，面板上沿约 71px，键盘上沿约 512px，标题下只剩约 32px 可见内容。上一版把宿主底部安全区直接用于面板 padding，测试中一直固定为 34px，漏掉该值随键盘变大的情况。Chrome 402×874 先打开合成任务，再模拟键盘 362px、底部安全区 356px，旧版面板变成 71–512px，复现截图尺寸。截图无法单独确认手机上该变量的实际来源和值。
- [Modal](../../src/ui/components/Modal.tsx) 打开及宽度变化时记录内边距，初次取值最多 48px，避免键盘已展开时把键盘高度写进面板。单纯聚焦、键盘高度变化及可视区平移均不重测。[旧版 WebKit 的描述框](../../src/ui/modals/TaskFormModal.tsx) 在不支持 field-sizing 时按内容高度补齐换行，仍受样式高度上限约束。桌面及批量输入保持原行为。
- iOS 17.5 模拟器，独立 WKWebView，使用示例任务的双行英文描述与 Obsidian 1.15.1 样式。系统中文键盘占 380px，测试壳在键盘弹起时把底部安全区模拟为 374px。修复前内容区由 228px 缩到 32px。修复后面板高度保持 335px，底边 852 → 472 → 852，内容区始终 246px，保存底边 799 → 419 → 799。证据为本地 artifacts/large-inset-before.png、artifacts/large-inset-final.png 和同名日志。完整 Obsidian 真机和第三方九宫格仍待复验，保持 partial / needs-regression。
- 自动化与桌面 · npm run verify 12 步通过（3c51dae2-7ffb-497a-bb07-5068cf555450，76 套 1001 项，lint 0 错误 64 警告），node scripts/check-evidence.mjs 通过。Chrome 复测底部安全区增大、清零、双信号、双行换行与恢复单行及桌面网格。未做 Obsidian 桌面人工验收。体验库 main.js、styles.css、manifest.json 与根目录逐字节一致。

### 2026-12-23 · 移动端面板验收

- M11 · 用户本轮确认验收通过。沿用用户的验收结论，未在本轮重新进行真机键盘测试。
- M22 · 手机标题栏的 More 向上展开、Less 向下收起，桌面方向保留。tests/mobileWorkspace.test.ts 检查两种状态。

### 2026-12-24 · 精简新建任务面板

- 移除描述上方重复的笔记名与小节预览，保留项目选中态和保存位置按钮。
- 自动化 · taskPanel 使用合成项目复现 Launch · Tasks，修复后面板与项目选择共 9 项通过，npm run verify 12 步通过。
- 桌面与触屏 · Chrome 视觉检查通过，Obsidian 桌面和触屏真机待复核选择项目后的布局。
