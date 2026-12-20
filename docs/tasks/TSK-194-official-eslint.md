# TSK-194 按最新官方指引升级 ESLint 审查

Status: done
Priority: P2
Area: 工程
Closed: 2026-12-20
Verification: verified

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
