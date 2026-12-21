# TSK-150 用示例库重写中英文 README 并展示当前功能

Status: done
Priority: P2
Area: 文档
Verification: verified
Closed: 2026-12-21

## 目标与来源

用示例库重写中英文 README 并展示当前功能

来源 · 用户需求

## 验收

中英文功能与代码一致，合成库实拍，图片、链接和示例可复核

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → in-progress · 已核对示例库、命令和默认设置。独立配置加载示例库副本，实拍桌面视图。

- 2026-12-19 · in-progress → done · 桌面 Obsidian 1.15.1 独立配置载入 12 篇示例笔记，切换六视图和侧栏，筛选进行中，展开创建面板并放弃草稿。双语 README 共用 7 张合成库实拍图。自动检查 node scripts/check-docs.mjs 扫描 242 篇，0 失败。触屏与飞书联机未测，本文档任务不改变运行行为。

- 2026-12-21 · done → open · 2026-12-21 重开：按用户最新要求全量重写中英文 README，改为 11 张桌面端实拍与 9 张手机端模拟截图，并把 example-vault 全量改为英文。

- 2026-12-21 · open → done · 双语 README 按当前实现全量重写，覆盖安装、示例库路线、六桌面视图、创建/编辑、手机端、语法与重复、全部设置、飞书同步与排障；11 张桌面实拍与 9 张 390×844 手机模拟截图均已入文并明确模拟范围。example-vault 的 46 篇笔记、4 幅 SVG 及目录文件名全英文，保留 88 条带标记任务、10 张 Mermaid 图与跨文件三级关系，47 组重命名/编辑进入受审清单。npm run verify 全量通过：check:tasks、check:docs、check:moves、lint、check:rules、build、check:tools、check:verify、test（76 套 978 项）、bench:gantt、test:visual、bench:browser。实体触屏与飞书联机未执行。

- 2026-12-21 · done → open · 2026-12-21 重开：按用户要求进一步精简中英文 README，补充项目徽章，并保留桌面端与手机端全量截图展示。

- 2026-12-21 · open → done · 2026-12-21 · open → done · 中英文 README 从各 337 行压缩到 107 行，顶部改为记忆点标语、能力速览和全量截图画廊；新增 Obsidian 1.13+、动态版本、Verify 与 MIT 四枚徽章，全部徽章地址返回 200。两端均保留 20 张截图引用（桌面 11 张实拍、手机 9 张 390×844 模拟截图）及模拟范围说明，路线图状态与开发命令同步。全量 npm run verify 通过，包含 check:tasks、check:docs、check:moves、lint、check:rules、build、check:tools、check:verify、test（76 套 978 项）、bench:gantt、test:visual、bench:browser；无运行时代码改动。实体触屏与飞书联机未执行，仍待后续验收。

- 2026-12-21 · done → open · 2026-12-21 重开：为手机端截图生成限宽缩略图并改为并排展示，点击仍查看原始 585×1266 截图，降低 README 纵向占用。

- 2026-12-21 · open → done · 手机端 9 张 585×1266 原图保留并生成 120×260 缩略图，中英文 README 均改为 5 列紧凑画廊，点击缩略图仍打开原图；全量 npm run verify 通过（含 76 套 978 项测试），无运行时代码改动。实体触屏与飞书联机仍待验收。
