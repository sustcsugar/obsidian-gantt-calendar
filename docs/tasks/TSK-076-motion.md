# TSK-076 遵循减少动态效果偏好

Status: open
Priority: P1
Area: 交互
Aliases: T28
Verification: needs-regression
Related: TSK-109

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 系统减少动画偏好应覆盖整个应用。
- 观察与依据 · tokens.css 与 react-base.css 已处理 prefers-reduced-motion，App.tsx 仍用 AnimatePresence 的 wait 模式。日历集成测试替代了 motion，无法观察真实动画。
- 下一步 · 在 Chrome 开关系统偏好，分别记录切换视图、开关菜单和弹窗的位移与等待时间。
- 去重 · 与 TSK-109 相关，验收目标独立。

## 迁移来源 · 2026-12-15

> **167** T28 P1 `<MotionConfig reducedMotion="user">` + 去掉 `AnimatePresence mode="wait"`
