# 文序 · 公众号排版工作台

## 启动

从项目目录运行以下命令。需要 Node.js 20 或以上。CLI 解析 HTML 时另外使用 Python 3 标准库。

```powershell
cd 'D:\公众号\wenxu'
node wenxu.mjs serve
```

打开 [http://127.0.0.1:4173](http://127.0.0.1:4173) 即可编辑。通过此地址打开时，界面、CLI 和 MCP 使用同一工作区，草稿保存在 `.wenxu/workspace.json`。网页会自动保存，也会载入 CLI 带来的改动。并发提交遇到版本冲突时，网页可保留编辑副本，CLI 会提示重新读取。

也可以直接打开 `dist/index.html` 使用纯浏览器版。纯浏览器版的草稿保存在当前浏览器，可用草稿 JSON 在工作区之间迁移。

## 导入与排版

- 顶部「导入」默认选择 HTML。可粘贴完整 HTML 或正文片段，也可选择 HTML 文件。导入界面会显示识别到的区块、图片和 SVG 数量。
- HTML 支持常用内联样式、图文、列表、表格和 SVG SMIL。带相对图片路径的源码可填写原网页地址。导入会移除脚本、嵌入页面和事件属性。外部样式表及 CSS 类规则需要先转成内联样式。
- 点击左侧模板插入区块，点击正文直接编辑。用拖动把手或结构面板调整顺序。选中 HTML 或 SVG 区块后，可在右侧编辑源码。
- 「预览」里可以查看手机宽度与宽屏效果，并测试展开折叠和 SVG 动效。
- 画布上方的「SVG 图片互动」可创建点击转换、展开收起、顺序切换。支持上传图片、选择图库、调整顺序、设定显示比例和点击区域。编辑时可直接点击预览，也可以复制生成的 SVG 源码。
- 「贴纸」可将内置图案或自定义透明贴纸放到正文、图片和独立贴纸区。可在画布拖动，或在右侧「贴纸图层」调整坐标、宽度、旋转、透明度和层级。图层从前到后显示，可放在内容前方或后方。公众号静态导出会尝试合成带贴纸的插图和独立贴纸区；叠在富文本上的贴纸保留其定位样式。

## 把导出文件粘贴到公众号

1. 在「导出文章」里选择「公众号静态」，再点「下载 HTML」。
2. 用 Chrome 或 Edge 打开下载的 HTML，点击顶部「复制公众号正文」。
3. 在微信公众平台的新建图文正文中粘贴。标题、摘要和封面可在相应字段单独填写。
4. 用微信的草稿预览检查排版和图片。「SVG 互动」模式同样可以下载并复制。先在公众号草稿里确认动画与展开效果。浏览器交互版提供完整的网页折叠和 SVG 互动。

静态模式会展开折叠内容，并移除 SVG 动画指令。下载的 HTML 会内嵌图库中来自本地的图片。公众号后台可能过滤内嵌图片、私有图片链接和 SVG 元素。遇到缺图时，可用公众号后台上传原图，或在编辑器里替换成能公开访问的 HTTPS 图片。文序仅在浏览器中预览这些素材，公众号端实际渲染由微信处理。目前采用富文本复制流程。

## CLI 与 AI

终端代理可通过 `node wenxu.mjs help --json` 发现命令和区块类型。操作在线工作区时，先让 `serve` 在另一个终端保持运行。以下示例里的 `<草稿ID>` 可从 `draft list` 的结果获取。

```powershell
node wenxu.mjs templates
node wenxu.mjs draft list
node wenxu.mjs import --format html --input article.html
node wenxu.mjs block add --draft '<草稿ID>' --template fold-reveal
node wenxu.mjs export --draft '<草稿ID>' --mode stable --output 公众号正文.html
```

独立文件流程可以离线运行。

```powershell
node wenxu.mjs import --input article.html --output article.wenxu.json
node wenxu.mjs export --file article.wenxu.json --mode svg --output article.html
```

支持 MCP stdio 的 AI 客户端可以用以下配置读取文序工具。端口改变时，同时修改 `WENXU_SERVER`。无需额外安装 npm 依赖。

```json
{
  "mcpServers": {
    "wenxu": {
      "command": "node",
      "args": ["D:\\公众号\\wenxu\\mcp.mjs"],
      "env": { "WENXU_SERVER": "http://127.0.0.1:4173" }
    }
  }
}
```

MCP 提供列出模板和草稿、读取或创建草稿、HTML 导入、更新草稿与区块、移动区块、导出 HTML 等工具。受支持的工作区只在本机回环地址开放。

## 回归检查

```powershell
node --test tests/editor.test.mjs
```

