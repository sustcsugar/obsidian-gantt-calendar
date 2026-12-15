# TSK-119 复核删除撤销与其他整文件写回路径

Status: needs-triage
Priority: unknown
Area: 写回

## 目标与来源

复核删除撤销与其他整文件写回路径

来源 · [report-full-review-2026-12-13 §3.6、§8.20](../archive/report-full-review-2026-12-13.md)

## 验收

检查 taskUndo 删除恢复的读取与 modify 之间插入外部编辑，验证不覆盖新内容。核对其他绕开 vault.process 的入口。

## 进展

- 2026-12-15 登记。
