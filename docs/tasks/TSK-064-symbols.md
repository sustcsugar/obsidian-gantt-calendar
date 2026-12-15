# TSK-064 保留未知符号并归一化大写完成符号

Status: done
Priority: P0
Area: 解析
Aliases: T23
Closed: 2026-12-13

## 迁移来源 · 2026-12-15

> **137** T23 P0 解析/写回状态符号对齐（2026-12-13）：解析大小写不敏感（`[X]`→done）、未知符号经 `checkboxSymbol` 原样写回、显式改状态时清除原始符号；新增 `tests/checkboxSymbolRoundTrip.test.ts`（红 3 项 → 绿 4 项）；**剩余**：把 `settings.taskStatuses` 传入解析链，让自定义符号映射到自定义状态 key（当前只保证不被抹平）
>
> **150** 决策：`[X]` 统一归一成小写 `[x]` 写回（用户确认保留归一，不再逐字保留大写；`tests/checkboxSymbolRoundTrip.test.ts` 锁定该行为，后续不要"修回去"）
