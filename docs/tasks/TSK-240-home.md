# TSK-240 首页启动预览与集成验收

Status: partial
Priority: P1
Area: 首页
Verification: needs-regression

## 目标与来源

[五轮确认规格](../plans/SPEC-003.md) · 首页启动预览与集成验收。前置 TSK-239 的公开接口通过定向测试。范围为 App、浏览器与性能测试、文档。

## 验收

从首页与 tests/homeLayout.test.ts 核对 AC-04、AC-14、AC-25 的逐项预期。

## 进展

- 2026-12-29 登记。
- 2026-12-29 索引未就绪仍出复盘的测试先失败再通过。首轮 Verify 发现年视图骨架回归，已恢复门控，四组定向 11 项通过。30 轮 Chrome 合成库首屏、终态与拖动见 SPEC-003。完整验证报告看 artifacts/verify.json，设备与进程启动未测。第二轮 13 步全部通过，期间补全停用与拖排修复导致输入过期，重跑结果以 artifacts/verify.json 为准。移动及缩放帧率中位 58.86 和 56.90，目标仍未达。

- 2026-12-29 npm run build、npm run check:artifact 与 example-vault 目标 --against . 三件一致。仅核对构建自动生成的示例副本。
  - main.js SHA-256 e0c2a94fd92557bd3f48630fc933ae30bc5904c1a41f12769a1015e8fbea6c20
  - styles.css SHA-256 868247d7b7ebfa23fb91b7e4480b43c678b1236dbf372ed569daa8469821a4b9
  - manifest.json SHA-256 647c18529b95514fdb960d3e72acd27debc9ad8afef41f05ec08f21364a69572

- 2026-12-29 复核首页和右栏同时恢复，隔离宿主 30 轮均打开正确源文且最终逐项 10000/10000。修复右栏全天区域一次挂载万张任务卡的问题，tests/homeSidebar.test.ts 初测 10000 个节点，改用 WindowList 后宿主首屏 20–22 个，末行可达。七组定向 27 项通过。热重启 P95 未达目标，保留 partial。原始样本与复核口径见 .sugar/reports/implement/home/report.md。
- 本轮 npm run build、check:artifact 及示例副本目标比对均通过。下列为 30 轮启动测试对应生产三件，隔离探针版只在独立测试目录给 main.js 前置计时和校验程序，独立核验。
  - main.js SHA-256 6a562f1e04d401f251ab03cf077f0e06c5a0665ac5516068c13c40d228fb2e21
  - styles.css SHA-256 50fb5285ee804392950383e7d762382273220b4bbf3248082d4b7d904597d2a7
  - manifest.json SHA-256 647c18529b95514fdb960d3e72acd27debc9ad8afef41f05ec08f21364a69572
  - 隔离 probe main.js SHA-256 58eeb11d5af1c0f1f0297a1f057dbae79eff2a9c4738441f6f5d1e6419cddabf
- 拖排回归复现同一格内移动 44 次触发 44 次帧申请。改为先判吸附位置再申请帧后，同格不申请，连续移入下一格仅申请一次。十轮移动与缩放全部落点正确，最低均 62.54 FPS，帧间隔 P95 均为 18 ms。最终 catshark 生产 main.js SHA-256 122ce8b08a6affd8a28cc71dbb09b677b4163e32fa98b8136f752500d2ccb5a5，另两件不变，构建与示例目标比对通过。
- 临时兼容副本基于本地 273eac3，首页项目管理属性迁至 Dashboard，其余最新工具栏与飞书入口保留。构建及示例比对通过，7 组 105 项测试通过，独立宿主打开、重载各一次核对七模块、项目按钮和末行。副本 main.js SHA-256 c2dadc9f98aef0ba82e56bb35837943ce0cd809521857df0019bbed87d095ed2，另两件不变。未向个人库写入。
