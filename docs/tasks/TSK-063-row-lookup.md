# TSK-063 消除增量全表查询

Status: done
Priority: P0
Area: 甘特
Aliases: T22
Closed: 2026-12-13

## 迁移来源 · 2026-12-15

> **134** T22 P0 甘特增量 O(N²)（2026-12-13）：渲染时登记 `rowElements` / `barElements` / `rowIndexById` 三个索引，增量更新改为查表，删掉逐任务 `querySelector` 与 `tasks.findIndex`；任务列表增量只更新 modified，不再遍历全集
>
> **135** - 实测（jsdom，单条任务改动）：全文档查询 **308/908/1808 次（3N+8）→ 恒定 8 次**；耗时 300 行 876ms → **3.1ms**、600 行 4043ms → **4.9ms**、2000 行 20.7ms（此前无法在 jsdom 里跑完）
>
> **136** - 守卫：`tests/ganttRenderer.render.test.ts` 第 5 例断言「代价与任务总数无关」；另补删任务、增任务两例（索引不留残项）
