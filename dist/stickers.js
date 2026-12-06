
const stickerSvg = (shape,background="none") => "data:image/svg+xml;base64,"+btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 100"><rect width="120" height="100" rx="12" fill="'+background+'"/>'+shape+"</svg>");
const stickerShapes = [
  ["leaf","枝叶",'<path d="M18 84C47 33 58 62 101 22" fill="none" stroke="#335844" stroke-width="4" stroke-linecap="round"/><path d="M54 55C32 56 26 39 28 26c23-1 34 10 31 25m15-13c-3-19 11-31 30-30 0 15-11 29-29 31M41 67C35 47 16 45 9 48c2 17 13 23 30 22" fill="#73967a"/><path d="M64 49c16 15 29 11 39-1-15-9-27-6-39 1Z" fill="#a9b88e"/>'],
  ["tape","纸胶带",'<path d="M15 29 106 22l-2 8 7 7-6 7 5 9-3 8-91 10 3-8-7-8 4-10-7-7Z" fill="#e6ca95" opacity=".88"/><path d="m24 34 72-6m-70 35 71-7" stroke="#b08559" opacity=".45" stroke-dasharray="3 3" stroke-width="1.5"/>'],
  ["shine","小星光",'<path d="M48 7c0 25-10 34-35 36 25 2 35 13 35 36 1-23 13-34 35-36-22-2-34-11-35-36Z" fill="#ddaa54"/><path d="M89 47c0 15-5 20-20 21 15 1 20 7 20 21 1-14 7-20 21-21-14-1-20-6-21-21Z" fill="#b77a48"/><circle cx="102" cy="23" r="5" fill="#ddaa54"/>'],
  ["dots","手绘圆点",'<path d="M31 34c10-6 17 5 13 14-5 8-15 7-20-1-3-5 2-10 7-13Z" fill="#819981"/><path d="M74 18c7-5 15 0 16 8 0 8-8 12-13 10-7-2-10-12-3-18Z" fill="#a8b693"/><path d="M81 59c9-7 19 2 17 11-2 8-12 12-20 6-5-4-4-11 3-17Z" fill="#5e7e68"/>'],
  ["flower","小花",'<path d="M60 49c-25-32-44-8-20 6-30 11-14 36 13 15 1 30 28 30 24-3 30 12 39-10 8-18 24-21 2-38-16-14-4-31-29-22-26 0Z" fill="#dda89b"/><circle cx="62" cy="54" r="12" fill="#b6775e"/>'],
  ["pin","手绘图钉",'<path d="M59 15c-18 0-31 13-31 30 0 21 31 46 31 46s31-25 31-46c0-17-13-30-31-30Z" fill="#b96e56"/><circle cx="59" cy="44" r="12" fill="#f5dbc8"/>'],
  ["underline","手绘划线",'<path d="M11 58C35 45 88 43 109 52M25 65c24-7 48-10 79-7" fill="none" stroke="#ba7953" stroke-linecap="round" stroke-width="6" opacity=".85"/>'],
  ["mark","圆章",'<circle cx="60" cy="50" r="34" fill="#e4ebda" stroke="#668975" stroke-width="2.5"/><circle cx="60" cy="50" r="28" fill="none" stroke="#668975" stroke-dasharray="2 3"/><path d="m35 64 16-27 12 17 8-10 15 20Z" fill="none" stroke="#668975" stroke-width="3" stroke-linejoin="round"/><circle cx="70" cy="32" r="5" fill="#c49e5f"/>']
].map(([id,name,shape])=>({id:"sticker-"+id,name,src:stickerSvg(shape),builtin:true}));
const stickerPicker = {target:"new",drag:null,selected:null};
const layerFor = () => selected()?.layers?.find(layer=>layer.id===stickerPicker.selected);
function pickers() {
  return [...stickerShapes,...state.data.assets];
}
function stickerDialog(target) {
  stickerPicker.target=target ?? selected()?.id ?? "new";
  const ids=state.doc.blocks.map(item=>[item.id,C.types[item.type]+" · "+blockLabel(item)]);
  const choices=[["new","新建独立贴纸区"],...ids];
  docDialog("stickers","添加贴纸",'<label class="dialog-field">放在<select id="sticker-target" aria-label="贴纸放置区块">'+choices.map(([id,name])=>'<option value="'+id+'"'+(id===stickerPicker.target?" selected":"")+'>'+e(name)+'</option>').join("")+'</select></label>'
    +'<div class="import-file-row">'+button("上传自定义贴纸","sticker-upload",{icon:"upload"})+'</div>'
    +'<div class="tile-grid sticker-palette">'+pickers().map(item=>'<div class="tile"><button type="button" class="tile-main" data-action="sticker-add" data-value="'+e(item.id)+'"><div class="mini"><img src="'+e(item.src)+'" alt="" loading="lazy"></div><span class="tile-label">'+e(item.name)+'</span></button></div>').join("")+'</div>',dismiss());
}
function addSticker(asset) {
  const item=state.doc.blocks.find(x=>x.id===stickerPicker.target);
  if (item?.layers?.length>=24) {notify("每个区块最多可添加 24 层贴纸。");return;}
  const position = item?.layers?.length ? 43+((item.layers.length*11)%30) : 62;
  const layer=C.sticker({name:asset.name,src:asset.src,x:position,y:item?.type==="image"?32:50});
  if (!layer) {notify("贴纸图片地址无效。");return;}
  closeDialog();
  if (item) {
    mutate(()=>{
      state.selected=item.id;
      stickerPicker.selected=layer.id;
      item.layers=[...(item.layers ?? []),layer];
    });
    jump(item.id);
  } else {
    stickerPicker.selected=layer.id;
    insert([C.block("stickers",{layers:[layer]})]);
  }
  state.inspect="style";
  renderInspector();
  notify("拖动贴纸可移动，拖动角点可缩放。");
}
async function customSticker(file) {
  if (!file) return;
  if (file.size>10*1024*1024) {notify("贴纸文件须小于 10 MB。");return;}
  const src=await fileData(file);
  const asset={id:C.uid(),name:file.name,src};
  state.data.assets.unshift(asset);
  addSticker(asset);
  renderLibrary();
}
function renderStickerLayer(item, layer,index) {
  const focus=item.id===state.selected && layer.id===stickerPicker.selected;
  const css=C.layerCSS(layer,index);
  const depth=css["z-index"];
  const image='<img src="'+e(layer.src)+'" alt="" draggable="false">';
  const art='<span class="sticker-art" aria-hidden="true" data-sticker-art="'+layer.id+'" style="'+e(C.styles(css))+'">'+image+'</span>';
  if (focus) css["z-index"]=65;
  css.opacity=1;
  return art+'<button type="button" class="sticker-node'+(focus?" active":"")+'" aria-pressed="'+focus+'" aria-label="'+e(layer.name)+' 贴纸" data-layer="'+layer.id+'" data-layer-z="'+depth+'" style="'+e(C.styles(css))+'">'+image
    +["nw","ne","sw","se"].map(corner=>'<span class="sticker-resize '+corner+'" aria-hidden="true" title="拖动缩放"></span>').join("")+'</button>';
}
function syncStickerSelection() {
  all(".sticker-node",paper).forEach(node=>{
    const active=node.closest(".block").dataset.block===state.selected && node.dataset.layer===stickerPicker.selected;
    node.classList.toggle("active",active);
    node.setAttribute("aria-pressed",active);
    node.style.zIndex=active?65:node.dataset.layerZ;
  });
}
function stickerControls(item) {
  const layers = item.layers ?? [];
  const current = layers.find(layer=>layer.id===stickerPicker.selected);
  const reorder = layers.map((layer,i)=>'<div class="outline-row'+(layer.id===current?.id?" active":"")+'">'
    +button(e(layer.name),"sticker-select",{class:"",title:"选择贴纸 "+layer.name,value:layer.id})
    +ib("上移贴纸图层","sticker-up","up",layer.id,i===layers.length-1)
    +ib("下移贴纸图层","sticker-down","down",layer.id,i===0)+'</div>').reverse().join("");
  return group("贴纸图层",reorder
    +(current ? choice("l.depth","与正文关系",[["front","盖在文字和图片上方"],["back","放在文字和图片下方"]],current.depth)
      +numeric("l.x","横向位置（%）",current.x,0,100,.1)+numeric("l.y","纵向位置（%）",current.y,0,100,.1)
      +numeric("l.width","宽度（%）",current.width,4,100,.1)+numeric("l.rotate","旋转（度）",current.rotate,-180,180)
      +numeric("l.opacity","透明度（%）",current.opacity,0,100)+button("删除贴纸","sticker-delete",{class:"button outline small danger",icon:"trash",value:current.id})
      +'<p class="settings-note">拖动贴纸角点缩放，按 Delete 删除选中的贴纸。</p>' : "")
    +'<div class="block-actions">'+button("添加贴纸","stickers",{class:"button outline small",icon:"star",value:item.id})+'</div>'
    +(item.type==="stickers"?numeric("b.stageHeight","贴纸区高度",item.stageHeight,45,750):""));
}
function stickerAction(action,value) {
  const item=selected();
  if (action==="stickers") {stickerDialog(value);return;}
  if (action==="sticker-upload") {q("#sticker-file").click();return;}
  if (action==="sticker-add") {
    const asset=pickers().find(a=>a.id===value);
    if (asset) addSticker(asset);
    return;
  }
  if (!item?.layers?.length) return;
  const index=item.layers.findIndex(layer=>layer.id===value);
  if (index<0) return;
  if (action==="sticker-select") {
    selectBlock(item.id,true,value);
  } else if (action==="sticker-delete") mutate(()=>{
    item.layers.splice(index,1);
    stickerPicker.selected=item.layers.at(-1)?.id ?? null;
  });
  else if (action==="sticker-up" || action==="sticker-down") {
    const next=index+(action==="sticker-up"?1:-1);
    if (next<0 || next>=item.layers.length) return;
    mutate(()=>{
      const [layer]=item.layers.splice(index,1);
      item.layers.splice(next,0,layer);
      stickerPicker.selected=layer.id;
    });
  }
}
function stickerDrag(event) {
  const node=event.target.closest(".sticker-node");
  const frame=node?.closest(".sticker-frame");
  const blockNode=node?.closest(".block");
  if (!frame || !blockNode || event.button!==0 || !event.isPrimary || stickerPicker.drag) return;
  const item=state.doc.blocks.find(x=>x.id===blockNode.dataset.block);
  const layer=item?.layers?.find(x=>x.id===node.dataset.layer);
  if (!layer) return;
  const handle=event.target.closest(".sticker-resize");
  const corner=handle && resizeCorner(handle,node);
  event.preventDefault();
  selectBlock(item.id,false,layer.id);
  node.focus({preventScroll:true});
  node.setPointerCapture(event.pointerId);
  stickerPicker.drag={node,art:q('[data-sticker-art="'+layer.id+'"]',frame),frame,layer,corner,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,next:null};
}
function moveSticker(event) {
  const drag=stickerPicker.drag;
  if (!drag || drag.pointer!==event.pointerId) return;
  const rect=drag.frame.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dx=event.clientX-drag.startX;
  const dy=event.clientY-drag.startY;
  if (!drag.next && Math.hypot(dx,dy)<3) return;
  const rounded = (value,min,max) => Math.round(C.number(value,min,max,min)*10)/10;
  if (drag.corner) {
    drag.next={width:rounded(drag.layer.width*cornerScale(drag.corner,dx,dy),4,100)};
  } else {
    drag.next={x:rounded(drag.layer.x+100*dx/rect.width,0,100),y:rounded(drag.layer.y+100*dy/rect.height,0,100)};
  }
  for (const [key,css] of [["width","width"],["x","left"],["y","top"]]) {
    if (key in drag.next) {
      drag.node.style[css]=drag.next[key]+"%";
      drag.art.style[css]=drag.next[key]+"%";
    }
  }
}
function stopSticker(event) {
  const active=stickerPicker.drag;
  if (!active || active.pointer!==event.pointerId) return;
  stickerPicker.drag=null;
  if (event.type==="pointerup" && active.next && selected()?.layers?.includes(active.layer) && Object.keys(active.next).some(key=>active.next[key]!==active.layer[key])) {
    mutate(()=>Object.assign(active.layer,active.next));
    q('.block.selected .sticker-node.active',paper)?.focus({preventScroll:true});
    return;
  }
  for (const element of [active.node,active.art]) {
    element.style.width=active.layer.width+"%";
    element.style.left=active.layer.x+"%";
    element.style.top=active.layer.y+"%";
  }
}
paper.addEventListener("pointerdown",stickerDrag);
paper.addEventListener("pointermove",moveSticker);
paper.addEventListener("pointerup",stopSticker);
paper.addEventListener("pointercancel",stopSticker);
paper.addEventListener("lostpointercapture",stopSticker);

