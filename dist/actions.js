
const templates = [...L.list,...L.editions];
const options = {importMode:"html",importSource:"",importBase:"",importReport:null,fileName:"",previewSize:"phone",exportMode:"stable",exportTitle:false,exportSummary:false,exportCover:false};
const iconClose = ib("关闭","close","close");
const docDialog = (key,title,body,foot="",wide=false) => {
  state.modal = key;
  dlg.classList.toggle("wide-dialog",wide);
  q("#dialog-content").innerHTML = '<header class="dialog-head"><h2 id="dialog-title">'+title+'</h2>'+iconClose+'</header><div class="dialog-body">'+body+'</div>'+(foot?'<footer class="dialog-foot">'+foot+'</footer>':"");
  if (!dlg.open) dlg.showModal();
};
function closeDialog() {
  if (dlg.open) dlg.close();
  state.modal = "";
}
const field = (id,label,value="",type="text",extra="") => '<label class="dialog-field" for="'+id+'">'+label+(type==="textarea" ? '<textarea id="'+id+'" '+extra+'>'+e(value)+'</textarea>' : '<input id="'+id+'" type="'+type+'" value="'+e(value)+'" '+extra+'>')+'</label>';
const segment = (action,choices,active) => '<div class="segmented">'+choices.map(([key,name])=>'<button class="'+(active===key?"active":"")+'" aria-pressed="'+(active===key)+'" data-action="'+action+'" data-value="'+key+'">'+name+'</button>').join("")+"</div>";
const confirmButton = (name,action,extras={}) => button(name,action,{class:"button primary",...extras});
const dismiss = () => button("关闭","close");
function drafts() {
  const date = time => new Intl.DateTimeFormat("zh-CN",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(time);
  const rows = [...state.data.docs].sort((a,b)=>b.updated-a.updated).map(doc=>'<div class="draft-row"><button class="draft-open" data-action="open-draft" data-value="'+doc.id+'"><strong>'+e(docTitle(doc))+'</strong><small>'+date(doc.updated)+' · '+doc.blocks.length+' 个区块'+(doc.id===state.doc.id?" · 正在编辑":"")+'</small></button>'
    +ib("复制草稿","duplicate-draft","copy",doc.id)+ib("删除草稿","ask-delete","trash",doc.id)+"</div>").join("");
  docDialog("drafts","我的草稿",'<div class="dialog-list">'+rows+'</div>',button("导入草稿","import-backup",{icon:"upload"})+confirmButton("新建图文","new",{icon:"plus"}));
}
function newDraft() {
  docDialog("new","新建图文",
    confirmButton("空白图文","new-blank",{icon:"plus"})+'<div class="library-heading">使用整篇模板</div><div class="tile-grid">'+tiles(L.editions)+'</div>',dismiss());
}
function assetDialog(target) {
  state.assetTarget = target;
  const title = target==="cover"?"设置封面":target==="replace"?"替换图片":target==="gallery"?"添加图集图片":"添加图片素材";
  const sources = [...state.data.assets,...L.builtin].map(item=>'<div class="tile"><button type="button" class="tile-main" data-action="choose-asset" data-value="'+item.id+'"><div class="mini"><img src="'+e(item.src)+'" alt="" loading="lazy"></div><span class="tile-label">'+e(item.name)+'</span></button></div>').join("");
  docDialog("asset",title,'<div class="import-file-row">'+button("选择本地图片","open-asset-file",{icon:"upload"})+'</div>'
    +field("asset-url","或输入图片网址","","url",'placeholder="https://…"')+field("asset-name","素材名称（可选）")
    +(target==="library"?"":'<div class="library-heading">选择图中已有素材</div><div class="tile-grid">'+sources+'</div>'),dismiss()+confirmButton("使用图片网址","save-asset-url"));
}
function assetByID(id) {
  return [...state.data.assets,...L.builtin].find(item=>item.id===id);
}
function assignAssets(assets,target) {
  if (!assets.length) return;
  if (target==="replace" && selected()?.type==="image") mutate(()=>{selected().src=assets[0].src;selected().alt ||= assets[0].name;});
  else if (target==="cover") mutate(()=>{state.doc.cover=assets[0].src;});
  else if (target==="gallery" && ["gallery","swap"].includes(selected()?.type)) {
    const merged = [...selected().images.filter(Boolean),...assets.map(x=>x.src)];
    mutate(()=>{selected().images=merged.slice(0,8);});
    if (merged.length>8) notify("一个图集最多保留 8 张图，其他图片已存到图库。");
  } else if (target!=="library") insert(assets.map(item=>C.block("image",{src:item.src,alt:item.name})));
  renderLibrary();
  closeDialog();
}
function fileData(file) {
  if (file.type==="image/svg+xml" || /\.svg$/i.test(file.name)) return file.text().then(svg=>{
    const safe = C.sanitizeBrowser(svg);
    if (!/^<svg\b/i.test(safe)) throw Error("SVG 文件没有可用的图形。");
    const bytes = new TextEncoder().encode(safe);
    const segments = [];
    for (let i=0;i<bytes.length;i+=8192) segments.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
    return "data:image/svg+xml;base64,"+btoa(segments.join(""));
  });
  if (!/^image\/(?:png|jpeg|webp|gif|avif)$/i.test(file.type)) throw Error("请选择 PNG、JPG、WebP、GIF、AVIF 或 SVG。");
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>resolve(reader.result);
    reader.onerror = ()=>reject(Error("无法读取图片。"));
    reader.readAsDataURL(file);
  });
}
async function upload(files,target = state.assetTarget) {
  const items = [];
  for (const file of files) {
    if (file.size>10*1024*1024) {notify(file.name+" 超过单张图片 10 MB 的上限。");continue;}
    try {items.push({id:C.uid(),name:file.name,src:await fileData(file)});} catch (error) {notify(error.message);}
  }
  if (!items.length) return;
  state.data.assets.unshift(...items);
  mark();
  assignAssets(items,target);
  notify("已添加 "+items.length+" 张图片。");
}
function importStart(mode = "html") {
  options.importMode = mode;
  options.importSource = "";
  options.importBase = "";
  options.importReport = null;
  options.fileName = "";
  importDialog();
}
function importDialog() {
  const mode = options.importMode;
  const details = {
    html:["HTML 源码","粘贴完整 HTML 或正文片段。导入会保留常用内联样式、图片、表格及 SVG 元素。",".html,.htm,text/html"],
    markdown:["Markdown / 文本","支持 Markdown 的标题、列表、引用、链接和图片。也可以粘贴纯文本。",".md,.markdown,.txt,text/plain"],
    json:["草稿 JSON","选择文序导出的草稿备份或 CLI 生成的草稿文件。",".json,application/json"]
  }[mode];
  q("#import-file").accept = details[2];
  const base = mode==="html" ? '<details><summary>原网页地址（用于解析相对图片路径）</summary>'+field("import-base","原网页地址",options.importBase,"url",'placeholder="https://example.com/article.html"')+'</details>' : "";
  docDialog("import","导入文章",segment("import-mode",[["html","HTML"],["markdown","Markdown / 文本"],["json","草稿 JSON"]],mode)
    +'<p>'+details[1]+'</p><div class="import-file-row">'+button("选择文件","open-import-file",{icon:"upload"})+'<span class="muted" id="import-filename">'+e(options.fileName)+'</span></div>'
    +field("import-source",details[0],options.importSource,"textarea",'class="code-input" spellcheck="false" placeholder="'+(mode==="html"?'&lt;section&gt;在这里粘贴 HTML&lt;/section&gt;':"在这里粘贴内容")+'"')
    +base+'<p id="import-check" class="html-check" aria-live="polite">导入前会显示可用内容。</p>',
    button("插入当前文章","do-import",{value:"append",disabled:true})+confirmButton("导入为新草稿","do-import",{value:"new",disabled:true}),true);
  updateImport();
}
function updateImport() {
  const source = q("#import-source")?.value ?? "";
  const base = q("#import-base")?.value ?? "";
  options.importSource = source;
  options.importBase = base;
  const box = q("#import-check");
  if (!box) return;
  options.importReport = null;
  box.classList.remove("error");
  all('[data-action="do-import"]').forEach(button=>button.disabled=true);
  if (!source.trim()) {box.textContent="导入前会显示可用内容。";return;}
  try {
    if (source.length>16*1024*1024) throw Error("文件太大，请将内容分为小于 16 MB 的文件。");
    let project;
    let report;
    if (options.importMode==="html") {
      if (base && !/^https?:\/\//i.test(base)) throw Error("原网页地址需要以 http:// 或 https:// 开头。");
      ({project,report}=C.importTree(C.parseBrowser(source),{base,title:options.fileName.replace(/\.[^.]+$/,"")}));
    } else if (options.importMode==="markdown") project = C.markdown(source);
    else project = C.repair(JSON.parse(source),C.sanitizeBrowser);
    if (!project.blocks.length && options.importMode!=="json") throw Error("没有找到可导入的正文。");
    options.importReport = {project,report};
    box.textContent = "已识别 "+project.blocks.length+" 个区块"+(report ? " · "+report.images+" 张图片 · "+report.svg+" 个 SVG"+(report.removed ? " · 已去除 "+report.removed+" 项不支持的标签或属性" : "") : "");
    all('[data-action="do-import"]').forEach(button=>button.disabled=button.dataset.value==="append"&&!project.blocks.length);
  } catch (error) {
    box.classList.add("error");
    box.textContent = options.importMode === "json" && error instanceof SyntaxError ? "草稿 JSON 的语法有误。" : error.message;
  }
}
async function readImport(file) {
  if (file.size>16*1024*1024) {notify("请选择小于 16 MB 的文件。");return;}
  const bytes = await file.arrayBuffer();
  const head = new TextDecoder().decode(bytes.slice(0,4096));
  const charset = head.match(/charset\s*=\s*["']?\s*(gb2312|gbk|gb18030|big5)/i)?.[1];
  const decoder = new TextDecoder(charset || "utf-8");
  if (/\.(htm|html)$/i.test(file.name)) options.importMode = "html";
  else if (/\.json$/i.test(file.name)) options.importMode = "json";
  else if (/\.(md|markdown|txt)$/i.test(file.name) && options.importMode!=="html") options.importMode="markdown";
  options.importSource = decoder.decode(bytes);
  options.fileName = file.name;
  importDialog();
}
function importResult(kind) {
  updateImport();
  const record = options.importReport;
  if (!record) return;
  const {project} = record;
  const amount = project.blocks.length;
  if (kind==="new") addProject({...project,id:C.uid(),updated:Date.now()});
  else {closeDialog();insert(project.blocks.map(item=>({...item,id:C.uid()})));}
  notify("已导入 "+amount+" 个区块。");
}
function sourceDialog() {
  const item = selected();
  if (!item || !["html","svg"].includes(item.type)) return;
  docDialog("source",item.type==="svg"?"SVG 源码":"HTML 源码",
    field("block-source","源代码",item.source,"textarea",'class="code-input" spellcheck="false" placeholder="'+(item.type==="svg"?"&lt;svg …&gt;&lt;/svg&gt;":"&lt;section&gt;正文&lt;/section&gt;")+'"')
    +'<p>可以保留内联样式。脚本、内嵌网页和事件属性会在保存时移除。</p>',
    dismiss()+confirmButton("应用源码","save-source"),true);
}
function preview() {
  const chosen = options.previewSize;
  docDialog("preview","文章预览",'<div class="preview-meta"><p>可直接测试 SVG 动画和展开折叠。</p>'
    +segment("preview-width",[["phone","手机"],["wide","宽屏"]],chosen)+'</div><iframe sandbox="" title="文章预览" class="preview-frame'+(chosen==="wide"?" desktop":"")+'"></iframe>',dismiss(),chosen==="wide");
  const value = portableMedia(state.doc);
  q("iframe",dlg).srcdoc = C.page(value,{mode:"web",includeTitle:true,includeSummary:false});
}
function exportDialog() {
  const mode = options.exportMode;
  const details = {
    stable:"适合往公众号后台粘贴。折叠区块会展开，SVG 动画会显示为静态画面。",
    svg:"以无脚本的 SVG 保留动效。折叠正文转成 SVG 文字，公众号内的保留情况以草稿预览为准。",
    web:"适合独立 HTML 网页。展开折叠、滑动图集及 SVG 动效可在浏览器内使用。"
  };
  const localMedia = state.doc.blocks.some(item=>[item.src,...(item.images ?? [])].some(url=>url && (/^data:|^assets\//.test(url)))) || /^data:|^assets\//.test(state.doc.cover);
  const hasLayers = state.doc.blocks.some(item=>item.layers?.length);
  const composing = mode==="stable" && hasLayers;
  const checks = [["exportTitle","包含文章标题"],["exportSummary","包含分享摘要"],["exportCover","包含封面图"]].map(([key,label])=>'<label><input type="checkbox" data-export="'+key+'"'+(options[key]?" checked":"")+'>'+label+'</label>').join("　");
  docDialog("export","导出文章",segment("export-mode",[["stable","公众号静态"],["svg","SVG 互动"],["web","网页互动"]],mode)
    +'<p>'+details[mode]+'</p><div>'+checks+'</div>'
    +(localMedia?'<p class="html-check">文章含本地图片。下载的 HTML 会保留这些图片，粘贴到公众号后请检查，并通过公众号后台上传缺失图片。</p>':"")
    +(hasLayers?'<p class="settings-note">公众号静态版会尝试把插图与贴纸合成一张图。正文上的贴纸会保留图层，需在公众号草稿中确认。</p>':"")
    +'<div class="import-file-row">'+button("下载 HTML","download-html",{icon:"export"})+button("备份草稿 JSON","download-json",{icon:"file"})+button("复制标题和摘要","copy-metadata",{icon:"copy"})+'</div>',
    dismiss()+confirmButton("复制正文富文本","copy-html",{icon:"copy",disabled:composing}),true);
  const preparation = flattenStickerImages(state.doc,mode);
  options.preparedArtwork = preparation;
  if (composing) preparation.finally(()=>{
    if (state.modal==="export" && options.preparedArtwork===preparation) q('[data-action="copy-html"]',dlg).disabled=false;
  });
}
const portableMedia = project => C.relocate(project,url=>globalThis.WENXU_BUILTIN_IMAGES?.[url] ?? url);
function download(text,name,type) {
  const url = URL.createObjectURL(new Blob([text],{type}));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),20000);
}
const fileTitle = () => docTitle(state.doc).replace(/[\\/:*?"<>|]/g," ").slice(0,80).trim() || "未命名图文";
function copyFallback(html,text) {
  let captured = false;
  const listener = event=>{
    if (!event.clipboardData) return;
    if (html) event.clipboardData.setData("text/html",html);
    event.clipboardData.setData("text/plain",text);
    event.preventDefault();
    captured = true;
  };
  document.addEventListener("copy",listener,{once:true});
  try {return document.execCommand("copy") && captured;} catch {return false;}
  finally {document.removeEventListener("copy",listener);}
}
async function copy(html,plain) {
  if (copyFallback(html,plain)) return true;
  try {
    if (html && typeof ClipboardItem !== "undefined") await navigator.clipboard.write([new ClipboardItem({"text/html":new Blob([html],{type:"text/html"}),"text/plain":new Blob([plain],{type:"text/plain"})})]);
    else if (!html) await navigator.clipboard.writeText(plain);
    else throw Error("富文本剪贴板不可用");
    return true;
  } catch {return false;}
}
const exportConfig = () => ({mode:options.exportMode,includeTitle:options.exportTitle,includeSummary:options.exportSummary,includeCover:options.exportCover});
function help() {
  docDialog("help","使用文序",'<p><strong>编辑文章</strong><br>从左侧选择一个模板插入。点按正文可以修改文字，拖动区块左侧把手可以调整顺序。右侧可设置版式和查看结构。</p>'
    +'<p><strong>导入与导出</strong><br>导入支持 HTML 文件、源码、Markdown 和草稿备份。导出后，把正文富文本粘贴到公众号草稿，在微信内预览。</p>'
    +'<p><strong>CLI 工作区</strong><br>从项目目录运行 <code>node wenxu.mjs serve</code>，再打开终端显示的本地网址。运行 <code>node wenxu.mjs help</code> 查看可供 AI 调用的命令。</p>'
    +'<p><strong>快捷键</strong><br>Ctrl / ⌘ + Z 撤销，Ctrl / ⌘ + Shift + Z 重做，Ctrl / ⌘ + S 保存。</p>',dismiss());
}
function conflict() {
  docDialog("conflict","CLI 草稿有更新",'<p>可以保留正在编辑的内容为一份新草稿，或加载 CLI 工作区的最新版本。</p>',button("载入最新版本","use-server")+confirmButton("保留为新草稿","keep-local"));
}
async function resolveConflict(keep) {
  const local = C.clone(state.doc);
  const assets = C.clone(state.data.assets);
  const remote = await readServer();
  state.revision = remote.revision;
  state.conflict = false;
  state.dirty = false;
  loadData(remote.data,local.id);
  if (keep) {
    state.data.assets.push(...assets.filter(a=>!state.data.assets.some(x=>a.id===x.id)));
    addProject({...local,id:C.uid(),title:docTitle(local)+"（编辑副本）"});
  }
  closeDialog();
  status();
}
