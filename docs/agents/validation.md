# 验收清单

从干净检出运行 `npm ci` 和 `npm run verify`。准备 Chrome 或设置 CHROME_PATH。只做本地发布前验证时运行 `bash scripts/release.sh --verify-only`。在 artifacts/verify.json 查看每步退出码与用时。执行 build 后单跑浏览器测试，保证加载的 styles.css 来自当前源文件。

Windows Git Bash 使用 Windows 版 Node.js、Git 和 Chrome，直接执行上述命令即可。任务并发测试在隔离子进程中注入写锁目录读取失败。瞬时 EPERM 可重试，持续拒绝必须中止，不能绕过持有者校验。临时仓库隔离全局 Git 配置与钩子，链接保护用目录联接验证，无需管理员权限。中断测试在 Windows 子进程内触发 SIGINT 事件，另用强制终止验证未完成的报告不会被视为通过。全量通过后运行 `node scripts/check-evidence.mjs` 核对本次提交、运行环境和九组性能样本。

| 层次 | 命令 | 判断 |
|---|---|---|
| 契约与视图 | `npm test -- --runInBand tests/calendarHierarchy.test.ts` | 首次挂载使用默认状态，另组显式清空。点击、DOM、内存文件写回、重扫和过滤恢复。侧栏任务列表独立过滤 |
| CSS 与 SVG | `npm run test:visual` | Chrome 载入真实样式与渲染器，宿主 API 用替身。检查行中心、横线、两端日期、菜单和悬浮内容。失败看对应 PNG、JSON 的横坐标与行边界 |
| 结构 | `npm run bench:gantt` | jsdom 的 2 千、10 万、30 万项首屏节点和监听器。该项不在 Jest 默认匹配范围内 |
| 浏览器 | `npm run bench:browser` | 每档预热一次，再做三次。计时与 CPU、浏览器版本见 artifacts/performance.json。排除样本生成、磁盘、全文搜索和真实库启动 |
| 其他性能 | `npm run bench`、`npm run bench:pipeline` | 模型与排序、数据链路独立诊断 |
| 工具与说明 | `npm run check:tools`、`npm run check:rules`、`npm run check:tasks`、`npm run check:docs` | 验收库和工单生命周期、类型脚本规则、历史与链接 |

## 选择检查范围

默认、CI 和发布前执行全量，含上表的必测项、迁移完整性及验证工具自身测试。局部检查用 `npm run verify -- --scope auto --task TSK-125`。按需重复 --task。也可以把 auto 换成下面的范围作为最低要求。自动选择根据相对 HEAD 的暂存、未暂存与未跟踪输入取并集。公共依赖、校验器、未知改动、无 Git 及 auto 下无改动升级 full，查看输出中的 reasons。

