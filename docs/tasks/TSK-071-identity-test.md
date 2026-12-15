# TSK-071 增量与重扫等价性

Status: done
Priority: unknown
Area: 数据层
Aliases: T31d
Closed: 2026-12-13

## 迁移来源 · 2026-12-15

> **160** T31d 身份改造验收（2026-12-13）：新增 `tests/incrementalMatchesRescan.prop.test.ts`——4 个固定种子 × 24 步随机编辑（插行/删行/改内容/换序），**每一步**都比对「增量维护的仓库」与「全新数据源重扫」的任务集；顺带把 diff 的二次匹配从 O(k²) filter/findIndex 改成 Map 索引 O(k)，并删掉 500 条静默上限
