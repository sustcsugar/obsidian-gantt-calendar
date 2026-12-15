# 八项工程改进验收记录

2026-12-15 · 基线 `c6796c3` 与会话开始时的未提交内容。合成样本的本地验收已完成。GitHub 工作流和移动端设备未运行。[中文说明](../../README_zh.md) · [English](../../README.md) · [当前任务](../../TODO.md) · [归档](../tasks/README.md)

## 验收表

| 优先级及任务 | 入口与复跑 | 观察与边界 |
|---|---|---|
| P0 [统一检查](../tasks/TSK-058-verify.md) | [验证器](../../scripts/verify.mjs)、[工作流](../../.github/workflows/verify.yml)、[发布脚本](../../scripts/release.sh)。`npm ci` 后执行 `npm run verify` 或 `bash scripts/release.sh --verify-only` | 干净副本 10 步通过。无推送、发布、远端运行或本地钩子 |
| P0 [视觉](../tasks/TSK-093-visual.md) | [浏览器入口](../../scripts/browser.mjs)、[样本](../../tests/browser/entry.js)。构建后 `npm run test:visual` | 三种视口连续四轮通过，旧版连续三次失败。Chrome 上使用宿主 API 替身 |
| P1 [默认筛选](../tasks/TSK-094-default-filter.md) | [日历层级](../../tests/calendarHierarchy.test.ts)。`npm test -- --runInBand tests/calendarHierarchy.test.ts` | 32 例通过，旧筛选破坏两例。内存笔记覆盖点击、写回与重开 |
| P1 [隔离库](../tasks/TSK-095-fixture.md) | [生成器](../../scripts/vault.mjs)。`npm run check:tools` 与[桌面和移动验收](../agents/validation.md) | 10、10,000、100,000 条样本通过生成检查。桌面小库实测，移动端待验 |
| P1 [性能](../tasks/TSK-096-budgets.md) | [结构测试](../../tests/bench/gantt.bench.ts)。`npm run bench:gantt`、`npm run bench:browser` | 三档通过，70 ms 定位延迟触发失败。大规模计时限定测试环境 |
| P2 [协作与双语文档](../tasks/TSK-097-guides.md) | [代理入口](../../AGENTS.md)、[开发导航](../agents/development.md)。`npm run check:docs` | 命令、路径、链接与双语 Roadmap 标记已核对。翻译含义由人审查 |
| P2 [机械规则](../tasks/TSK-098-lint.md) | [规则](../../scripts/project-rules.mjs)、[样例](../../scripts/check-rules.mjs)。`npm run check:rules`、`npm run lint` | 0 错误，保留 5 条既有警告。跨模块行为仍需审查 |
| P2 [任务归档](../tasks/TSK-099-archive.md) | [任务工具](../../scripts/tasks.mjs)、[独立核对](../../scripts/check-history.mjs)。`npm run check:tasks`、`npm run check:tools` | 99 页，44 项活跃，55 项归档。迁移重跑、恢复、冲突、重开、增长均已检查 |

## 验证入口与反例

本地 Node 26.13.0、npm 11.20.0，测试副本只包含版本控制文件和非忽略的新文件。CI 使用 Node 24 与 Ubuntu 的 Chrome，尚待远端首轮。构建包含 tsc，普通 Jest 覆盖 58 个套件 667 例，甘特专项另跑 3 例。时间轴模型、排序及数据链路仍可独立运行。发布分支在首次远端写入前检查，验收只执行本地验证路径。

一次[完整计时](../assets/project-verification/verify.json)合计 38.82 秒。任务与文档检查合计 0.65 秒，lint 9.53 秒，浏览器两步 12.80 秒。保留快速命令和 PR 校验，避免修改个人 Git 钩子。失败会保留已完成阶段、退出码以及可用的合成截图和几何数据。