- docs 执行 `npm run check:tasks`、`npm run check:docs` 和 `npm run check:moves`。
- tracker 含 docs，另构建验收库所需产物并执行 `npm run check:tools`，覆盖生命周期、并发和中断恢复。
- gantt 构建后先执行 `npm run check:artifact`，再运行全部常规 Jest 行为测试、甘特结构、视觉及浏览器基准。
- full 执行以上并集，另加 lint、规则反例、[社区扫描](development.md#obsidian-社区扫描)和 `npm run check:verify`。

`npm run context` 只读输出项目概况。可加 `-- gantt`、`-- sync` 或 `-- tracker`，查看相关任务总数、按优先级排列的前十项和导航。git 为 null 表示没有可用的提交信息。freshness 为 unknown 时不能认定证据仍适用。

验证开始和结束分别摘要提交、暂存树和工作区文件，忽略构建产物、临时目录、个人数据目录及凭证。只在项目目录工作，个人笔记和密钥保留在仓库外。最新结果在 artifacts/verify.json，最近成功全量另存 artifacts/verify-full.json。stale 时按 rerun 重跑，failed、interrupted、running、pending 和 skipped 均无通过结论。不同次局部结果不能拼接为全量。

## 构建产物与交付核验

源码测试只证明源码正确，不证明装进库里的 main.js 和 styles.css 来自同一次构建。随想侧栏滚轮失效正是旧 main.js 没有 `data-sidebar-panel=memo` 包裹层、新 styles.css 却靠该选择器限定高度造成的。两道检查都在 [check-artifact.mjs](../../scripts/check-artifact.mjs)。

构建后一致性（已接入 verify 的 gantt 与 full 范围，紧跟 build 执行，不需要参数）：读取刚生成的 main.js 与 styles.css，把样式表中每个 `.gc-sidebar__content > div[data-sidebar-panel=…]` 选择器的键与打包产物里实际输出的 `"data-sidebar-panel":"…"` 属性逐一比对。样式表依赖而产物未输出的键直接失败并列出键名；同时核对 example-vault 内的三个副本与构建逐字节一致。该检查只读，不构建、不复制。

交付核验（独立命令，只读，用于合入主分支前后及装库前）：

```sh
npm run build
npm run check:artifact -- --target "<库内插件目录>" --against .
```

以同一目标提交的可信构建目录为 `--against`，以待核验的插件目录为 `--target`，对 main.js、styles.css、manifest.json 逐项计算 SHA-256，输出每项的预期、实际和 match / DIFFERENT。任一文件缺失或哈希不符退出非零并指出具体文件；两目录解析为同一路径时拒绝执行，避免自比通过。命令不写入任一目录，不复制、不同步、不重建，也不硬编码个人路径。预期值只在 `--against` 是本次交付实际构建出的产物时才成立；重新构建后 main.js 可能因源码变化而改变，不要拿旧构建的哈希核验新构建。

CI 只在公开仓库运行 verify，无私人库访问权限，不做交付核验。主分支合并与装库按[项目协作指引](../../AGENTS.md#主分支合并与装库交付)把上面两条列为必检步骤。

### 本地同步已安装的插件

```sh
npm run sync:vault -- --target "<库的绝对路径>/.obsidian/plugins/<插件目录名>" --backup "<库外备份根目录的绝对路径>"
```

目标必须是已有的 `gantt-calendar` 插件目录，两个路径都使用真实路径。命令从当前工作区（含未提交修改）执行生产构建和 `check:artifact`，构建照常更新体验库插件。三件套无差异时跳过备份和写入。有差异时先备份并验证三件套，再逐件原子替换变化文件，最后按目标模式核对 SHA-256。失败时尝试回滚，遇到并发修改则保留他人版本并报告，请按输出的备份路径人工核对。成功后在 Obsidian 第三方插件设置中关闭再开启 Gantt Calendar。

## CI 证据

README 上的[桌面测试](../../.github/workflows/desktop.yml)和[移动测试](../../.github/workflows/mobile.yml)分别运行对应界面单元测试和 Chrome 交互检查。构建后可分别运行 `npm run test:visual -- --desktop` 和 `npm run test:visual -- --mobile`。移动端使用触摸模拟，真机验收另行记录。无参数运行覆盖两端。

[Verify](../../.github/workflows/verify.yml) 检查 PR 基线或推送前提交至暂存树的迁移。没有可用旧提交时在日志注明回退到父提交或 HEAD。成功后 `node scripts/check-evidence.mjs` 核对运行标识、提交和环境，重算三档各三轮中位数。下载对应运行与尝试编号的 verification 产物，解压到独立目录的 artifacts 后可复用此命令核验。保留七天，成功只含 verify.json 和 performance.json。失败时 verification-diagnostics 仅收集已生成的上述文件与合成网格截图、几何和错误类别。未进入对应阶段就没有该阶段产物。

比较回归先确认 CPU、系统、架构、Node 和 Chrome 相同。跨环境仅记录差异，性能预算校准见 [TSK-124](../tasks/TSK-124-linux-budgets.md)。验收记录分别注明自动化、桌面、触屏和远端实测范围。

## 桌面 Obsidian

```sh
npm run build
VAULT=$(node scripts/vault.mjs create)
echo "$VAULT"
node scripts/vault.mjs install "$VAULT"
```

1. 用独立配置打开输出路径，只启用本地构建。固定样例含跨文件父子孙、Tasks、Dataview、周期、同名、断引与环。打开甘特图，展开 Launch 和 Docs。检查 Review 与 Ship，确保异常引用不会递归卡死。
2. 点 Review 标题定位，拖动条体一个日期格。核对 checks.md 的两端同移一天，plan.md 原日期不变。在行菜单解除关联，点通知中的撤销关联，检查 parent 字段恢复。再试换父后撤销，确认不会重复生成 tid。
3. 调宽左栏并折叠 Launch，切到月视图再返回，重载窗口，退出并重启宿主。逐步记录宽度与折叠状态，在相同窗口大小比较。缩窄窗口时注意最小宽度限制。
4. 分别验证键盘、亮暗主题、独立窗口、搜索展开。`npm run vault -- create --count 10000` 和 `--count 100000` 另建大样本，记录首扫、内存和持续滚动。不要将大库加入版本库。
5. 关闭验收库，再用下面的命令恢复样本或删除整个临时库。重置会重建测试配置、插件和合成文件。安装命令只覆盖三个产物。始终使用 create 返回的原始路径。

```sh
node scripts/vault.mjs reset "$VAULT"
node scripts/vault.mjs clean "$VAULT"
```

## 移动端

编辑任务时按 [TSK-139 键盘复盘](../tasks/TSK-139-task-form.md#手机键盘遮挡复盘)检查描述框。分别从日程、任务库和侧栏点开合成任务，切换中英文键盘、候选栏和横竖屏，展开属性后再点描述。预期光标和输入内容在键盘上方，面板内可滚动到保存，键盘收起后草稿和日期不丢。展开更多属性，点父任务，聚焦搜索框。确认键盘上方能看到搜索框，无匹配后重新输入可选中候选，返回编辑器后父任务和草稿保留。重新打开并取消，原选择不变。标签搜索做同样的键盘检查。侧栏选 12 月 31 日，点右箭头应进入次年 1 月 1 日，月份与左右箭头紧靠左侧，全屏和更多按钮紧靠右侧。“今天”出现或隐藏时，右侧两按钮的位置应保持不变。

只把合成样本和三个构建产物拷入设备上的空白验收库，手动启用插件与两种格式，清空全局筛选标记。记录设备、宿主版本、主题与缩放。竖屏和横屏分别轻扫列表、长按时间线创建、拖动端点、点父复选框和更多菜单、滚动到末行后旋转屏幕。预期滑动不误创建，触控命中目标，行条对齐，重开后日期及分支状态一致。清理时只移除验收库。浏览器截图不能代替这一轮。
