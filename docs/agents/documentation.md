# 文档审计、归档与移动

## 找到现状

在仓库根目录运行 `npm run docs -- inventory`，或用 `node scripts/docs.mjs inventory` 取得纯 JSON。按 documents 里的 file、type、status、created、reviewed 和 tasks 查找。旧稿从路径、正文和任务入链推断，标记 inferred，不能确定的日期和状态保留 unknown。任务采用[原有格式](task-tracker.md)。

`npm run docs -- audit` 和 `npm run docs -- check` 只读，报告相对路径、行列、目标、原因和统计。递归读取项目 Markdown 和未跟踪新稿，跳过依赖、构建输出、工具目录、个人目录、符号链接。excluded 统计剪枝入口，failed 统计错误。未分类文件仍检查本地链接。CommonMark 链接、图片、引用定义和 GitHub 风格标题片段参与检查，空格请写成 %20 或用尖括号包围目标。代码块、外部站点不参与链接检查。归档和已注明历史用途的手测清单只保留原命令和旧源码位置，现行规则另查命令与源码。提交前运行 `npm run check:docs` 同时核对双语 Roadmap 并执行隔离仓库用例。

提交流程会检查[项目协作指引](../../AGENTS.md)能否找到写回保护和验收清单。新增现行规格时从[文档导航](../README.md)直接链接。带日期的时间线从[归档导航](../archive/README.md)进入，快照须链接回现行导航。

## 新技术稿

独立技术稿在文件开头用 YAML 写明以下字段。实际关联请复用已登记的任务，示例仅演示格式。

```yaml
---
type: report
status: implemented
created: 2026-12-15
reviewed: 2026-12-15
tasks: [TSK-017]
supersededBy: null
gaps:
  - item: 触屏验收
    task: TSK-017
  - item: 比较跨机耗时
    decision: defer
    reason: 缺少同一环境的基线
---
```

type 可用 guide、plan、spec、report、research 或 validation。日期用 YYYY-MM-DD 或 unknown。规格至少关联一项任务。每条未解决工作都列入 gaps。正文里未勾选的清单项须与 item 逐字对应，包括有序列表、嵌套列表和引用里的清单。task 须在 tasks 内，重复任务指向主项。放弃用 drop，暂缓用 defer，均填写 reason。没有遗留项写 `gaps: []`。人工复核正文中没有列成清单的建议。

## 变更状态和归档

`npm run docs -- transition FILE current` 将 draft 转为 current。current 可转 implemented，或用 `transition FILE superseded --superseded-by docs/agents/development.md` 指明现行依据。示例路径按实际替换。implemented 和 superseded 可以归档，阶段性 research 和 validation 可直接归档。

1. 在 docs 下选择 HEAD 中已有的技术稿，旧稿先补齐字段。流程文档、索引、任务和已归档文件不作归档源。运行 `npm run docs -- archive "docs/plans/测试 方案.md"`，默认保留文件名移入 docs/archive，可加 `--to "docs/archive/2026/测试 方案.md"`。
2. 以上命令默认预览。复核源摘要、目标、入链、出链、共享资源和逐行差异。共享附件保留原位。归档会更新[归档导航](../archive/README.md)和实际链接目标，保留标题、代码及独立历史原文。索引过期时按任务流程同步。
3. 在原命令后加 `--apply --expect DIGEST`，替换为预览返回的 digest。源、附件或关联改动有变化须重新预览。归档和任务共用事务。中断后用同一命令重试，恢复时仍会复核共享附件。附件缺失或摘要变化时先保留编辑，按报错核对输入和目标。重复应用同一操作仅返回原结果。

## 迁移时仅保留删除内容的摘要

默认清单逐行保存增删原文。若通用内容迁往新文档且不应复制已删正文，可用 `node scripts/check-moves.mjs --format digest-v1 --preview OLD NEW` 生成清单，仍须复核并保存到 docs/moves。此格式要求真实的新目标，不能登记无去向的删除。

顶层 `format` 为 `digest-v1`。每项保留源、目标路径及两份完整文件的 SHA-256，新增块保留原文，删除块记录原文起始行（从 1 开始）、行数和包含原换行的 UTF-8 文本 SHA-256。检查时以 Git 基线和实际目标重算全部差异，逐项深比较。旧清单省略格式字段。

追溯时，在工作区用 `git show HEAD:OLD` 查源文件。已提交迁移用 `git show COMMIT^1:OLD` 和 `git show COMMIT:NEW` 查看两端，其中 COMMIT 为迁移提交，OLD 和 NEW 对应清单路径。对照行号和行数复核删除范围，保留原始换行。原文只从 Git 读取。

## 核对待提交内容

`npm run check:moves` 将 HEAD 与工作区比较，含未跟踪目标。`npm run check:moves -- --staged` 只检查暂存树。两者都可追加 `--base REV` 改变基准，均不暂存。迁移前后按实际引用核对附件，包括 CSV、ZIP 等文件。源码、构建配置和任务登记簿的引用按项目文件处理。检查 Markdown、docs 下文件及图片等附件，缺失、断链、未说明删除、目标冲突和附件字节变化都会拦截移动。

当基准是 HEAD 第一父系上的提交，按迁移所属提交与其第一父提交逐次核验，再比较 HEAD 与工作区或暂存树。范围跨越检查器首次纳入仓库时，以其第一父提交作为迁移规则启用前的快照，并在日志记录该边界。指定 `--manifest` 或 `--preview` 时直接使用所选基准。

纯移动按字节匹配。归档自动生成 docs/moves 下的 JSON。手工移动且编辑时，先准备目标，再用 `node scripts/check-moves.mjs --preview OLD NEW` 打印清单，多组路径可重复该选项。逐项复核原摘要、目标摘要和增删行，确认后保存为 docs/moves 下独立 JSON，同源和目标一起提交。检查器自动读取相对基准新增或修改的清单，也可用 `--manifest docs/moves/NAME.json` 指定。目标有修改时须重新复核。带清单的逐行编辑适用于 Markdown 与文本 SVG（例如标签本地化）；PNG、PDF 等二进制附件和其他附件仍须保持字节不变，改动会被拦截。旧路径改作新导航时，可保留已经改写的源文件。
