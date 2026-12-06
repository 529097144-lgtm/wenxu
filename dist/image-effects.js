
const fx = {id:null,mode:"switch",ratio:"wide",trigger:"full",duration:.48,label:"",images:[],staged:[]};
const fxSelect = (id,label,current,choices) => '<label class="dialog-field" for="'+id+'">'+label+'<select id="'+id+'">'+choices.map(([key,name])=>'<option value="'+key+'"'+(current===key?" selected":"")+'>'+name+'</option>').join("")+'</select></label>';
const fxItem = () => C.block("imagefx",{id:fx.id ?? "draft-image-fx",label:e(fx.label),images:fx.images.map(item=>item.src),variant:fx.mode,ratio:fx.ratio,trigger:fx.trigger,duration:fx.duration});
function openImageFX(item,value) {
  const group = [...state.data.assets,...L.builtin];
  fx.id = item?.id ?? null;
  const mode=item?.variant ?? value;
  fx.mode = Object.hasOwn(C.imageModes,mode) ? mode : "switch";
  fx.ratio = item?.ratio ?? "wide";
  fx.trigger = item?.trigger ?? "full";
  fx.duration = item?.duration ?? .48;
  fx.label = C.plain(item?.label);
  fx.images = (item?.images ?? []).filter(Boolean).map((src,i)=>group.find(asset=>asset.src===src) ?? {name:"图片 "+(i+1),src});
  fx.staged = [];
  displayFX();
}
function displayFX() {
  const assets = [...state.data.assets,...L.builtin];
  const swipe=fx.mode==="swipe";
  const fades=fx.mode==="transform" || fx.mode==="switch";
  const choices = '<option value="">从图库选一张</option>'+assets.map(a=>'<option value="'+e(a.id)+'">'+e(a.name)+'</option>').join("");
  const body = '<div class="fx-layout"><div class="fx-controls">'
    +'<div class="library-heading">选择互动方式</div>'+segment("fx-mode",Object.entries(C.imageModes),fx.mode)
    +'<p class="fx-description">'+({transform:"用两张图片对比。点击淡入，反复点击可来回切换。",expand:"第 1 张是封面。点击后展开下方图片，再点封面收起。",switch:"点击按顺序淡入下一张，末张再点回到首张，可继续循环。",swipe:"向左滑看下一张，向右滑回上一张。电脑上可拖动图片、使用触控板或方向键。"})[fx.mode]+'</p>'
    +'<div id="fx-pictures"></div><div class="import-file-row fx-buttons">'+button("上传图片","fx-upload",{class:"button outline small",icon:"upload"})+'<select aria-label="从图库选一张" id="fx-library">'+choices+'</select></div>'
    +'<div class="import-file-row fx-url"><input type="url" id="fx-url" aria-label="图片网址" placeholder="https://…">'+button("添加网址","fx-url",{class:"button outline small"})+'</div>'
    +'<div class="fx-parameters">'+fxSelect("fx-ratio","图片比例",fx.ratio,[["wide","横向 16:9"],["square","正方形 1:1"],["portrait","竖向 5:6"]])
    +(swipe?"":fxSelect("fx-trigger","点击区域",fx.trigger,[["full","整张图片"],["bottom","底部区域"]]))+'</div>'
    +field("fx-label","提示文字（可留空）",fx.label,"text",'maxlength="24" placeholder="'+e(C.imageModes[fx.mode])+'"')
    +(fades ? field("fx-duration","过渡时长（秒）",fx.duration,"number",'min="0.4" max="3" step="0.1"') : "")
    +'</div><div class="fx-result"><div class="library-heading">互动预览</div><div id="fx-stage" class="fx-stage"></div><p class="settings-note">导出公众号正文时，在「导出设置」中选择「SVG 互动」保留滑动和点击。选择静态时会依次显示图片。</p></div></div>';
  docDialog("imagefx","SVG 图片互动",body,button(swipe?"复制滑动 HTML":"复制 SVG 源码","fx-copy",{disabled:true,icon:"code"})+dismiss()+confirmButton(fx.id?"保存互动":"插入文章","fx-commit",{disabled:true,icon:"check"}),true);
  renderFX();
}
function renderFX() {
  const pics = q("#fx-pictures");
  if (!pics) return;
  const max = fx.mode==="transform"?2:8;
  pics.innerHTML = '<p class="settings-note">已选 '+fx.images.length+' 张 · 需要 '+(max===2?"恰好 2 张":"2 至 8 张")+'</p>'
    +'<div class="fx-rows">'+fx.images.map((item,i)=>'<div class="fx-row"><img src="'+e(item.src)+'" alt=""><span>'+e(item.name)+'</span>'
      +ib("上移图片","fx-up","up",i,i===0)+ib("下移图片","fx-down","down",i,i===fx.images.length-1)+ib("移除图片","fx-remove","trash",i)+'</div>').join("")+'</div>';
  const ready = fx.images.length>=2 && fx.images.length<=max;
  q('[data-action="fx-copy"]',dlg).disabled = !ready;
  q('[data-action="fx-commit"]',dlg).disabled = !ready;
  q("#fx-stage").innerHTML = ready
    ? C.imageEffectSVG(fxItem(),state.doc.settings.theme,"wx-imagefx-preview")
    : empty(fx.images.length>max?"点击转换只使用两张图，请移除多余图片。":"添加至少两张图片后，可在这里测试。","image");
}
function appendFX(items,staged=false) {
  const max = fx.mode==="transform"?2:8;
  const added = items.slice(0,Math.max(0,max-fx.images.length));
  fx.images.push(...added);
  if (staged) fx.staged.push(...added);
  if (added.length < items.length) notify("当前互动最多可用 "+max+" 张图。");
  renderFX();
}
function patchFX(input) {
  if (input.id==="fx-ratio") fx.ratio=input.value;
  else if (input.id==="fx-trigger") fx.trigger=input.value;
  else if (input.id==="fx-label") fx.label=input.value;
  else if (input.id==="fx-duration") fx.duration=C.number(input.value,.4,3,.4);
  else if (input.id==="fx-library" && input.value) {
    const asset=assetByID(input.value);
    if (asset) appendFX([asset]);
    input.value="";
    return;
  } else return;
  renderFX();
}
async function uploadFX(files) {
  const assets = [];
  const max = fx.mode==="transform"?2:8;
  for (const file of files.slice(0,Math.max(0,max-fx.images.length))) {
    if (file.size>10*1024*1024) {notify(file.name+" 超过 10 MB。");continue;}
    try {assets.push({id:C.uid(),name:file.name,src:await fileData(file)});} catch(error){notify(error.message);}
  }
  if (!assets.length && fx.images.length>=max) notify("当前互动最多可用 "+max+" 张图。");
  appendFX(assets,true);
}
async function imageFXAction(action,value) {
  const position = Number(value);
  if (action==="fx-mode") {fx.mode=value;displayFX();return;}
  if (action==="fx-upload") {q("#fx-file").click();return;}
  if (action==="fx-url") {
    const input=q("#fx-url");
    const url=C.safeURL(input.value,{image:true});
    if (!/^https?:\/\//i.test(url)) {notify("请输入完整的 HTTP(S) 图片网址。");return;}
    appendFX([{id:C.uid(),name:"网络图片 "+(fx.images.length+1),src:url}],true);
    input.value="";
    return;
  }
  if (action==="fx-remove") {fx.images.splice(position,1);renderFX();return;}
  if (action==="fx-up" || action==="fx-down") {
    const next=position+(action==="fx-up"?-1:1);
    if (position<0||next<0||position>=fx.images.length||next>=fx.images.length) return;
    const [item]=fx.images.splice(position,1);
    fx.images.splice(next,0,item);
    renderFX();
    return;
  }
  const projectItem=fxItem();
  if (projectItem.images.length<2 || (fx.mode==="transform" && projectItem.images.length!==2)) return;
  if (action==="fx-copy") {
    const svg=C.imageEffectSVG(projectItem,state.doc.settings.theme,"wxfx-"+C.uid());
    if (await copy(null,svg)) notify(fx.mode==="swipe"?"已复制包含 SVG 的滑动 HTML。":"已复制 SVG 源码。");
    return;
  }
  if (action==="fx-commit") {
    const added=fx.staged.filter(asset=>fx.images.includes(asset));
    for (const asset of added) if (!state.data.assets.some(x=>x.src===asset.src)) state.data.assets.unshift(asset);
    closeDialog();
    const current=state.doc.blocks.find(item=>item.id===fx.id);
    if (current) mutate(()=>{Object.assign(current,projectItem,{style:current.style});});
    else insert([{...projectItem,id:C.uid()}]);
    if (fx.id) notify("已更新 SVG 图片互动。");
    else notify("已插入 SVG 图片互动。");
  }
}
