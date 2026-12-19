# TSK-167 隔离异步事件异常并确保一次性订阅释放

Status: done
Priority: P2
Area: 数据层
Verification: verified
Closed: 2026-12-19
Related: TSK-166

## 目标与来源

隔离异步事件异常并确保一次性订阅释放

来源 · [D11 专项规格](../plans/2026-12-19-task-format-data-architecture-spec.md)

## 验收

同步抛错、异步拒绝、once 抛错和卸载均不影响其他订阅，无未处理拒绝及重复回调

## 进展

- 2026-12-19 登记。

## 专项实施交接

- 规格与验收 · [D11 / AC-D11](../plans/2026-12-19-task-format-data-architecture-spec.md)。
- 写入范围 · src/data-layer/EventBus.ts、types.ts（确需时）。
- 公开测试入口 · EventBus on/once/emit/off 公共入口新增针对性 Jest 测试。
- 通过条件 · 同步抛错、异步拒绝、once 抛错和卸载均不影响其他订阅，无未处理拒绝及重复回调。
- 剩余阻塞与解除条件 · 无；先测试复现，保持现有发布时序。
- 证据 · 2026-12-19 专项调查及规格第 2、4 节。先复跑合成行为，临时调查测试未保留。本票交付尚未验证；桌面、触屏、外部插件按相关验收执行。

- 2026-12-19 · ready-for-agent → done · 实施完成。src/data-layer/EventBus.ts：emit 对返回 Promise 的处理器挂 .catch 记录异步错误，不再产生未处理拒绝；once 改为先释放再调用并透传返回值，同步抛错、异步拒绝、重入 emit 都不会重复回调。新增 tests/eventBus.test.ts 6 例（同步抛错隔离、异步拒绝、once 同步抛错/异步拒绝/重入、派发中自卸载），修复前 4 例失败，修复后 6/6 通过。eslint.config.mjs 在 tests 块声明 process 全局（沿用 bench 块先例）以断言无未处理拒绝。全量 Jest 73 套 920 例通过，lint 0 错误。验收范围：自动化 ✓；桌面/触屏/远端不涉及（纯事件总线，无界面行为变化）。
