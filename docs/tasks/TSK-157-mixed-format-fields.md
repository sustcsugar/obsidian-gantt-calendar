# TSK-157 合并互补双格式字段并保护冲突原文

Status: needs-info
Priority: P0
Area: 解析
Verification: reproduced
Depends-On: TSK-103, TSK-104, TSK-105
Related: TSK-156

## 目标与来源

合并互补双格式字段并保护冲突原文

来源 · [F04 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

混合 ⏫ [due:: 2026-12-19] 两属性可读，各自改期或优先级只改目标，冲突字段按诊断保真

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [F04 / AC-F04](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks/taskParser/main.ts、step4.ts、taskUpdater.ts、taskSerializer.ts、types.ts（确需时）。
- 公开测试入口 · tests/taskFieldContract.test.ts、tests/taskUpdater.test.ts；parseSingleTaskLine/updateTaskProperties。
- 通过条件 · 混合 ⏫ [due:: 2026-12-19] 两属性可读，各自改期或优先级只改目标，冲突字段按诊断保真。
- 剩余阻塞与解除条件 · Q1 冲突参与排期及解决策略待确认；安全保真由 TSK-105 先交付。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。

## 2026-12-23 · 互补的截止与完成日期

- 复现 · 合成行 `- [x] Review 📅 2027-01-01 [completion:: 2027-01-31 09:15]` 原先只读出截止日，反向混写只读出完成日。任务因此可能进入已完成筛选却缺失排序和分组所需的完成日期。
- 范围 · 双格式启用时补读互补的截止日和完成日，保留时分精度和对应字段写法。已有同字段冲突仍按原 Tasks 优先策略读取，保留混用警告。其他属性及同字段冲突保真仍按原交接待决。
- 自动化 · tests/taskUpdater.test.ts 通过内存笔记验证两种写法改标题保留日期、取消完成只清除完成日。tests/mobileV3.test.ts 验证混写参与排序。桌面及触屏 · 本项未做宿主、真机或外部插件交叉写回，后续按专项规格验收。
