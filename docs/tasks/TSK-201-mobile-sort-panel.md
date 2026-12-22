# TSK-201 实现手机任务库多规则排序面板与行交互

Status: open
Priority: P1
Area: 移动端
Depends-On: TSK-199, TSK-200
Verification: unverified

## 目标与来源

用规则面板替换标题行单选排序菜单：空状态、添加/删除规则、字段下拉、方向单切换、3 条上限、即时重排、320px 单行布局。

来源 · [多规则排序实施规格](../plans/2026-12-22-mobile-multi-rule-sort-spec.md) · Q1、Q5–Q9、Q11、Q14–Q16、Q18、Q20–Q23、Q25–Q26

## 规格与覆盖

- REQ-1：手机任务库限定、排序按钮激活态、名称“排序”。
- REQ-5：新增规则默认字段、已使用字段禁用并标“已使用”。
- REQ-6：空状态提示、清除排序、清空筛选不清排序、3 条上限提示。
- REQ-8：面板标题/清除/规则列表/底部 `+`；行布局 24+flex+44+44、56px、320px 省略号。
- REQ-9：方向 44px 单切换、↑/↓、aria-label、Space/Enter、live region、删除无确认。
- REQ-11：字段/方向/顺序变化即时重排并更新结果数。
- AC-1、AC-2、AC-4、AC-5、AC-6、AC-11（布局部分）。

## 写入范围

- `src/ui/mobile/MobileWorkspace.tsx`：移除 `SORT_KEYS` 与单选排序 popover；改为 `data-popover="sort"` 规则面板；排序按钮 `aria-label="排序"`、`aria-pressed`、`aria-expanded`。
- 新增 `SortRulePanel` 组件（与 `MobileWorkspace.tsx` 同目录）：标题行、规则列表、空状态、底部 `+`、行组件（手柄、字段下拉、方向切换、删除）。
- `src/styles/components/mobile.css`：面板、行、手柄、方向、删除、空状态、320px、减少动态效果。
- `src/i18n/locales/{zh,en}.json`：字段名、方向、空状态、清除排序、最多规则、live region。
- `tests/mobileWorkspace.test.ts`：面板行为与 CSS 断言。

## 公开测试入口

- `tests/mobileWorkspace.test.ts`
- `npx jest tests/mobileWorkspace.test.ts`
- `npm run test:visual`
- `npm run verify`

## 可观察通过条件

- 空面板只有居中 `+` 和提示；列表按默认日期顺序；排序按钮无激活态。
- 添加“截止时间降序 + 优先级降序”后列表按两级顺序重排，结果数不变。
- 方向按钮点一下翻转并播报；删除立即生效；3 条后 `+` 禁用并提示；已使用字段禁用并标“已使用”。
- 320/390/430 下面板单行可用，无横向滚动、重叠或换行；方向和删除热区 44px。
- 不出现系统 `<select>`；桌面任务视图/侧栏排序不变。

## 前置与阻塞

- 前置 TSK-199（比较器）与 TSK-200（持久化/迁移）。
- 无阻塞；拖拽键盘无障碍由 TSK-202 单独承接，本票先保证行 UI 与即时重排。

## 验收

标题行排序按钮打开面板；空状态+提示；增删规则；字段下拉已使用禁用+“已使用”；方向单切换；3 条上限；即时重排；320px 单行；i18n/CSS。

## 进展

- 2026-12-22 登记。

- 2026-12-22 · needs-triage → open · 暂不就绪：前置 TSK-199、TSK-200 未完成；比较器与持久化就位后再做面板与行交互。
