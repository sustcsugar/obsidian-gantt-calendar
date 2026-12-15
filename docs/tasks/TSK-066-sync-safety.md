# TSK-066 同步方向、原子写入和删除墓碑

Status: open
Priority: P0
Area: 同步
Aliases: T24
Verification: needs-regression
Related: TSK-056, TSK-057, TSK-116

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 方向限制、断电保存和删除墓碑可能缺失。
- 观察与依据 · syncManager.ts 按方向分流，SyncSettingsBuilder.ts 的 testSync 入口仍实例化 FeishuTaskSync，参数不含方向。syncState.ts 直接 adapter.write。未在模拟服务中注入中断或删除，不能断定会反向覆盖。
- 下一步 · 分别在只导入、只导出下模拟两端删除与写入中断，重启两轮查反向请求、状态可读性及已删项是否复活。
- 去重 · 与 TSK-056, TSK-057, TSK-116 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **138** T24 P0 同步：`syncDirection` 生效 + 状态文件原子写 + 删除墓碑
