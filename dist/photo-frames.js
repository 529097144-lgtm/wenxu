const photoCropDefaults = {cropX:50,cropY:50,cropZoom:100};
function putPhoto(item,src,alt) {
  if (item.frame && item.src!==src) Object.assign(item,photoCropDefaults);
  item.src=src;
  item.alt ||= alt;
}
function renderPhotoFrame(item,markup) {
  return '<div class="photo-frame-edit" data-photo-frame="'+item.id+'" style="width:'+item.frameWidth+'%">'+markup
    +["nw","ne","sw","se"].map(corner=>'<span class="photo-frame-resize '+corner+'" aria-hidden="true" title="拖动缩放边框。按住 Ctrl 缩放框内照片"></span>').join("")+'</div>';
}
function dropPhotoTarget(event) {
  const frame=event.target.closest("[data-photo-frame]");
  return frame && event.dataTransfer.types.includes("Files") ? frame : null;
}
async function fillPhotoFrame(id,asset,file) {
  const doc=state.doc;
  const item=doc.blocks.find(block=>block.id===id);
  if (!item?.frame) return;
  if (!asset && file) {
    if (file.size>10*1024*1024) throw Error("照片须小于 10 MB。");
    const src=await fileData(file);
    if (state.doc!==doc || !doc.blocks.includes(item)) return;
    asset={id:C.uid(),name:file.name,src};
    state.data.assets.unshift(asset);
  }
  if (!asset) return;
  mutate(()=>{
    putPhoto(item,asset.src,asset.name);
    state.selected=id;
    stickerPicker.selected=null;
  });
  renderLibrary();
  notify("照片已填入边框。");
}

let photoGesture;
paper.addEventListener("pointerdown",event=>{
  const frame=event.target.closest("[data-photo-frame]");
  const handle=event.target.closest(".photo-frame-resize");
  const viewport=event.target.closest(".photo-frame-opening");
  const crop=event.ctrlKey || event.metaKey;
  if (!frame || (!handle && !(crop && viewport)) || event.button!==0 || !event.isPrimary || photoGesture) return;
  const item=state.doc.blocks.find(block=>block.id===frame.dataset.photoFrame);
  const photo=q("img",frame);
  if (!item || (crop && !photo?.naturalWidth)) return;
  const windowBox=q(".photo-frame-opening",frame).getBoundingClientRect();
  const mode=crop?(handle?"zoom":"pan"):"resize";
  event.preventDefault();
  selectBlock(item.id);
  frame.closest(".block").focus({preventScroll:true});
  frame.setPointerCapture(event.pointerId);
  photoGesture={frame,photo,item,windowBox,mode,corner:handle && resizeCorner(handle,frame),
    pointer:event.pointerId,startX:event.clientX,startY:event.clientY,next:null};
});
paper.addEventListener("pointermove",event=>{
  const gesture=photoGesture;
  if (!gesture || gesture.pointer!==event.pointerId) return;
  const {item,frame,photo,mode,windowBox,corner}=gesture;
  const dx=event.clientX-gesture.startX;
  const dy=event.clientY-gesture.startY;
  if (!gesture.next && Math.hypot(dx,dy)<3) return;
  const rounded=(value,min,max)=>Math.round(C.number(value,min,max,min)*10)/10;
  if (mode==="resize") {
    gesture.next={frameWidth:rounded(item.frameWidth*cornerScale(corner,dx,dy),15,100)};
    frame.style.width=gesture.next.frameWidth+"%";
  } else if (mode==="zoom") {
    gesture.next={cropZoom:rounded(item.cropZoom*cornerScale(corner,dx,dy),100,400)};
  } else {
    const zoom=Math.max(115,item.cropZoom);
    const fitted=Math.max(windowBox.width/photo.naturalWidth,windowBox.height/photo.naturalHeight)*zoom/100;
    const travelX=Math.max(1,photo.naturalWidth*fitted-windowBox.width);
    const travelY=Math.max(1,photo.naturalHeight*fitted-windowBox.height);
    gesture.next={cropZoom:zoom,cropX:rounded(item.cropX-dx/travelX*100,0,100),cropY:rounded(item.cropY-dy/travelY*100,0,100)};
  }
  if (photo && mode!=="resize") {
    for (const [key,value] of Object.entries(C.photoPose({...item,...gesture.next}))) photo.style.setProperty(key,value);
  }
});
function endPhotoGesture(event) {
  const gesture=photoGesture;
  if (!gesture || gesture.pointer!==event.pointerId) return;
  photoGesture=null;
  const {item,frame,photo,next}=gesture;
  if (event.type==="pointerup" && next && state.doc.blocks.includes(item) && Object.keys(next).some(key=>next[key]!==item[key])) {
    mutate(()=>Object.assign(item,next));
    q(".block.selected",paper)?.focus({preventScroll:true});
    return;
  }
  frame.style.width=item.frameWidth+"%";
  if (photo) for (const [key,value] of Object.entries(C.photoPose(item))) photo.style.setProperty(key,value);
}
paper.addEventListener("pointerup",endPhotoGesture);
paper.addEventListener("pointercancel",endPhotoGesture);
paper.addEventListener("lostpointercapture",endPhotoGesture);
function photoCropModifier(event) {
  paper.classList.toggle("crop-modifier",event.ctrlKey || event.metaKey);
}
document.addEventListener("keydown",photoCropModifier);
document.addEventListener("keyup",photoCropModifier);
window.addEventListener("blur",()=>paper.classList.remove("crop-modifier"));

function shouldBakeFrame(item) {
  return item.type==="image" && item.frame && item.src && !/^data:image\/(?:gif|svg\+xml)|\.(?:gif|svg)(?:[?#]|$)/i.test(item.src);
}
async function prepareFramedPhotos(project,mode) {
  if (mode==="web" || !project.blocks.some(shouldBakeFrame)) return project;
  const ready=C.clone(project);
  await Promise.all(ready.blocks.filter(shouldBakeFrame).map(async item=>{
    try {
      const img=await loadStickerImage(item.src);
      const width=Math.min(1000,img.naturalWidth);
      const height=Math.max(1,Math.round(width/(C.photoRatios[item.ratio] ?? C.photoRatios.classic)));
      const scale=Math.max(width/img.naturalWidth,height/img.naturalHeight)*item.cropZoom/100;
      const w=img.naturalWidth*scale;
      const h=img.naturalHeight*scale;
      const canvas=document.createElement("canvas");
      canvas.width=width;
      canvas.height=height;
      canvas.getContext("2d").drawImage(img,(width-w)*item.cropX/100,(height-h)*item.cropY/100,w,h);
      Object.assign(item,photoCropDefaults,{src:canvas.toDataURL("image/png")});
    } catch {
      // Preserve the original picture and its inline crop when the source cannot be drawn.
    }
  }));
  return ready;
}
