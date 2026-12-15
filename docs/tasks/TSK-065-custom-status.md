# TSK-065 接入自定义状态映射

Status: open
Priority: P0
Area: 解析

## 下一步与验收

按下方目标核对行为与验收条件，记录复现或验证结果。

## 迁移来源 · 2026-12-15

T23 剩余范围。用自定义符号解析到配置的 key，再校验往返，关联 TSK-002。

> **137** T23 P0 解析/写回状态符号对齐（2026-12-13）：解析大小写不敏感（`[X]`→done）、未知符号经 `checkboxSymbol` 原样写回、显式改状态时清除原始符号；新增 `tests/checkboxSymbolRoundTrip.test.ts`（红 3 项 → 绿 4 项）；**剩余**：把 `settings.taskStatuses` 传入解析链，让自定义符号映射到自定义状态 key（当前只保证不被抹平）
