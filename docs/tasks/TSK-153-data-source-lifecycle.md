# TSK-153 阻止数据源销毁后迟到的任务发布

Status: done
Priority: P1
Area: 数据层
Verification: verified
Closed: 2026-12-19
Related: TSK-115

## 目标与来源

阻止数据源销毁后迟到的任务发布

来源 · [D04 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

阻塞 A 的刷新，destroy/clear 后返回 B，仓库保持空；重建后旧读取不能覆盖新数据或通知旧订阅

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [D04 / AC-D04](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/data-layer/MarkdownDataSource.ts、src/TaskStore.ts（确需时）。
- 公开测试入口 · tests/incrementalMatchesRescan.prop.test.ts；MarkdownDataSource.initialize/processFileModification/destroy。
- 通过条件 · 阻塞 A 的刷新，destroy/clear 后返回 B，仓库保持空；重建后旧读取不能覆盖新数据或通知旧订阅。
- 剩余阻塞与解除条件 · 无。调查已复现，先补持久回归。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。

- 2026-12-19 · ready-for-agent → done · 实施完成。src/data-layer/MarkdownDataSource.ts 新增 generation 代际：destroy 时递增；readAndPublish 在读取后与发布前校验代际，旧代结果直接丢弃；rename 事件里的异步解析同样校验，不再写缓存或发布旧路径删除。新增 tests/dataSourceLifecycle.test.ts 3 例（刷新读取期间 destroy+repo.clear、destroy 后重建再释放旧读取、rename 解析迟到），修复前 2 例失败（迟到的 B 与 stale 进入仓库），修复后 3/3 通过；重建场景原本靠 before!==cache 重读巧合通过，保留为守卫。全量 Jest 73 套 920 例通过。验收范围：自动化 ✓；桌面/触屏/远端不涉及（纯数据层生命周期）。
