# TSK-132 优化 GitHub Actions 运行治理

Status: ready-for-agent
Priority: P1
Area: 工程
Verification: unverified
Related: TSK-124, TSK-125, TSK-129

## 目标与来源

减少开发分支的重复运行，同时保留主分支交付证据。复盘中两次推送仅隔 3 秒，最终运行安装依赖约 51 秒。

来源 · [TSK-125](TSK-125-engineering-governance.md) 实施复盘 · 2026-12-16 确认拆分。

## 范围与接口

维护触发条件、并发取消、依赖缓存及产物关联。复用[成功运行](https://github.com/sustcsugar/obsidian-gantt-calendar/actions/runs/49586378176)的九份样本。Linux 多轮校准归 TSK-124，失败产物证据供 TSK-125 使用。

前置任务 · 无，可独立开始。

## 验收

- [ ] 演练开发分支连续推送与已开 PR 的推送，避免重复验证，保留主分支每次完整交付证据。
- [ ] 分别记录缓存命中和未命中的安装时间、运行环境及样本数。
- [ ] 在获授权的受控环境核验失败诊断下载和脱敏，不向主分支提交故意失败的改动。
- [ ] 成功与失败产物可追溯到运行、尝试次数及提交。无远端证据时明确保留待验项。

## 进展

- 2026-12-16 已确认范围与依赖，待实施。
