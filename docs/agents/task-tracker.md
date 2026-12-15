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

## 迁移与核对

[映射表](../../scripts/migration-20261215.txt) 数据行依次对应 TSK-001 起的编号。数字指原 TODO 行号，I 指旧内部索引行，I11–I23 分别保留在原 13 页。旧 TODO 179–181 留在 Roadmap。多行归一页表示合并，同一行进入多页表示拆分或共享来源。感叹号表示取消。历史引文记录迁移时的说法，当前决策以详情头和最新进展为准。历史引文不更新。

`npm run tasks:migrate` 在迁移前副本只读预览，核对摘要与文件名后加 `-- --apply`。只接受已对账的输入，源有变化须先更新映射并复核。写详情阶段中断直接重跑，同名不同内容会停止。指纹表写完后索引中断用 `npm run tasks:migrate -- --apply --resume`。已完成的仓库重跑只核对，不覆盖后来的记录。源文散列、逐行对账与冲突处理见[交付报告](../archive/report-project-2026-12-15.md)。
