# TSK-208 统一 Markdown 嵌入视图与项目任务写入

Status: partial
Priority: P1
Area: 视图
Verification: needs-regression

## 目标与来源

统一 Markdown 嵌入视图与项目任务写入

来源 · 用户要求单一 gantt-calendar 代码块、项目命令和快捷创建

## 验收

视图配置独立，项目按唯一 ID 解析，安全写入并验证失效路径

## 进展

- 2026-12-23 登记。

- 2026-12-23 · needs-triage → partial · 统一代码块与项目写入已实现，待真实宿主验收。

## 2026-12-23 · 首版验收

- 范围 · 仅注册 `gantt-calendar`。可用 project、overview、list、calendar、gantt、review、home、pomodoro，按所在笔记或指定项目筛选，复用任务缓存、编辑器和创建写入。专注记录维持全库共享。命令见 [TSK-053](TSK-053-shortcuts.md)。
- 自动化 · tests/projectBlocks.test.ts 与 tests/projectIntegration.test.ts 合成笔记核对配置、归属、重复 ID、改名、删除、任务标题、保存前属性变化、原文写入、视图切换和卸载。完整结果见 artifacts/verify.json。
- 桌面 · Chrome 合成宿主 960px 核对项目列表、月历、甘特、复盘和创建目标。测试宿主不绘制 Obsidian 图标。
- 触屏 · Chrome 390px 触控模拟核对同一组交互，修复日期挤压标题。真实桌面与手机仍需核验阅读模式、实时预览、系统键盘、同步事件时序和快捷键持久性。

- 2026-12-23 · partial → in-progress · 继续实施项目模板、归属与位置分离、已有任务编辑、跨文件移动与撤销、项目筛选和管理。

- 2026-12-23 · in-progress → partial · 已接通项目创建、管理、绑定、移动撤销、筛选与专注归属，合成库验证通过，真实宿主待回归。

## 2026-12-23 · 项目管理和已有任务

- 范围 · 新建与模板、已有笔记转换、重复 ID 副本修复、目标与状态、归档与恢复。分开选择归属和位置，编辑改绑保留原行，移动需单独确认。任务列表支持项目筛选和分组，首页统计见 [TSK-206](TSK-206-home-review.md)。
- 自动化 · tests/projectWorkflow.test.ts 使用合成笔记验证自动与固定位置、嵌套日记、模板、身份冲突、重复日记、已关闭项目、周期推进限制、属性写回、移动部分失败与撤销。tests/projectIntegration.test.ts 覆盖代码块和命令。全套 Jest 本地通过 81 组 1043 项。
- 桌面 · Chrome 1280px、820px 合成页面验证从固定日记的任务草稿新建项目，保存后仅日记出现任务行，项目 ID 与新建笔记一致。
- 触屏 · Chrome 390px、320px 同一路径通过。仍需真实设备验证软键盘、多窗口、外部同步和故障恢复。移动使用两次受保护的文件写入，不能保证跨文件原子性。进程被终止后应先人工核对两份文件。

### 2026-12-23 · 项目路由和真实宿主

- 当日目标变化需确认。重新验证日记身份、模板声明、文件替换与索引就绪。模板引入项目时保留原归属选择，取消时不删除已建日记。移动中断恢复和按标签绑定见 [TSK-211](TSK-211-project-recovery.md)。
- macOS Obsidian 1.16.2 独立配置和工具创建的合成库，项目代码块在阅读与实时预览中均渲染。执行新建项目命令成功。项目笔记 Demo.md 改名为 Revised.md，重启后从首页项目卡片新建，表单预览自动定位 Revised.md，保存后检查该文件包含新任务。未连接真实飞书或使用私人笔记。

### 2026-12-23 · 项目状态字段更名

- YAML 使用 gc-project-status。新建项目和将笔记设为项目时显式写入状态，缺省为 active。旧 gc-status 仅用于兼容读取，两个字段并存时优先使用新字段。保存项目属性时迁移，索引读取不改笔记。旧模板仅处理顶部属性，保留正文示例。
- 自动化 · tests/projectWorkflow.test.ts 与 tests/projectBlocks.test.ts 覆盖新建、模板、旧属性读取与迁移、归档写入保护。项目相关四组测试共 28 项通过。
- 全量验证 · npm run verify 12 步、82 套 1058 项测试及九组性能证据核对均通过。桌面 · Obsidian 1.16.2 隔离库确认新建项目显式写入 active、旧 paused 保存后迁移并保留正文及其他属性、双字段以新 archived 为准且无直达命令。触屏 · Chrome 手机宽度模拟通过，本次未额外进行真机测试。

### 2026-12-23 · 双语代码块速查

- 区分插入命令与空块默认值，补齐 8 种视图、项目继承、排序和嵌入首页范围。同步更正桌面视图数，补充共享菜单和撤销说明。
- 自动化 · 从两份 README 各提取 3 个示例和 8 个视图名交给 parseBlock，结果一致。合成任务核对项目范围、完成日期和截止日期顺序相反、完成日期缺失排末尾。projectBlocks、projectIntegration、projectWorkflow、desktopUi 四套测试 33 项通过。
- 桌面与触屏 · 本次仅补充文档，未新增真机测试。既有宿主和触控验证范围见上文与 [TSK-212](TSK-212-desktop-ui.md)。
