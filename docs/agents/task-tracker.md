# 任务流程

[当前任务](../../TODO.md) 只列可行动事项。[归档](../tasks/README.md) 按关闭年月检索。两份索引都从 [详情目录](../tasks/) 生成。每项有一个永久编号和文件路径，归档与重开均不移动文件。旧 T 号见 Aliases，#n 专指外部 GitHub 反馈。产品方向留在双语 Roadmap。

本地任务统一使用 `TSK-xxx`，数字部分至少三位。详情文件为 `docs/tasks/TSK-xxx-<slug>.md`。前缀迁移保留数字，历史引文的指纹按迁移前的拼写核对。

## 操作

执行前搜索标题、旧编号和外部编号，复用已有记录。以下示例中的 TSK-100 须替换成 new 输出的编号。

```sh
npm run tasks -- new --title "复核窄窗日期" --slug narrow-date --area 甘特 --priority P1 --source "#43" --accept "拖动后日期与表头对齐"
npm run tasks -- update TSK-100 --status in-progress --note "已复现，下一步补滚动测试"
npm run tasks -- archive TSK-100 --status done --note "记录通过的命令、结果和报告链接"
npm run tasks -- reopen TSK-100 --note "提供回归条件和新的验收步骤"
npm run tasks -- sync
npm run check:tasks
```

- 新任务初始 needs-triage。补目标、来源、范围和验收条件。缺陷写环境、最小复现、期望、实际及证据。复杂任务链接规格、依赖和报告。一个反馈可拆成多个可独立验收的目标。相同目标的进展追加到原页。
- 文件标题为 `# TSK-xxx 标题`。保留 Status、Priority、Area，优先级 P0/P1/P2 或 unknown。旧别名用逗号加空格分隔。记录真实日期、结论、下一步及已有提交。不要把用户的个人路径、凭证、笔记写进证据。
- [分诊标签](triage-labels.md)给出角色。open 表示确认待排期，in-progress 正在处理，partial 已交付一部分且列明剩余。needs-info 等待补充。ready-for-agent 和 ready-for-human 表明执行人类型。完成后用 archive 写 done，取消用 wontfix 并说明依据。Closed 按上海日期生成，历史日期不详写 unknown。重开保留原结论和历史，移除当前关闭日期。
- 手改详情后执行 sync。编号登记在自动维护的 ids.txt，禁止删除、改路径、复用或同时分配同一 ID。分支撞号时保留先落地者，给未合入项分配下一个空号并更新引用。详情已保存而索引写入中断时，复查详情、重新 sync、check:tasks。
- to-spec 把长规格放在 docs/plans 并从详情链接。to-tickets、triage 和 implement-spec 只写本地详情。PR 引用 TSK 编号。GitHub Issues 只作反馈来源，未经明确授权不评论、不改标签、不关闭。对外发布前核对仓库与目标。

## 查询与分诊

```sh
npm run tasks -- list --priority P0 --area 写回 --status open --verification needs-regression
npm run tasks -- show T34
npm run tasks -- search "重读" --all
npm run tasks -- stats --area 甘特 --json
```

四项筛选取交集。list、search、stats 默认只看活跃任务，加 `--all` 包含归档。结果先按优先级，再按编号排序。search 搜索文字，current 表示当前正文，history 表示历史问题、历史证据、复核前进展和迁移来源。show 可直接打开归档，接受 TSK 编号、旧 L 号和 Aliases 别名。四个命令均支持 `--json`。索引过期、正在写入或存在未恢复操作时查询会报错。

Verification 独立于 Priority 和 Status，更新结论不会自动关闭任务。用 `update` 的 `--verification` 记录结论，在详情注明复核日期、提交或输入摘要、原判断、当前观察、行为证据、剩余步骤和重复关系。不能复现时写清条件和限制。功能提议需写明待决定的问题。

| 结论 | 含义 |
| --- | --- |
| unverified | 暂无证据，旧任务缺字段时按此读取 |
| reproduced | 已复现 |
| needs-regression | 实现已变或缺少专项回归 |
| verified | 通过约定验收 |
| obsolete | 原判断的前提已失效 |

