# TSK-119 保护删除撤销时的外部编辑并复核整文件写回

Status: done
Priority: P0
Area: 写回
Verification: verified
Closed: 2026-12-16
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

## 审查跟进 · 2026-12-16

Windows，Node 24.12.0，59c2f26 合成案例。删除与撤销在读取旧值后插入 external，两条路径均丢行。复核同名、拒写和整文件修改入口。

- 2026-12-16 · in-progress → done · Windows 59c2f26 工作区，自动化验收。deleteTask.test.ts、taskUndo.test.ts 验证并发追加、拒写、同名歧义、已恢复及过期通知。删除和撤销共用 processTaskFile。复核 src 下整文件写入，飞书追加已走 vault.process。仅有 read 和 modify 的兼容接口复读发现差异时拒写，无法保证原子性。 桌面宿主和触屏未实测。

## 代码审查复验 · 2026-12-16

- Windows，59c2f26 工作区，合成笔记与内存服务。重开。F11、F16、F17 删除撤销区分同文副本、已手工恢复的 tid 或 GUID，逐字还原单行 LF、CRLF 及无末尾换行。
- 2026-12-16 · done · 自动化先复现再修复，Windows Node 24，10 套件 190 项通过。deleteTask.test.ts 通过实际删除与撤销命令验证同文数量、手工恢复的 tid 和 GUID、LF、CRLF 与无末尾换行。未实测桌面宿主、触屏和真实飞书。

## 第二轮代码审查 · 2026-12-16

- Windows · 59c2f26 工作区，合成笔记。重开。P1 规格 15。删除后新增 YAML 或围栏，撤销按旧行插入破坏正文。插入前检查边界和邻行，不确定时拒写。

- 2026-12-16 · in-progress → done · 第二轮先补测试复现再修复。删除快照校验邻行和正文边界。新增 YAML、围栏和改写段落均拒绝插入。 Windows Node 24，Jest 10 套件 202 项通过。桌面、触屏及真实飞书未实测。
