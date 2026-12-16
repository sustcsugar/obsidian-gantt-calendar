# TSK-004 避免增量修改误纳代码块中的任务

Status: done
Priority: P1
Area: 解析
Verification: verified
Closed: 2026-12-16
Aliases: T38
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

## 审查跟进 · 2026-12-16

Windows，Node 24.12.0，59c2f26 合成案例。波浪线示例在增量出现，核对其他围栏与文档属性。

## 进展

- 2026-12-16 · in-progress → done · Windows 59c2f26 工作区，自动化验收。incrementalMatchesRescan.prop.test.ts 的反引号、波浪号、较短结束标记及文档属性用例通过。扫描与增量对照使用真实 initialize。 桌面宿主和触屏未实测。

## 代码审查复验 · 2026-12-16

- Windows，59c2f26 工作区，合成笔记与内存服务。重开。S05、F12 引用围栏中的示例禁止增量纳入和写回，顶层四空格代码不得吞掉后续任务。
- 2026-12-16 · done · 自动化先复现再修复，Windows Node 24，10 套件 190 项通过。incrementalMatchesRescan.prop.test.ts、deleteTask.test.ts 对照引用围栏、列表缩进和顶层缩进标记，验证示例拒删及后续正文保留。未实测桌面宿主、触屏和真实飞书。

## 第二轮代码审查 · 2026-12-16

- Windows · 59c2f26 工作区，合成笔记。重开。P1 S4、规格 8 与解析参数建议。列表嵌套引用围栏、四空格代码示例会被定位。首扫、增量和写回统一排除示例，集中四入口解析选项。

- 2026-12-16 · in-progress → done · 第二轮先补测试复现再修复。增量、首扫、删除和飞书导出排除嵌套引用和缩进代码，解析入口统一选项。 Windows Node 24，Jest 10 套件 202 项通过。桌面、触屏及真实飞书未实测。
