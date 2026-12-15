# TSK-068 稳定内存身份

Status: done
Priority: unknown
Area: 数据层
Aliases: T31a
Closed: 2026-12-13

## 迁移来源 · 2026-12-15

> **151** T31a 稳定身份落地（2026-12-13，用户批准方案 A）：新增 `src/data-layer/taskIdentity.ts`（指纹 + 匹配：行号&指纹 → 指纹 → 位移校正后的行号），解析时把上一代 `stableId` 沿用到新一代任务；`taskKey` 与甘特 ID 优先用 `stableId`；删除占位改用上一代任务对象（带 stableId）。**不改缓存键/同步状态**——那是 `filePath:lineNumber` 的协议键（飞书 `obsidianTaskId` 依赖它），ID 掺哈希会让每次编辑都换身份、并冲掉现有同步状态。测试：`tests/taskIdentity.test.ts` 6 例（插行/就地改/插行+改/删除/同内容多条）
