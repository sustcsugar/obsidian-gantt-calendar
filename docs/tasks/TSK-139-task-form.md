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
