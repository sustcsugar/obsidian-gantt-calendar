# Gantt Calendar · Reveal

[打开可点击的版本表](preview.html) · [查看 PNG 拼图](preview.png)

| 文件 | 用途 |
| --- | --- |
| [reveal-mark.png](reveal-mark.png) | 影片选定的 1024 × 1024 透明原件，保留原构图、材质及留白。 |
| [midnight.png](midnight.png) | 深蓝面板、浅紫装订环及侧面透视，适合深底大图。 |
| [compact.svg](compact.svg) | 默认入口及标签，紫框与白底在深浅主题下保持一致。 |
| [midnight.svg](midnight.svg) | 暗底配色的紧凑版，适合深色展示。 |
| [mono.svg](mono.svg) | 线框单色版。内联 SVG 时继承 currentColor。 |
| [reverse.svg](reverse.svg) | 白色实心剪影，任务条镂空，置于深色背景上。 |

## 复现

三维源取自 Reveal 的 studio.py、assets.py、scenes.py 与 mark.py，抽出第 1.95 秒的几何、纹理、灯光及相机。使用 Python 3.11、ModernGL、NumPy、Pillow 和支持 OpenGL 的显卡，在本目录执行以下命令，输出放在 source/，不会覆盖原件。

~~~sh
python source/render.py
python source/render.py --midnight
~~~

透明原件的 SHA-256 为 `bdc97ffcf3c17ea214e05ed72dbf2c5db2f291a4928fe7c1658bd72a1d61ff3e`。不同显卡和图像库可能产生细微渲染差异。

Obsidian 的 addIcon 提供 100 × 100 画布。[入口源码](../src/revealIcon.ts)只包含 compact.svg 的图形组，修改时同步两者。[测试](../tests/revealIcon.test.ts)核对图形与视图 ID。运行插件无需安装品牌目录或三维依赖。
