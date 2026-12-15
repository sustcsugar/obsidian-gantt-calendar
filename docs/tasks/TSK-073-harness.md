# TSK-073 渲染测试装置

Status: done
Priority: unknown
Area: 甘特
Aliases: T32
Closed: 2026-12-13

## 迁移来源 · 2026-12-15

> **162** T32 甘特渲染装置（2026-12-13）：`tests/harness/{obsidianDom,ganttHarness}.ts` 在 jsdom 里挂载 `svgGanttRenderer`，可统计节点/行/条/监听器/全文档查询/渲染耗时；`tests/ganttRenderer.render.test.ts` 5 例锁定行为。实测（jsdom，非浏览器）：节点 ≈18.6/任务、监听器 ≈9/任务（2000 行推算 ≈3.7 万节点 / ≈1.8 万监听器），全量渲染 300 行 103ms；**单条任务改动的增量更新做 3N 次全文档查询**，300 行 876ms、600 行 4043ms（jsdom 绝对值为上界，倍率是真实信号）
