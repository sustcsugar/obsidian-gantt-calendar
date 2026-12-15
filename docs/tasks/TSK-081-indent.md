# TSK-081 #44 文件列表目录缩进漂移

Status: open
Priority: unknown
Area: 样式

## 下一步与验收

按下方目标核对行为与验收条件，记录复现或验证结果。

## 迁移来源 · 2026-12-15

> **196** GitHub Issue #44 启用插件后文件列表目录缩进漂移（2026-11-20 提出，https://github.com/sustcsugar/obsidian-gantt-calendar/issues/44）
>
> **197** 报告者 11-25 已确认：仅启用本插件即复现、禁用即消失（其他插件全关）。操作路径：点目录 → 点子目录下文档 → 再点目录，目录下文档向右缩进。11-25 后无人跟进，**先回复进展**
>
> **198** 排查（`/diagnosing-bugs`，干净 vault 复现）：首要嫌疑 `src/views/EmbeddedNoteEditor.ts` 临时把 `workspace.setActiveLeaf` 替换为空函数（L31–43、L143，自述「hack 风险高」），若恢复失败或与用户点击交错会影响文件列表的 reveal/缩进；`styles.css` 已排除直接命中 `.nav-*`/`.tree-item` 的规则
