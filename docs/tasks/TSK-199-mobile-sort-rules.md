# TSK-199 建立手机任务库多规则排序模型与比较器

Status: done
Priority: P1
Area: 移动端
Closed: 2026-12-22
Verification: verified

## 目标与来源

为手机任务库多规则排序建立可复用的规则模型和比较器：7 个字段、每字段一条、最多 3 条、规则顺序即优先级；统一优先级方向语义（升序=低→高）；缺失值始终最后；全部规则平局保持任务缓存原顺序。

来源 · [多规则排序实施规格](../plans/2026-12-22-mobile-multi-rule-sort-spec.md) · Q1–Q26

## 规格与覆盖

- REQ-2：7 字段、每条 `{ field, order }`、同字段最多一条、最多 3 条、顺序即优先级。
- REQ-3：优先级/日期/标题方向语义、缺失值最后、全规则平局保持原序。
- REQ-4：按字段默认方向（供面板新增规则使用）。
- REQ-12：规则作用于 `library()` 的平铺列表，层级投影仍按 ADR-003。
- AC-2：两规则组合排序。
- AC-9：无效/重复/超限规则由比较器层忽略、去重、截断。

## 写入范围

- `src/ui/mobile/model.ts`：`library()` 从 `sort: number` 改为 `rules: MobileSortRule[]`；新增规则规范化与比较器链。
- `src/types.ts`：复用 `SortField` / `SortOrder`，必要时导出 `MobileSortRule`。
- `src/tasks/taskSorter.ts`：导出字段比较函数或优先级权重，避免手机/桌面语义分叉。
- `tests/mobileV3.test.ts`：比较器单测。

## 公开测试入口

- `tests/mobileV3.test.ts`
- `npx jest tests/mobileV3.test.ts`
- `npm run verify`

## 可观察通过条件

- 7 字段 × 升/降序共 14 组比较结果符合规格。
- 缺失日期/完成时间在升序和降序中都排最后。
- 两条规则按顺序生效；全部相等时保持原数组顺序。
- 无效字段、重复字段、超过 3 条规则被规范化为安全规则集。
- `library()` 调用方（`MobileLibrary`、测试）不再传数字 sort。

## 前置与阻塞

- 无前置票。
- 无阻塞；实现细节可选：字段比较函数是否从 `taskSorter.ts` 导出复用（建议是）。

## 验收

7 字段 × 升/降序、缺失值最后、全规则平局保持原序、规则顺序生效；`library()` 接受规则数组并通过单测。

## 进展

- 2026-12-22 登记。

- 2026-12-22 · needs-triage → ready-for-agent · 就绪：无前置票；先补 7 字段 × 升/降序、缺失值、平局稳定的失败测试，再实现比较器。

- 2026-12-22 · ready-for-agent → partial · 实现完成：新增 MOBILE_SORT_FIELDS、MobileSortRule、normalizeSortRules、defaultOrderForField、legacySortRules 与 compareBySortRules；library() 改为接受规则数组，缺省回退日期顺序；taskSorter 导出 comparePriority/compareDescription 供两端复用；MobileLibrary 用 legacySortRules 适配旧数字 sort。新增 7 字段 × 升/降序、缺失值最后、平局稳定、规则顺序、规范化、默认方向与旧值映射测试。npm run verify 全量 12 步通过（76 suites / 990 tests；lint 0 error / 64 warning）。本票范围完成；整体功能待 TSK-200–203 集成与真机回归。

- 2026-12-22 · TSK-203 集成复核 REQ-3。先复现空标题升序在前、空优先级当作普通优先级，再统一先比较缺失值。保留正常解析出的 normal 语义。tests/mobileV3.test.ts 两个方向通过。

- 2026-12-22 · partial → done · 七字段、缺失值、稳定排序和树形投影通过。全量验证与设备范围见 TSK-203。
