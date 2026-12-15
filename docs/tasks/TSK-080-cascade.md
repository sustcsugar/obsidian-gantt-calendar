# TSK-080 #46 评估依赖日期级联

Status: needs-triage
Priority: unknown
Area: 关系
Verification: unverified
Related: TSK-108

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · unverified

- 原判断 · #46 希望上游延期自动顺延下游。
- 观察与依据 · taskHierarchy.ts 的父子索引和甘特汇总反映层级。calendarHierarchy.test.ts 证明汇总不改父计划，不能推出依赖顺延语义。
- 下一步 · 先决定是否支持依赖标识、顺延规则、环和手工日期优先级，再设计跨文件失败及撤销用例。
- 去重 · 与 TSK-108 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **190** GitHub Issue #46 依赖任务日期级联（2026-11-30 提出，https://github.com/sustcsugar/obsidian-gantt-calendar/issues/46）
>
> **191** 诉求：Tasks 风格 `🆔 step1` / `⛔ step1` 依赖，上游推迟时下游 `📅` 自动 +1；当前不支持。**先回复说明现状**；评估是否作为 `dev/task-hierarchy` 父子关系之后的「依赖关系」扩展（与 #41 同一领域）
