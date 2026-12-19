# TSK-192 月视图 +N 胶囊在窄主面板被日期头裁切

Status: needs-triage
Priority: P2
Area: 视图
Related: TSK-175,TSK-111
Verification: reproduced

## 目标与来源

现象：日期头为 flex 行（日号、农历、+N 胶囊），农历文本没有 min-width:0 可收缩，胶囊 flex:none 且靠右；主面板变窄时胶囊被格子的 overflow:hidden 裁掉，更窄时完全不可见，当天全部任务失去入口。期望（A3）：胶囊不占内容行，零容量时仍可用。实际：Chrome 159 合成月视图，主面板宽 560px（格宽 74px）胶囊完整；520px 可见 24/27px；500px 可见 22/27px；420px（格宽 52px）只见 8px；320px 完全不可见。证据：artifacts/174/review/month-narrow-*.png 与 monthProbe5/6 输出；2026-12-19 复核。

来源 · TSK-174 审查 · 规格 A3

## 验收

在 320、420、520、600px 主面板宽度下，任一有隐藏任务的日期都能看到完整 +N 胶囊并用鼠标和键盘打开浮层；农历、节日文案可让位或省略；不改动 A1 的容量计算和 A4 浮层定位。

## 进展

- 2026-12-19 登记。
