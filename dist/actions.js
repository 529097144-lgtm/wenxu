
const templates = [...L.list,...L.editions];
const options = {importMode:"html",importSource:"",importBase:"",importReport:null,fileName:"",previewSize:"phone",exportFormat:"wechat",exportMode:"stable",wechatDelivery:"copy",xiumiDelivery:"download",exportTitle:false,exportSummary:false,exportCover:false};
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
  if (target==="replace" && selected()?.type==="image") mutate(()=>putPhoto(selected(),assets[0].src,assets[0].name));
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
    html:["HTML 源码","粘贴完整 HTML 或正文片段，也可选本地文件。支持常用内联样式、图片、表格和 SVG 动画；脚本和外部样式不会导入。短纯文本折叠可在 SVG 互动模式导出；GIF 只用于不需要点击的动画。",".html,.htm,text/html"],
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
  docDialog("preview","文章预览",'<div class="preview-meta"><p>在预览里试试展开、循环点击或左右滑动。</p>'
    +segment("preview-width",[["phone","手机"],["wide","宽屏"]],chosen)+'</div><iframe sandbox="allow-scripts" title="文章预览" class="preview-frame'+(chosen==="wide"?" desktop":"")+'"></iframe>',dismiss(),chosen==="wide");
  const value = portableMedia(state.doc);
  const frame=q("iframe",dlg);
  const config={mode:"web",includeTitle:true,includeSummary:false,enhanceImages:true};
  const stickerAnchors=findStickerSvgAnchors(value,paper);
  frame.srcdoc=C.page(value,config);
  if (stickerAnchors.size) prepareStickerArt(value).then(({art})=>{
    if (frame.isConnected) frame.srcdoc=C.page(value,{...config,stickerArt:art,stickerAnchors});
  });
}
const exportFormats = {
  wechat:["公众号正文","直接粘贴到公众号后台。可在导出设置里选择互动方式。"],
  word:["Word（.docx）","文字可编辑，图片随文件导出。互动转为静态内容。秀米普通账号可通过「更多 → 导入 Word/Excel/Markdown」导入。"],
  html:["网页（.html）","在浏览器打开，保留展开、点击换图和滑动效果。"],
  xiumi:["秀米 HTML","适用于已开通「导入 HTML 代码」的秀米账号。"],
  layout:["版式图片","将文章排版保存成 JPG。长文会分成多张，打包为 ZIP。"],
  json:["草稿备份（.json）","备份完整草稿，可在文序里再次导入并编辑。"]
};
const wechatModes = {
  stable:"静态（折叠内容直接显示）",
  svg:"SVG 互动（展开、循环换图、滑动）",
  "wx-tap":"逐张点击（换到最后一张）"
};
function exportSelection() {
  const format=options.exportFormat;
  const mode={wechat:options.exportMode,word:"word",html:"web",xiumi:"xiumi",layout:"stable"}[format];
  const copy=format==="wechat" ? options.wechatDelivery==="copy" : format==="xiumi" && options.xiumiDelivery==="copy";
  const label=copy ? (mode==="xiumi" ? "复制 HTML 源码" : "复制公众号正文")
    : {wechat:"下载 HTML",word:"下载 Word",html:"下载 HTML",xiumi:"下载秀米 HTML",layout:"下载版式图片",json:"下载草稿备份"}[format];
  return {format,mode,copy,label};
}
function exportSelect(key,label,choices) {
  const items=Object.entries(choices).map(([value,name])=>'<option value="'+value+'"'+(options[key]===value?" selected":"")+'>'+e(name)+'</option>').join("");
  return '<label class="dialog-field">'+label+'<select id="'+key+'" data-export-select="'+key+'">'+items+'</select></label>';
}
function exportDialog(focus) {
  const {format,mode,copy,label}=exportSelection();
  const description=exportFormats[format][1];
  const expanded=focus && q(".export-settings",dlg)?.open;
  const hasDelivery=format==="wechat" || format==="xiumi";
  const preparing=copy && state.doc.blocks.some(item=>item.layers?.length || shouldBakeFrame(item));
  const localMedia=copy && format==="wechat" && state.doc.blocks.some(item=>[item.src,...(item.images ?? [])].some(url=>url && /^(?:data:|assets\/)/.test(url))
    || /\b(?:src|href)=["'](?:data:image\/|assets\/)/i.test(item.source ?? ""));
  const checks=[["exportTitle","文章标题"],["exportSummary","分享摘要"],["exportCover","封面图"]].map(([key,title])=>'<label><input type="checkbox" data-export="'+key+'"'+(options[key]?" checked":"")+'>'+title+'</label>').join("");
  const delivery=hasDelivery ? exportSelect(format==="wechat"?"wechatDelivery":"xiumiDelivery","导出方式",{copy:format==="wechat"?"复制正文":"复制源码",download:"下载 HTML 文件"}) : "";
  docDialog("export","导出文章",exportSelect("exportFormat","导出格式",Object.fromEntries(Object.entries(exportFormats).map(([key,[title]])=>[key,title])))
    +'<p>'+description+'</p>'
    +(format==="json"?"":'<details class="export-settings"'+(expanded?" open":"")+'><summary>导出设置</summary><div>'
      +(format==="wechat"?exportSelect("exportMode","公众号互动",wechatModes)+(mode==="stable"?"":"<p>在公众号保存草稿后，请用微信手机预览检查互动。</p>"):"")
      +delivery+'<fieldset class="export-includes"><legend>随正文导出</legend>'+checks+'</fieldset></div></details>')
    +(localMedia?'<p>粘贴到公众号后，请检查本地图片是否显示。</p>':"")
    +(preparing?'<p id="export-artwork-status" role="status">正在准备图片和贴纸…</p>':""),
    confirmButton(label,"export-article",{icon:copy?"copy":"export",disabled:preparing}));
  if (focus) q("#"+focus,dlg)?.focus();
  const preparation=copy ? preparePublication(state.doc,mode) : null;
  options.preparedArtwork=preparation;
  preparation?.then(({note})=>{
    if (state.modal!=="export" || options.preparedArtwork!==preparation) return;
    const status=q("#export-artwork-status",dlg);
    if (status) status.textContent=note || "";
    q('[data-action="export-article"]',dlg).disabled=false;
  }).catch(error=>{
    if (state.modal!=="export" || options.preparedArtwork!==preparation) return;
    options.preparedArtwork=null;
    q("#export-artwork-status",dlg)?.remove();
    q('[data-action="export-article"]',dlg).disabled=false;
    notify(error.message || "图片和贴纸准备失败。");
  });
}
async function preparePublication(doc,mode) {
  const stickerAnchors=findStickerSvgAnchors(doc,paper);
  const project=await prepareFramedPhotos(portableMedia(doc),mode);
  if (mode==="web" || !project.blocks.some(item=>item.layers?.length)) return {project};
  const [{art,unavailable,rasterized,stillImages},stickerLayout]=await Promise.all([
    prepareStickerArt(project),measureStickerLayout(project,mode)
  ]);
  const notes=["贴纸已随所在区块定位，可一起复制。"];
  if (rasterized) notes.push("上传的位图贴纸经过图形转换，细节可能略有简化。");
  if (stillImages) notes.push("动态图贴纸以静态画面随稿导出。");
  if (unavailable.length) notes.push("以下贴纸保留原图片地址，微信内请预览："+[...new Set(unavailable)].join("、")+"。");
  return {project,stickerArt:art,stickerLayout,stickerAnchors,note:notes.join("")};
}
async function measureStickerLayout(project,mode) {
  const probe=document.createElement("div");
  probe.setAttribute("aria-hidden","true");
  Object.assign(probe.style,{position:"fixed",top:"0",left:"0",width:C.stickerLayoutWidth+"px",visibility:"hidden",pointerEvents:"none"});
  probe.innerHTML=C.article(project,{mode,measureStickers:true});
  document.body.append(probe);
  let timeout;
  try {
    const blocks=Array.from(probe.querySelectorAll("[data-wenxu-measure]"));
    const images=blocks.flatMap(block=>Array.from(block.querySelectorAll("img")));
    const pending=images.filter(image=>!image.complete).map(image=>image.decode());
    if (pending.length) await Promise.race([Promise.allSettled(pending),new Promise(resolve=>{timeout=setTimeout(resolve,1500);})]);
    return new Map(blocks.map(block=>{
      const {width,height}=block.firstElementChild.getBoundingClientRect();
      return [block.dataset.wenxuMeasure,{width,height}];
    }));
  } finally {
    clearTimeout(timeout);
    probe.remove();
  }
}
const portableMedia = project => C.relocate(project,url=>globalThis.WENXU_BUILTIN_IMAGES?.[url] ?? url);
function download(text,name,type) {
  const url = URL.createObjectURL(text instanceof Blob?text:new Blob([text],{type}));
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
const xiumiMarkup = (project,config) => C.xiumiSource(C.parseBrowser(C.article(project,config)));
async function exportArticle(trigger) {
  const {format,mode,copy:shouldCopy}=exportSelection();
  const doc=state.doc;
  const name=fileTitle();
  if (format==="json") {
    download(JSON.stringify({format:"wenxu-project",version:1,project:portableMedia(doc)},null,2),name+".wenxu.json","application/json;charset=utf-8");
    notify("已下载草稿备份。");
    return;
  }
  const config={mode,includeTitle:options.exportTitle,includeSummary:options.exportSummary,includeCover:options.exportCover};
  trigger.disabled=true;
  if (format==="word") notify("正在生成 Word 文档…");
  if (format==="layout") notify("正在生成版式图片…");
  try {
    const {project,...artwork}=await (options.preparedArtwork || preparePublication(doc,mode));
    Object.assign(config,artwork);
    if (format==="word") {
      const {blob,missing}=await WenxuWord.create(C.article(project,config),{title:docTitle(project),author:project.author});
      download(blob,name+".docx",blob.type);
      notify(missing.length ? "已下载 Word，有 "+missing.length+" 处图片无法读取，已在正文中标明。" : "已下载 Word。");
      return;
    }
    if (format==="layout") {
      const pages=await WenxuXiumi.layoutPages(C.article(project,config));
      const out=pages.length===1 ? pages[0] : await WenxuXiumi.layoutZip(pages);
      download(out,name+"（版式图片）"+(pages.length===1?".jpg":".zip"),out.type);
      notify("已下载 "+pages.length+" 张版式图。");
      return;
    }
    if (format==="xiumi") {
      const source=xiumiMarkup(project,config);
      if (shouldCopy) {
        notify(await copy(null,source) ? "已复制 HTML 源码。请粘贴到秀米的「导入 HTML 代码」。" : "剪贴板写入失败。可在导出设置里改为下载 HTML 文件。");
      } else {
        download(WenxuExport.xiumiFile(source,project.title),name+"（秀米导入）.html","text/html;charset=utf-8");
        notify("已下载 HTML。请在秀米的「导入 HTML 代码」中打开。");
      }
      return;
    }
    if (!shouldCopy) {
      download(WenxuExport.file(project,config),name+".html","text/html;charset=utf-8");
      notify("已下载 HTML。");
      return;
    }
    const html=C.article(project,config);
    if (await copy(html,C.plain(html))) notify("已复制正文，可以粘贴到公众号后台。");
    else if (trigger.isConnected && state.modal==="export") {
      docDialog("copy-help","复制公众号正文",'<p>当前浏览器没有写入剪贴板。可在下方选中正文后手动复制。</p><iframe sandbox="" title="可复制正文" class="preview-frame desktop"></iframe>',button("返回导出","export"),true);
      q("iframe",dlg).srcdoc=C.page(project,config);
    }
  } finally {
    trigger.disabled=false;
  }
}
function help() {
  const command = macKeyboard ? "⌘" : "Ctrl";
  const option = macKeyboard ? "⌥" : "Alt";
  const shortcuts=[
    [command+" + Z","撤销"],[macKeyboard ? "⌘ + Shift + Z" : "Ctrl + Shift + Z 或 Ctrl + Y","重做"],[command+" + S","立即保存"],
    [command+" + B / I / U","正文加粗 / 斜体 / 下划线"],[command+" + K","给正文插入链接"],
    [command+" + "+option+" + N","插入正文段落"],[command+" + "+option+" + D","复制选中区块"],
    [command+" + "+option+" + I / P / E","打开导入 / 预览 / 导出"],[option+" + ↑ / ↓","上移 / 下移选中区块"],
    ["Delete","删除选中的 SVG 或贴纸"],["Esc","退出区块选中或关闭对话框"]
  ];
  docDialog("help","使用文序",'<p><strong>编辑文章</strong><br>从左侧选择一个模板插入。点按正文可以修改文字，拖动区块左侧把手可以调整顺序。右侧可设置版式和查看结构。</p>'
    +'<p><strong>导入与导出</strong><br>导入支持 HTML 文件、源码、Markdown 和草稿备份。导出后，把正文富文本粘贴到公众号草稿，在微信内预览。</p>'
    +'<p><strong>CLI 工作区</strong><br>从项目目录运行 <code>node wenxu.mjs serve</code>，再打开终端显示的本地网址。运行 <code>node wenxu.mjs help</code> 查看可供 AI 调用的命令。</p>'
    +'<h3>快捷键</h3><p>选中区块后即可使用区块快捷键。</p>'
    +'<dl class="shortcut-list">'+shortcuts.map(([keys,action])=>'<dt>'+action+'</dt><dd><kbd>'+keys+'</kbd></dd>').join("")+'</dl>',dismiss());
}
function conflict() {
  docDialog("conflict","草稿有更新",'<p>另一处编辑已保存。你可以保留正在编辑的草稿为副本，或载入最新版本。</p>',button("载入最新版本","use-server")+confirmButton("保留为新草稿","keep-local"));
}
async function resolveConflict(keep) {
  await save();
  const local = C.clone(state.doc);
  const assets = C.clone(state.data.assets);
  const remote = state.server ? await readServer() : await readLocalWorkspace();
  if (!keep) await discardPending();
  state.revision = remote.revision;
  state.savedAt = remote.savedAt ?? 0;
  state.saveError = false;
  state.conflict = false;
  state.dirty = false;
  loadData(remote.data,local.id);
  if (keep) {
    state.data.assets.push(...assets.filter(a=>!state.data.assets.some(x=>a.id===x.id)));
    addProject({...local,id:C.uid(),title:docTitle(local)+"（编辑副本）"});
    if (await save()) await discardPending();
  }
  closeDialog();
  status();
}
