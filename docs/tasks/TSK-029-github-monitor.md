# TSK-029 外部反馈监控

Status: done
Priority: unknown
Area: 工程
Closed: 2026-11-17

## 迁移来源 · 2026-12-15

> **67** GitHub issue 定期监控：新增 `scripts/check_github_issues.py`（抓取 issues 列表页内嵌 JSON，无需认证、规避 API 匿名限流）；创建 Harness 定时任务「检查 GitHub issue 并发送汇总」，每天 10:00（Asia/Shanghai）运行脚本并与历史对比汇总新增/有更新的 issue 到本会话。注：基线 11 个 open issues（#31/#34-#43）。11-18 追加：gh CLI 重新认证成功后，定时任务已切换为 `gh issue list`（认证限额 5000 次/小时），Python 脚本保留作后备。
