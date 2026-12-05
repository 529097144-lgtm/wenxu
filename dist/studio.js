
"use strict";
const C = globalThis.Wenxu;
const L = globalThis.WenxuLibrary;
const q = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => [...root.querySelectorAll(selector)];
const e = C.esc;
const icon = name => '<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const button = (label,action,options = {}) => '<button type="button" class="'+(options.class ?? "button outline")+'" data-action="'+action+'"'+(options.value == null ? "" : ' data-value="'+e(options.value)+'"')+(options.title ? ' title="'+e(options.title)+'" aria-label="'+e(options.title)+'"' : "")+(options.disabled ? " disabled" : "")+'>'+(options.icon ? icon(options.icon) : "")+label+'</button>';
const ib = (label,action,graphic,value,disabled) => button("",action,{class:"icon-button",icon:graphic,title:label,value,disabled});
const empty = (message,graphic = "file") => '<div class="empty-state">'+icon(graphic)+e(message)+'</div>';
const dlg = q("#modal");
const paper = q("#paper");
const scroll = q("#canvas-scroll");
const wb = q(".workbench");
const mobileView = matchMedia("(max-width:650px)");
const backupName = "wenxu-studio-3";
const state = {data:null,doc:null,selected:null,pane:"templates",category:"all",query:"",inspect:"style",canvas:"wide",modal:"",past:[],future:[],range:null,currentEdit:null,editingKey:null,assetTarget:null,drag:null,server:false,revision:0,dirty:false,conflict:false,writing:false,generation:0,timer:null};
let toastTimer;
let dbPromise;
let settingsPanel;
const docTitle = doc => doc.title.trim().replace(/\s+/g," ") || "未命名图文";
const selected = () => state.doc?.blocks.find(x=>x.id===state.selected);
const stamp = () => new Intl.DateTimeFormat("zh-CN",{month:"long",day:"numeric"}).format(new Date());
const shell = (id, value) => q(id).textContent = value;

