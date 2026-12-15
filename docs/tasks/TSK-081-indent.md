# TSK-081 #44 复核文件列表目录缩进漂移

Status: open
Priority: unknown
Area: 样式
Verification: needs-regression
Related: TSK-017

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · #44 报告打开子文件后目录缩进增加。
- 观察与依据 · EmbeddedNoteEditor.ts 仍临时替换并恢复 setActiveLeaf。未在宿主复现，不能据此归因。
- 下一步 · 空白隔离库仅启用该插件，依次点目录、子文档、原目录，记录缩进和活动叶，再禁用对照并补主题版本。
- 去重 · 与 TSK-017 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **196** GitHub Issue #44 启用插件后文件列表目录缩进漂移（2026-11-20 提出，https://github.com/sustcsugar/obsidian-gantt-calendar/issues/44）
>
> **197** 报告者 11-25 已确认：仅启用本插件即复现、禁用即消失（其他插件全关）。操作路径：点目录 → 点子目录下文档 → 再点目录，目录下文档向右缩进。11-25 后无人跟进，**先回复进展**
>
> **198** 排查（`/diagnosing-bugs`，干净 vault 复现）：首要嫌疑 `src/views/EmbeddedNoteEditor.ts` 临时把 `workspace.setActiveLeaf` 替换为空函数（L31–43、L143，自述「hack 风险高」），若恢复失败或与用户点击交错会影响文件列表的 reveal/缩进；`styles.css` 已排除直接命中 `.nav-*`/`.tree-item` 的规则
