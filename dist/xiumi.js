(function (global) {
"use strict";
const width=390;
const scale=2;
const pageHeight=1350;

async function embedLayoutImages(root) {
  const sources=new Map();
  const embed=url=>{
    if (/^data:image\//i.test(url)) return url;
    if (!sources.has(url)) sources.set(url,(async()=>{
      const response=await fetch(url,{signal:AbortSignal.timeout(6000)});
      if (!response.ok) throw Error("图片无法读取");
      const blob=await response.blob();
      if (!blob.type.startsWith("image/")) throw Error("图片格式无法识别");
      return new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(blob);
      });
    })());
    return sources.get(url);
  };
  const replacements=[];
  for (const image of root.querySelectorAll("img[src],svg image")) {
    const attr=image.localName==="img"?"src":"href";
    const url=image.getAttribute(attr) ?? image.getAttribute("xlink:href");
    if (!url || url.startsWith("#")) continue;
    replacements.push((async()=>{
      const data=await embed(url);
      image.setAttribute(attr,data);
      image.removeAttributeNS("http://www.w3.org/1999/xlink","href");
    })());
  }
  for (const node of root.querySelectorAll("[style]")) {
    const style=node.getAttribute("style");
    const links=[...style.matchAll(/url\(\s*["']?([^"'()]+)["']?\s*\)/gi)].filter(match=>!match[1].startsWith("#"));
    if (links.length) replacements.push((async()=>{
      let text=style;
      for (const [value,url] of links) text=text.replace(value,'url("'+await embed(url.trim())+'")');
      node.setAttribute("style",text);
    })());
  }
  const results=await Promise.allSettled(replacements);
  if (results.some(result=>result.status==="rejected")) {
    throw Error("有图片无法读取。将缺失图片换成本地上传后，再生成版式图。");
  }
  try {await Promise.all([...root.querySelectorAll("img[src]")].map(image=>image.decode()));}
  catch {throw Error("有图片无法解码。请检查稿件中的图片后重试。");}
}

async function layoutPages(markup) {
  const host=document.createElement("div");
  Object.assign(host.style,{position:"fixed",left:"-12000px",top:"0",width:width+"px",pointerEvents:"none",visibility:"hidden"});
  host.setAttribute("aria-hidden","true");
  const shadow=host.attachShadow({mode:"closed"});
  const surface=document.createElement("div");
  surface.setAttribute("style","display:flow-root;width:"+width+"px;background:#fff;");
  surface.innerHTML=global.Wenxu.sanitizeBrowser(markup);
  shadow.append(surface);
  document.body.append(host);
  try {
    await embedLayoutImages(surface);
    await document.fonts.ready;
    const bounds=surface.getBoundingClientRect();
    const height=Math.max(1,Math.ceil(bounds.height));
    const breaks=Array.from(surface.querySelectorAll("section,p,h1,h2,h3,h4,h5,h6,figure,img,svg,li,table"),node=>
      Math.floor(node.getBoundingClientRect().bottom-bounds.top)).filter(end=>end>0 && end<=height);
    const xml=new XMLSerializer().serializeToString(surface);
    const pages=[];
    for (let top=0;top<height;) {
      const max=Math.min(top+pageHeight,height);
      const min=top+pageHeight*.72;
      const boundary=breaks.reduce((last,end)=>end>=min && end<=max ? Math.max(last,end) : last,0);
      const end=max===height ? height : boundary || max;
      const size=end-top;
      const data='<svg xmlns="http://www.w3.org/2000/svg" width="'+(width*scale)+'" height="'+(size*scale)
        +'" viewBox="0 '+top+' '+width+' '+size+'"><foreignObject x="0" y="0" width="'+width+'" height="'+height+'">'
        +xml+'</foreignObject></svg>';
      const picture=new Image();
      picture.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(data);
      await picture.decode();
      const canvas=document.createElement("canvas");
      canvas.width=width*scale;
      canvas.height=size*scale;
      const ctx=canvas.getContext("2d",{alpha:false});
      ctx.fillStyle="#fff";
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(picture,0,0);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.93));
      if (!blob) throw Error("无法生成版式图。");
      pages.push(blob);
      top=end;
    }
    return pages;
  } finally {
    host.remove();
  }
}

async function layoutZip(pages) {
  // Store the already compressed JPEGs without adding a ZIP dependency.
  const table=Uint32Array.from({length:256},(_,i)=>{
    let value=i;
    for (let bit=0;bit<8;bit++) value=(value>>>1)^((value&1)?0xedb88320:0);
    return value;
  });
  const entries=[],directory=[];
  let offset=0,directorySize=0;
  for (const [i,blob] of pages.entries()) {
    const name=new TextEncoder().encode(String(i+1).padStart(2,"0")+".jpg");
    const bytes=new Uint8Array(await blob.arrayBuffer());
    let crc=0xffffffff;
    for (const byte of bytes) crc=(crc>>>8)^table[(crc^byte)&255];
    crc=(crc^0xffffffff)>>>0;
    const local=new Uint8Array(30+name.length);
    const l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true); l.setUint16(4,20,true);
    l.setUint16(12,33,true); l.setUint32(14,crc,true);
    l.setUint32(18,bytes.length,true); l.setUint32(22,bytes.length,true); l.setUint16(26,name.length,true);
    local.set(name,30);
    const central=new Uint8Array(46+name.length);
    const c=new DataView(central.buffer);
    c.setUint32(0,0x02014b50,true); c.setUint16(4,20,true); c.setUint16(6,20,true);
    c.setUint16(14,33,true); c.setUint32(16,crc,true);
    c.setUint32(20,bytes.length,true); c.setUint32(24,bytes.length,true); c.setUint16(28,name.length,true);
    c.setUint32(42,offset,true);
    central.set(name,46);
    entries.push(local,blob);
    directory.push(central);
    offset+=local.length+bytes.length;
    directorySize+=central.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,pages.length,true); end.setUint16(10,pages.length,true);
  end.setUint32(12,directorySize,true); end.setUint32(16,offset,true);
  return new Blob([...entries,...directory,end.buffer],{type:"application/zip"});
}
global.WenxuXiumi={layoutPages,layoutZip,embedLayoutImages};
})(globalThis);
