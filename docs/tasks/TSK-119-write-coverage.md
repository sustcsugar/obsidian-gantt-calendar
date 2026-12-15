# TSK-119 保护删除撤销时的外部编辑并复核整文件写回

Status: needs-triage
Priority: unknown
Area: 写回
Verification: reproduced
Related: TSK-001, TSK-003, TSK-105

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · reproduced

- 原判断 · 删除撤销在读取和整文件修改之间可能覆盖外部编辑。
- 观察与依据 · 使用 taskUndo.test.ts 的 makeApp 和 makeService，p.md 初始只有 first，注册第 0 行被删的 `- [ ] restore`。令 vault.read 取旧值后向内存文件另起一行追加 external，再返回旧值。undo() 返回 true，最终只有恢复行和 first，external 丢失。
- 下一步 · 把删除恢复纳入受保护的最新内容变换，补并发插入和拒写测试，再扫描其余整文件修改入口。TSK-003 只测属性撤销。
- 去重 · 与 TSK-001, TSK-003, TSK-105 相关，验收目标独立。

## 目标与来源

复核删除撤销与其他整文件写回路径

来源 · [report-full-review-2026-12-13 §3.6、§8.20](../archive/report-full-review-2026-12-13.md)

## 验收

检查 taskUndo 删除恢复的读取与 modify 之间插入外部编辑，验证不覆盖新内容。核对其他绕开 vault.process 的入口。

## 进展

- 2026-12-15 登记。
