# TSK-016 复核父子关系访问器与写入契约

Status: partial
Priority: unknown
Area: 关系
Verification: needs-regression
Related: TSK-013, TSK-015

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 旧方案要求专用访问器，关系字段不应混入普通更新。
- 观察与依据 · tooltipSections.ts 的 buildTooltipSections 接收层级上下文。taskHierarchyUpdater.ts 在关系入口校验后通过 updateTaskProperties 提交 metadataFields。tooltipSections.test.ts 和 taskUndo.test.ts 的 G10 路径通过。
- 下一步 · 对照原方案 §6.2、§8 登记现行调用契约，补普通属性与同时换父的冲突用例，确认统一访问器是否仍必要。
- 去重 · 与 TSK-013, TSK-015 相关，验收目标独立。

## 迁移来源 · 2026-12-15

固定用例数已从代理入口移除。仍需核对访问器和属性写入。

> **22** 复查 `c6796c3` 基线审查的遗留项。保留对 §8 `getTooltipHierarchyContext()` 访问器、属性写入方案登记和 旧代理指引 用例数的跟进。
>
> **23** - 基线 D15「父任务已被筛选隐藏」与 D5 推导端标注已由 TSK-013 在甘特补齐。旧版 `task-progress` 硬编码、表单内联校验、`resolveTid` 重复定义、选择器手写任务键和设置注释错位也已处理。
>
> **24** - 基线方案 §6.2 约定父子变更不放进 TaskUpdates，原实现并入 `updates.metadataFields`。后续核对实施记录与当前关系写入路径。
