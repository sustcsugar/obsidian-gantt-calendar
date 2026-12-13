# L-006 甘特全量渲染没有窗口化，节点与监听器数量与任务数线性增长

Status: open
Priority: P1
Area: 甘特

## 问题

全量 `render()` 清空重建：每行约 10 个 SVG 节点、每条约 9 个、每条 6 个监听器。2000 行量级是 4 万节点、1.6 万监听器，打开/重建一次就是数百毫秒。这也是本轮唯一没吃到 100× 的甘特路径。

## 证据

- jsdom 实测 N=600：192ms / 11244 节点 / 5413 监听器；N=200：81ms / 3804 节点 / 1813 监听器。
- `svgGanttRenderer.render()` 的 `container.empty()` + 逐行建树。
- 行 `foreignObject` 宽度写死 2000px，每行两个超宽子树参与布局。

## 验收

- N=2000 全量渲染节点数降到万级以内；`npm run bench:gantt` 的 nodes/listeners 同步下降；滚动时可见行正确。

## 关联

- TODO T31
- perf-100x 报告 §4
