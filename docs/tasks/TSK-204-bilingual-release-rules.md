# TSK-204 固化双语发布与英文提交约束

Status: done
Priority: P2
Area: 工程
Verification: verified
Closed: 2026-12-22

## 目标与来源

将以下长期约束写入协作指引与开发导航：

1. README 更新必须同步 [English](../../README.md) 与 [中文](../../README_zh.md)，内容一一对应。
2. GitHub Release 说明使用中英双语：英文段在前，`---` 分隔后接中文段，条目一一对应。
3. 所有提交信息使用英文。
4. 版本号与 git tag 不带 `v` 前缀（沿用 1.6.3 发布做法）。

来源 · 用户 2026-12-22 指示：“为项目添加约束与规则，以后所有的 readme 和 release 都使用中英双语，所有的 commit 都使用英文”。

## 验收

- [AGENTS.md](../../AGENTS.md) 的每次变更与安全审查包含双语文档/Release 与英文提交规则。
- [开发导航](../agents/development.md) 新增“文档、提交与发布约定”：README 双语同步、双语 Release 模板与 `gh release edit --notes-file` 校准方式、tag 无 `v` 前缀、英文提交信息格式。
- `npm run verify -- --scope docs` 通过（check:tasks / check:docs / check:moves）。

## 进展

- 2026-12-22 登记。

- 2026-12-22 · needs-triage → in-progress · 开始落地规则：AGENTS 增补双语文档与 Release 条目，开发导航新增文档、提交与发布约定一节；详情同步验收标准。

- 2026-12-22 · in-progress → in-progress · 2026-12-22 实现与证据：AGENTS.md 每次变更第 4 条改写为双语对应并链接新规，安全审查新增双语文档与发布条目（README 英中两份一一对应、Release 英文在前 --- 分隔后接中文、版本号与 tag 不带 v 前缀）；docs/agents/development.md 末尾新增文档、提交与发布约定一节（双语文档、双语 Release 模板、release.sh 默认取 tag 注释并用 gh release edit --notes-file 校准、tag 无 v 前缀、英文提交信息格式与 type 约定）。验证：npm run verify -- --scope docs --task TSK-204 因工作区存在进行中的未知改动自动升级 full，12 步全部 passed（check:tasks/check:docs/check:moves/lint/check:rules/build/check:tools/check:verify/test/bench:gantt/test:visual/bench:browser）。桌面/触屏不适用：纯文档约束，不改变运行时行为。

- 2026-12-22 · in-progress → done · 验收完成：双语文档/Release 与英文提交约束已写入 AGENTS.md 与开发导航；verify full 12 步全部通过，check:tasks 与 check:docs 复核通过。
