# TSK-238 按 Markdown 列表缩进识别子任务

Status: partial
Priority: P1
Area: 任务
Verification: needs-regression

## 目标与来源

按 Markdown 列表缩进识别子任务

来源 · 用户反馈

## 验收

全量与增量识别缩进，显式关系优先，编辑保留格式

## 进展

- 2026-12-29 合成笔记复现无 ID 子任务未连边。正文扫描按缩进记录同文件父行，快照和增量指纹同步，显式 parent 优先。桌面及触屏待验。

- 2026-12-29 自动化：全量 Jest 156 套 1817 项通过，追加显式断链与去重后定向 7 套 98 项通过，覆盖冷启动、退格、列表投影、甘特排序、编辑和勾选。check:rules 通过。按本次不装库要求，临时关闭体验库同步后 npm run build 成功并恢复配置。npm run verify 在同一临时配置下因文档夹具要求同步插件而中止，未验收装库一致性、浏览器和性能。桌面及触屏未实测。
- SHA-256：main.js `AD33CA07430FE6BB2EF610379F6C76498BD5B1D33973D40D27A2ED8A29D0F275`，styles.css `540150E8FE241326B4BD02B96E9CC8385CEFD9E819B3F6AD5877F07DDD712A2F`，manifest.json `647C18529B95514FDB960D3E72ACD27DEBC9AD8AFEF41F05EC08F21364A69572`。

- 2026-12-29 甘特折叠续验。无 tid 的行原先有按钮，但点击和后代投影都只读取 tid。现在通过文件路径、会话 stableId 和标题标识匿名父行，缺少 stableId 时回退到行号。会话折叠与持久化 tid 分开，外层展开保留内层折叠，定位子任务会展开祖先。整表平移保留同名任务顺序。重启、改名、换路径或稳定身份丢失会重置匿名折叠。完全相同的任务同时增删或重排时无法保证身份连续。
- 2026-12-29 最新验证。Jest 156 套 1821 项通过。tests/ganttHierarchy.render.test.ts 用合成任务点击真实渲染按钮，检查左行和时间条同步、跨文件同名隔离、多级独立折叠、混合 ID、插行、替换和状态清理。npm run verify 的任务、文档、迁移、lint（0 错误、48 警告）、静态规则和构建通过。按不装库要求临时跳过本工作区同步，check:artifact 报体验库 main.js 不一致，已恢复构建配置。未跑后续性能与浏览器验证，Obsidian 桌面、触屏待验。最新 main.js SHA-256 为 `B030A2C329A71D6012E605584540131FAE0068B87232470FEA83A3DF6EFA6727`，styles.css 和 manifest.json 与上次相同。
- 2026-12-29 合并前复核。用户反馈原始知识库体验通过。功能工作区跳过自动装库重建，已恢复构建配置，三项 SHA-256 与上次构建相同。check:artifact 通过，原始知识库现有 main.js、styles.css、manifest.json 与本次构建逐项一致，未重新装库。触屏未单独取证。
