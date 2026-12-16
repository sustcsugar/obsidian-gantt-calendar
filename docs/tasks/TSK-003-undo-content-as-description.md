# TSK-003 修复描述修改后无法撤销的问题

Status: done
Priority: P1
Area: 写回
Verification: verified
Closed: 2026-12-16
Aliases: T36
Related: TSK-001, TSK-119

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · reproduced

- 原判断 · 描述撤销会重复拼接日期和标签。
- 观察与依据 · 复用 taskUndo.test.ts 内存装置，解析 `- [ ] #工作 旧标题 📅 2026-12-13`。先用 updateTaskProperties 将 content 改为新标题，再以原任务和同一更新注册 registerProperty。undo() 返回 false，行保留新标题且日期和标签各一份。复现了无法还原，未复现旧的重复文本。
- 下一步 · 检查改名后如何安全定位原行，补无并发时逐字恢复、外部再次改名时拒绝覆盖两例。删除恢复单列 TSK-119。
- 去重 · 与 TSK-001, TSK-119 相关，验收目标独立。

## 历史问题

撤销走的是同一键复制：`updates.content = oldTask.content`，而 `content` 是含元数据的整行正文。写回时它被当成描述，标签和日期各再追加一次。

## 历史证据

- `taskUndo.ts:117-123` 与 `taskSerializer.ts:128` 的字段语义不一致。
- 实测：撤销一次描述改写后得到 `#工作 旧标题 📅 2026-12-13 #工作 📅 2026-12-13`。

## 验收

- 用例：改描述 → 撤销 → 整行文本与原始行逐字节相同。

## 关联

- 旧编号 T36

## 迁移来源 · 2026-12-15

> **142** T36 P1 撤销 `content→description` 反演 ← TSK-003：撤销时 `updates.content = oldTask.content` 把整行正文当描述，标签与日期重复追加；改为按原行整体恢复或只回滚变更字段
>
> **I13** \| TSK-003 \| [撤销把原文当描述写回，标签与日期重复](TSK-003-undo-content-as-description.md) \| open \| P1 \| 写回 \| TODO T36 \|

## 审查跟进 · 2026-12-16

Windows，Node 24.12.0，59c2f26 合成案例。验证带标签改名、外部再次改名及无关字段保留。

## 进展

- 2026-12-16 · in-progress → done · Windows 59c2f26 工作区，自动化验收。taskUndo.test.ts 改名后逐字恢复标题、标签和日期，覆盖有无 tid 两种情况。再次改名拒写。 桌面宿主和触屏未实测。

## 代码审查复验 · 2026-12-16

- Windows，59c2f26 工作区，合成笔记与内存服务。重开。S04、F13 以标签后置的原文改名再撤销，要求整行逐字节还原。
- 2026-12-16 · done · 自动化先复现再修复，Windows Node 24，10 套件 190 项通过。taskUndo.test.ts 覆盖标签后置、额外空格、数字列表、改名后再编辑和冲突保护。更新成功后保留实际写入前后行，原文未再变动时精确还原。未实测桌面宿主、触屏和真实飞书。
