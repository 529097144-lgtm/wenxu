# 文序 · 公众号排版工作台

文序是一款面向微信公众号的图文编辑器。你可以从空白开始，也可以导入现成的 HTML 或 Markdown，在画布上调整排版、裁剪配图、叠放贴纸和制作图片互动，再把正文复制到微信公众平台。文序支持在本机运行，并提供 CLI 和 MCP，方便 AI 工具与编辑器使用同一份草稿。

## 下载

安装包都在 [Releases](https://github.com/529097144-lgtm/wenxu/releases/latest) 页，按系统选择：

| 系统 | 文件 | 说明 |
| --- | --- | --- |
| Windows x64 | `wenxu-windows-x64-1.1.8.zip` | 解压后运行 `Wenxu.exe`。需要 Windows 10/11、.NET Framework 4.8、Microsoft Edge WebView2 Runtime |
| macOS（Apple 芯片） | `wenxu-macos-arm64-1.1.8.zip` | 适用于 M1 / M2 / M3 / M4，解压后把 `文序.app` 拖进「应用程序」 |
| macOS（Intel 芯片） | `wenxu-macos-x64-1.1.8.zip` | 适用于 Intel 处理器的 Mac，解压后把 `文序.app` 拖进「应用程序」 |

macOS 桌面版支持 macOS 13 及以上。安装包未做 Apple 开发者公证，首次打开若提示「无法验证开发者」：右键点 `文序.app` → 选「打开」→ 再点一次「打开」；或执行 `xattr -dr com.apple.quarantine /Applications/文序.app`。

也可以不装桌面版，按下方「快速开始」从源码运行（需要 Node.js 20+），或直接打开 `dist/index.html` 使用网页版；macOS 桌面版还可以从源码自行构建，见下方「构建 macOS 桌面版」。

## 主要功能

- **导入与排版** · 支持 HTML、Markdown 和草稿 JSON，可用标题与图文模板快速起稿，拖动区块调整顺序。
- **图片与贴纸** · 把照片拖进边框自动填充，调整裁剪与缩放。贴纸可拖动、缩放和旋转，也可以放在文字或图片的前面或后面。
- **SVG 图片互动** · 支持点击展开与收起、循环换图、左右滑动，可在手机宽度和宽屏预览中试用。
- **导出与备份** · 可复制公众号正文，或下载 Word、HTML、版式图片和草稿 JSON。Word 保留可编辑文字和内嵌图片。
- **本地编辑与 AI 协作** · 草稿自动保存。可用快捷键撤销和重做，也可通过 CLI 或 MCP 导入内容、调整区块和导出 HTML。

## 快速开始

在仓库根目录执行以下命令。需要 Node.js 20 或更高版本，无需安装 npm 依赖。使用 CLI 导入 HTML 时还需要 Python 3。

```sh
node wenxu.mjs serve
```

打开 [http://127.0.0.1:4173](http://127.0.0.1:4173) 即可编辑。通过此地址打开时，界面、CLI 和 MCP 使用同一工作区，草稿保存在 `.wenxu/workspace.json`。网页会自动保存，也会载入 CLI 带来的改动。并发提交遇到版本冲突时，网页可保留编辑副本，CLI 会提示重新读取。

也可以直接打开 `dist/index.html` 排版，草稿保存在当前浏览器，可用草稿 JSON 在工作区之间迁移。导出 Word 请使用本地服务或桌面版。

## 构建 macOS 桌面版

在 Mac 上安装 Node.js 22.12 或更高版本，并从仓库根目录运行以下命令。

```sh
npm ci --prefix desktop/macos
npm run build --prefix desktop/macos
```

默认构建当前 Mac 的架构，也可在构建命令末尾加 `-- arm64` 或 `-- x64`。ZIP 会生成在 `.wenxu/macos/`，解压后得到「文序.app」。仓库维护者也可以在 GitHub Actions 手动运行「Build macOS desktop app」，构建两个架构的 ZIP。构建使用临时签名，公开分发时可另外进行 Apple Developer ID 签名和公证。

Mac 桌面版沿用文序的导入、排版和导出功能。用 ⌘S 保存、⌘Z 撤销、⌘⇧Z 重做，按住 ⌘ 可调整框内照片的裁剪。导出文件时可在保存窗口选择位置。桌面草稿保存在 `~/Library/Application Support/Wenxu`，从网页版或 Windows 迁移时可导出并导入草稿 JSON。

## 导入与排版

- 顶部「导入」默认选择 HTML。可粘贴完整 HTML 或正文片段，也可选择 HTML 文件。导入界面会显示识别到的区块、图片和 SVG 数量。
- HTML 支持常用内联样式、图文、列表、表格和 SVG SMIL。带相对图片路径的源码可填写原网页地址。导入会移除脚本、嵌入页面和事件属性。外部样式表及 CSS 类规则需要先转成内联样式。
- 点击左侧模板插入区块，点击正文直接编辑。用拖动把手或结构面板调整顺序。选中 HTML 或 SVG 区块后，可在右侧编辑源码。
- 「预览」里可以查看手机宽度与宽屏效果，并测试展开折叠和 SVG 动效。
- 画布上方的「SVG 图片互动」可创建点击转换、展开收起、顺序切换。支持上传图片、选择图库、调整顺序、设定显示比例和点击区域。编辑时可直接点击预览，也可以复制生成的 SVG 源码。
- 「贴纸」可将内置图案或自定义透明贴纸放到正文、图片和独立贴纸区。可在画布拖动，或在右侧「贴纸图层」调整坐标、宽度、旋转、透明度和层级。图层从前到后显示，可放在内容前方或后方。公众号静态导出会尝试合成带贴纸的插图和独立贴纸区；叠在富文本上的贴纸保留其定位样式。

## 导出文章

- **公众号正文** · 选择「公众号正文」，点击「复制公众号正文」，然后粘贴到微信公众平台的正文编辑区。「导出设置」里可选择静态、SVG 互动或逐张点击，也可改成下载 HTML。
- **Word（.docx）** · 选择「Word（.docx）」并下载。互动会转成静态内容。秀米普通账号可从「更多 → 导入 Word/Excel/Markdown」打开文件。
- **独立网页与备份** · 使用「网页（.html）」在浏览器里保留互动，使用「草稿备份（.json）」导回文序继续编辑。

静态模式会展开折叠内容，SVG 动画会显示为静态画面。微信公众平台保存草稿时可能过滤图片来源和 SVG 元素。保存后请用手机微信预览，检查排版、图片和互动。遇到缺图时，可用公众号后台上传原图，或替换为可公开访问的 HTTPS 图片。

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

支持 MCP stdio 的 AI 客户端可以用以下配置读取文序工具。把 `args` 中的路径换成本机 `mcp.mjs` 的绝对路径。端口改变时，同时修改 `WENXU_SERVER`。

```json
{
  "mcpServers": {
    "wenxu": {
      "command": "node",
      "args": ["/absolute/path/to/wenxu/mcp.mjs"],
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

## 开源协议

[MIT](LICENSE)。随包附带的 `dist/vendor/docx-9.6.1.js` 与桌面版使用的 WebView2 组件遵循各自协议，见 `dist/vendor/docx-LICENSE.txt` 与 `WebView2-LICENSE.txt`。

