# 验收清单

从干净检出运行 `npm ci` 和 `npm run verify`。准备 Chrome 或设置 CHROME_PATH。只做本地发布前验证时运行 `bash scripts/release.sh --verify-only`。工作流仅上传合成截图、几何和计时 JSON。可在 artifacts 查看每步退出码与用时。执行 build 后单跑浏览器测试，保证加载的 styles.css 来自当前源文件。

| 层次 | 命令 | 判断 |
|---|---|---|
| 契约与视图 | `npm test -- --runInBand tests/calendarHierarchy.test.ts` | 首次挂载使用默认状态，另组显式清空。点击、DOM、内存文件写回、重扫和过滤恢复。侧栏任务列表独立过滤 |
| CSS 与 SVG | `npm run test:visual` | Chrome 载入真实样式与渲染器，宿主 API 用替身。检查行中心、横线、两端日期、菜单和悬浮内容。失败看对应 PNG、JSON 的横坐标与行边界 |
| 结构 | `npm run bench:gantt` | jsdom 的 2 千、10 万、30 万项首屏节点和监听器。该项不在 Jest 默认匹配范围内 |
| 浏览器 | `npm run bench:browser` | 每档预热一次，再做三次。计时与 CPU、浏览器版本见 artifacts/performance.json。排除样本生成、磁盘、全文搜索和真实库启动 |
| 其他性能 | `npm run bench`、`npm run bench:pipeline` | 模型与排序、数据链路独立诊断 |
| 工具与说明 | `npm run check:tools`、`npm run check:rules`、`npm run check:tasks`、`npm run check:docs` | 验收库和工单生命周期、类型脚本规则、历史与链接 |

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

只把合成样本和三个构建产物拷入设备上的空白验收库，手动启用插件与两种格式，清空全局筛选标记。记录设备、宿主版本、主题与缩放。竖屏和横屏分别轻扫列表、长按时间线创建、拖动端点、点父复选框和更多菜单、滚动到末行后旋转屏幕。预期滑动不误创建，触控命中目标，行条对齐，重开后日期及分支状态一致。清理时只移除验收库。浏览器截图不能代替这一轮。
