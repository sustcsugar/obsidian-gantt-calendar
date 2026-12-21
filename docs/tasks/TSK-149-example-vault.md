# TSK-149 建立可持续维护的 GPGPU 示例库

Status: partial
Priority: P1
Area: 工具
Verification: needs-regression

## 目标与来源

建立可持续维护的 GPGPU 示例库

来源 · 用户需求

## 验收

原生配置和本插件演示双格式、跨文件层级、日程与移动端，直接打开 example-vault，构建自动同步插件并保留笔记和配置，支持脱敏检查

## 进展

- 2026-12-19 登记。

- 2026-12-19 · needs-triage → in-progress · 已登记源库和隔离副本，核验插件解析与日期平移
- 2026-12-19 · 自动化通过。npm run example 生成 12 篇笔记、53 条任务与 6 个配置及插件文件，UTF-8 压缩包逐文件校验一致。npm run verify 通过，69 套常规测试共 873 项，含双格式、时间块、双链和三级关系。文档扫描提示示例目录未分类，链接检查无错误。
- 桌面 Obsidian 尚未实测。按入口页核对折叠、拖动及源行写回。iPhone 尚未实测，核对日程手势、侧栏和每日笔记保存。飞书联机测试另见 TSK-144。

- 2026-12-19 · partial → partial · 按最新需求取消独立副本、日期平移与 HTML 手册，直接使用 example-vault。构建同步回归测试已从失败转为通过。

- 2026-12-19 · partial → partial · 生产构建三文件逐字节一致，监听下分别改动 TypeScript 和 CSS 均同步。旧体验副本、压缩包与 HTML 手册已清理。verify 通过至甘特基准（常规测试 873 项通过），Chrome 受限后单独补跑 test:visual 和 bench:browser 通过。桌面及触屏 Obsidian 未实测。

- 2026-12-21 · partial → partial · 示例库全量英文化：46 篇笔记、4 幅 SVG 及文件名/目录改为英文，保留 88 条带标记任务、10 张 Mermaid 图与跨文件三级关系；4 幅 SVG 仅本地化标签。tests/exampleVault.test.ts 断言无汉字、数量、链接与格式覆盖；docs/moves/example-vault-english.json 记录 47 组重命名与编辑。桌面 Obsidian 1.15.1 实拍 11 张截图；手机端为 390×844 模拟截图 9 张，实体触屏验收仍待完成。

- 2026-12-21 · partial → partial · 全量 npm run verify 通过：76 套 978 项常规测试，其中 tests/exampleVault.test.ts 核验 46 篇英文 Markdown 与 4 幅英文 SVG 无汉字、88 条任务、10 张 Mermaid 图、链接与跨文件层级；check:docs、check:moves、build、bench:gantt、test:visual 与 bench:browser 均通过。桌面 Obsidian 1.15.1 实拍 11 张，手机端为 390×844 模拟截图 9 张；实体触屏与飞书联机仍待验收。
