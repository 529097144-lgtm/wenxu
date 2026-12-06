(function (global) {
"use strict";
const pageWidth=625;
const wordType="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const flowTags=new Set("article aside blockquote details div figcaption figure footer h1 h2 h3 h4 h5 h6 header main p pre section summary".split(" "));
const wordFont={ascii:"Microsoft YaHei",hAnsi:"Microsoft YaHei",eastAsia:"Microsoft YaHei",cs:"Microsoft YaHei"};

function fit(width,height,maxWidth,maxHeight) {
  const scale=Math.min(1,maxWidth/width,maxHeight/height);
  return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}

async function raster(url,width,jpeg=false) {
  const image=new Image();
  image.src=url;
  await image.decode();
  const displayWidth=width ?? image.naturalWidth;
  const size=fit(displayWidth,displayWidth*image.naturalHeight/image.naturalWidth,pageWidth,710);
  const pixels=fit(image.naturalWidth,image.naturalHeight,size.width*2,size.height*2);
  const canvas=document.createElement("canvas");
  canvas.width=pixels.width;
  canvas.height=pixels.height;
  canvas.getContext("2d").drawImage(image,0,0,pixels.width,pixels.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,jpeg?"image/jpeg":"image/png",.91));
  if (!blob) throw Error("无法制作 Word 图片。");
  return {data:new Uint8Array(await blob.arrayBuffer()),type:jpeg?"jpg":"png",...size};
}

async function photo(image) {
  const width=Math.min(pageWidth,Math.max(1,image.getBoundingClientRect().width || pageWidth));
  const response=await fetch(image.getAttribute("src"),{signal:AbortSignal.timeout(6000)});
  if (!response.ok) throw Error("无法读取图片。");
  const blob=await response.blob();
  if (!blob.type.startsWith("image/")) throw Error("图片文件格式无法识别。");
  const url=URL.createObjectURL(blob);
  try {return await raster(url,width,blob.type==="image/jpeg");}
  finally {URL.revokeObjectURL(url);}
}

function svgFrames(svg) {
  const direct=Array.from(svg.children);
  if (!svg.hasAttribute("data-wenxu-loop")) return [svg.cloneNode(true)];
  const stages=direct.filter(node=>node.hasAttribute("data-wenxu-tap-frame")).reverse();
  const frames=stages.length
    ? [...stages.map(stage=>stage.querySelector(":scope > g")),direct.find(node=>node.localName==="g")]
    : direct.filter(node=>node.localName==="g" && node.hasAttribute("opacity") && node.querySelector(":scope > animate"));
  if (frames.length<2 || frames.some(node=>!node)) return [svg.cloneNode(true)];
  return frames.map(frame=>{
    const copy=svg.cloneNode(false);
    const content=frame.cloneNode(true);
    content.removeAttribute("opacity");
    copy.append(...direct.filter(node=>node.localName==="defs").map(node=>node.cloneNode(true)),content);
    return copy;
  });
}

function svgGeometry(svg) {
  const box=svg.viewBox.baseVal;
  const rect=svg.getBoundingClientRect();
  let width=Math.min(pageWidth,rect.width || box.width || pageWidth);
  if (box.width && box.height) {
    if (box.height<=1) {
      const art=svg.getBBox();
      if (art.width && art.height) {
        width=Math.min(width,width*art.width/box.width);
        return {width,viewBox:[art.x,art.y,art.width,art.height]};
      }
    }
    return {width,viewBox:[box.x,box.y,box.width,box.height]};
  }
  // Height animations on imported disclosure SVGs can expose more text or art.
  const targets=Array.from(svg.querySelectorAll(':scope > [attributeName="height"]')).flatMap(node=>
    (node.getAttribute("values") ?? node.getAttribute("to") ?? "").split(";").map(Number).filter(Number.isFinite));
  const height=Math.max(rect.height || 1,...targets);
  return {width,viewBox:[0,0,rect.width || width,height]};
}

async function vector(svg) {
  const {viewBox,width}=svgGeometry(svg);
  const style=getComputedStyle(svg);
  const [, , vw,vh]=viewBox;
  const size=fit(width,width*vh/vw,pageWidth,710);
  const frames=await Promise.allSettled(svgFrames(svg).map(async frame=>{
    for (const animation of frame.querySelectorAll("animate,animateTransform,animateMotion,set,mpath")) animation.remove();
    frame.setAttribute("viewBox",viewBox.join(" "));
    frame.setAttribute("width",String(size.width*2));
    frame.setAttribute("height",String(size.height*2));
    frame.setAttribute("style","font-family:"+style.fontFamily+";color:"+style.color+";background-color:"+style.backgroundColor);
    await global.WenxuXiumi.embedLayoutImages(frame);
    const svgUrl="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(frame));
    return raster(svgUrl,size.width);
  }));
  return frames.map(frame=>frame.status==="fulfilled"?frame.value:null);
}

async function preparePictures(root) {
  const elements=Array.from(root.querySelectorAll("img,svg")).filter(node=>!node.ownerSVGElement);
  const pictures=new Map();
  let index=0;
  async function worker() {
    while (index<elements.length) {
      const element=elements[index++];
      const alt=element.getAttribute("alt") || element.getAttribute("aria-label")
        || element.querySelector("title")?.textContent || "插图";
      try {
        const images=element.localName==="svg" ? await vector(element) : [await photo(element)];
        pictures.set(element,{images,alt});
      } catch {
        pictures.set(element,{images:[null],alt});
      }
    }
  }
  await Promise.all(Array.from({length:Math.min(4,elements.length)},worker));
  return pictures;
}

function rgb(css) {
  const channels=css.match(/[\d.]+/g)?.map(Number);
  if (!channels || channels.length<3 || (channels[3] ?? 1)<.95) return undefined;
  return channels.slice(0,3).map(n=>Math.round(Math.min(255,n)).toString(16).padStart(2,"0")).join("").toUpperCase();
}

function build(docx,root,pictures,metadata) {
  const numbering=[];
  const missing=[];
  const alignment={center:"center",right:"right",end:"right",justify:"both"};
  const headingStyles=["Heading1","Heading2","Heading3","Heading4","Heading5","Heading6"];
  const shading=fill=>fill && fill!=="FFFFFF" ? {type:"clear",fill} : undefined;

  function read(scope,numbered) {
    const blocks=[];
    const css=getComputedStyle(scope);
    const heading=/^h[1-6]$/.test(scope.localName) ? headingStyles[Number(scope.localName[1])-1] : undefined;
    let shade;
    for (let element=scope;element;element=element.parentElement) {
      if ((shade=rgb(getComputedStyle(element).backgroundColor))) break;
    }
    let tokens=[];
    function flush() {
      while (tokens.length && !tokens[0].break && !tokens[0].text.trim()) tokens.shift();
      while (tokens.length && !tokens.at(-1).break && !tokens.at(-1).text.trim()) tokens.pop();
      if (!tokens.length) return;
      tokens[0].text=tokens[0].text.trimStart();
      tokens.at(-1).text=tokens.at(-1).text.trimEnd();
      const children=tokens.map(({link,...run})=>{
        const text=new docx.TextRun(run);
        return link ? new docx.ExternalHyperlink({link,children:[text]}) : text;
      });
      blocks.push(new docx.Paragraph({
        heading,shading:shading(shade),children,alignment:alignment[css.textAlign],
        keepNext:Boolean(heading) || scope.localName==="summary",
        spacing:{after:scope.localName==="li"?65:130,line:330},
        numbering:numbered?.next ? {reference:numbered.reference,level:0} : undefined,
        indent:numbered && !numbered.next ? {left:numbered.left} : undefined
      }));
      if (numbered) numbered.next=false;
      tokens=[];
    }

    function visit(node) {
      if (node.nodeType===Node.TEXT_NODE) {
        const parent=node.parentElement;
        const style=getComputedStyle(parent);
        const pre=parent.closest("pre");
        const text=pre ? node.nodeValue : node.nodeValue.replace(/\s+/g," ");
        const decoration=style.textDecorationLine;
        const link=parent.closest("a")?.getAttribute("href");
        const color=rgb(style.color);
        const background=rgb(style.backgroundColor);
        const parts=text.split("\n");
        for (const [i,part] of parts.entries()) {
          tokens.push({
            text:part,break:i,link:link && /^(?:https?:\/\/|mailto:|tel:)/i.test(link)?link:undefined,
            bold:Number(style.fontWeight)>=600 || scope.localName==="summary",
            italics:style.fontStyle==="italic",strike:decoration.includes("line-through"),
            underline:decoration.includes("underline") ? {type:"single"} : undefined,
            color:color==="FFFFFF" && !shading(shade) && !shading(background) ? "293C33" : color,
            shading:shading(background),
            size:Math.max(12,Math.min(110,Math.round(parseFloat(style.fontSize)*1.5) || 22)),
            font:parent.closest("code,pre")?"Consolas":wordFont,
          });
        }
        return;
      }
      if (node.nodeType!==Node.ELEMENT_NODE) return;
      const tag=node.localName;
      if (tag==="br") {
        tokens.push({text:"",break:1});
      } else if (tag==="svg" || tag==="img") {
        flush();
        const {images,alt}=pictures.get(node);
        for (const [index,image] of images.entries()) {
          const text=images.length>1 ? alt+"，第 "+(index+1)+" 张" : alt;
          if (!image) {
            missing.push(text);
            blocks.push(new docx.Paragraph({text:"[图片未能读取："+text+"]"}));
            continue;
          }
          blocks.push(new docx.Paragraph({
            alignment:"center",spacing:{after:150},keepLines:true,
            children:[new docx.ImageRun({
              data:image.data,type:image.type,transformation:{width:image.width,height:image.height},
              altText:{title:text,description:text,name:"Wenxu image"}
            })]
          }));
        }
      } else if (tag==="ul" || tag==="ol") {
        flush();
        const reference="wenxu-list-"+numbering.length;
        const left=(numbered?.left ?? 40)+350;
        numbering.push({reference,levels:[{
          level:0,format:tag==="ol"?"decimal":"bullet",text:tag==="ol"?"%1.":"•",start:tag==="ol"?node.start:1,
          alignment:"start",style:{paragraph:{indent:{left,hanging:250}}}
        }]});
        for (const item of node.children) if (item.localName==="li") blocks.push(...read(item,{reference,left,next:true}));
      } else if (tag==="table") {
        flush();
        const rows=Array.from(node.rows,row=>new docx.TableRow({
          tableHeader:row.parentElement.localName==="thead",
          children:Array.from(row.cells,cell=>{
            const children=read(cell);
            return new docx.TableCell({
              children:children.length?children:[new docx.Paragraph("")],
              columnSpan:cell.colSpan,rowSpan:cell.rowSpan || 1,
              shading:shading(rgb(getComputedStyle(cell).backgroundColor)),
            });
          })
        }));
        if (rows.length) blocks.push(new docx.Table({rows,width:{size:100,type:"pct"},margins:{top:85,bottom:85,left:95,right:95}}));
      } else if (tag==="hr") {
        flush();
        blocks.push(new docx.Paragraph({border:{bottom:{color:"91A9A0",size:5,style:"single",space:1}},spacing:{after:180}}));
      } else if (flowTags.has(tag)) {
        flush();
        blocks.push(...read(node,numbered));
      } else {
        for (const child of node.childNodes) visit(child);
      }
    }
    for (const child of scope.childNodes) visit(child);
    flush();
    return blocks;
  }

  const children=read(root);
  if (!children.length) children.push(new docx.Paragraph(""));
  const document=new docx.Document({
    title:metadata.title,
    creator:metadata.author,
    numbering:{config:numbering},
    styles:{default:{document:{run:{font:wordFont,size:22,color:"293C33"}}}},
    sections:[{
      properties:{page:{size:{width:11906,height:16838},margin:{top:945,right:1260,bottom:945,left:1260}}},
      children,
    }],
  });
  return {document,missing};
}

async function create(markup,metadata) {
  const docx=await import("./vendor/docx-9.6.1.js");
  const host=document.createElement("div");
  Object.assign(host.style,{position:"fixed",left:"-12000px",top:"0",width:pageWidth+"px",visibility:"hidden",pointerEvents:"none"});
  host.setAttribute("aria-hidden","true");
  const root=document.createElement("div");
  root.innerHTML=global.Wenxu.sanitizeBrowser(markup);
  for (const detail of root.querySelectorAll("details")) detail.open=true;
  host.attachShadow({mode:"closed"}).append(root);
  document.body.append(host);
  try {
    const pictures=await preparePictures(root);
    const {document:file,missing}=build(docx,root,pictures,metadata);
    const blob=await docx.Packer.toBlob(file);
    return {blob:blob.type===wordType ? blob : new Blob([blob],{type:wordType}),missing};
  } finally {
    host.remove();
  }
}

global.WenxuWord={create};
})(globalThis);
