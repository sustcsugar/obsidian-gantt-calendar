# TSK-004 modify 路径逐行扫描，代码块里的任务行被误纳

Status: open
Priority: P1
Area: 解析
Aliases: T38

## 问题

文件修改走的是逐行正则扫描（不跳代码块/frontmatter），首扫走的是 metadataCache 的 listItems。两条路对同一文件的任务数可以不同：编辑一次后代码块里的 `- [ ]` 会"多出一个任务"，重新扫描后又消失。

## 证据

- `MarkdownDataSource.ts:423-429`（modify：逐行 `parseTaskLine`）对 `:464-469`（scan：metadataCache）。
- 实测：含 fenced `- [ ] 示例` 的文件，modify 路径 3 个任务、scan 路径 2 个。

## 验收

- 用例：含代码块任务行的文件，两条路径任务数一致；编辑后不新增/不消失。

## 关联

- 旧编号 T38

## 迁移来源 · 2026-12-15

> **144** T38 P1 modify 路径跳过代码块/frontmatter ← TSK-004：文件修改事件的逐行扫描与首扫 `metadataCache.listItems` 口径对齐
>
> **I14** \| TSK-004 \| [modify 路径逐行扫描，代码块里的任务行被误纳](TSK-004-modify-path-scans-code-fences.md) \| open \| P1 \| 解析 \| TODO T38 \|
