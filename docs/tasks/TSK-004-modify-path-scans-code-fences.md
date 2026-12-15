# TSK-004 避免增量修改误纳代码块中的任务

Status: open
Priority: P1
Area: 解析
Aliases: T38
Verification: reproduced
Related: TSK-009, TSK-115

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · reproduced

- 原判断 · 文件修改可能把围栏示例纳入任务。
- 观察与依据 · 复用 lineDrift.test.ts 的内存文件。按行写 first 任务、三个波浪号、example 任务、三个波浪号、last 任务，均为待办。metadataCache 只给第 1、5 行，initialize 发布 first 和 last。末尾另加普通文本，processFileModification 后 onChange 新增 example。
- 下一步 · 补反引号、波浪号与未闭合围栏的首扫及增量对照，确保列表和重扫一致。TSK-115 另测缺索引。
- 去重 · 与 TSK-009, TSK-115 相关，验收目标独立。

## 历史问题

文件修改走的是逐行正则扫描（不跳代码块/frontmatter），首扫走的是 metadataCache 的 listItems。两条路对同一文件的任务数可以不同：编辑一次后代码块里的 `- [ ]` 会"多出一个任务"，重新扫描后又消失。

## 历史证据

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
