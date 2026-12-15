# TSK-107 独立量测稀有词搜索与滚动上限

Status: needs-triage
Priority: unknown
Area: 甘特
Verification: needs-regression
Related: TSK-014, TSK-106

## 基线复核 · 2026-12-15

输入 · `d6d5f09` · needs-regression

- 原判断 · 稀有词搜索与末行滚动缺独立预算。
- 观察与依据 · GanttView.tsx 将展开行传给搜索。calendarHierarchy.test.ts 验证小样本展开定位，未覆盖十万和三十万条全文检索或宿主滚动上限。
- 下一步 · 两档样本分测末行唯一词、无匹配和已知 ID 定位，记录末行可见性、最大滚动坐标和环境后再决定索引方案。
- 去重 · 与 TSK-014, TSK-106 相关，验收目标独立。

## 目标与来源

独立量测稀有词搜索与滚动上限

来源 · [report-gantt-engine-2026-12-15 §6](../archive/report-gantt-engine-2026-12-15.md)

## 验收

分开记录十万和三十万任务的搜索、已知 ID 定位与末行可达性。记录宿主像素上限，再判断是否需索引或分段坐标。

## 进展

- 2026-12-15 登记。
