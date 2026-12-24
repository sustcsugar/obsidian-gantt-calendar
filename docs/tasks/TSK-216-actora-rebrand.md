# TSK-216 将 Gantt Calendar 更名为 Actora 并保持升级兼容

Status: open
Priority: unknown
Area: 品牌与发布
Related: TSK-213
Verification: unverified

## 目标与来源

将对外显示名称由 Gantt Calendar 改为 Actora。以行动与时间为品牌语义方向（Act + Ora 为命名解释候选）；沿用 [现有重命名方案](../plans/2026-12-23-memo-integration-spec.md#九插件改名研究及发布规格mem-15) 的稳定 ID 升级策略。发布时间、仓库是否迁址及品牌文案待后续确认。

来源 · 用户于命名讨论中明确选定 Actora，并要求先登记任务

## 验收

核验社区目录的名称唯一性及命名规则；统一 manifest.name、界面和双语 README/Release 的品牌文案；在隔离库验证旧版本同 ID 升级后设置、任务与项目数据、快捷键、命令、视图状态、嵌入块、缓存和飞书同步继续可用，按自动化、桌面与触屏分别记录证据。

## 进展

- 2026-12-24 登记。

- 2026-12-24 · needs-triage → open · 品牌显示名 Actora 已由用户确认；当前仅登记任务。稳定插件 ID、配置与既有接口的兼容验证、名称查重及具体发布时间待后续处理。

- 2026-12-24 · open → open · 登记验证：npm run check:tasks 通过（216 项任务）；npm run check:docs 通过（23 项测试）。verify 的 docs 请求因工作区并行实现改动自动扩大到 full，已中止重复检查以免影响其他工作。更名尚未实施，桌面、触屏与升级专项验收待后续。
