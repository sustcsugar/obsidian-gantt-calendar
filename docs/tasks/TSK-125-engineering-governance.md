# TSK-125 完善任务并发保护、文档归档与验证证据

Status: partial
Priority: P0
Area: 工程
Related: TSK-119,TSK-124

## 目标与来源

按四阶段实施十二项改进，优先解决并发丢记录和历史缺陷误判。

来源 · 2026-12-15 工程复盘与用户确认的测试边界

## 验收

按规格逐项记录 01 至 12 的验收证据，保留未通过与未运行项，关联 TSK-124 核验远端产物。

## 进展

- 2026-12-15 登记。

- 2026-12-15 · needs-triage → ready-for-agent · 已发布[四阶段实施规格](../plans/2026-12-15-engineering-governance-spec.md)。已确认隔离仓库真实 CLI、既有行为测试及 GitHub Actions 实际产物三个边界。首项先复现并发创建撞号与追加丢失。

- 2026-12-15 · ready-for-agent → ready-for-agent · 规格核对通过，七节、30 条用户故事、12 项验收及 65 项基线均已对账。本地 verify 十步通过。尚未实施，桌面、触屏与远端 CI 本轮未运行。

- 2026-12-15 · ready-for-agent → in-progress · 已在本地集成分支保存实施前基线 cacf5e4，任务与文档检查通过。先在隔离副本复现并发创建及追加进展问题，再逐项记录验收证据。

- 2026-12-15 · in-progress → in-progress · 01、10 · 77a197a 的 `node scripts/check-tracker.mjs` 通过。并发创建 20 项、同项追加 20 条，超时、竞争更新、中断恢复、组合查询、别名、历史搜索及关系环均已覆盖。

- 2026-12-15 · in-progress → in-progress · 02 · `node scripts/check-review-20261215.mjs` 核对 65/65 项，2 项通过、7 项复现、38 项待回归、18 项待验证。77a197a 写回专项 3 例通过，TSK-001、TSK-002 已归档。删除撤销可能覆盖外部编辑，见 [TSK-119](TSK-119-write-coverage.md)。

- 2026-12-15 · in-progress → in-progress · 03、04、07 · 77a197a 的 `npm run check:docs` 检查 201 份文档，13 项测试通过，涵盖断链定位、归档恢复、暂存遗漏和附件变更。05 · `node scripts/check-migration.mjs` 和 `npm run check:tasks` 通过，覆盖首次归并、旧目录升级、中断与篡改，核对 149 个来源行及 164 条映射。

- 2026-12-15 · in-progress → in-progress · 08、11 · 77a197a 的 `npm run check:verify` 通过 12 项，含范围选择、输入变化、失败中断及只读领域概况。06、09 待合入导航与协作指引后验收。12 仅完成本地运行标识与证据机制测试，`gh run list` 无运行记录，待下载成功与失败产物并核对三档样本和脱敏诊断。Ubuntu 校准见 [TSK-124](TSK-124-linux-budgets.md)。本轮桌面与触屏未运行。

- 2026-12-15 · in-progress → partial · 06、09 · 93ce194 的 `npm run check:docs` 核验 203 份文档、15 项测试通过，覆盖现行规则、规格、任务与历史快照的双向导航。`npm run check:moves -- --base cacf5e4` 核对时间线迁移通过，`npm run check:rules` 拦截 BEM、正则及 React DOM 三类违规样例。12 仍缺真实 GitHub Actions 成功和失败运行的可下载产物，保留 partial。

- 2026-12-16 · partial → partial · 复核修正 · 93b7ca7 处理七项问题，覆盖测试仓库隔离、旧目录入链与迁移清单、归档未勾选项、共享附件恢复、按引用核对附件、敏感输入排除及历史搜索。7f2f32b 隔离副本升级时曾报 125 项错误，修正后工作区及暂存树的迁移检查均为 0 项错误。含归档搜索旧问题中的 50ms 时间窗原句仅命中 TSK-001 的 history。合入 f739478 后，`npm run check:docs` 的 18 项测试、`npm run check:verify` 的 13 项测试通过。12 仍待实测远端成功和失败产物，保留 partial。

- 2026-12-21 · partial → partial · check-moves 的受审清单现允许 Markdown 与文本 SVG 的逐行编辑（PNG、PDF 等附件仍须字节不变）；新增隔离仓库用例覆盖 SVG 本地化与清单外篡改，node --test scripts/test-docs.mjs 23 项通过，docs/agents/documentation.md 已同步。12 仍待真实 GitHub Actions 成功与失败产物。

- 2026-12-25 · e10b372 的 [Verify 成功运行](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/runs/51586826263) 已发现，成功产物曾列为未过期。验收 12 仍须下载并逐项核对成功与失败产物内容、环境、三档样本和脱敏诊断。文档迁移基线的已验与未验范围单列于 [TSK-126](TSK-126-migration-base.md)。
