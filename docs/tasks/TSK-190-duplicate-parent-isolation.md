# TSK-190 重复父 tid 的子任务静默挂到首个重复项且无提示

Status: needs-triage
Priority: P1
Area: 关系
Related: TSK-177,TSK-016
Verification: reproduced

## 目标与来源

现象：两个真实任务共用同一 tid 时，parentTid 指向该 tid 的子任务会被挂到输入顺序里最先出现的重复项，换排序后父项随之变化，子任务行没有告警。buildTaskHierarchy 注释写明“父是重复任务 → invalidParent，作为根节点”，但第二遍连边只检查 parent.task.repeat，未检查 duplicateTids。期望（C7）：缺失、重复、自引、循环均保留真实任务，隔离无效关系，必要时提升并提示，不推断关系。实际：projectList 探针 [a1(tid=dup,a.md), a2(tid=dup,b.md), child(parent=dup)] 两种顺序分别得到 parent=a.md / parent=b.md，childWarning=false。证据：artifacts/174/review 下的探针输出；2026-12-19 复核。

来源 · TSK-174 审查 · 规格 C7

## 验收

合成两条同 tid 父任务和一条 parentTid 指向该 tid 的子任务：1) 任意输入顺序下子任务的归属一致；2) 子任务或其父链出现告警标记，或子任务按 C7 提升为根并提示；3) 不写回、不补 ID、不调整缩进；4) listProjection 与甘特回归通过，补充行为测试。

## 进展

- 2026-12-19 登记。
