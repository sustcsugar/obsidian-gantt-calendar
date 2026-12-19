# TSK-171 建立外部 Tasks 依赖关系的独立语义与诊断

Status: needs-info
Priority: P2
Area: 关系
Verification: unverified
Depends-On: TSK-155, TSK-170
Related: TSK-080

## 目标与来源

建立外部 Tasks 依赖关系的独立语义与诊断

来源 · [E02 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

外部 ID a、引用 a 的 b、独立父任务 P；阻塞与归属分别正确，重复、断链、环可诊断

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [E02 / AC-E02](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/tasks/hierarchy 之外的依赖模型及适配器、src/types.ts、对应 UI（批准后）。
- 公开测试入口 · 公开任务读取与依赖查询入口、合成关系库；新增依赖测试。
- 通过条件 · 外部 ID a、引用 a 的 b、独立父任务 P；阻塞与归属分别正确，重复、断链、环可诊断。
- 剩余阻塞与解除条件 · Q6 只读、编辑、筛选、甘特连线与级联范围待确认；TSK-080 继续负责日期级联决策。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。
