# TSK-056 同步特征测试与口径修复

Status: open
Priority: unknown
Area: 同步
Aliases: T15
Verification: needs-regression
Related: TSK-057, TSK-066, TSK-116, TSK-117, TSK-118

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 同步缺少可比较的特征测试。
- 观察与依据 · taskMapper.test.ts 的 FS-20、FS-21 优先级、时间戳和载荷转换通过，未覆盖两轮同步的用户可见结果与计数。
- 下一步 · 用模拟服务固定新增、完成、清空各一条，核对首轮双端原文和统计，第二轮应无变化。重试、匹配和指纹分案验证。
- 去重 · 与 TSK-057, TSK-066, TSK-116, TSK-117, TSK-118 相关，验收目标独立。

[原改进计划](../plans/2026-10-12-full-improvement.md)

## 迁移来源 · 2026-12-15

> **125** T15 同步系统特征测试 + 口径 bug 修复
