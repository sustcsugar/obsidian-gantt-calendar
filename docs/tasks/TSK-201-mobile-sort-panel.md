# TSK-201 实现手机任务库多规则排序面板与行交互

Status: done
Priority: P1
Area: 移动端
Closed: 2026-12-22
Verification: verified
Depends-On: TSK-199, TSK-200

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

- 2026-12-22 · open → partial · 实现完成：新增 SortRulePanel 与 SortFieldMenu，替换旧单选排序菜单；排序按钮名称固定为排序，有规则时 aria-pressed 为 true；面板含清除排序、空状态、添加规则、规则行、字段下拉、方向切换、删除；字段下拉已使用项禁用并标注已使用；新增规则取第一个未使用字段和默认方向；三条上限禁用并提示；方向切换和删除即时生效；320px 单行可用且无系统 select。移除旧 sort/setSort 与 legacySortIndexFromRules。新增面板增删改、已使用字段、上限、即时重排、清除、320px 与 CSS 测试。npm run verify 全量 12 步通过（76 suites / 996 tests；lint 0 error / 64 warning）。本票范围完成；整体功能待 TSK-202 与 TSK-203。

- 2026-12-22 · TSK-203 集成复核 AC-1/5。空规则打开时 Chrome 计算背景从透明变为 5% 黑色，已排除排序按钮的通用展开底色，仅按 aria-pressed 激活。三档宽度回归通过。

- 2026-12-22 · partial → done · 面板规则行与即时排序通过三档宽度、深浅色及隔离宿主模拟，证据见 TSK-203。