function loadStickerImage(source) {
  return new Promise((resolve,reject)=>{
    const img=new Image();
    const timer=setTimeout(()=>reject(Error("图片加载超时")),1800);
    img.onload=()=>{clearTimeout(timer);resolve(img);};
    img.onerror=()=>{clearTimeout(timer);reject(Error("图片无法读取"));};
    if (/^(https?:)?\/\//i.test(source)) img.crossOrigin="anonymous";
    img.src=globalThis.WENXU_BUILTIN_IMAGES?.[source] ?? source;
  });
}
function traceStickerPixels({data,width,height}) {
  const colors=new Map();
  const colorAt=index=>{
    const offset=index*4;
    const alpha=Math.round(data[offset+3]*8/255);
    if (!alpha) return "";
    return [data[offset],data[offset+1],data[offset+2]]
      .map(channel=>Math.round(channel/17).toString(16)).join("")+alpha;
  };
  for (let y=0;y<height;y++) {
    for (let x=0;x<width;) {
      const color=colorAt(y*width+x);
      let end=x+1;
      while (end<width && colorAt(y*width+end)===color) end++;
      if (color) {
        const path=colors.get(color) ?? [];
        path.push("M"+x+" "+y+"H"+end+"v1H"+x+"Z");
        colors.set(color,path);
      }
      x=end;
    }
  }
  return Array.from(colors,([color,path])=>{
    const opacity=Number(color[3])/8;
    return '<path fill="#'+color.slice(0,3)+'"'+(opacity===1?"":' fill-opacity="'+opacity+'"')+' d="'+path.join("")+'"></path>';
  }).join("");
}
async function traceSticker(source) {
  const image=await loadStickerImage(source);
  if (!image.naturalWidth || !image.naturalHeight) throw Error("贴纸图片尺寸不可用");
  const canvas=document.createElement("canvas");
  const paint=canvas.getContext("2d",{willReadFrequently:true});
  const longest=Math.max(image.naturalWidth,image.naturalHeight);
  // Keep big photos from generating a huge path for every colored pixel.
  for (const resolution of [96,72,54,40,28]) {
    const scale=Math.min(1,resolution/longest);
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    paint.imageSmoothingQuality="high";
    paint.drawImage(image,0,0,canvas.width,canvas.height);
    const source=traceStickerPixels(paint.getImageData(0,0,canvas.width,canvas.height));
    if (source.length<24000 || resolution===28) return {viewBox:"0 0 "+canvas.width+" "+canvas.height,source};
  }
}
async function prepareStickerArt(project) {
  const art=new Map();
  const unavailable=[];
  const sources=new Map();
  for (const item of project.blocks) {
    for (const layer of item.layers ?? []) {
      if (layer.src.startsWith("//")) layer.src="https:"+layer.src;
      sources.set(layer.src,layer.name);
    }
  }
  let rasterized=0;
  let stillImages=0;
  await Promise.all(Array.from(sources,async ([source,name])=>{
    if (/^https:\/\/mmbiz\.(?:qpic|qlogo)\.cn\//i.test(source)) return;
    const svg=C.stickerSvgSource(source);
    if (svg) {
      const vector=C.stickerVector(C.parseBrowser(svg));
      if (vector) {art.set(source,vector);return;}
    }
    try {
      art.set(source,await traceSticker(source));
      rasterized++;
      if (/^data:image\/gif;|\.gif(?:[?#]|$)/i.test(source)) stillImages++;
    } catch {
      unavailable.push(name);
    }
  }));
  return {art,unavailable,rasterized,stillImages};
}

function findStickerSvgAnchors(project, root) {
  const anchors=new Map();
  for (const item of project.blocks) {
    if (!item.layers?.length || !["html","svg","swap","imagefx","motion"].includes(item.type)) continue;
    const frame=root.querySelector('[data-block="'+CSS.escape(item.id)+'"] > .sticker-frame');
    if (!frame?.firstElementChild) continue;
    const surface=frame.getBoundingClientRect();
    if (!surface.width || !surface.height) continue;
    const graphics=Array.from(frame.firstElementChild.querySelectorAll("svg")).filter(svg=>!svg.ownerSVGElement).map((svg,index)=>{
      if (svg.querySelector('animate[attributeName="height"],set[attributeName="height"]')) return null;
      const bounds=svg.getBoundingClientRect();
      const box=svg.viewBox.baseVal;
      const matrix=svg.getScreenCTM();
      if (!matrix || !bounds.width || !bounds.height || !box.width || !box.height) return null;
      return {index,bounds,matrix};
    }).filter(Boolean);
    const placements=new Map();
    for (const layer of item.layers) {
      const x=surface.left+surface.width*layer.x/100;
      const y=surface.top+surface.height*layer.y/100;
      const width=surface.width*layer.width/100;
      const target=graphics.find(({bounds})=>x>=bounds.left && x<=bounds.right && y>=bounds.top && y<=bounds.bottom);
      if (!target) continue;
      const local=new DOMPoint(x,y).matrixTransform(target.matrix.inverse());
      const scale=Math.hypot(target.matrix.a,target.matrix.b);
      placements.set(layer.id,{index:target.index,x:local.x,y:local.y,width:width/scale});
    }
    if (placements.size) anchors.set(item.id,placements);
  }
  return anchors;
}
