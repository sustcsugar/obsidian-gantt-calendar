# TSK-194 按最新官方指引升级 ESLint 审查

Status: done
Priority: P2
Area: 工程
Verification: verified
Closed: 2026-12-21

## 目标与来源

将 eslint-plugin-obsidianmd 从 0.4.2 升级至官方最新 0.6.0，并按最新 recommended/scanner 配置修正本地 ESLint，保持项目自定义规则与历史基线。

来源 · https://docs.obsidian.md/plugins/releasing/submit-plugin；https://github.com/obsidianmd/eslint-plugin

## 验收

升级 eslint-plugin-obsidianmd 至 0.6.0；配置按官方 recommended 指南覆盖 manifest.json、package.json 与 LICENSE；npm run lint 与 npm run check:rules 通过；记录桌面/触屏不适用原因

## 进展

- 2026-12-20 登记。

- 2026-12-20 · needs-triage → in-progress · 已核对官方 0.6.0 使用说明；开始升级依赖并对照 recommended 配置调整 eslint.config.mjs。

- 2026-12-20 · in-progress → in-progress · 2026-12-20 实现与证据：eslint-plugin-obsidianmd 0.4.2 → 0.6.0（官方 recommended，Node 要求满足）；eslint.config.mjs 改用 defineConfig/globalIgnores、projectService.allowDefaultProject、官方 recommended，保留 project/conventions、Jest 全局与按 files 限定的 no-explicit-any；npm run lint 从根执行 eslint .，确认 manifest.json 命中 validate-manifest、package.json 命中 depend/ban-dependencies、LICENSE 命中 validate-license。修复 lint 错误：feishuCommands 改用 setCssProps，SyncSettingsBuilder 的 disable 注释迁移到 obsidianmd/no-misused-promises，calendarHierarchy 移除对 void 的 await。同步更新 docs/agents/development.md。自动化：npm run lint 通过（0 errors / 67 warnings：63 prefer-active-doc、2 prefer-window-timers、2 no-unused-vars，保留供人工按 popout/行为审查）；npm run check:rules 通过；npm run build 通过；npm run verify -- --task TSK-194 的 check:tasks/check:docs/check:moves/lint/check:rules/build/check:tools/check:verify 均通过，test 在 tests/calendarHierarchy.test.ts:1029 失败 1/923（TreeList.tsx 的 guides 包含当前 row，根项多出 depth 0 引用线；属工作区既有 TSK-182 树形列表改动，与本次 lint 配置无关），因此 bench:gantt/test:visual/bench:browser 未执行。桌面/触屏不适用：本次仅升级 lint/工具链并修正静态检查触发的等价写法，不改变本票范围内的运行时界面行为。

- 2026-12-20 · in-progress → done · 验收完成：官方最新 eslint-plugin-obsidianmd 0.6.0 recommended 已落地，lint/check:rules/build 与文档同步通过；剩余 67 条 warning 及全量 verify 的 TSK-182 树形列表测试失败已记录为后续人工复核/专项处理。

- 2026-12-21 · done → open · 2026-12-21 收到官方审查反馈：SyncSettingsBuilder 禁用 no-misused-promises 不允许，另有 popout 计时器、createEl 与未使用变量问题。重开以修复该批静态检查项并补回归证据。

- 2026-12-21 · open → in-progress · 开始修复官方审查静态问题：移除 SyncSettingsBuilder 的 promise 回调与禁用注释，迁移 window 计时器、createEl，并清理未使用变量；先补行为回归测试。

- 2026-12-21 · in-progress → in-progress · 2026-12-21 修复官方审查反馈：移除 SyncSettingsBuilder 的 no-misused-promises 禁用注释，新增 runAsync 同步包装并统一承接 29 处异步设置回调（拒绝与同步异常均记录日志，确认对话框、保存与刷新顺序保持不变）；状态栏计时器改用 window.setTimeout/window.clearTimeout；taskUndo 默认按钮改用 Obsidian 全局 createEl；删除 conflictResolver.ts 未使用的 localVal。新增/调整回归测试：tests/statusBar.test.ts（jsdom 计时器环境）、tests/taskUndoButton.test.ts（createEl 创建并挂载默认撤销按钮）、tests/conflictResolver.test.ts（remote/local/newest 字段合并、不改输入、相同日期保持本地引用）。自动化：定向 Jest 4 suites/34 tests 通过；定向 ESLint 四个文件无输出；npm run lint 通过（0 errors / 64 warnings，较修复前减少 3 条，审查点名项全部清零）；npm run check:rules 通过；npm run build 通过；npm run verify -- --task TSK-194 全部 12 步通过（含 test 76 suites/978 tests、test:visual、bench:gantt、bench:browser）。桌面/触屏不适用：本次均为静态检查项与等价内部写法调整，不改变界面行为。

- 2026-12-21 · in-progress → done · 验收完成：官方审查点名的 no-misused-promises 禁用、popout window 计时器、createEl 与未使用变量均已修复并补回归测试；定向测试、全量 lint（0 errors）、check:rules、build 与 verify 全部 12 步通过。
