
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
  state.editingKey=null;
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
  state.editingKey=null;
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
    else if (scope==="b" && key==="src" && block.type==="image") putPhoto(block,value,block.alt);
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
    case "delete-block": deleteBlock(value);break;
    case "reset-style": if (active) mutate(()=>{active.style={};});break;
    case "reset-photo-crop": if (active?.frame) mutate(()=>Object.assign(active,photoCropDefaults));break;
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
    case "export-article": await exportArticle(el);break;
    case "help": help();break;
    case "close": closeDialog();break;
    case "use-server": await resolveConflict(false);break;
    case "keep-local": await resolveConflict(true);break;
  }
}

function deleteBlock(id) {
  mutate(()=>{
    state.doc.blocks=state.doc.blocks.filter(item=>item.id!==id);
    state.selected=null;
    stickerPicker.selected=null;
  });
}
let pickedSvg;
function pickSvg(svg) {
  pickedSvg?.removeAttribute("data-picked-svg");
  pickedSvg=svg;
  pickedSvg?.setAttribute("data-picked-svg","");
}
function selectCanvasBlock(target) {
  const block=target.closest(".block");
  if (!block) return;
  selectBlock(block.dataset.block,false,target.closest(".sticker-node")?.dataset.layer ?? null);
}
document.addEventListener("click",event=>{
  if (!state.doc) return;
  const action = event.target.closest("[data-action]");
  const block = event.target.closest(".block");
  if (block) {
    selectCanvasBlock(event.target);
    const editable=event.target.closest(".imported-edit");
    let graphic=editable && event.target.closest("svg");
    while (graphic?.parentElement.closest("svg")) graphic=graphic.parentElement.closest("svg");
    if (graphic || !event.target.closest("button,input,select,textarea,[contenteditable],summary")) block.focus({preventScroll:true});
    pickSvg(graphic || null);
  } else if (action?.dataset.action!=="sticker-select") pickSvg(null);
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
  else if (input.dataset.exportSelect) {
    options[input.dataset.exportSelect]=input.value;
    exportDialog(input.id);
  }
  else if (input.dataset.export) options[input.dataset.export]=input.checked;
  else if (input.id==="format-size" && input.value) {markText("fontSize",input.value);input.value="";}
  else if (input.id==="format-color") markText("foreColor",input.value);
  else if (input.id==="asset-file") {const files=[...input.files];input.value="";upload(files).catch(error=>notify(error.message));}
  else if (input.id==="import-file") {const file=input.files[0];input.value="";if (file) readImport(file).catch(error=>notify(error.message));}
});
document.addEventListener("focusin",event=>{
  selectCanvasBlock(event.target);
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
function deleteGraphic() {
  const item=selected();
  if (!item) return false;
  const layer=layerFor();
  if (layer) stickerAction("sticker-delete",layer.id);
  else if (item.type==="html" && pickedSvg?.isConnected && pickedSvg.closest(".block")?.dataset.block===item.id) {
    const editable=pickedSvg.closest(".imported-edit");
    const at=all("svg",editable).indexOf(pickedSvg);
    const copy=editable.cloneNode(true);
    all("svg",copy)[at].remove();
    const source=C.sanitizeBrowser(copy.innerHTML).trim();
    if (source) mutate(()=>{item.source=source;});
    else deleteBlock(item.id);
    pickSvg(null);
  } else if (["svg","fold","motion","imagefx","swap"].includes(item.type)) deleteBlock(item.id);
  else return false;
  return true;
}
const editorCommands={n:"paragraph",d:"copy-block",i:"import",p:"preview",e:"export"};
const textCommands={b:"bold",i:"italic",u:"underline"};
function shortcutAction(action,value,target) {
  handleAction(action,value,target).catch(error=>notify(error.message || "操作失败。"));
}
document.addEventListener("keydown",event=>{
  if (!state.doc || dlg.open || event.defaultPrevented || event.isComposing) return;
  const target=event.target;
  const key=event.key.toLowerCase();
  const modifier=event.ctrlKey || event.metaKey;
  const rich=richTarget(target);
  const typing=target.closest("input,textarea,select,[contenteditable]");
  if (modifier && event.altKey && !event.shiftKey && !event.getModifierState("AltGraph")) {
    const letter=(/^Key([A-Z])$/.exec(event.code)?.[1] ?? key).toLowerCase();
    const command=Object.hasOwn(editorCommands,letter)?editorCommands[letter]:null;
    if (command && !event.repeat && (command!=="copy-block" || state.selected)) {
      event.preventDefault();
      shortcutAction(command,state.selected,target);
    }
    return;
  }
  if (modifier && !event.altKey) {
    if (key==="z" || key==="y" && event.ctrlKey && !event.shiftKey) {
      if (typing && !rich && !target.matches("#article-title,#article-author")) return;
      event.preventDefault();
      undo(key==="y" || event.shiftKey);
    } else if (key==="s" && !event.shiftKey) {
      event.preventDefault();
      if (!event.repeat) save().then(ok=>notify(ok?"草稿已保存。":state.conflict?"草稿版本有更新，可点击底栏处理。":"自动保存尚未完成，将继续重试。"));
    } else if (rich && !event.shiftKey && (Object.hasOwn(textCommands,key) || key==="k")) {
      event.preventDefault();
      if (event.repeat) return;
      savedRange();
      if (key==="k") shortcutAction("link",null,target);
      else markText(textCommands[key]);
    }
    return;
  }
  if (modifier || typing) return;
  if (state.selected && event.altKey && !event.shiftKey && ["ArrowUp","ArrowDown"].includes(event.key)) {
    event.preventDefault();
    moveBlock(state.selected,event.key==="ArrowUp"?-1:1);
    q(".block.selected .block-grip",paper)?.focus({preventScroll:true});
  } else if (!event.altKey && !event.shiftKey && !event.repeat) {
    if (key==="escape" && state.selected) {
      event.preventDefault();
      selectBlock(null);
      pickSvg(null);
    }
    if (["delete","backspace"].includes(key) && deleteGraphic()) event.preventDefault();
  }
});
document.addEventListener("visibilitychange",()=>{if (document.hidden) saveBeforeExit();});
window.addEventListener("pagehide",saveBeforeExit);
window.addEventListener("resize",fitTitle);
dlg.addEventListener("close",()=>{state.modal="";});
document.addEventListener("dragstart",event=>{
  const tile = event.target.closest("[data-template][draggable=true]");
  if (!tile) return;
  state.drag={kind:"template",id:tile.dataset.template};
  event.dataTransfer.setData("text/plain",state.drag.id);
  event.dataTransfer.effectAllowed="copy";
});
function clearDrop() {
  all(".drop-target,.photo-frame-drop",paper).forEach(node=>node.classList.remove("drop-target","photo-frame-drop"));
}
paper.addEventListener("dragover",event=>{
  if (!state.drag && !event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  event.dataTransfer.dropEffect="copy";
  const frame=dropPhotoTarget(event);
  const target=frame ?? event.target.closest(".block");
  const marker=frame?"photo-frame-drop":"drop-target";
  if (!target?.classList.contains(marker)) {clearDrop();target?.classList.add(marker);}
});
paper.addEventListener("dragleave",event=>{
  if (!paper.contains(event.relatedTarget)) clearDrop();
});
paper.addEventListener("drop",event=>{
  if (!state.drag && !event.dataTransfer.files.length) return;
  event.preventDefault();
  clearDrop();
  const frame=dropPhotoTarget(event);
  if (frame) {
    state.drag=null;
    fillPhotoFrame(frame.dataset.photoFrame,null,event.dataTransfer.files[0]).catch(error=>notify(error.message));
    return;
  }
  let index=state.doc.blocks.findIndex(x=>x.id===event.target.closest(".block")?.dataset.block);
  if (index<0) index=state.doc.blocks.length;
  if (state.drag?.kind==="template") addTemplate(state.drag.id,index);
  else upload([...event.dataTransfer.files],"insert").catch(error=>notify(error.message));
  state.drag=null;
});
document.addEventListener("dragend",()=>{state.drag=null;clearDrop();});

let assetDrag;
let suppressAssetClick=false;
document.addEventListener("pointerdown",event=>{
  const tile=event.target.closest("[data-asset]");
  if (!tile || event.button!==0 || !event.isPrimary || assetDrag) return;
  assetDrag={tile,id:tile.dataset.asset,pointer:event.pointerId,x:event.clientX,y:event.clientY,moving:false,doc:state.doc};
});
function assetDropAt(x,y) {
  const hit=document.elementFromPoint(x,y);
  if (!hit || !paper.contains(hit)) return {};
  return {frame:hit.closest("[data-photo-frame]"),block:hit.closest("#article-blocks > .block"),paperHit:true};
}
document.addEventListener("pointermove",event=>{
  const drag=assetDrag;
  if (!drag || event.pointerId!==drag.pointer) return;
  if (!drag.moving) {
    if (Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5) return;
    drag.moving=true;
    drag.tile.setPointerCapture(event.pointerId);
    drag.tile.classList.add("asset-lifting");
  }
  const {frame,block}=assetDropAt(event.clientX,event.clientY);
  clearDrop();
  if (frame) frame.classList.add("photo-frame-drop");
  else block?.classList.add("drop-target");
});
function endAssetDrag(event) {
  const drag=assetDrag;
  if (!drag || event.pointerId!==drag.pointer) return;
  assetDrag=null;
  if (!drag.moving) return;
  drag.tile.classList.remove("asset-lifting");
  clearDrop();
  if (event.type!=="pointerup") return;
  suppressAssetClick=true;
  setTimeout(()=>{suppressAssetClick=false;},0);
  if (drag.doc!==state.doc) return;
  const {frame,block,paperHit}=assetDropAt(event.clientX,event.clientY);
  if (frame) fillPhotoFrame(frame.dataset.photoFrame,assetByID(drag.id)).catch(error=>notify(error.message));
  else if (paperHit) {
    const index=state.doc.blocks.findIndex(item=>item.id===block?.dataset.block);
    addFromLibrary(drag.id,index<0?state.doc.blocks.length:index);
  }
}
document.addEventListener("pointerup",endAssetDrag);
document.addEventListener("pointercancel",endAssetDrag);
document.addEventListener("lostpointercapture",endAssetDrag);
document.addEventListener("click",event=>{
  if (!suppressAssetClick || !event.target.closest("[data-asset]")) return;
  event.preventDefault();
  event.stopImmediatePropagation();
},true);

let blockDrag;
function updateBlockDrop(drag) {
  drag.marker?.classList.remove("drop-before","drop-after");
  drag.marker=null;
  drag.next=-1;
  const bounds=scroll.getBoundingClientRect();
  if (drag.x<bounds.left || drag.x>bounds.right || drag.y<bounds.top || drag.y>bounds.bottom) return;
  const gap=drag.blocks.findIndex(node=>{
    const rect=node.getBoundingClientRect();
    return drag.y<rect.top+rect.height/2;
  });
  const index=gap<0?drag.blocks.length:gap;
  drag.next=index>drag.at?index-1:index;
  if (drag.next===drag.at) return;
  drag.marker=drag.blocks[gap] ?? drag.blocks.at(-1);
  drag.marker.classList.add(gap<0?"drop-after":"drop-before");
}
function scrollBlockDrag() {
  const drag=blockDrag;
  if (!drag?.moving) return;
  const bounds=scroll.getBoundingClientRect();
  if (drag.x>=bounds.left && drag.x<=bounds.right && drag.y>=bounds.top && drag.y<=bounds.bottom) {
    const edge=44;
    const speed=drag.y<bounds.top+edge?-(bounds.top+edge-drag.y):Math.max(0,drag.y-bounds.bottom+edge);
    if (speed) {
      const top=scroll.scrollTop;
      scroll.scrollTop+=speed/4;
      if (scroll.scrollTop!==top) updateBlockDrop(drag);
    }
  }
  drag.frame=requestAnimationFrame(scrollBlockDrag);
}
paper.addEventListener("pointerdown",event=>{
  const grip=event.target.closest("[data-drag-block]");
  if (!grip || event.button!==0 || !event.isPrimary || blockDrag) return;
  const blocks=all("#article-blocks > .block",paper);
  const at=blocks.indexOf(grip.closest(".block"));
  if (at<0) return;
  const id=grip.dataset.dragBlock;
  event.preventDefault();
  grip.focus({preventScroll:true});
  grip.setPointerCapture(event.pointerId);
  blockDrag={grip,id,blocks,at,doc:state.doc,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,moving:false};
});
paper.addEventListener("pointermove",event=>{
  const drag=blockDrag;
  if (!drag || event.pointerId!==drag.pointer) return;
  drag.x=event.clientX;
  drag.y=event.clientY;
  if (!drag.moving) {
    if (Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<4) return;
    drag.moving=true;
    drag.blocks[drag.at].classList.add("block-lifting");
    drag.frame=requestAnimationFrame(scrollBlockDrag);
  }
  updateBlockDrop(drag);
});
function endBlockDrag(event) {
  const drag=blockDrag;
  if (!drag || event.pointerId!==drag.pointer) return;
  blockDrag=null;
  if (drag.moving && event.type==="pointerup") {
    drag.x=event.clientX;
    drag.y=event.clientY;
    updateBlockDrop(drag);
  }
  cancelAnimationFrame(drag.frame);
  drag.blocks[drag.at].classList.remove("block-lifting");
  drag.marker?.classList.remove("drop-before","drop-after");
  if (drag.moving && event.type==="pointerup" && drag.doc===state.doc && drag.grip.isConnected && drag.next>=0) {
    reorderBlock(drag.id,drag.next);
    q(".block.selected .block-grip",paper)?.focus({preventScroll:true});
  }
}
paper.addEventListener("pointerup",endBlockDrag);
paper.addEventListener("pointercancel",endBlockDrag);
paper.addEventListener("lostpointercapture",endBlockDrag);

C.enableImageGestures(document);
boot().catch(error=>{notify(error.message);});