所有故障只在副本中注入，每轮恢复原文件。类型不匹配触发 TS2322，假断言使 Jest 失败，手改索引触发 Stale TODO。重命名 test:visual、移动 drawBar.ts、将 README 链接指向缺失文件分别触发文档失败。检查器覆盖现行指引、双语 README、索引、任务正文与本报告。历史研究按原时点保留，旧指引可由 `git show c6796c3:CLAUDE.md` 查阅。

实际 ESLint 配置对 TS、TSX 试验了字面类名与普通文本、正则定义与业务内联、React DOM 与 Icon、SVG、测试例外。[既有项](../../scripts/lint-debt.json) 在 46 个文件中记录 129 处正则、50 处类名、44 处 DOM。基线按文件、源码片段和出现次数匹配，新增不同表达式或增加相同表达式次数均报错。重构后同步缩减对应项。

## 视觉证据

[旧版 1848 px](../assets/project-verification/old-1848.png) · [新版 1×](../assets/project-verification/grid-1848-1.png) · [850 px 滚动 1.25×](../assets/project-verification/grid-850-1.25.png) · [短排期暗色 2×](../assets/project-verification/grid-1848-2.png) · [悬浮](../assets/project-verification/grid-1848-1-hover.png) · [命令菜单](../assets/project-verification/grid-1848-1-menu.png)

- 固定上海时区、日期、字体栈与动画。实际 CSS 和 SVG 共用 [Jest 渲染装置](../../tests/harness/ganttHarness.ts)。只改一处任务文字，整图哈希变化，局部判断通过。操作分栏后等待目标行、日期和滚动同步，避免固定等两帧时读到上一个表头。
- 横线检查避开日期竖线，对每条内部行边界逐物理列比较邻近背景与边界像素。三个视口分别取 11,799、6,963、24,543 点。亮暗方向相反，红通道差至少 5。检查左右行中心相差不超过 0.5 CSS px，摘要两端相对表头误差小于 1 px，检查端帽与透明命中面，拒绝额外刻线。
- 在隔离副本用旧构建的 0.5 px repeating-linear-gradient 替换样式，1848 px、1× 下首个缺口位于物理坐标 (398, 90)，通道差 0。三次均退出 1。恢复后不放宽阈值。系统字体回退和宿主主题仍可能影响字形。

## 行为与宿主边界

默认组直接使用 store 初始筛选和真实设置默认值，固定甘特入口、清空合成样本的全局标记。勾完所有叶子，根项仍可单独验收。完成根后整组隐藏、子孙原行不变。侧栏任务列表勾选后过滤该任务，甘特仍显示它，反向取消后侧栏恢复。禁用根项过滤分支使默认组两例均失败。其余组显式清空筛选，覆盖日、周、月、年、任务列表、标签、只查已完成、关闭层级、解除、撤销与改挂。重开时销毁视图、还原筛选与折叠并重扫文件。截止日序列 16、18、20、16 对应父条 18、18、20、18，保留原计划。

隔离桌面进程使用 Obsidian 1.15.1 应用包、1.8.4 安装器与独立配置。插件仅安装三个构建产物，另生成测试设置。两次生成的 plan.md 和 checks.md 摘要相同，普通目录重置和清理均被拒绝。Review 勾选后仍可见。拖动一格后起止从 12 月 14–16 日变为 15–17 日，检查了 checks.md。关闭原生菜单后实测解除父引用、点击通知撤销并恢复原标识。分栏 x 从 488 调到 476，折叠 Launch 后切换月视图、窗口重载、结束独立进程再启动，仍为 476 且只显示根行。原生菜单、移动端、主题组合、跨窗口、十万条宿主冷启动和持续内存另见 [TSK-014](../tasks/TSK-014-engine-qa.md) 与 [TSK-017](../tasks/TSK-017-tree-qa.md)。

## 性能校准

