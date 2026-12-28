# TSK-235 构建产物一致性与交付 SHA-256 核验

Status: done
Priority: P1
Area: 工程
Closed: 2026-12-28
Verification: verified

## 目标与来源

构建产物一致性与交付 SHA-256 核验

来源 · TSK-217 随想滚轮失效复盘：原库旧 main.js 缺少 data-sidebar-panel=memo，新 styles.css 依赖该属性限定高度，源码构建测试漏掉部署错配

## 验收

- [x] verify 在 build 后比对 styles.css 的 data-sidebar-panel 选择器与 main.js 输出属性，缺失即非零退出。
- [x] 以可信构建目录和目标插件目录为输入只读核验 main.js、styles.css、manifest.json 逐项 SHA-256，输出预期与实际，缺失或不符非零退出，拒绝自比。
- [x] 临时夹具覆盖同版通过、旧 JS 新 CSS 失败、单文件缺失或篡改失败。
- [x] 接入 AGENTS.md 主分支合并与装库交付流程，CI 无私人库不访问，不硬编码个人路径。
- [x] 在隔离工作树复跑 `npm run check:docs`，确认 test-docs 示例构建夹具通过（本沙箱拒绝 esbuild 写入 %TEMP%，与本次改动无关）。
- [x] 原库同步已验收生产构建后重新执行交付核验并记录三项哈希。

## 进展

- 2026-12-28 登记。

- 2026-12-28 · needs-triage → in-progress · 已实现 scripts/check-artifact.mjs 并接入 verify 的 gantt 与 full 范围（紧跟 build）。构建后模式比对 styles.css 的 data-sidebar-panel 选择器键与 main.js 输出属性，并核对 example-vault 副本逐字节一致；--target/--against 模式逐项输出三个文件的预期与实际 SHA-256，缺失或不符非零退出，同路径自比拒绝。临时夹具 6 例覆盖同版通过、旧 JS 新 CSS 失败、example-vault 滞后失败、交付通过、单文件篡改加单文件缺失失败、自比拒绝，npm run check:verify 21/21 通过。真实核验：对当前检出执行 npm run build 后 check:artifact 通过（输出 memo、taskList 两个键）；对原库插件目录只读核验退出 1，main.js 实际 e86caa05… 与可信构建不符，styles.css、manifest.json 一致，原库文件 mtime 与 git status 核对未改动。原库 main.js 早于 31276d9、1ac963b 两次 src 提交，须重建后重新核验，本轮未同步、未替换、未构建到原库。check:docs 在本沙箱内因 %TEMP% 目录拒绝写入（esbuild Access is denied，test-docs 示例构建夹具）未通过，与本次改动无关，待在正常环境复跑。lint 对 scripts/ 为 globalIgnores 排除，0 error。

- 2026-12-28 · in-progress → in-progress · 隔离工作树复跑 check:docs 26/26 通过，生产构建及 check:artifact 通过。已验收插件目录与隔离构建三项 SHA-256 一致，main.js f24a34b99496c2aeb44c49d21248a97a771efc04a4e63144d6a2682ddba5b6bc，styles.css e945356e7f03416dde48b485779d9016945ed8caa18818105dbc9af75b54d15d，manifest.json a0137aae86d30e684ec230683c39185009b1efc952e77b7718e4a7e734ef617a。

- 2026-12-28 · in-progress → done · 随想遮蔽与侧栏配套产物已完成本地体验验收，交付核验通过。
