# TSK-141 修复飞书同步写回身份与并发校验

Status: partial
Priority: P1
Area: 同步
Verification: needs-regression

## 目标与来源

修复飞书同步写回身份与并发校验

来源 · FS-02 A03-A04

## 验收

行漂移、同名与并发修改不产生错误基线

## 进展

- 2026-12-18 登记。

## 实施交接

[飞书同步规格](../plans/2026-12-18-feishu-sync-quality-spec.md)

FS-02 / A03-A04。写入范围：FeishuTaskSync、taskUpdater（确需时）、合成笔记测试。先补 sync 入口写入前后插行、同名、重复 GUID 和目标字段并发用例，检查完整原文、实际任务 ID、状态与下轮零串写；复用 updateTaskProperties 原子返回。无业务前置，与 140 共改文件需串行集成。

- 2026-12-18 · FS-02 模拟 pull 更新前用户把截止日 17 改为 19，远端计划写 22；普通测试失败在 pulled=0，实际 1。已恢复 it.failing。宽松重读定位风险仍待独立复现。桌面、触屏与真实飞书未测。

- 2026-12-18 · 实施 · FS-02 使用原子更新返回任务，拒绝扫描后的同步字段修改；导入生成写入凭据，删除宽松行号/同名回退；远端更新前 GET 检查版本和字段。模拟并发本地、远端、追加后修改均通过。远端 GET 与 PATCH 间没有已证实 CAS 能力，真实账号和设备尚未验收。

## 双格式专项实施交接 · 2026-12-19

- 规格与验收 · [S02 / AC-S02](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 专项写入范围 · src/data-layer/feishu-sync/FeishuTaskSync.ts、MarkdownDataSource.ts、统一格式选择与身份入口。
- 公开测试入口 · tests/feishuSync.test.ts、syncManagerMigration.test.ts；实际导入创建与下一轮同步。
- 通过条件 · 三种读取配置创建符合默认写入策略，回读身份正确，第二轮不重复建，单向无逆向写。
- 专项前置 · TSK-155、TSK-158。仅约束本节新增验收，原目标与历史证据继续适用。
- 剩余阻塞及解除 · TSK-155/158（Q2）是新增格式创建验收前置；原有同步保护照常。
- 证据 · 专项调查与规格第 2、4 节，新增验收尚未实施，先补行为测试。
