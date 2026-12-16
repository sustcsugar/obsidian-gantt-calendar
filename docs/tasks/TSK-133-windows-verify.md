# TSK-133 修复 Windows Git Bash 全量验证

Status: done
Priority: P1
Area: 工程
Verification: verified
Closed: 2026-12-16

## 目标与来源

在 Windows Git Bash 直接运行项目全量验证，保留临时仓库隔离、链接防护、中断恢复和性能预算。范围限于开发验证工具。

来源 · 用户反馈，2026-12-16

## 验收

- 在普通权限下通过临时 Git 仓库、目录复制、链接拒绝和中断报告回归。
- 在 Windows Git Bash 直接执行 `npm run verify`，全部 12 项通过，`node scripts/check-evidence.mjs` 核对通过。

## 进展

- 2026-12-16 · needs-triage → in-progress · Windows Node 24.12.0，Git 2.50.1，59c2f26 构建通过，验证在临时 Git 仓库初始化时失败。
- 2026-12-16 · Git Bash 中 `npm run verify` 报空设备路径无效。单跑工具检查复现同步递归复制异常退出和文件符号链接权限不足。中断测试强制结束进程后，报告仍为 running。改用仓库内独立配置路径、异步复制和目录联接，分别测试可处理中断与强制终止。

- 2026-12-16 · in-progress → done · 自动化验收通过。基于 59c2f26，工作区摘要 c9b5cb58bdfa，Windows Git Bash 5.2.37、Node 24.12.0、npm 11.6.2、Chrome 159。npm run verify 全部 12 项通过，含文档 19 项、验证器 14 项、Jest 671 项及甘特结构 3 项，九组性能样本核对通过。仅改开发验证工具，Obsidian 桌面和触屏交互不涉及，未做真机验收。

- 2026-12-16 · done → open · 第二轮全量验证遇到 Windows EPERM。check:tools 的 20 进程并发追加中，读取 writer 目录与锁释放交错，单进程退出。补瞬时读取失败及持续拒绝测试，保留并发数和所有权检查。

- 2026-12-16 · open → in-progress · Windows Git Bash 已复现，按 P1 验证工具故障处理。

- 2026-12-16 · in-progress → in-progress · Windows Git Bash 下隔离子进程单次 EPERM 测试先失败，增加最多三次身份重读后 node scripts/check-tracker.mjs 通过。持续拒绝访问仍报错，20 次并发创建和 20 次追加均完整，中断恢复与冲突防护通过。待全量复核。

- 2026-12-16 · in-progress → done · 59c2f26 工作区 · Windows Git Bash 下 npm run verify 全部 12 阶段通过。文档 19 项、验证器 14 项、Jest 61 套件 803 项、甘特结构 3 项、浏览器视觉与性能均通过。node scripts/check-evidence.mjs 核对九组样本一致。工具修复不涉及宿主和触屏操作。