Apple M1 Pro、macOS arm64、Chrome 159.0.8154.59。每档预热一轮，取三轮中位数。下表为一次完整运行的毫秒数，最小值和最大值见[阶段 JSON](../assets/project-verification/performance.json)。数据在内存生成，已知 ID 定位到远期末行。更新使用准备好的行数组，含增量比较与布局。模型总计取每轮索引加转换的中位数。

| 行数 | 关系索引 | 行转换 | 模型总计 | 挂载与布局 | 定位 | 可见更新 |
|---:|---:|---:|---:|---:|---:|---:|
| 2,000 | 1 | 4 | 5 | 3 | 2 | 1 |
| 100,000 | 91 | 209 | 311 | 10 | 2 | 5 |
| 300,000 | 394 | 763 | 1,169 | 30 | 3 | 14 |

同一输入三批校准，十万索引中位数 135、126、111 ms，单轮观察到 156 ms。三十万建模 1,373、1,284、1,158 ms。原目标 150 和 1,200 ms 保留作优化参考，后者三批中两批触发。参考机采用固定上限 180 和 1,800 ms，给最高中位数约三成余量，挂载 80 ms，定位与更新保持 16 与 32 ms。无可靠的跨机历史基线，其他机器暂用三倍时间作粗筛，尚未在 Linux 校准。向定位加入 70 ms 延迟后首档触发失败。Chrome 首屏 478 节点，jsdom 三档为 479 节点及 328–330 个监听器，结构硬上限 1,800 / 600。此处不含全文搜索、I/O 或宿主冷启动。

## 迁移对账与恢复

- 工作区基线 TODO 为 213 行、29,317 字节。按旧协议登记本次任务后 214 行、29,489 字节。初次生成 64 行、5,463 字节，八项归档后 56 行、4,725 字节。旧索引 13 个详情原位保留，新增 86 个详情。53 个 done 与 2 个 wontfix 归档，47 个旧编号可检索。三条纯愿景保留在两份 Roadmap。
- [来源表](../../scripts/migration-20261215.txt)与[逐项指纹](../agents/history.sha256)覆盖 132 个 TODO 行、13 个内部索引行、4 个候选行。149 行对应 164 条引用。共享与拆分发生在 133、137、200、208、214、I29。旧工作树绝对路径脱敏，引用链接改相对路径。现行正文与旧引文分离。独立脚本核对行集合、指纹与归档位置，未发现漏项、重复主 ID 或失联详情。
- T34、T39 并入 TSK-001、TSK-006。T20 保留在 [TSK-061](../tasks/TSK-061-sort.md)，与 TSK-011 的阶段完工区分。T21a 已完成，拖动预览归 TSK-007。T23 自定义映射归 TSK-065。T12 与写入 GUID 方案保留取消理由。#43 分三项，其中标签后置与 #35 合并。旧四行候选拆成五项。TSK-013 保留开发结论。TSK-001、TSK-002 的历史证据已有代码变化，复核后再结项。
- 11 条试样中原位保留 11 条路径，移动 5 个关闭文件后仅 6 条原路径可访问。原位重开无需重命名文件。手改索引容易遗漏，详情生成便于检测过期。前 29 页已写入的中断副本重跑后与完整结果逐字节一致。连续两次迁移和两次 sync 没有新增差异。独立副本新建、推进、归档、重开后保留原链接和进展，重复编号被拒绝。再加 100 个已归档样例，试验索引保持 5,534 字节。
- 恢复时先保留现场。详情写到一半重跑 `npm run tasks:migrate -- --apply`，指纹已落盘但索引中断加 `--resume`。日常索引问题运行 `npm run tasks -- sync`。详见[任务流程](../agents/task-tracker.md)。

## 保留给维护者的决定

[#47](../tasks/TSK-079-derivative.md) 的派生版授权条件、[#46](../tasks/TSK-080-cascade.md) 的依赖级联是否立项、[#43](../tasks/TSK-084-scheduled-default.md) 的计划日期回填方式均维持现状。没有对外回复或新增版本承诺。