详情头的 Depends-On、Related 和 Duplicate-Of 可由 `--depends-on`、`--related` 和 `--duplicate-of` 写入。前两项用逗号分隔永久编号，主任务只能有一个。传 `none` 清除当前页对应字段。Related 可双向查询，另一页登记的关联须在另一页移除。缺失编号、自引、依赖环和重复链会阻止写入。归档重复项时给出原因，命令会保留证据并在进展中链接主任务。

## 并发与恢复

- 追加进展用 `update --note`，命令在独占写入后读取最新正文。修改标题、状态、关系等字段前，建议先用 show 读取 Version，传入 `--expected-version` 指定预期的详情 SHA-256。也可以用 `--expected-status` 限定前置状态。省略时覆盖型命令会检查排队期间详情是否变化。冲突后先重读，再合并意图。
- 创建、更新、归档和重开可以传入唯一的 `--operation-id`。同一检出中重试时保留该值和原参数。使用相同标识但变更参数会报冲突。省略标识再次调用会视为新请求。
- 写入默认等待最多 30 秒，可用 `--timeout` 指定毫秒数。超时后核对持有者、主机、进程和启动时间。确认持有者已退出再执行 `npm run tasks -- sync`。工具仅在同机进程已退出且令牌未变时回收锁。无法确认时保留现场，联系持有者。
- 操作日志和重试凭据在当前检出的 `artifacts/tracker/`，不要清理或上传。中断后写入命令先恢复已登记的操作。若文件与预期输入和输出都不同，先备份改动，对照报错中的路径和摘要恢复已知版本，再运行 sync 和 `npm run check:tasks`，最后重新合并备份改动。手工编辑应避开运行中的写入命令。

## 迁移与核对

[映射表](../../scripts/migration-20261215.txt) 数据行依次对应 TSK-001 起的编号。数字指原 TODO 行号，I 指旧内部索引行，I11–I23 分别保留在原 13 页。旧 TODO 179–181 留在 Roadmap。多行归一页表示合并，同一行进入多页表示拆分或共享来源。感叹号表示取消。历史引文记录迁移时的说法，当前决策以详情头和最新进展为准。历史引文不更新。

### 历史来源

[脱敏快照](../../scripts/sources-20261215.json) 取自 `7f2f32b` 的旧版引文。按映射表展开后，先核对原版 164 条记录的行号、编号、顺序和 SHA-256，整表必须与旧台账的摘要一致，再核对[现行台账](history.sha256)。149 个来源行均已核实。归并前工作区的完整 TODO、内部索引和脱敏前路径未知，保留两份原始文件的摘要。测试用的稀疏重建副本只填已核实的行，有单独的输入摘要。

`npm run check:tasks` 还核对详情引文与来源行的对应关系。旧编号按已知规则映射。只有 Markdown 目的地址允许随归档更新，链接文字、代码和其他正文仍逐字比对。地址可达性由 `npm run check:docs` 检查。禁止按当前详情刷新历史基线。

### 升级旧副本

先在独立副本中执行 `npm run tasks:migrate` 只读预览，确认来源与目标后加 `-- --apply`。首次归并要求原索引摘要、13 个旧详情和来源行相符。有旧指纹表与旧目录时走编号升级，核对引文、登记簿和两份旧索引，保留已有进展。旧流程指南随目录升级，迁移会调整 Markdown 入链，保留引用文字和示例。完整副本生成 docs/moves/legacy-tasks.json，按[移动核对流程](documentation.md#核对待提交内容)检查工作区和暂存树。已升级的副本只核验。混合目录、未知版本或内容冲突时先保留现场，核对版本和差异。

迁移与日常命令共用写入保护。进程中断后重新执行 `npm run tasks:migrate -- --apply`。早期工具若已生成指纹表却未写完索引，用 `npm run tasks:migrate -- --resume` 预览，再加 `--apply`。仅接受能核实来源的残留索引。日常编辑仍用 `npm run tasks -- sync`。首次归并的历史数据见[交付报告](../archive/report-project-2026-12-15.md)。
