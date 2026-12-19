# TSK-009 减少重复修改读取并核验空文件扫描成本

Status: open
Priority: P2
Area: 数据层
Aliases: T37
Verification: reproduced
Related: TSK-004, TSK-115

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · reproduced

- 原判断 · 无任务文件每次全扫都会读正文，重复修改也会重读。
- 观察与依据 · 用 lineDrift.test.ts 内存装置固定 mtime、正文 notes、listItems 为空。相同配置连续 initialize 两次，getFileCache 两次、vault.read 零次。再连续两次 processFileModification，vault.read 增至两次。只复现修改路径重读，空列表全扫跳过正文。
- 下一步 · 分开量测索引查询与正文读取。先验证同时间戳下真实编辑和迟到索引不会漏任务，再决定缓存策略。
- 去重 · 与 TSK-004, TSK-115 相关，验收目标独立。

## 历史问题

写回后的文件会被解析两次（文件级刷新一次、50ms 后的修改事件再一次），入口不比对 mtime/size；不含任务的文件解析完不写缓存，于是每次全量扫描都要重读。

## 历史证据

- `MarkdownDataSource.ts:266` 入口无校验；`:467-469` 空 listItems 直接返回不写缓存。
- 实测：2517 个文件中约 1054 个含任务，其余每次全量扫描都会重读。

## 验收

- 一次编辑的 `vault.read` 计数 = 1；第二次全量扫描对无任务文件读取计数 = 0。

## 关联

- 旧编号 T37
- 旧编号 T33

## 迁移来源 · 2026-12-15

> **143** T37 P2 解析门闩与负缓存 ← TSK-009：解析入口比对 mtime/size 跳过重复解析；无任务文件写入空缓存（负缓存）
>
> **I19** \| TSK-009 \| [解析入口无 mtime 门闩，无任务文件没有负缓存](TSK-009-parse-no-mtime-gate-no-negative-cache.md) \| open \| P2 \| 数据层 \| TODO T37 \|

## 双格式专项实施交接 · 2026-12-19

- 规格与验收 · [D02 D03 / AC-D02、AC-D03](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 专项写入范围 · src/data-layer/MarkdownDataSource.ts、src/TaskStore.ts（量测后确需时）。
- 公开测试入口 · tests/lineDrift.test.ts、eventStorm.test.ts、incrementalMatchesRescan.prop.test.ts；主动及监听刷新。
- 通过条件 · 记录 read/parse、索引查询及空文件正文开销；同 mtime 真修改不漏，迟到索引新增可见，有效变更至多一轮；量测后决定缓存策略。
- 专项前置 · TSK-162。仅约束本节新增验收，原目标与历史证据继续适用。
- 剩余阻塞及解除 · 可先测现状；双格式增量验收 TSK-162 完成后确认优化等价。
- 证据 · 专项调查与规格第 2、4 节，新增验收尚未实施，先补行为测试。
