# TSK-239 接入 Obsidian 官方扫描和 PR 校验

Status: partial
Priority: P1
Area: 工程
Verification: needs-regression

## 目标与来源

接入 Obsidian 官方扫描和 PR 校验

来源 · TSK-236 分支预审后续

## 验收

扫描两版快照，验证正常和违规退出码，全量 Verify 通过，远端只读 PR 模式待核验

## 进展

- 2026-12-29 登记。

- 2026-12-29 · needs-triage → partial · 已核对 Action v1.2.3 源码与 0.6.0 官方配置。工作流通过 actionlint 1.7.9，真实 GitHub 运行待授权。

## 2026-12-29 扫描对照

Windows、Node 24.12.0，git archive 分别导出 cb9c5f8、702b55e。后台安装竞争曾导致 npm ci 报 ENOTEMPTY，本地按锁文件校验并解包依赖，npm rebuild 与项目 postinstall 成功。上游规则、差异和入口见[开发指引](../agents/development.md#obsidian-社区扫描)。

| 检查 | cb9c5f8 | 702b55e |
|---|---|---|
| 用户提供的官方预审 | CSS 26、TS 9、建议 1 | 0 |
| Stylelint 17.6.0，共 36 个文件 | 44 警告 | 18 警告 |
| ESLint 9.39.4 + 官方 0.6.0 模板 | 50 警告 | 46 警告 |
| Action v1.2.3 中生成的类型配置，ESLint 9.37.0 + 0.4.1 | 10 警告、1 解析错误 | 0 警告、1 解析错误 |

- CSS 每版都包括源文件和已跟踪的 styles.css。修复前两侧各有 display:contents 2、clip-path 5、multicolumn 1、:has 5，共 26 条。两版均另报 color-named 16 条（源 9、构建 7），另有 tests/browser/host.css 第 38、39 行两条 declaration-no-important。Stylelint 按配置基目录解析 ignoreFiles，初次把配置放在项目根会忽略此测试样式（42 → 16），上表用 Action 的 --config-basedir 指向依赖目录、传递全部文件复测，结果和当前 npm 命令一致。
- Action 的 10 条是 TaskSnapshot.ts 第 23、59、68、85 行 no-global-this，editorText.ts 第 45、53 行、export.ts 第 160 行、renderer.ts 第 110、117 行 prefer-create-el 和 settings.ts 第 15 行 no-unused-vars。最后一条在预审列为建议。0.6.0 模板只报其中第 59、68、85 行和未使用导入，两版另有 prefer-active-doc 46 条。两次本地模板及 CSS 均退出 0。
- 原始两版 Action ESLint 因 jest.config.js 不在类型项目中退出 1，Action 将其记为不确定建议。本次把它纳入 tsconfig，修复版加此配置后复测 362 个文件、零消息、退出 0。曾共用 0.6.0 生成的 since-map 缓存导致 0.4.1 no-unsupported-api 异常，以上结果已分离缓存重跑。两个 CI 作业用各自的干净环境。
- actionlint 1.7.9 通过，按 v1.2.3 action.yml 对照了输入、权限和事件。隔离样本正常汇总退出 0，eval 退出 1，:has 警告退出 0，外部 URL 汇总退出 2，TS/CSS 解析错误分别退出 1/2，缺 ESLint 配置退出 2。独立 npm audit --package-lock-only 返回 1，共 35 项（低 1、中 21、高 11、严重 2），未自动修复。
- 未推送或运行远端。需授权后在启用 Actions 且允许此 Action 的 GitHub 仓库提交 PR 或推送 main/master，或工作流进入默认分支后手动执行。真实注册表、运行器安装、注解和摘要待核对。
- 全量 npm run verify 14 步通过，原 lint 48 警告、0 错误。工具验证 22 项，Jest 153 组 1790 项，甘特基准 3 项，桌面浏览器视觉与性能、320/390/430 像素移动模拟通过。未测真实宿主与触屏。随后仅补充验收记录和索引。
- build、check:artifact 与示例库 --target 比对通过。SHA-256 分别为 main.js 86ac610b0fa2a31955d8a7a2a443b955230db2aae5327f911ec3ed9e45e68098，styles.css 540150e8fe241326b4bd02b96e9cc8385cefd9e819b3f6ad5877f07ddd712a2f，manifest.json 647c18529b95514fdb960d3e72acd27debc9ad8afef41f05ec08f21364a69572。
