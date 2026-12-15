# TSK-003 撤销把原文当描述写回，标签与日期重复

Status: open
Priority: P1
Area: 写回
Aliases: T36

## 问题

撤销走的是同一键复制：`updates.content = oldTask.content`，而 `content` 是含元数据的整行正文。写回时它被当成描述，标签和日期各再追加一次。

## 证据

- `taskUndo.ts:117-123` 与 `taskSerializer.ts:128` 的字段语义不一致。
- 实测：撤销一次描述改写后得到 `#工作 旧标题 📅 2026-12-13 #工作 📅 2026-12-13`。

## 验收

- 用例：改描述 → 撤销 → 整行文本与原始行逐字节相同。

## 关联

- 旧编号 T36

## 迁移来源 · 2026-12-15

> **142** T36 P1 撤销 `content→description` 反演 ← TSK-003：撤销时 `updates.content = oldTask.content` 把整行正文当描述，标签与日期重复追加；改为按原行整体恢复或只回滚变更字段
>
> **I13** \| TSK-003 \| [撤销把原文当描述写回，标签与日期重复](TSK-003-undo-content-as-description.md) \| open \| P1 \| 写回 \| TODO T36 \|
