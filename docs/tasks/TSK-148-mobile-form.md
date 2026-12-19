# TSK-148 移动 V3 表单与跨端验收

Status: partial
Priority: P1
Area: 移动端
Verification: needs-regression
Related: TSK-138,TSK-139

## 目标与来源

移动 V3 表单与跨端验收

来源 · V3

## 验收

底部面板、标签、键盘、重复、连续批量创建和桌面触屏验收

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → partial · 复用 TSK-138、TSK-139 的日期与表单，增加移动端底部面板和行内标签。待自动化与设备验收。

- 2026-12-19 · partial → partial · 2026-12-19 · 移动模型、组件、原表单、翻译键四套专项测试 16 项通过。Chrome 合成宿主覆盖 320px 属性页、390px 双滚轮、430px 行内标签、退出保护与快捷优先级。设备上的键盘、安全区、第三方主题、原生返回、真实写回与跨插件兼容仍待验收，详细自动化结果见本地 artifacts/verify.json。

## 双格式专项实施交接 · 2026-12-19

- 规格与验收 · [A05 / AC-A05](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 专项写入范围 · src/ui/mobile、src/ui/modals、共享任务操作与验收库；新增跨端测试。
- 公开测试入口 · tests/mobileV3.test.ts、mobileWorkspace.test.ts、calendarHierarchy.test.ts，桌面及移动真实入口。
- 通过条件 · 四类格式创建、修改、完成、取消、删除、撤销、改挂结果等价；真机键盘、取消、旋转、重启分别记证据。
- 专项前置 · TSK-168、TSK-010、TSK-016、TSK-169。仅约束本节新增验收，原目标与历史证据继续适用。
- 剩余阻塞及解除 · TSK-168/010/016/169 为专项最终验收前置；现有 V3 真机验收可先做。
- 证据 · 专项调查与规格第 2、4 节，新增验收尚未实施，先补行为测试。