function notify(message) {
  q("#toast").textContent = message;
  q("#toast").classList.add("active");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>q("#toast").classList.remove("active"),3300);
  if (dlg.open) {
    let live = q(".dialog-notice",dlg);
    if (!live) {
      live = document.createElement("div");
      live.className = "dialog-notice";
      live.setAttribute("role","status");
      q(".dialog-body",dlg)?.append(live);
    }
    if (live) live.textContent = message;
  }
}
function storage() {
  dbPromise ??= new Promise((resolve,reject)=>{
    const request = indexedDB.open(backupName,1);
    request.onupgradeneeded = () => request.result.createObjectStore("records");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}
async function fromDisk(key = "local") {
  const db = await storage();
  return new Promise((resolve,reject)=>{
    const request = db.transaction("records").objectStore("records").get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function toDisk(data,key = "local") {
  const db = await storage();
  return new Promise((resolve,reject)=>{
    const change = db.transaction("records","readwrite");
    change.objectStore("records").put(data,key);
    change.oncomplete = resolve;
    change.onerror = () => reject(change.error);
    change.onabort = () => reject(change.error ?? Error("浏览器保存已中断"));
  });
}
function initial() {
  const example = L.makeEdition("article-travel");
  return {docs:[example],current:example.id,assets:[],favorites:[]};
}
function formatData(raw) {
  if (!raw || !Array.isArray(raw.docs)) return initial();
  return {
    docs:raw.docs.map(doc=>C.repair(doc,C.sanitizeBrowser)),
    current:raw.current,
    assets:(raw.assets ?? []).filter(item=>item && C.safeURL(item.src,{image:true})).map(item=>({id:C.text(item.id,80),name:C.text(item.name,200),src:C.safeURL(item.src,{image:true})})),
    favorites:(raw.favorites ?? []).filter(x=>typeof x==="string")
  };
}
function loadData(data, id, keepHistory = false) {
  state.data = formatData(data);
  state.doc = state.data.docs.find(x=>x.id===id) || state.data.docs.find(x=>x.id===state.data.current) || state.data.docs[0];
  if (!state.doc) {state.doc=C.blank();state.data.docs.push(state.doc);}
  state.data.current = state.doc.id;
  if (!keepHistory) {state.past=[];state.future=[];}
  state.selected = state.doc.blocks.some(x=>x.id===state.selected) ? state.selected : null;
  state.editingKey = null;
  state.range = null;
  state.currentEdit = null;
  renderAll();
}
function status(message = "") {
  const warning = state.conflict || message.includes("失败");
  const view = q("#header-save");
  view.innerHTML = '<span></span>'+e(message || (state.conflict ? "版本冲突" : state.dirty || state.writing ? "保存中" : "已保存"));
  view.classList.toggle("warn",warning);
  shell("#sub-save",state.server ? "CLI 工作区" : "本地草稿");
  shell("#connection",state.server ? state.conflict ? "CLI 版本有更新 · 点击处理" : "已连接 CLI 工作区" : "浏览器本地保存");
  q("#connection").style.cursor = state.conflict ? "pointer" : "";
}
function mark() {
  state.dirty = true;
  state.generation++;
  clearTimeout(state.timer);
  state.timer = setTimeout(save,300);
  status();
}
async function save() {
  if (!state.data || !state.dirty || state.writing) return;
  state.writing = true;
  const revision = state.generation;
  const snapshot = C.clone(state.data);
  try {
    if (!state.server) await toDisk(snapshot);
    else {
      await toDisk(snapshot,"cli-recovery").catch(()=>{});
      if (!state.conflict) {
        const response = await fetch("/api/workspace",{method:"PUT",headers:{"Content-Type":"application/json","X-Wenxu-Client":"studio"},body:JSON.stringify({revision:state.revision,data:snapshot})});
        if (response.status === 409) {
          state.conflict = true;
          notify("CLI 已更新草稿。当前编辑已保留，可点击底栏处理。");
          return;
        }
        if (!response.ok) throw Error("CLI 保存失败");
        state.revision = (await response.json()).revision;
      } else return;
    }
    if (revision === state.generation) state.dirty = false;
  } catch {
    status("保存失败");
    return;
  } finally {
    state.writing = false;
    if (revision !== state.generation && state.dirty) setTimeout(save,300);
  }
  status();
}
async function readServer() {
  const response = await fetch("/api/workspace",{cache:"no-store"});
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) throw Error("CLI 服务器未运行");
  const result = await response.json();
  if (!Number.isInteger(result.revision) || !Array.isArray(result.data?.docs)) throw Error("CLI 返回了无效的工作区数据");
  return result;
}
async function boot() {
  try {
    if (["127.0.0.1","localhost","[::1]"].includes(location.hostname)) {
      const result = await readServer();
      state.server = true;
      state.revision = result.revision;
      const recovering = await fromDisk("cli-recovery").catch(()=>null);
      loadData(result.revision === 0 && !result.data.docs.length ? initial() : result.data);
      if (!result.revision) mark();
      if (recovering && !result.data.docs.length && result.revision > 0) notify("可通过导入草稿备份继续编辑。");
    }
  } catch {state.server = false;}
  if (!state.server) {
    const stored = await fromDisk().catch(()=>null);
    try {loadData(stored || initial());} catch {loadData(initial());notify("旧草稿无法打开，已显示示例草稿。");}
    if (!stored) mark();
  }
  setInterval(async()=>{
    if (!state.server || state.dirty || state.writing || state.conflict || document.hidden || dlg.open) return;
    try {
      const remote = await readServer();
      if (state.dirty || state.writing || state.conflict || remote.revision === state.revision) return;
      state.revision = remote.revision;
      const active = state.doc.id;
      const previous = state.doc;
      const newer = remote.data.docs.find(item=>item.id===active);
      const unchanged = newer && JSON.stringify(newer) === JSON.stringify(previous);
      loadData(remote.data,active,unchanged);
      notify("已载入 CLI 中的修改。");
    } catch {}
  },4000);
}
function checkpoint() {
  state.past.push(C.clone(state.doc));
  if (state.past.length > 35) state.past.shift();
  state.future = [];
}
function finishChange() {
  state.doc.updated = Date.now();
  mark();
  renderStatus();
}
function edit(group,apply) {
  if (state.editingKey !== group) checkpoint();
  state.editingKey = group;
  apply();
  finishChange();
}
function mutate(apply,{canvas = true,side = true} = {}) {
  checkpoint();
  state.editingKey = null;
  apply();
  finishChange();
  if (canvas) renderPaper();
  if (side) renderInspector();
}
function undo(redo = false) {
  const from = redo ? state.future : state.past;
  const to = redo ? state.past : state.future;
  if (!from.length) return;
  to.push(C.clone(state.doc));
  const previous = from.pop();
  state.data.docs[state.data.docs.findIndex(x=>x.id===previous.id)] = previous;
  state.doc = previous;
  if (!selected()) state.selected = null;
  state.editingKey = null;
  state.currentEdit = null;
  state.range = null;
  finishChange();
  renderPaper();
  renderInspector();
}
function addProject(doc) {
  state.data.docs.unshift(doc);
  openProject(doc.id);
}
function openProject(id) {
  const doc = state.data.docs.find(x=>x.id===id);
  if (!doc) return;
  state.doc = doc;
  state.data.current = id;
  state.selected = null;
  state.past = [];
  state.future = [];
  state.range = null;
  state.currentEdit = null;
  state.editingKey = null;
  closeDialog();
  mark();
  renderAll();
  scroll.scrollTop = 0;
}
function blockLabel(item) {
  return C.plain(item.label || item.text || (item.type === "html" ? item.source : "") || item.alt || "").replace(/\s+/g," ").slice(0,22) || C.types[item.type];
}
function insert(items, index) {
  const at = index ?? (selected() ? state.doc.blocks.indexOf(selected())+1 : state.doc.blocks.length);
  if (!items.length) return;
  mutate(()=>{
    state.doc.blocks.splice(at,0,...items);
    state.selected = items[0].id;
  });
  if (mobileView.matches) wb.classList.remove("show-library","no-library");
  jump(items[0].id);
}
function selectBlock(id,scrollIntoView = false) {
  if (state.selected !== id) {
    state.selected = id;
    all(".block",paper).forEach(node=>node.classList.toggle("selected",node.dataset.block===id));
    renderInspector();
  }
  if (scrollIntoView) jump(id);
}
function jump(id) {
  q('.block[data-block="'+CSS.escape(id)+'"]',paper)?.scrollIntoView({block:"nearest",behavior:"auto"});
}
function moveBlock(id,direction) {
  const at = state.doc.blocks.findIndex(x=>x.id===id);
  const next = at+direction;
  if (at < 0 || next < 0 || next >= state.doc.blocks.length) return;
  mutate(()=>{
    const [item] = state.doc.blocks.splice(at,1);
    state.doc.blocks.splice(next,0,item);
    state.selected = item.id;
  });
  jump(id);
}

function mini(item) {
  let preview;
  switch (item.mini) {
    case "image": preview = '<img alt="" src="'+L.lake+'" loading="lazy">';break;
    case "title": preview = '<span class="mini-kicker">WENXU</span><span class="mini-title">'+e(C.plain(item.values?.text || item.name))+'</span><i class="mini-rule"></i>';break;
    case "quote": preview = '<span class="mini-quote">“</span><span class="mini-lines"><i></i><i></i></span>';break;
    case "columns": preview = '<span class="mini-cols"><i></i><i></i></span>';break;
    case "rule": preview = '<i class="mini-rule" style="width:65%;height:1px"></i>';break;
    case "dots": preview = '<span>· · ·</span>';break;
    case "fold": preview = '<span class="mini-fold">'+e(item.category === "svg" ? "点击展开　＋" : "查看详情")+'</span>';break;
    case "motion": preview = '<span class="mini-motion"></span>';break;
    case "code": preview = icon("code");break;
    case "card": preview = '<span class="mini-title">'+e(C.plain(item.values?.label || "信息卡片"))+'</span><span class="mini-lines"><i></i><i></i></span>';break;
    default: preview = '<span class="mini-lines"><i></i><i></i><i></i></span>';
  }
  return '<div class="mini" style="--mini:'+item.tone+'">'+preview+'</div>';
}
function tiles(items) {
  return items.map(item=>{
    const favorite = state.data.favorites.includes(item.id);
    return '<div class="tile"><button type="button" class="tile-main" draggable="'+(item.category!=="article")+'" data-template="'+item.id+'" data-action="template" data-value="'+item.id+'">'+mini(item)+'<span class="tile-label">'+e(item.name)+'</span></button>'+button("","favorite",{class:"tile-star"+(favorite?" on":""),icon:"star",title:(favorite?"取消收藏 ":"收藏 ")+item.name,value:item.id})+'</div>';
  }).join("");
}
function libraryResults() {
  if (!state.data) return;
  const query = state.query.trim().toLowerCase();
  let content = "";
  if (state.pane === "assets") {
    const items = [...state.data.assets,...L.builtin].filter(a=>a.name.toLowerCase().includes(query));
    content = '<div class="library-buttons">'+button("上传图片","upload",{class:"button primary small",icon:"upload"})+button("图片链接","asset-url",{class:"button outline small",icon:"link"})+'</div><p class="asset-note">点击素材插入，或拖到文章中。</p>'
      +(items.length ? '<div class="tile-grid">'+items.map(item=>'<div class="tile"><button type="button" class="tile-main" draggable="true" data-asset="'+e(item.id)+'" data-action="asset" data-value="'+e(item.id)+'"><div class="mini"><img src="'+e(item.src)+'" loading="lazy" alt=""></div><span class="tile-label">'+e(item.name)+'</span></button>'+(item.builtin?"":button("","asset-delete",{class:"tile-star asset-remove",icon:"trash",title:"移除素材 "+item.name,value:item.id}))+'</div>').join("")+"</div>" : empty("没有匹配的图片","image"));
  } else {
    const editions = L.editions.filter(i=>!query || (i.name+i.title).toLowerCase().includes(query));
    const templates = L.list.filter(i=>(state.category==="all"||state.category===i.category) && (!query || (i.name+C.types[i.type]+i.category).toLowerCase().includes(query)));
    if (state.pane === "favorites") {
      const items = [...L.list,...L.editions].filter(i=>state.data.favorites.includes(i.id) && (!query || i.name.toLowerCase().includes(query)));
      content = items.length ? '<div class="tile-grid">'+tiles(items)+'</div>' : empty("收藏的模板会出现在这里。","star");
    } else if (state.category === "article") {
      content = '<div class="library-heading">整篇排版</div>'+(editions.length ? '<div class="tile-grid">'+tiles(editions)+'</div>' : empty("没有匹配的模板","grid"));
    } else {
      content = '<div class="library-heading">'+(state.category==="all"?"常用模板":(L.categories.find(i=>i[0]===state.category)?.[1] ?? "")+"模板")+'</div>'
        +(templates.length ? '<div class="tile-grid">'+tiles(templates)+'</div>' : empty("没有匹配的组件","grid"));
      if (query && state.category === "all" && editions.length) content += '<div class="library-heading" style="margin-top:15px">整篇排版</div><div class="tile-grid">'+tiles(editions)+'</div>';
    }
  }
  q(".library-content").innerHTML = content;
}
function renderLibrary() {
  const heading = {templates:["素材与模板","选择组件，开始排版"],assets:["我的图库","管理文章用到的插图"],favorites:["我的收藏","快速取用常用模板"]}[state.pane];
  q("#library").innerHTML = '<div class="library-head"><h2>'+heading[0]+'</h2><p>'+heading[1]+'</p><label class="search-box">'+icon("search")+'<input type="search" id="library-search" aria-label="搜索模板或素材" placeholder="'+(state.pane==="assets"?"搜索素材":"搜索模板、组件")+'" value="'+e(state.query)+'"></label></div>'
    +(state.pane==="templates" ? '<div class="categories" aria-label="模板分类">'+L.categories.map(([key,label])=>'<button data-action="category" data-value="'+key+'" aria-pressed="'+(key===state.category)+'" class="'+(key===state.category?"active":"")+'">'+label+'</button>').join("")+'</div>' : "")+'<div class="library-content"></div>';
  all(".rail-button[data-action=pane]").forEach(node=>{
    node.classList.toggle("active",node.dataset.value===state.pane);
    node.setAttribute("aria-pressed",node.dataset.value===state.pane);
  });
  libraryResults();
}
const numeric = (key,label,value,min,max,step=1) => control(key,label,value,"number",' min="'+min+'" max="'+max+'" step="'+step+'"');
function control(key,label,value,type = "text",extra = "") {
  const input = type === "area" ? '<textarea data-prop="'+key+'" rows="2">'+e(value)+'</textarea>'
    : '<input data-prop="'+key+'" type="'+type+'"'+(type==="checkbox" ? (value?" checked":"") : ' value="'+e(value)+'"')+extra+'>';
  return '<label class="control'+(type==="area"?" stacked":"")+'"><span>'+label+'</span>'+input+'</label>';
}
const choice = (key,label,options,value) => '<label class="control"><span>'+label+'</span><select data-prop="'+key+'">'+options.map(([v,name])=>'<option value="'+e(v)+'"'+(v===value?" selected":"")+'>'+e(name)+'</option>').join("")+'</select></label>';
const group = (name,body,tag="") => '<section class="property-section"><h3 class="property-heading">'+name+(tag ? '<small>'+tag+'</small>' : "")+'</h3>'+body+'</section>';
function renderInspector() {
  if (!state.doc) return;
  const s = state.doc.settings;
  const item = selected();
  for (const button of all(".inspector-tabs [data-action=inspect]")) {
    button.classList.toggle("active",button.dataset.value===state.inspect);
    button.setAttribute("aria-pressed",button.dataset.value===state.inspect);
  }
  if (state.inspect === "outline") {
    const rows = state.doc.blocks.map((block,i)=>'<div class="outline-row'+(block.id===state.selected?" active":"")+'">'+button(e(blockLabel(block)),"select",{class:"",value:block.id,title:C.types[block.type]+ " "+blockLabel(block)})+ib("上移","up","up",block.id,i===0)+ib("下移","down","down",block.id,i===state.doc.blocks.length-1)+'</div>').join("");
    q("#inspector").innerHTML = group("正文结构",rows || empty("还没有正文区块。","layers"))
      +group("插入内容",button("添加正文","paragraph",{class:"button outline small",icon:"plus"})+" "+button("导入","import",{class:"button outline small",icon:"upload"}));
    return;
  }
  let content = "";
  if (item) {
    const st = item.style;
    const bin = [];
    if (item.type === "image") {
      bin.push(control("b.src","图片地址",item.src.startsWith("data:")?"":item.src),control("b.alt","替代文字",item.alt),control("b.url","点击链接",item.url),choice("b.ratio","裁剪比例",[["natural","原比例"],["wide","宽幅"],["square","正方形"]],item.ratio),button("替换图片","replace-asset",{class:"button outline small",icon:"image"}));
    }
    if (item.type === "gallery" || item.type === "swap") {
      bin.push(control("b.images","每行一个图片地址",item.images.filter(url=>!url.startsWith("data:")).join("\n"),"area"),button("追加图片","gallery-upload",{class:"button outline small",icon:"upload"}));
      const count = item.images.filter(Boolean).length;
      if (count) bin.push('<p class="settings-note">已添加 '+count+' 张图'+(count>1?" · "+button("移除末图","gallery-remove",{class:"button subdued small"}):"")+'</p>');
      if (item.type === "gallery") bin.push(choice("b.variant","布局",[["swipe","左右滑动"],["grid","双列"],["stack","纵向排列"]],item.variant));
      else bin.push(control("b.label","互动说明",C.plain(item.label)));
    }
    if (item.type === "fold") bin.push(control("b.open","默认展开",item.open,"checkbox"),'<p class="settings-note">在预览中点击标题查看展开和收起。</p>');
    if (item.type === "motion") bin.push(control("b.text","动画文字",C.plain(item.text)),choice("b.effect","动效",[["wave","波浪"],["pulse","呼吸"],["float","漂浮"],["fade","淡入淡出"],["wipe","描线"]],item.effect),numeric("b.duration","时长（秒）",item.duration,.4,30,.1),choice("b.trigger","触发",[["auto","自动播放"],["click","点击播放"]],item.trigger),control("b.loop","循环播放",item.loop,"checkbox"));
    if (item.type === "imagefx") bin.push(button("编辑图片互动","edit-imagefx",{class:"button outline small",icon:"spark"}),'<p class="settings-note">'+e(C.imageModes[item.variant] ?? "点击切换")+' · '+item.images.filter(Boolean).length+' 张图片</p>');
    if (item.type === "svg" || item.type === "html") bin.push(button("编辑源码","source",{class:"button outline small",icon:"code"}));
    if (item.type === "button") bin.push(control("b.url","跳转地址",item.url));
    if (item.type === "divider") bin.push(choice("b.variant","分隔样式",[["line","细线"],["short","短线"],["dots","圆点"]],item.variant));
    if (item.type === "spacer") bin.push(numeric("s.size","留白高度",st.size ?? 20,8,72));
    if (bin.length) content += group("区块设置",bin.join(""),C.types[item.type]);
    content += group("区块样式",choice("s.align","文本对齐",[["","继承"],["left","左对齐"],["center","居中"],["right","右对齐"],["justify","两端对齐"]],st.align ?? "")
      +control("s.color","文字颜色",st.color ?? s.ink,"color")+control("s.background","区块背景",st.background ?? s.background,"color")
      +(item.type==="spacer"?"":numeric("s.size","字号（px）",st.size ?? s.size,8,72))
      +numeric("s.padding","内边距（px）",st.padding ?? 0,0,64)+numeric("s.gap","下间距（px）",st.gap ?? s.spacing,0,80)
      +numeric("s.radius","圆角（px）",st.radius ?? 0,0,64)
      +'<div class="block-actions">'+ib("上移","up","up",item.id)+ib("下移","down","down",item.id)+ib("复制区块","copy-block","copy",item.id)+ib("删除区块","delete-block","trash",item.id)+button("重置","reset-style",{class:"button subdued small"})+'</div>',C.types[item.type]);
    content += stickerControls(item);
  }
  content += group("文章主题",'<div class="palette">'+L.themes.map(theme=>'<button type="button" class="swatch'+(theme===s.theme?" active":"")+'" data-action="theme" data-value="'+theme+'" style="--swatch:'+theme+'" aria-label="使用主题色 '+theme+'" title="'+theme+'"></button>').join("")+'</div>'
    +control("a.theme","主题配色",s.theme,"color")+control("a.ink","正文颜色",s.ink,"color")+control("a.background","纸张背景",s.background,"color"));
  content += group("基础排版",numeric("a.size","正文字号（px）",s.size,12,36)+numeric("a.leading","行间距",s.leading,1.15,3,.05)+numeric("a.tracking","字间距（px）",s.tracking,0,6,.1)+numeric("a.spacing","区块间距（px）",s.spacing,0,64));
  content += group("文章信息",control("d.kicker","栏目",state.doc.kicker)+control("d.author","作者",state.doc.author)+control("d.summary","分享摘要",state.doc.summary,"area")
    +(state.doc.cover ? '<p class="settings-note">已设置封面</p>' : "")
    +'<div class="block-actions">'+button("更换封面","cover",{class:"button outline small",icon:"image"})+(state.doc.cover?button("移除","remove-cover",{class:"button subdued small"}):"")+'</div>');
  if (item) content += group("区块操作",button("取消选中","unselect",{class:"button subdued small"}));
  q("#inspector").innerHTML = content;
}
function editorField(item,key,markup) {
  const attr = ' contenteditable="true" spellcheck="false" data-field="'+key+'" aria-label="'+e(C.types[item.type])+' '+(key==="caption"?"说明":"内容")+'" data-placeholder="'+(key==="caption"?"添加图片说明（可选）":"输入内容")+'"';
  if (item.type === "list") return markup.replace(/<li\b/g,"<li"+attr);
  let tag = key==="label" || key==="label2" || item.type==="heading" || item.type==="button" ? "span" : "div";
  if (key==="source") tag = "div";
  return '<'+tag+attr+(key==="source"?' class="imported-edit"':"")+'>'+markup+'</'+tag+'>';
}
function renderBlock(item) {
  const selectedClass = item.id === state.selected ? " selected" : "";
  const graphic = markup => ["motion","swap","svg","imagefx"].includes(item.type) ? '<div class="motion-editor'+(item.type==="imagefx"?" fx-canvas":"")+'">'+markup+'</div>' : markup;
  const placeholder = button('<span>'+icon(item.type==="svg"?"code":"image")+(item.type==="svg"?"添加 SVG 源码":"添加图片")+'</span>',item.type==="svg"?"source":item.type==="image"?"replace-asset":"gallery-upload",{class:"block-preview image-placeholder",value:item.id});
  const markup = C.viewBlock(item,state.doc.settings,{inner:true,field:(key,value)=>editorField(item,key,value),graphic,placeholder,prefix:"edit",layer:(layer,index)=>renderStickerLayer(item,layer,index)});
  return '<section class="block'+selectedClass+'" data-block="'+item.id+'" style="'+e(C.styles(C.dimensions(item,state.doc.settings)))+'">'
    +'<button type="button" class="block-grip" draggable="true" data-drag-block="'+item.id+'" aria-label="拖动调整区块顺序" title="拖动调整区块顺序">'+icon("grip")+'</button>'+markup+'</section>';
}
function fitTitle() {
  const title = q("#article-title");
  if (title) {title.style.height="auto";title.style.height=title.scrollHeight+"px";}
}
function applyPaperStyle() {
  const s = state.doc.settings;
  for (const [key,value] of Object.entries({"--paper-theme":s.theme,"--paper-bg":s.background,"--paper-ink":s.ink,"--paper-size":s.size+"px","--paper-leading":s.leading,"--paper-tracking":s.tracking+"px"})) paper.style.setProperty(key,value);
}
function renderPaper() {
  const doc = state.doc;
  applyPaperStyle();
  paper.classList.toggle("mobile",state.canvas==="mobile");
  paper.innerHTML = '<div class="paper-head">'+(doc.kicker?'<div class="paper-kicker">'+e(doc.kicker)+'</div>':"")
    +'<textarea id="article-title" class="paper-title" aria-label="文章标题" placeholder="输入文章标题" maxlength="160" rows="1">'+e(doc.title)+'</textarea>'
    +'<div class="paper-byline"><input id="article-author" class="paper-author" aria-label="文章作者" placeholder="添加作者" maxlength="80" value="'+e(doc.author)+'"><span class="paper-meta-sep" aria-hidden="true"></span><span>'+stamp()+'</span></div></div>'
    +'<div id="article-blocks">'+doc.blocks.map(renderBlock).join("")+'</div>'
    +(doc.blocks.length?"":empty("从左侧插入模板，或直接添加正文。"))
    +'<div class="insert-band">'+button("添加正文","paragraph",{class:"button",icon:"plus"})+'</div>';
  fitTitle();
}
function renderStatus() {
  const name = docTitle(state.doc);
  shell("#header-title",name);
  const chars = state.doc.blocks.reduce((total,item)=>total+Array.from(C.plain([item.text,item.text2,item.label,item.label2,item.caption,item.type==="html"?item.source:""].filter(Boolean).join("")).replace(/\s/g,"")).length,0);
  shell("#counts",chars+" 字 · "+state.doc.blocks.length+" 个区块");
  q('[data-action="undo"]').disabled = !state.past.length;
  q('[data-action="redo"]').disabled = !state.future.length;
  status();
}
function renderAll() {
  renderLibrary();
  renderPaper();
  renderInspector();
  renderStatus();
}
