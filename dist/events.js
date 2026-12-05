
function richTarget(node) {
  return node?.closest?.("[contenteditable][data-field]");
}
function updateField(target) {
  const el = richTarget(target);
  const container = el?.closest(".block");
  const item = state.doc.blocks.find(block=>block.id===container?.dataset.block);
  if (!item) return;
  const key = el.dataset.field;
  const markup = item.type === "list" && key === "text" ? el.closest("ul,ol").innerHTML : el.innerHTML;
  const safe = C.sanitizeBrowser(markup);
  if (item[key] === safe) return;
  edit(item.id+":"+key,()=>{item[key]=safe;});
}
function savedRange() {
  const sel = getSelection();
  if (!sel?.rangeCount) return;
  const range = sel.getRangeAt(0);
  const start = richTarget(range.startContainer.nodeType===1 ? range.startContainer : range.startContainer.parentElement);
  const end = richTarget(range.endContainer.nodeType===1 ? range.endContainer : range.endContainer.parentElement);
  if (!start || start!==end) return;
  state.currentEdit = start;
  state.range = range.cloneRange();
}
function restoreSelection() {
  let target = state.currentEdit;
  if (!target?.isConnected || target.closest(".block")?.dataset.block!==state.selected) {
    target = q('.block[data-block="'+(state.selected ?? "")+'"] [contenteditable]');
    state.range = null;
  }
  if (!target) return null;
  target.focus({preventScroll:true});
  const selection = getSelection();
  selection.removeAllRanges();
  const range = state.range && target.contains(state.range.commonAncestorContainer) ? state.range : new Range();
  if (range !== state.range) {
    range.selectNodeContents(target);
    range.collapse(false);
  }
  selection.addRange(range);
  return target;
}
function markText(command,value) {
  const target = restoreSelection();
  if (!target) {notify("先选中要设置的文字。");return;}
  const sel = getSelection();
  if (command === "fontSize") {
    if (sel.isCollapsed) {
      mutate(()=>{selected().style.size=Number(value);});
      return;
    }
    const selection = sel.getRangeAt(0);
    const span = document.createElement("span");
    span.style.fontSize = value+"px";
    span.append(selection.extractContents());
    selection.insertNode(span);
    sel.selectAllChildren(span);
  } else if (command === "insertUnorderedList" && selected()?.type === "list") {
    mutate(()=>{selected().variant=selected().variant==="number"?"bullet":"number";});
    return;
  } else {
    document.execCommand("styleWithCSS",false,false);
    document.execCommand(command,false,value ?? null);
  }
  updateField(target);
  savedRange();
}
function applyProp(input) {
  const [scope,key] = input.dataset.prop.split(".");
  const block = selected();
  let value = input.type==="checkbox" ? input.checked : input.type==="number" ? C.number(input.value,Number(input.min),Number(input.max),undefined) : input.value;
  if (input.type==="number" && value===undefined) {renderInspector();return;}
  if (scope==="b") {
    if (!block) return;
    if (key==="src" || key==="url") {
      const safe = C.safeURL(value,{image:key==="src"});
      if (value.trim()&&!safe) {notify("请检查填写的地址。");return;}
      value = safe;
    }
    if (key==="images") {
      const urls = value.split(/\n+/).map(url=>url.trim()).filter(Boolean);
      if (urls.some(url=>!C.safeURL(url,{image:true}))) {notify("图集中有一条无法读取的图片地址。");return;}
      value = [...block.images.filter(url=>url.startsWith("data:")),...urls].slice(0,8);
    }
    if (["text","label"].includes(key)) value = e(value);
  }
  if (scope==="d") value = C.text(value,key==="summary"?360:80);
  const source = scope==="a"?state.doc.settings:scope==="d"?state.doc:scope==="b"?block:scope==="l"?layerFor():block?.style;
  if (!source) return;
  mutate(()=>{
    if (scope==="s" && key==="align" && !value) delete source[key];
    else source[key]=value;
  });
}
function addTemplate(id,index) {
  const template = templates.find(x=>x.id===id);
  if (!template) return;
  if (template.category==="article") {addProject(L.makeEdition(id));return;}
  if (template.type==="imagefx") {openImageFX(null,template.values.variant);return;}
  closeDialog();
  insert([C.block(template.type,template.values)],index);
  if (template.type==="svg" || template.type==="html") sourceDialog();
}
function addFromLibrary(id,index) {
  const item = assetByID(id);
  if (item) insert([C.block("image",{src:item.src,alt:item.name})],index);
}
async function handleAction(action,value,el) {
  const active = selected();
  if (action.startsWith("fx-")) {await imageFXAction(action,value);return;}
  if (action==="stickers" || action.startsWith("sticker-")) {stickerAction(action,value);return;}
  switch (action) {
    case "drafts": drafts();break;
    case "new": newDraft();break;
    case "new-blank": addProject(C.blank());break;
    case "open-draft": openProject(value);break;
    case "duplicate-draft": {
      const doc = state.data.docs.find(d=>d.id===value);
      addProject({...C.clone(doc),id:C.uid(),title:docTitle(doc)+"（副本）",updated:Date.now()});break;
    }
    case "ask-delete":
      docDialog("delete","删除草稿",'<p>要删除「'+e(docTitle(state.data.docs.find(d=>d.id===value)))+'」吗？</p>',button("返回草稿","drafts")+button("删除","delete-draft",{class:"button outline danger",value}));break;
    case "delete-draft":
      state.data.docs = state.data.docs.filter(d=>d.id!==value);
      if (!state.data.docs.length) addProject(C.blank());
      else if (state.doc.id===value) openProject(state.data.docs[0].id);
      else {mark();drafts();}
      notify("草稿已删除。");break;
    case "pane":
      if (mobileView.matches && state.pane===value && wb.classList.contains("show-library")) wb.classList.remove("show-library");
      else {wb.classList.remove("no-library");wb.classList.add("show-library");}
      state.pane=value;state.query="";renderLibrary();break;
    case "toggle-library":
      if (mobileView.matches) {wb.classList.remove("no-library");wb.classList.toggle("show-library");}
      else wb.classList.toggle("no-library");
      break;
    case "toggle-inspector": wb.classList.toggle("show-inspector");break;
    case "category": state.category=value;renderLibrary();break;
    case "template": addTemplate(value);break;
    case "imagefx": openImageFX(null,value);break;
    case "edit-imagefx": if (active?.type==="imagefx") openImageFX(active);break;
    case "favorite": {
      const i = state.data.favorites.indexOf(value);
      if (i>=0) state.data.favorites.splice(i,1); else state.data.favorites.push(value);
      mark();
      if (state.modal==="new") newDraft();
      else libraryResults();
      notify(i>=0?"已取消收藏。":"已收藏模板。");break;
    }
    case "asset": addFromLibrary(value);break;
    case "asset-delete":
      state.data.assets=state.data.assets.filter(x=>x.id!==value);mark();libraryResults();notify("已从图库移除。");break;
    case "asset-url": assetDialog("library");break;
    case "upload": state.assetTarget="library";q("#asset-file").click();break;
    case "open-asset-file": q("#asset-file").click();break;
    case "replace-asset": assetDialog("replace");break;
    case "gallery-upload": assetDialog("gallery");break;
    case "gallery-remove": if (active) mutate(()=>{active.images=active.images.filter(Boolean).slice(0,-1);});break;
    case "cover": assetDialog("cover");break;
    case "remove-cover": mutate(()=>{state.doc.cover="";});break;
    case "choose-asset": assignAssets([assetByID(value)].filter(Boolean),state.assetTarget);break;
    case "save-asset-url": {
      const url = C.safeURL(q("#asset-url").value,{image:true});
      if (!url || !/^https?:\/\//i.test(url)) {notify("请输入完整的图片网址（http:// 或 https://）。");return;}
      const item = {id:C.uid(),name:q("#asset-name").value.trim() || "网络图片",src:url};
      state.data.assets.unshift(item);mark();assignAssets([item],state.assetTarget);break;
    }
    case "select": selectBlock(value,true);break;
    case "unselect": selectBlock(null);break;
    case "paragraph":
      insert([C.block("paragraph",{text:""})],el.closest(".insert-band")?state.doc.blocks.length:undefined);
      q('.block.selected [contenteditable]')?.focus();break;
    case "up": moveBlock(value,-1);break;
    case "down": moveBlock(value,1);break;
    case "copy-block": {
      const item = state.doc.blocks.find(x=>x.id===value);
      insert([{...C.clone(item),id:C.uid()}]);break;
    }
    case "delete-block":
      mutate(()=>{state.doc.blocks=state.doc.blocks.filter(x=>x.id!==value);state.selected=null;});break;
    case "reset-style": if (active) mutate(()=>{active.style={};});break;
    case "theme": mutate(()=>{state.doc.settings.theme=value;});break;
    case "width":
      state.canvas=value;paper.classList.toggle("mobile",value==="mobile");fitTitle();
      all('[data-action="width"]').forEach(btn=>{btn.classList.toggle("active",btn.dataset.value===value);btn.setAttribute("aria-pressed",btn.dataset.value===value);});break;
    case "inspect": state.inspect=value;renderInspector();break;
    case "undo": undo();break;
    case "redo": undo(true);break;
    case "format": markText(value);break;
    case "align":
      if (active) mutate(()=>{active.style.align=value;});
      else notify("先选择一个区块。");break;
    case "link":
      if (!state.currentEdit?.isConnected) {notify("先选中要加链接的文字。");break;}
      docDialog("link","插入链接",field("link-url","链接地址","","url",'placeholder="https://…"'),dismiss()+confirmButton("插入","save-link"));break;
    case "save-link": {
      const url = C.safeURL(q("#link-url").value);
      if (!url || !/^(https?:\/\/|mailto:|tel:)/i.test(url)) {notify("请输入完整链接。");break;}
      closeDialog();
      if (state.range?.collapsed) markText("insertHTML",'<a href="'+e(url)+'">'+e(url)+'</a>');
      else markText("createLink",url);
      break;
    }
    case "import": importStart();break;
    case "import-backup": importStart("json");break;
    case "import-mode":
      if (options.importMode!==value) {options.importMode=value;options.fileName="";importDialog();}
      break;
    case "open-import-file": q("#import-file").click();break;
    case "do-import": importResult(value);break;
    case "source": sourceDialog();break;
    case "save-source": {
      const source = q("#block-source").value;
      if (source.length>12*1024*1024) {notify("区块源码须小于 12 MB。");break;}
      const formatted = C.sanitizeBrowser(source);
      if (active.type==="svg" && !/^<svg\b/i.test(formatted.trim())) {notify("请粘贴完整的 SVG 元素。");break;}
      mutate(()=>{active.source=formatted;});closeDialog();notify("已应用源码。");break;
    }
    case "preview": preview();break;
    case "preview-width": options.previewSize=value;preview();break;
    case "export": exportDialog();break;
    case "export-mode": options.exportMode=value;exportDialog();break;
    case "download-json":
      download(JSON.stringify({format:"wenxu-project",version:1,project:portableMedia(state.doc)},null,2),fileTitle()+".wenxu.json","application/json;charset=utf-8");notify("已下载草稿备份。");break;
    case "download-html":
      download(WenxuExport.file(portableMedia(await options.preparedArtwork),exportConfig()),fileTitle()+".html","text/html;charset=utf-8");notify("已下载 HTML。打开文件即可复制正文。");break;
    case "copy-metadata":
      if (await copy(null,[docTitle(state.doc),state.doc.summary].filter(Boolean).join("\n"))) notify("已复制标题和摘要。");
      break;
    case "copy-html": {
      const doc = portableMedia(await options.preparedArtwork);
      const html = C.article(doc,exportConfig());
      if (await copy(html,C.plain(html))) notify("已复制正文富文本，可以粘贴到公众号后台。");
      else docDialog("copy-help","复制正文",'<p>当前浏览器没有写入剪贴板。可打开下方可复制预览，选中正文后手动复制。</p><iframe sandbox="" title="可复制正文" class="preview-frame desktop"></iframe>',dismiss()+button("返回导出","export"),true);
      if (state.modal==="copy-help") q("iframe",dlg).srcdoc=C.page(doc,{...exportConfig(),includeTitle:options.exportTitle});
      break;
    }
    case "help": help();break;
    case "close": closeDialog();break;
    case "use-server": await resolveConflict(false);break;
    case "keep-local": await resolveConflict(true);break;
  }
}

document.addEventListener("click",event=>{
  if (!state.doc) return;
  const action = event.target.closest("[data-action]");
  const block = event.target.closest(".block");
  if (block) selectBlock(block.dataset.block);
  if (action && !action.disabled) {
    event.preventDefault();
    handleAction(action.dataset.action,action.dataset.value,action).catch(error=>notify(error.message || "操作失败。"));
    return;
  }
  if (event.target.id==="connection" && state.conflict) conflict();
  if (block && event.target.closest("a")) event.preventDefault();
});
document.addEventListener("input",event=>{
  const input = event.target;
  if (!state.doc) return;
  if (input.id==="library-search") {state.query=input.value;libraryResults();}
  else if (input.id==="fx-label") patchFX(input);
  else if (input.id==="article-title") {edit("title",()=>{state.doc.title=input.value;});fitTitle();}
  else if (input.id==="article-author") edit("author",()=>{state.doc.author=input.value;});
  else if (["import-base","import-source"].includes(input.id)) {
    clearTimeout(settingsPanel);
    settingsPanel=setTimeout(updateImport,130);
  } else if (richTarget(input)) updateField(input);
});
document.addEventListener("change",event=>{
  const input = event.target;
  if (input.dataset.prop) applyProp(input);
  else if (input.id==="sticker-target") stickerPicker.target=input.value;
  else if (input.id==="sticker-file") {const file=input.files[0];input.value="";customSticker(file).catch(error=>notify(error.message));}
  else if (input.id==="fx-file") {const files=[...input.files];input.value="";uploadFX(files).catch(error=>notify(error.message));}
  else if (input.id.startsWith("fx-")) patchFX(input);
  else if (input.dataset.export) options[input.dataset.export]=input.checked;
  else if (input.id==="format-size" && input.value) {markText("fontSize",input.value);input.value="";}
  else if (input.id==="format-color") markText("foreColor",input.value);
  else if (input.id==="asset-file") {const files=[...input.files];input.value="";upload(files).catch(error=>notify(error.message));}
  else if (input.id==="import-file") {const file=input.files[0];input.value="";if (file) readImport(file).catch(error=>notify(error.message));}
});
document.addEventListener("focusin",event=>{
  const block = event.target.closest(".block");
  if (block) selectBlock(block.dataset.block);
});
document.addEventListener("focusout",event=>{
  if (["article-title","article-author"].includes(event.target.id) || richTarget(event.target)) state.editingKey=null;
});
document.addEventListener("selectionchange",savedRange);
q(".toolbar").addEventListener("pointerdown",event=>{
  if (event.target.closest("button[data-action]") && !event.target.closest("button").disabled) event.preventDefault();
});
document.addEventListener("paste",event=>{
  if (!richTarget(event.target)) return;
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  event.preventDefault();
  const markup = clipboard.getData("text/html").replace(/<!--[\s\S]*?-->/g,"");
  if (markup) document.execCommand("insertHTML",false,C.sanitizeBrowser(markup));
  else document.execCommand("insertText",false,clipboard.getData("text/plain"));
  updateField(event.target);
});
document.addEventListener("keydown",event=>{
  if (!state.doc || dlg.open || !(event.ctrlKey||event.metaKey)) return;
  const key = event.key.toLowerCase();
  if (["z","y","s"].includes(key)) {
    event.preventDefault();
    if (key==="s") {save();notify(state.conflict?"请先处理 CLI 版本冲突。":"已请求保存草稿。");}
    else undo(key==="y" || event.shiftKey);
  }
});
document.addEventListener("visibilitychange",()=>{if (document.hidden) save();});
window.addEventListener("resize",fitTitle);
dlg.addEventListener("close",()=>{state.modal="";});
document.addEventListener("dragstart",event=>{
  const block = event.target.closest("[data-drag-block]");
  const tile = event.target.closest("[data-template][draggable=true]");
  const asset = event.target.closest("[data-asset]");
  if (!block && !tile && !asset) return;
  state.drag=block?{kind:"block",id:block.dataset.dragBlock}:tile?{kind:"template",id:tile.dataset.template}:{kind:"asset",id:asset.dataset.asset};
  event.dataTransfer.setData("text/plain",state.drag.id);
  event.dataTransfer.effectAllowed=block?"move":"copy";
});
function clearDrop() {
  all(".drop-target",paper).forEach(node=>node.classList.remove("drop-target"));
}
paper.addEventListener("dragover",event=>{
  if (!state.drag && !event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  event.dataTransfer.dropEffect=state.drag?.kind==="block"?"move":"copy";
  const target=event.target.closest(".block");
  if (target && !target.classList.contains("drop-target")) {clearDrop();target.classList.add("drop-target");}
});
paper.addEventListener("drop",event=>{
  if (!state.drag && !event.dataTransfer.files.length) return;
  event.preventDefault();
  clearDrop();
  let index=state.doc.blocks.findIndex(x=>x.id===event.target.closest(".block")?.dataset.block);
  if (index<0) index=state.doc.blocks.length;
  if (state.drag?.kind==="block") {
    const at=state.doc.blocks.findIndex(x=>x.id===state.drag.id);
    if (at>=0 && at!==index && at+1!==index) mutate(()=>{
      const [item]=state.doc.blocks.splice(at,1);
      state.doc.blocks.splice(index>at?index-1:index,0,item);
      state.selected=item.id;
    });
  } else if (state.drag?.kind==="template") addTemplate(state.drag.id,index);
  else if (state.drag?.kind==="asset") addFromLibrary(state.drag.id,index);
  else upload([...event.dataTransfer.files],"insert").catch(error=>notify(error.message));
  state.drag=null;
});
document.addEventListener("dragend",()=>{state.drag=null;clearDrop();});

boot().catch(error=>{notify(error.message);});
