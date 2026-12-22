# TSK-200 持久化手机任务库排序规则并迁移旧 sort 偏好

Status: done
Priority: P1
Area: 移动端
Closed: 2026-12-22
Verification: verified
Depends-On: TSK-199

## 目标与来源

把排序规则持久化到 `listPrefs.mobile.sortRules`，在首次读取时迁移旧 `listPrefs.mobile.sort`，并保证 `[]` 是有效的已清除状态、无效数据不破坏设置。

来源 · [多规则排序实施规格](../plans/2026-12-22-mobile-multi-rule-sort-spec.md) · Q4、Q13、Q19

## 规格与覆盖

- REQ-7：`sortRules` JSON 数组、旧 `sort` 只读一个版本、`'0'`→空规则、`'1'`→优先级降序、`'2'`→创建时间降序、`[]` 不被覆盖、无效/重复/超限规范化。
- AC-7：切模式与重启保留规则。
- AC-8：旧 `'0'`/`'1'`/`'2'` 迁移。
- AC-9：无效字段、重复字段、4 条规则、损坏 JSON 的处理。

## 写入范围

- `src/ui/store/calendarStore.ts`：`listPrefs` 类型增加 `sortRules?: MobileSortRule[]`；`updateListPrefs` patch 类型同步放宽。
- `src/ui/mobile/MobileLibrary.tsx`：控制器状态从 `sort: number` 改为 `sortRules`；读取/规范化/迁移/惰性写入；`resetFilters` 不清排序；新增 `clearSort`。
- `tests/mobileV3.test.ts` / `tests/mobileWorkspace.test.ts`：迁移与规范化单测。

## 公开测试入口

- `tests/mobileV3.test.ts`
- `tests/mobileWorkspace.test.ts`
- `npx jest tests/mobileV3.test.ts tests/mobileWorkspace.test.ts`
- `npm run verify`

## 可观察通过条件

- 预置旧 `'0'`/`'1'`/`'2'` 分别得到空规则、优先级降序、创建时间降序。
- `sortRules: []` 不触发旧值迁移。
- 无效条目忽略、重复字段去重、超过 3 条保留前 3 条；全部无效回退默认顺序且不报错。
- 切换日历/任务模式与重启后规则保留；桌面任务视图/侧栏排序不变。
- 首次读取不写设置；用户第一次修改排序后才写 `sortRules`。

## 前置与阻塞

- 前置 TSK-199（规则类型与规范化）。
- 无阻塞；写入时机可选惰性或立即（建议惰性）。

## 验收

`listPrefs.mobile.sortRules` 读写、旧 `sort` 迁移、`[]` 不被覆盖、无效/重复/超限规范化、惰性写入；单测覆盖。

## 进展

- 2026-12-22 登记。

- 2026-12-22 · needs-triage → open · 暂不就绪：前置 TSK-199 未完成；规则类型与规范化就位后再接入持久化与迁移。

- 2026-12-22 · open → partial · 实现完成：listPrefs.mobile.sortRules 读写与类型扩展；resolveMobileSortRules 仅在 sortRules 为 undefined 时迁移旧 sort（'0'→空规则、'1'→优先级降序、'2'→创建时间降序），sortRules: [] 视为已清除不被覆盖；normalizeSortRules 处理无效/重复/超限；MobileLibrary 控制器改为 sortRules 驱动，旧单选菜单通过 legacySortIndexFromRules/legacySortRules 兼容，旧 sort 字段只读；新增 clearSort。新增迁移、空规则、无效/重复/超限、惰性写入、卸载重挂保留测试。npm run verify 全量 12 步通过（76 suites / 995 tests；lint 0 error / 64 warning）。本票范围完成；整体功能待 TSK-201–203 集成与真机回归。

- 2026-12-22 · partial → done · 迁移、异常偏好及持久化通过，隔离宿主重启保留顺序与方向，证据见 TSK-203。
