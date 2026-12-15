# TSK-065 接入自定义状态映射

Status: open
Priority: P0
Area: 解析
Verification: reproduced
Related: TSK-002, TSK-064

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · reproduced

- 原判断 · settings.taskStatuses 未参与解析映射。
- 观察与依据 · calendarHierarchy.test.ts 的 TSK-065 给宿主配置 review 对应 a，再通过 modify 写入 `- [a] 复核 📅 2026-12-17`。缓存符号为 a，期望 review，实际 todo。仅状态断言标为 test.failing，去掉 .failing 后运行该用例可见红测。
- 下一步 · 把用户配置传到首扫、修改和单行重读，改回普通断言，再按 review 筛选并改期重扫。TSK-002 只覆盖符号保留。
- 去重 · 与 TSK-002, TSK-064 相关，验收目标独立。

## 迁移来源 · 2026-12-15

T23 剩余范围。用自定义符号解析到配置的 key，再校验往返，关联 TSK-002。

> **137** T23 P0 解析/写回状态符号对齐（2026-12-13）：解析大小写不敏感（`[X]`→done）、未知符号经 `checkboxSymbol` 原样写回、显式改状态时清除原始符号；新增 `tests/checkboxSymbolRoundTrip.test.ts`（红 3 项 → 绿 4 项）；**剩余**：把 `settings.taskStatuses` 传入解析链，让自定义符号映射到自定义状态 key（当前只保证不被抹平）
