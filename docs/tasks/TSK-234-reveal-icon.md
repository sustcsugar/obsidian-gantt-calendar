# TSK-234 使用 Reveal 日历标志作为插件入口及视图图标

Status: done
Priority: P2
Area: UI
Verification: verified
Closed: 2026-12-26

## 目标与来源

使用 Reveal 日历标志作为插件入口及视图图标

来源 · 用户选定的 Gantt Calendar Reveal 立体标志

## 验收

保留透明原版及品牌源，入口与视图在深浅主题使用专属图标，点击打开日历

## 进展

- 2026-12-26 登记。

- 2026-12-26 · needs-triage → done · 品牌源及拼图见 brand/README.md。透明原件与本机重渲染 SHA-256 一致。生产构建通过，revealIcon、ganttSettings、dayExecutionEntry 三组四测通过。桌面空白隔离库复测启停、左侧点击、主视图及侧栏，深浅主题截图在 artifacts/reveal-check/light.png 与 dark.png。未做触屏与全量回归。
