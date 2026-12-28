# TSK-236 限制 CalDAV 认证请求到配置源并复核官方评分卡

Status: partial
Priority: P1
Area: 同步
Verification: needs-regression

## 目标与来源

限制 CalDAV 认证请求到配置源并复核官方评分卡

来源 · 官方评分卡专项

## 验收

跨源不发送凭据或日历内容，同源读写保持可用

## 进展

- 2026-12-28 登记。

- 2026-12-28 · needs-triage → partial · 模拟网络复现并限制 CalDAV 认证目标，桌面和触屏未实测，待下一次发布后复查评分卡。

## 2026-12-28 评分卡复核

[官网](https://community.obsidian.md/plugins/gantt-calendar#scorecard) Review 为 Caution，源码链接指向 cb9c5f8283d738bc39b5729c56e376131bb67279，与 [1.6.5](https://github.com/sustcsugar/obsidian-gantt-calendar/releases/tag/1.6.5) 标签解引用一致。Warnings 35（CSS 兼容性、:has、createElement、globalThis），Other 5。上次 1.6.4 / 211b677 为 151 和 5。提示数量不能换算成漏洞数量。官网称依赖检查通过、main.js 可复现，恶意软件、混淆和网络请求扫描不可用。main.js 和 styles.css 缺 GitHub artifact attestations，字节一致性无法证明构建者身份。

修改前用 npm run build、check:artifact 和 --target 指向独立下载目录逐项比对，三个文件完全一致。SHA-256 如下。

| 文件 | 正式附件与基线 |
| --- | --- |
| main.js | b5f8b6b07b460beb87dbd5dcb302a6f09e4272fb33127c23aa771e045468464a |
| styles.css | 97f41fde833428d1803df7c0876d2faab64491e38f6607bd48d4e97573e56823 |
| manifest.json | 647c18529b95514fdb960d3e72acd27debc9ad8afef41f05ec08f21364a69572 |

旧锁文件 Moment 2.29.4 落入 [GHSA-4p3w-j4w9-5jqw](https://github.com/advisories/GHSA-4p3w-j4w9-5jqw) 非字符串 locale 路径遍历范围（>=2.29.2 且 <2.31.0，npm 公告 1240099）。1.6.5 开发依赖 obsidian 1.14.4 引入 2.31.0，npm audit --omit=dev 零项。未核实各宿主自带版本。

## 数据边界

- 正式 main.js 有 15 处 requestUrl 引用。SyncSettingsBuilder 五处把函数传给 FeishuHttpClient，后者提供注入和默认传输。其余十处为飞书默认传输和 FeishuProvider 各一、MicrosoftTodoProvider 一、CalDAVClient 一、GoogleCalendarProvider 和 OutlookProvider 各三。授权、刷新、测试、列清单和同步按配置触发，涉及授权码、密钥或令牌、用户资料、清单与任务字段、日历和 ICS。静态引用数不代表启动请求数或所有提供方都在界面开放。
- http://apple.com/ns/ical/ 是 PROPFIND XML 命名空间，AppleCalendarProvider 配置 caldav.icloud.com。唯一 btoa 为 CalDAV Basic 用户名和密码编码，无 atob，编码不提供保密性。自定义 HTTP 仍需用户改用 HTTPS。
- 新装默认关，旧配置可迁移为开。显式关闭保留配置、隐藏同步入口、停定时器、取消飞书操作并阻止新同步，通用在途事务可完成。不能撤回已发请求。MarkdownDataSource、projects/registry、memo/service 和编辑器仍可本地列路径并读取匹配笔记，飞书同步另有任务筛选。未见自动上传整个库或后台读剪贴板。复制文本、引用、图片、同步或捕获令牌由用户操作触发，表单粘贴读取事件文本。
- memo/localCapture 独立于同步。桌面 CLI 接收正文及可选去重 ID，HTTP 手动启动，仅 127.0.0.1 随机端口，校验 Host 和临时 Bearer，拒绝携带 Origin 的请求，限 32768 字节，停止或卸载清令牌。模拟测试未使用真实笔记和外部账号。

## 修复与验证

CalDAVClient 接受 DAV 返回的绝对 href，CalDAVDataSource 缓存 event.url 并用于后续更新和删除。模拟传输下，修改前跨主机、协议和端口三例均允许写入，同源对照通过。现于构建认证头之前限制 HTTP(S) 同源目标并拒绝 URL 内嵌凭据。未验证宿主重定向行为及需要跨域分片的服务器，未观察到真实泄露。

定向 caldavOrigin、memoLocalCapture、taskSyncToggle、feishuProviderRetry 共 13 项通过。定向 ESLint、构建、check:artifact 和示例库 --target 比对通过。修复后 main.js SHA-256 为 5216bbea122989ef0a3552156e79c63311b5fc6a53123797236f9c7dd36f416e，其余两项不变。未发布，线上仍为修复前版本。

- 2026-12-28 · partial → partial · 全量 verify 各步骤通过（153 组 1789 项 Jest、3 项甘特基准、浏览器视觉和性能检查），期间追加本记录使快照过期，固定内容后重跑。任务校验与文档 27 项通过。

## 2026-12-28 分支预审修复

前述 CalDAV 单项快照重跑通过。随后按同一基线的 Review branch 清单处理 35 条警告和 1 条未使用导入建议。没有修改检查配置。官网预审的工具版本、配置和精确扫描范围未知，最终结果以推送后的独立复扫为准。

- 本地 npm run lint 执行 eslint .，使用 eslint-plugin-obsidianmd 0.6.0 recommended 和 TypeScript projectService。项目约定在 main.ts 和 src 的非测试 TS/TSX 为 error，Jest 文件仍接受通用规则。main.js、scripts、tests/browser、文档及示例库等被排除。源 CSS 和 styles.css 均无生效的 ESLint 配置。
- 在五个 TS 路径上用本地 ESLint lintText 读取 cb9c5f8 原文，no-global-this、prefer-create-el、TypeScript no-unused-vars 均为 warn。仅报 TaskSnapshot 第 59、68、85 行及 settings 第 15 行。no-global-this 跳过类型上下文，prefer-create-el 会核对目标窗口类型的辅助函数声明，当前 Document.win 的 Window 类型未声明这两个函数。修复前本地全库含 CalDAV 测试共 52 条警告，修复后 0 错误、48 条警告（46 条 prefer-active-doc、另两条来自既有测试）。
- 快照计时由主窗口持有。富文本片段、标记、导出链接、画布和图片使用所属文档窗口的辅助函数。移动表单和项目工具栏显式输出布局状态，删除已无直接按下按钮子节点的旧属性弹窗规则。保留侧栏网格退场、搜索缩放淡入淡出、减少动态效果和排序状态播报。速记流未使用多栏，移除多余的分栏断开限制。
- 排除注释后，display:contents、clip-path、break-inside、:has 在源样式与构建样式分别由 2、5、1、5 处降至零。定向 32 组 303 项及 test:visual 通过，含 320、390、430 像素移动交互与播报、桌面及速记侧栏。未做真实设备、屏幕阅读器或宿主弹窗验收。
- 本批 build、check:artifact 和示例库目标比对通过。main.js SHA-256 为 86ac610b0fa2a31955d8a7a2a443b955230db2aae5327f911ec3ed9e45e68098，styles.css 为 540150e8fe241326b4bd02b96e9cc8385cefd9e819b3f6ad5877f07ddd712a2f，manifest.json 不变。
