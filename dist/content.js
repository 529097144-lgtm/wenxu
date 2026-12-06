
(function (global) {
"use strict";
const uid = () => global.crypto?.randomUUID?.().replaceAll("-","") ?? Date.now().toString(36)+Math.random().toString(36).slice(2);
const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const text = (value, max = 200000) => String(value ?? "").replace(/\0/g,"").slice(0,max);
const clone = value => JSON.parse(JSON.stringify(value));
const number = (v,lo,hi,f) => v !== "" && v != null && Number.isFinite(Number(v)) ? Math.min(hi,Math.max(lo,Number(v))) : f;
const color = (v,f) => /^#[a-f\d]{6}$/i.test(v ?? "") ? v : f;
const types = {paragraph:"正文段落",heading:"小标题",quote:"引用",card:"信息卡片",image:"图片",gallery:"图片画廊",columns:"双栏布局",divider:"分割线",spacer:"留白",list:"列表",table:"表格",button:"链接按钮",fold:"展开折叠",motion:"SVG 动画",swap:"点击换图",imagefx:"SVG 图片互动",stickers:"独立贴纸区",svg:"自定义 SVG",html:"HTML 区块"};
const defaults = {theme:"#31564b",background:"#ffffff",ink:"#293c33",size:16,leading:1.85,tracking:.4,spacing:16};
const photoFrames = {
  paper:{name:"白纸相框",background:"#fffdfa",border:"1px solid #b9c3b7",radius:"3px",inset:"4% 4% 10%",mat:"#e8ede5"},
  ink:{name:"墨绿双线",background:"#eef2e6",border:"3px double #4b6556",radius:"2px",inset:"3%",mat:"#d9e4d7"},
  postcard:{name:"蓝边明信片",background:"#e5f1f5",border:"2px dashed #7197ab",radius:"10px",inset:"5%",mat:"#d3e7ee"},
  walnut:{name:"暖木照片框",background:"#f1dfc7",border:"4px ridge #bd956a",radius:"5px",inset:"5%",mat:"#e8d2b5"}
};
const headingArtwork = {
  leaf:{name:"蓝叶题签",background:"#cbe9f2",ink:"#294856",art:'<path d="M204 73C161 63 128 38 82 16m74 39C126 64 105 58 102 55c22-9 38-8 54 0Zm15 7c-4-22-19-35-31-39 6 17 17 34 31 39Zm-40-18c-10-15-22-22-34-23 6 10 19 22 34 23Zm45 20c-18 13-40 14-52 11 12-8 34-15 52-11Z" stroke="#fffdf5" stroke-width="2.5" fill="#fffdf5" stroke-linecap="round" opacity=".87"/>'},
  tape:{name:"手绘纸胶带",background:"#f8edd5",ink:"#684a36",art:'<path d="M-6 15 118 6l-4 7 6 7-6 6 6 6-126 9 3-6-4-5 4-5Z" fill="#e7bd82" opacity=".67"/><path d="m6 20 98-8M5 34l98-7" stroke="#b67a48" stroke-width="1.4" stroke-dasharray="3 3" opacity=".65"/>'},
  ink:{name:"墨线边笺",background:"#e8eee1",ink:"#314e40",art:'<path d="M4 14Q84 8 196 13M2 17q62-4 98-2M10 64q90 5 183 0m-66 4q37 0 71-4" stroke="#72917a" stroke-width="1.2" opacity=".65" fill="none"/><path d="M22 24q8 10 3 23m6-26q-8 13-4 25" fill="none" stroke="#52725b" stroke-width="2" stroke-linecap="round"/>'},
  star:{name:"星点圆章",background:"#f3e3e7",ink:"#634352",art:'<circle cx="160" cy="40" r="31" fill="#f9eef0" stroke="#d5a9b3" stroke-width="1.5"/><path d="M162 21c0 12 4 17 15 19-11 2-15 6-15 19-1-13-6-17-17-19 11-2 16-7 17-19Zm22 5 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#d9a69e"/><circle cx="115" cy="29" r="2" fill="#b88390"/><circle cx="184" cy="57" r="2" fill="#b88390"/>'}
};
const photoRatios = {wide:2.45,square:1,portrait:0.8,classic:4/3};
const data = {
  paragraph:{text:"在这里输入正文。"},heading:{text:"输入小标题",variant:"line"},quote:{text:"写下要引用的句子。",variant:"simple"},
  card:{label:"小提示",text:"把需要让读者留意的信息放在这里。",variant:"soft"},
  image:{src:"",alt:"",caption:"",ratio:"natural",url:"",frame:"",frameWidth:100,cropX:50,cropY:50,cropZoom:100},gallery:{images:["",""],caption:"",variant:"swipe"},
  columns:{label:"左栏",text:"输入左栏的内容。",label2:"右栏",text2:"输入右栏的内容。"},
  divider:{variant:"line"},spacer:{},list:{text:"<li>第一项</li><li>第二项</li>",variant:"bullet"},
  table:{text:"<table style=\"width:100%;border-collapse:collapse\"><tr><th>项目</th><th>内容</th></tr><tr><td>时间</td><td>填写时间</td></tr><tr><td>地点</td><td>填写地点</td></tr></table>"},
  button:{text:"了解更多",url:""},fold:{label:"点击查看完整内容",text:"在这里填写展开后显示的文字。",open:false},
  motion:{text:"留一点时间给自己",effect:"wave",duration:2.6,loop:true,trigger:"auto"},
  swap:{label:"点击切换图片",images:["",""]},
  imagefx:{label:"",images:[],variant:"switch",ratio:"wide",trigger:"full",duration:.4},stickers:{stageHeight:145},svg:{source:""},html:{source:""}
};
function block(type, values = {}) {
  if (!Object.hasOwn(types,type)) throw new Error("未知区块类型 " + type);
  return {id:uid(),type,style:{},...clone(data[type]),...values};
}
const blank = (title = "") => ({id:uid(),title,author:"",summary:"",cover:"",kicker:"",settings:{...defaults},blocks:[],updated:Date.now()});
function safeURL(value, {image = false} = {}) {
  const v = String(value ?? "").trim();
  if (!v || /[\s<>"'\x00-\x20\x7f\\]/.test(v)) return "";
  if (image && /^data:image\/(?:png|jpeg|webp|gif|avif|svg\+xml);base64,[a-z0-9+/=]+$/i.test(v)) return v;
  if (/^(?:https?:)?\/\//i.test(v)) {
    try {const url = new URL(v,"https://example.invalid/");return url.username || url.password ? "" : v;} catch {return "";}
  }
  if (!image && /^(?:mailto:|tel:)/i.test(v)) return v;
  return /^(?:\.{0,2}\/)?[a-z0-9_\u0080-\uffff][a-z0-9_\u0080-\uffff./%?=&~+#;,@!()_-]*$/i.test(v) || /^#[\w:-]+$/.test(v) ? v : "";
}
function resolve(value,base,options) {
  const safe = safeURL(value,options);
  if (!safe || !base || /^(?:https?:|data:|mailto:|tel:|#)/i.test(safe)) return safe;
  try {return safeURL(new URL(safe,base).href,options);} catch {return safe;}
}
const set = keys => new Set(keys.split(" "));
const styleNames = set("color background background-color background-image background-size background-position background-repeat border border-width border-style border-color border-top border-right border-bottom border-left border-radius border-collapse border-spacing padding padding-top padding-right padding-bottom padding-left margin margin-top margin-right margin-bottom margin-left font-family font-size font-weight font-style line-height letter-spacing text-align text-indent text-decoration text-decoration-color text-decoration-line vertical-align white-space word-break overflow-wrap overflow overflow-x overflow-y display width height min-width max-width min-height max-height opacity box-shadow box-sizing list-style list-style-type object-fit object-position aspect-ratio gap flex flex-wrap justify-content align-items grid-template-columns float clear transform transform-origin filter position top right bottom left z-index isolation pointer-events cursor touch-action scroll-snap-type scroll-snap-align scroll-snap-stop scrollbar-width overscroll-behavior-x -webkit-overflow-scrolling -webkit-tap-highlight-color");
function safeStyle(style,base = "") {
  return String(style ?? "").split(/;(?!base64,)/i).flatMap(rule => {
    const pos = rule.indexOf(":");
    if (pos < 1) return [];
    const key = rule.slice(0,pos).trim().toLowerCase();
    let value = rule.slice(pos + 1).trim().replace(/\s*!important\s*$/i,"");
    if (!styleNames.has(key) || !value || /[\\<>{}@\x00-\x08]|\/\*|expression\s*\(|javascript\s*:|behavior\s*:/i.test(value)) return [];
    if (key === "position" && !["relative","absolute","static"].includes(value)) return [];
    if (key === "z-index" && !/^-?\d{1,2}$/.test(value)) return [];
    let reject = false;
    value = value.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi,(_,quote,url) => {
      const safe = resolve(url,base,{image:true});
      if (!safe) reject = true;
      return 'url("' + safe + '")';
    });
    return reject || (/url\s*\(/i.test(value) && !["background","background-image"].includes(key)) ? [] : [key+":"+value];
  }).join(";");
}
const htmlTags = set("section article main header footer aside div p span h1 h2 h3 h4 h5 h6 strong b em i u s strike del mark small sub sup blockquote br hr a img ul ol li dl dt dd figure figcaption table thead tbody tfoot tr th td caption colgroup col pre code details summary center font wbr");
const voidTags = set("br hr img col wbr");
const drop = set("script style iframe object embed template noscript dialog form input button textarea select option video audio canvas base head title meta link math foreignobject");
const htmlAttrs = set("style title lang dir align width height colspan rowspan start open color size face src alt href aria-label role tabindex data-wenxu-swipe");
const names = keys => new Map(keys.split(" ").map(k=>[k.toLowerCase(),k]));
const svgTags = names("svg g defs symbol path rect circle ellipse line polyline polygon text tspan title desc image use linearGradient radialGradient stop clipPath mask pattern animate animateTransform animateMotion mpath set");
const svgAttrs = names("id viewBox xmlns xmlns:xlink version x y x1 y1 x2 y2 width height rx ry cx cy r d points fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset opacity transform vector-effect font-family font-size font-weight letter-spacing text-anchor dominant-baseline dx dy offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod fx fy fr clip-path clip-rule clipPathUnits mask maskUnits maskContentUnits patternUnits patternContentUnits patternTransform preserveAspectRatio href xlink:href overflow display visibility pointer-events attributeName attributeType begin end dur min max restart repeatCount repeatDur from to by values keyTimes keySplines keyPoints calcMode additive accumulate type path rotate style role aria-label tabindex data-wenxu-loop data-wenxu-next data-wenxu-tap-frame");
const motionAttrs = set("x y x1 y1 x2 y2 width height rx ry cx cy r d points fill opacity fill-opacity stroke stroke-width stroke-opacity stroke-dashoffset transform display visibility font-size offset stop-color stop-opacity");
const XML = "http://www.w3.org/2000/svg";
const XL = "http://www.w3.org/1999/xlink";
function domNode(node) {
  if (node.nodeType === 3) return {text:node.nodeValue};
  if (node.nodeType !== 1) return null;
  return {name:node.localName.toLowerCase(),attrs:Object.fromEntries(Array.from(node.attributes,a=>[a.name.toLowerCase(),a.value])),children:Array.from(node.childNodes,domNode).filter(Boolean)};
}
function parseBrowser(source) {
  const doc = new DOMParser().parseFromString(source,"text/html");
  const tree = {title:doc.querySelector("title")?.textContent ?? "",summary:doc.querySelector('meta[name="description" i]')?.content ?? "",base:doc.querySelector("base[href]")?.getAttribute("href") ?? "",children:Array.from(doc.body.childNodes,domNode).filter(Boolean)};
  return publicationTree(tree);
}
function publicationTree(tree) {
  const find = nodes => {
    for (const node of nodes) {
      if (!node.name || drop.has(node.name)) continue;
      const attrs=node.attrs;
      if (Object.hasOwn(attrs,"data-wenxu-body")) return {node,unwrap:node.name==="main"};
      // Earlier Codex publishing files had copy controls outside an unmarked article.
      if (node.name==="article" && attrs.id==="article" && tree.title.endsWith("· 公众号发布稿")) return {node,unwrap:false};
      const nested=find(node.children);
      if (nested) return nested;
    }
  };
  const body=find(tree.children);
  return body ? {...tree,children:body.unwrap ? body.node.children : [body.node]} : tree;
}
const treeText = node => node.text ?? (node.children ?? []).map(treeText).join("");
function cleanNode(node, ctx, nested = false) {
  if ("text" in node) return esc(node.text);
  const name = node.name;
  const svg = nested || name === "svg";
  const keep = svg ? svgTags.has(name) : htmlTags.has(name);
  if (!keep && (svg || drop.has(name))) {ctx.report.removed++;return "";}
  const children = node.children.map(child=>cleanNode(child,ctx,svg)).join("");
  if (!keep) {ctx.report.removed++;return children;}
  if (name === "svg") ctx.report.svg++;
  if (name === "img" || name === "image") ctx.report.images++;
  const attrs = [];
  for (const [key,raw] of Object.entries(node.attrs)) {
    const attr = svg ? svgAttrs.get(key) : htmlAttrs.has(key) && key;
    if (!attr) {
      if (!["id","class","data-src","loading","decoding"].includes(key)) ctx.report.removed++;
      continue;
    }
    let value = String(raw);
    if (key === "style") value = safeStyle(value,ctx.base);
    if (key === "xmlns") value = XML;
    if (key === "xmlns:xlink") value = XL;
    if (["href","xlink:href","src"].includes(key)) value = svg && name !== "image" ? (/^#[\w:.-]+$/.test(value) ? value : "") : resolve(value,ctx.base,{image:["img","image"].includes(name)});
    if (key === "attributename" && !motionAttrs.has(value)) value = "";
    if (/^(from|to|by|values|path|fill|stroke|clip-path|mask)$/.test(key) && /url\s*\(/i.test(value) && !/^url\(#[\w:.-]+\)$/.test(value)) value = "";
    if (key === "id" && !/^[\w:.-]+$/.test(value)) value = "";
    if (key === "tabindex" && !/^(?:-1|0)$/.test(value)) value = "";
    if (key === "begin" || key === "end") value = value.split(";").map(x=>x.trim()).filter(x=>/^(?:indefinite|[-+]?(?:\d*\.)?\d+(?:ms|s|min|h)?|(?:[\w:.-]+\.)?(?:click|mouseover|mouseout|touchstart|touchend|begin|end|repeat(?:\(\d+\))?)(?:\s*[-+]\s*\d*\.?\d+(?:ms|s|min|h)?)?)$/i.test(x)).join(";");
    if (key === "open" && name === "details") attrs.push("open");
    else if (value) attrs.push(attr+'="'+esc(value)+'"');
    else if (raw) ctx.report.removed++;
  }
  if (name === "svg" && !node.attrs.xmlns) attrs.unshift('xmlns="'+XML+'"');
  if (name === "img" && !attrs.some(x=>x.startsWith("src="))) {
    const fallback = resolve(node.attrs["data-src"],ctx.base,{image:true});
    if (fallback) attrs.push('src="'+esc(fallback)+'"');
  }
  const tag = svg ? svgTags.get(name) : name;
  return "<"+tag+(attrs.length ? " "+attrs.join(" ") : "")+">"+(voidTags.has(tag) ? "" : children+"</"+tag+">");
}
function importTree(tree, config = {}) {
  const declared = safeURL(config.base || tree.base);
  const report = {removed:0,images:0,svg:0};
  const ctx = {report,base:/^(?:https?:)?\/\//i.test(declared) ? new URL(declared,"https://example.invalid").href : ""};
  const blocks = [];
  let span = [];
  const add = source => blocks.push(block("html",{source}));
  const flush = () => {
    const markup = span.join("").trim();
    if (markup) add(/^</.test(markup) ? markup : "<p>"+markup+"</p>");
    span = [];
  };
  for (const node of tree.children) {
    const frame = node.attrs?.["data-wenxu-frame"];
    if (Object.hasOwn(photoFrames,frame) && !node.children.some(child=>child.name || child.text?.trim())) {
      flush();
      const ratio=node.attrs["data-wenxu-ratio"];
      blocks.push(block("image",{frame,ratio:Object.hasOwn(photoRatios,ratio)?ratio:"classic"}));
      continue;
    }
    const html = cleanNode(node,ctx);
    if (!html.trim()) continue;
    if (/^(section|article|main|div|p|h[1-6]|header|footer|aside|ul|ol|blockquote|figure|table|pre|details|dl|hr|svg|img)$/.test(node.name)) {flush();add(html.trim());}
    else span.push(html);
  }
  flush();
  const first = tree.children.find(n=>/^h[12]$/.test(n.name));
  const project = blank(text(tree.title || (first && treeText(first).trim()) || config.title || "HTML 导入图文",160));
  project.summary = text(tree.summary,360);
  project.blocks = blocks;
  return {project,report};
}
function sanitizeTree(tree) {
  const ctx = {report:{removed:0,images:0,svg:0},base:""};
  return tree.children.map(node=>cleanNode(node,ctx)).join("");
}
const sanitizeBrowser = source => sanitizeTree(parseBrowser(source));
function xiumiSource(tree) {
  const containers=set("article main header footer aside div figure figcaption");
  const inline=set("a b strong em i u s strike del mark small sub sup span font code br wbr");
  const textBlocks=set("p h1 h2 h3 h4 h5 h6 li blockquote td th");
  const inheritable=set("color font-family font-size font-weight font-style letter-spacing line-height text-align");
  const normalize=(node,inherited)=>{
    if (!node.name || node.name==="svg") return node;
    const attrs={...node.attrs};
    const style={};
    for (const property of safeStyle(attrs.style).split(/;(?!base64,)/i)) {
      const colon=property.indexOf(":");
      if (colon>0) style[property.slice(0,colon)]=property.slice(colon+1);
    }
    const paragraph=node.name==="div" && !/flex|grid|table/.test(style.display ?? "")
      && node.children.some(child=>child.name || child.text?.trim())
      && node.children.every(child=>!child.name || inline.has(child.name));
    const name=paragraph?"p":containers.has(node.name)?"section":node.name;
    if (paragraph) style.margin ??= "0";
    const next={...inherited};
    for (const key of Object.keys(style)) if (inheritable.has(key)) next[key]=style[key];
    if (textBlocks.has(name)) {
      for (const [key,value] of Object.entries(inherited)) {
        if (key==="font-size" && /^h[1-6]$/.test(name)) continue;
        style[key] ??= value;
      }
    }
    if (node.name==="img") {
      style["max-width"] ??= "100%";
      if (!attrs.height) style.height ??= "auto";
    }
    attrs.style=styles(style);
    return {
      name,
      attrs,
      children:node.children.map(child=>normalize(child,next))
    };
  };
  return sanitizeTree({...tree,children:tree.children.map(node=>normalize(node,{}))});
}
function sticker(input) {
  const src = safeURL(input?.src,{image:true});
  if (!src) return null;
  return {
    id:/^[a-z\d-]{3,80}$/i.test(input.id ?? "") ? input.id : uid(),
    name:text(input.name || "贴纸",100),src,x:number(input.x,0,100,50),y:number(input.y,0,100,50),
    width:number(input.width,4,100,25),rotate:number(input.rotate,-180,180,0),opacity:number(input.opacity,0,100,100),
    depth:input.depth==="back" ? "back" : "front"
  };
}
function shape(value) {
  if (!value || !Array.isArray(value.blocks)) throw new Error("草稿格式不正确");
  const source = value.settings ?? {};
  const settings = {...defaults};
  for (const k of ["theme","background","ink"]) settings[k] = color(source[k],defaults[k]);
  for (const [k,lo,hi] of [["size",12,36],["leading",1.15,3],["tracking",0,6],["spacing",0,64]]) settings[k] = number(source[k],lo,hi,defaults[k]);
  const validID = id => /^[a-z\d-]{3,80}$/i.test(id ?? "");
  const used = new Set();
  const blocks = value.blocks.slice(0,1500).map(item => {
    if (!item || !Object.hasOwn(types,item.type)) throw new Error("草稿含无法识别的区块");
    const next = block(item.type);
    if (validID(item.id) && !used.has(item.id)) next.id = item.id;
    used.add(next.id);
    for (const key of Object.keys(data[item.type])) {
      if (item[key] === undefined) continue;
      if (key === "images") next[key] = Array.isArray(item[key]) ? item[key].slice(0,8).map(x=>safeURL(x,{image:true})) : [];
      else if (key === "src") next[key] = safeURL(item[key],{image:true});
      else if (key === "url") next[key] = safeURL(item[key]);
      else if (key === "open" || key === "loop") next[key] = Boolean(item[key]);
      else if (key === "duration") next[key] = number(item[key],.4,30,2.6);
      else if (key === "stageHeight") next[key] = number(item[key],45,750,145);
      else if (key === "frame") next[key] = typeof item.frame==="string" && Object.hasOwn(photoFrames,item.frame)?item.frame:"";
      else if (key === "frameWidth") next[key] = number(item[key],15,100,100);
      else if (key === "cropZoom") next[key] = number(item[key],100,400,100);
      else if (key === "cropX" || key === "cropY") next[key] = number(item[key],0,100,50);
      else next[key] = text(item[key],key === "source" ? 12000000 : 200000);
    }
    if (Array.isArray(item.layers) && item.layers.length) {
      next.layers = item.layers.slice(0,24).map(sticker).filter(Boolean);
      const layersSeen = new Set();
      for (const layer of next.layers) {
        if (layersSeen.has(layer.id)) layer.id = uid();
        layersSeen.add(layer.id);
      }
    }
    const style = item.style ?? {};
    if (["left","center","right","justify"].includes(style.align)) next.style.align = style.align;
    for (const k of ["color","background"]) if (color(style[k],"")) next.style[k] = style[k];
    for (const [k,lo,hi] of [["size",8,72],["leading",1,4],["tracking",0,10],["padding",0,64],["gap",0,80],["radius",0,64]]) {
      const v = number(style[k],lo,hi,undefined);
      if (v !== undefined) next.style[k] = v;
    }
    return next;
  });
  return {id:validID(value.id) ? value.id : uid(),title:text(value.title,160),author:text(value.author,80),summary:text(value.summary,360),kicker:text(value.kicker,80),cover:safeURL(value.cover,{image:true}),settings,blocks,updated:number(value.updated,0,8640000000000000,Date.now())};
}
function repair(value, sanitize) {
  const doc = shape(value.project ?? value);
  for (const item of doc.blocks) {
    for (const key of ["source","text","text2","label","label2","caption"]) {
      if (typeof item[key] === "string" && /[<&]/.test(item[key])) item[key] = sanitize(item[key]);
    }
  }
  return doc;
}
function plain(value) {
  return String(value ?? "").replace(/<br\s*\/?>|<\/(?:div|p|li|tr|h[1-6])>/gi,"\n").replace(/<[^>]*>/g,"").replace(/&(?:#(\d+)|#x([a-f\d]+)|([a-z]+));/gi,(match,d,h,key)=>{
    const n = d ? Number(d) : h ? parseInt(h,16) : 0;
    return n && n <= 0x10ffff ? String.fromCodePoint(n) : ({amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "})[key] ?? match;
  }).trim();
}
function markdown(source) {
  const project = blank();
  const inline = line => esc(line).replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\*(.+?)\*/g,"<em>$1</em>").replace(/\x60(.+?)\x60/g,"<code>$1</code>").replace(/\[([^\]]+)\]\(([^ )]+)\)/g,(s,caption,href)=>{
    const url = safeURL(plain(href));
    return url ? '<a href="'+esc(url)+'">'+caption+'</a>' : s;
  });
  let parts = [];
  let kind = "paragraph";
  let code = false;
  const add = (type,values) => project.blocks.push(block(type,values));
  const flush = () => {
    if (!parts.length) return;
    if (kind === "code") add("html",{source:"<pre><code>"+esc(parts.join("\n"))+"</code></pre>"});
    else if (kind === "paragraph") add(kind,{text:parts.map(inline).join("<br>")});
    else add("list",{variant:kind,text:parts.map(x=>"<li>"+inline(x)+"</li>").join("")});
    parts = [];
  };
  for (const line of text(source,6000000).replace(/\r/g,"").split("\n")) {
    if (/^\s*\x60{3}/.test(line)) {flush();code = !code;kind = code ? "code" : "paragraph";}
    else if (code) parts.push(line);
    else if (!line.trim()) flush();
    else if (/^#{1,6}\s/.test(line)) {
      flush();
      const title = line.replace(/^#+\s+/,"");
      if (/^#\s/.test(line) && !project.title && !project.blocks.length) project.title = title.slice(0,160);
      else add("heading",{text:inline(title)});
    } else if (/^---+\s*$/.test(line)) {flush();add("divider");}
    else if (/^>\s?/.test(line)) {flush();add("quote",{text:inline(line.replace(/^>\s?/,""))});}
    else if (/^!\[[^\]]*\]\([^)]+\)$/.test(line.trim())) {
      flush();
      const [,alt,url] = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      add("image",{src:safeURL(url,{image:true}),alt,caption:esc(alt)});
    } else {
      const match = line.match(/^\s*([-*+]|\d+\.)\s+(.*)$/);
      const next = !match ? "paragraph" : /^\d/.test(match[1]) ? "number" : "bullet";
      if (kind !== next) {flush();kind = next;}
      parts.push(match ? match[2] : line);
    }
  }
  flush();
  project.title ||= "导入图文";
  return project;
}
const styles = parts => Object.entries(parts).filter(([,v])=>v != null && v !== "").map(([k,v])=>k+":"+v).join(";");
const css = parts => ' style="'+esc(styles(parts))+'"';
function dimensions(item, settings) {
  const s = item.style;
  const px = key => s[key] == null ? null : s[key]+"px";
  return {color:s.color,background:s.background,width:"100%","box-sizing":"border-box","text-align":s.align,"font-size":px("size"),"line-height":s.leading,"letter-spacing":px("tracking"),padding:px("padding"),"border-radius":px("radius"),"margin-bottom":(s.gap ?? settings.spacing)+"px"};
}
function photo(source, alt = "", style = {}) {
  const url = safeURL(source,{image:true});
  return url ? '<img src="'+esc(url)+'" alt="'+esc(alt)+'"'+css({display:"block",width:"100%","max-width":"100%",height:"auto","border-radius":"inherit",...style})+'>' : "";
}
function photoPose(item) {
  const point=number(item.cropX,0,100,50)+"% "+number(item.cropY,0,100,50)+"%";
  const zoom=number(item.cropZoom,100,400,100);
  return {"object-position":point,"transform-origin":point,transform:zoom===100?"none":"scale("+zoom/100+")"};
}
function framedPhoto(item,frame,placeholder,editing) {
  const image=photo(item.src,item.alt,{position:"absolute",top:0,left:0,height:"100%","object-fit":"cover",...photoPose(item)});
  const href=editing?"":safeURL(item.url);
  const media=image && href?'<a href="'+esc(href)+'">'+image+'</a>':image || placeholder;
  const viewport=css({position:"relative",height:"0",overflow:"hidden",background:frame.mat,"padding-top":100/(photoRatios[item.ratio] ?? photoRatios.classic)+"%"});
  const box=css({width:editing?"100%":number(item.frameWidth,15,100,100)+"%","box-sizing":"border-box",margin:"0 auto",background:frame.background,border:frame.border,"border-radius":frame.radius});
  return '<section'+box+'><section'+css({margin:frame.inset})+'><section class="photo-frame-opening"'+viewport+'>'+media+'</section></section></section>';
}
function motion(item,theme,on) {
  const effect = item.effect;
  const attrs = ' dur="'+number(item.duration,.4,30,2.6)+'s" begin="'+(item.trigger === "click" ? "click" : "0s")+'" repeatCount="'+(item.loop ? "indefinite" : "1")+'"';
  const a = (key,v) => on ? '<animate attributeName="'+key+'" values="'+v+'"'+attrs+'></animate>' : "";
  const move = v => on ? '<animateTransform attributeName="transform" type="translate" values="'+v+'"'+attrs+'></animateTransform>' : "";
  const elements = {
    wave:'<g>'+move("-90 0;0 0;-90 0")+'<path d="M0 73Q45 47 90 73T180 73T270 73T360 73T450 73T540 73V108H0Z" fill="'+theme+'" opacity=".14"></path></g><circle cx="286" cy="33" r="12" fill="'+theme+'" opacity=".25">'+a("cy","33;25;33")+'</circle>',
    pulse:'<g fill="'+theme+'"><circle cx="292" cy="52" r="19" opacity=".16">'+a("r","19;34;19")+a("opacity",".32;.04;.32")+'</circle><circle cx="292" cy="52" r="12" opacity=".3"></circle></g>',
    float:'<g>'+move("0 5;0 -8;0 5")+'<path d="M282 76c1-23 16-39 38-36-1 22-15 38-38 36Z" fill="'+theme+'" opacity=".34"></path><path d="m281 77 22-19" stroke="'+theme+'"></path></g>',
    fade:'<circle cx="292" cy="54" r="31" fill="'+theme+'" opacity=".22">'+a("opacity",".22;.53;.22")+'</circle>',
    wipe:'<rect x="24" y="77" width="75" height="3" rx="2" fill="'+theme+'" opacity=".45">'+a("width","75;306;75")+'</rect>'
  };
  const label = esc(plain(item.text).slice(0,30));
  return '<svg xmlns="'+XML+'" viewBox="0 0 360 108" width="100%" role="img" aria-label="'+label+'" style="display:block;max-width:100%;overflow:hidden"><rect width="360" height="108" rx="9" fill="'+theme+'" opacity=".09"></rect>'+(elements[effect] ?? elements.wave)+'<text x="24" y="56" fill="'+theme+'" font-size="16" font-weight="600">'+label+'</text></svg>';
}
const transition = (key,value,begin) => '<set attributeName="'+key+'" to="'+value+'" begin="'+begin+'.click" fill="freeze"></set>';
function eventKey(key) { return "wx" + key.replace(/[^a-z0-9]/gi,""); }
function foldSVG(item,theme,key) {
  key = eventKey(key);
  const lines = plain(item.text).split(/\n+/).flatMap(line=>{
    const chars = Array.from(line);
    const rows = [];
    while (chars.length) rows.push(chars.splice(0,19).join(""));
    return rows;
  }).slice(0,55);
  const height = 72+lines.length*24;
  const close = key+"hide";
  const open = key+"show";
  const label = esc(plain(item.label).slice(0,23) || "点击展开");
  const trigger = (id,other,visible,arrow) => '<g id="'+id+'" visibility="'+(visible?"visible":"hidden")+'">'+transition("visibility","hidden",id+"hit")+transition("visibility","visible",other+"hit")+'<text x="88%" y="31" fill="'+theme+'" font-size="16">'+arrow+'</text><rect id="'+id+'hit" width="100%" height="50" fill="transparent" pointer-events="visiblePainted"></rect></g>';
  return '<svg xmlns="'+XML+'" width="100%" height="'+(item.open?height:50)+'" style="display:block;overflow:hidden;max-width:360px;margin:auto;cursor:pointer">'+transition("height",height,open+"hit")+transition("height",50,close+"hit")+'<rect width="100%" height="'+height+'" rx="8" fill="'+theme+'" opacity=".09"></rect><rect width="100%" height="50" rx="8" fill="'+theme+'" opacity=".14"></rect><text x="16" y="31" font-size="15" fill="'+theme+'" font-weight="700">'+label+'</text>'+lines.map((line,i)=>'<text x="16" y="'+(70+i*24)+'" font-size="14" fill="#273730">'+esc(line)+'</text>').join("")+trigger(open,close,!item.open,"＋")+trigger(close,open,item.open,"－")+'</svg>';
}
function imageArtwork(url,width,height,y=0) {
  const src=esc(safeURL(url,{image:true}));
  return '<image href="'+src+'" xlink:href="'+src+'" x="0" y="'+y+'" width="'+width+'" height="'+height+'" preserveAspectRatio="xMidYMid slice"></image>';
}
function loopFrames(frames,{key,width,height,zoneY=0,duration=.48,labels=[]}) {
  if (frames.length<2) return frames.join("");
  const prefix=eventKey(key);
  const offscreen=width*2;
  const time=number(duration,.42,3,.48)+"s";
  const hitId=i=>prefix+"next"+i;
  // Keep the same hit rectangle in place until the transition ends, so the
  // click synthesized after a touch cannot advance the next frame as well.
  const animation=(id,attr,values,fade)=>'<animate attributeName="'+attr+'" values="'+values+'" begin="'+id+'.touchstart;'+id+'.click"'
    +' dur="'+time+'" fill="freeze" restart="whenNotActive"'
    +(fade?' calcMode="spline" keyTimes="0;1" keySplines=".22 .61 .36 1"':' calcMode="discrete" keyTimes="0;1"')+'></animate>';
  const layers=frames.map((frame,i)=>{
    const here=hitId(i);
    const prev=hitId((i+frames.length-1)%frames.length);
    return '<g pointer-events="none" opacity="'+(i?0:1)+'">'+animation(here,"opacity","1;0",true)
      +animation(prev,"opacity","0;1",true)+frame+'</g>';
  }).join("");
  const targets=frames.map((_,i)=>{
    const here=hitId(i);
    const prev=hitId((i+frames.length-1)%frames.length);
    const label=labels[i] || "查看第 "+((i+1)%frames.length+1)+" 张";
    return '<rect id="'+here+'" data-wenxu-next="true" x="'+(i?offscreen:0)+'" y="'+zoneY+'" width="'+width+'" height="'+(height-zoneY)
      +'" fill="#fff" fill-opacity=".001" pointer-events="all" aria-label="'+esc(label)+'">'
      +animation(here,"x","0;"+offscreen,false)+animation(prev,"x",offscreen+";0",false)+'</rect>';
  }).join("");
  return layers+targets;
}
function tapThroughFrames(frames,{width,height,zoneY=0,duration=.48,labels=[]}) {
  if (frames.length<2) return frames.join("");
  const time=number(duration,.42,3,.48)+"s";
  // Each tap slides away its own frame and uncovers the next tap target.
  return '<g pointer-events="none">'+frames.at(-1)+'</g>'+frames.slice(0,-1).map((frame,i)=>
    '<g data-wenxu-tap-frame="true"><animateTransform attributeName="transform" type="translate" values="0 0;'+(-width)+' 0" begin="click" dur="'+time
    +'" fill="freeze" restart="never" calcMode="spline" keyTimes="0;1" keySplines=".22 .61 .36 1"></animateTransform>'
    +'<g pointer-events="none">'+frame+'</g><rect data-wenxu-next="true" x="0" y="'+zoneY+'" width="'+width+'" height="'+(height-zoneY)
    +'" fill="#fff" fill-opacity=".001" pointer-events="all" aria-label="'+esc(labels[i] || "查看第 "+(i+2)+" 张")+'"></rect></g>'
  ).reverse().join("");
}
function swapSVG(item,theme,key,publish) {
  const urls=item.images.filter(url=>safeURL(url,{image:true}));
  if (!urls.length) return "";
  return '<svg xmlns="'+XML+'" xmlns:xlink="'+XL+'" viewBox="0 0 360 204" width="100%" style="display:block;cursor:pointer;overflow:hidden;background:'+theme+';touch-action:manipulation" role="group" tabindex="0" data-wenxu-loop="true" aria-label="'+esc(plain(item.label))+'">'
    +(publish?tapThroughFrames:loopFrames)(urls.map(url=>imageArtwork(url,360,204)),{key,width:360,height:204})+'</svg>';
}
const imageModes = {transform:"点击转换",expand:"点击展开 / 收起",switch:"点击切换",swipe:"左右滑动"};
function swipeFrames(frames,width,height,caption) {
  return '<section data-wenxu-swipe="true" tabindex="0" role="region" aria-label="'+caption+'"'
    +' style="width:100%;max-width:100%;font-size:0;white-space:nowrap;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch">'
    +frames.map((frame,i)=>'<svg xmlns="'+XML+'" xmlns:xlink="'+XL+'" viewBox="0 0 '+width+' '+height+'" width="100%" role="img" aria-label="第 '+(i+1)+' 张，共 '+frames.length+' 张"'
      +' style="width:100%;height:auto;display:inline-block;vertical-align:top;scroll-snap-align:start;scroll-snap-stop:always;overflow:hidden">'+frame+'</svg>').join("")+'</section>';
}
function enableImageGestures(root) {
  let drag;
  const railAt=event=>event.target.closest?.("[data-wenxu-swipe]");
  const settle=(rail,index)=>{
    const reduced=rail.ownerDocument.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rail.scrollTo({left:index*rail.clientWidth,behavior:reduced?"instant":"smooth"});
  };
  root.addEventListener("pointerdown",event=>{
    const rail=railAt(event);
    if (!rail || drag || event.pointerType!=="mouse" || event.button!==0) return;
    drag={rail,pointer:event.pointerId,x:event.clientX,left:rail.scrollLeft,active:false};
  });
  root.addEventListener("pointermove",event=>{
    if (!drag || drag.pointer!==event.pointerId) return;
    const offset=event.clientX-drag.x;
    if (!drag.active) {
      if (Math.abs(offset)<5) return;
      drag.rail.setPointerCapture(event.pointerId);
      drag.rail.style.scrollSnapType="none";
      drag.active=true;
    }
    event.preventDefault();
    drag.rail.scrollLeft=drag.left-offset;
  });
  const end=event=>{
    if (!drag || drag.pointer!==event.pointerId) return;
    const {rail,left,x,active}=drag;
    drag=null;
    if (!active) return;
    rail.style.scrollSnapType="x mandatory";
    const start=Math.round(left/rail.clientWidth);
    const endIndex=Math.round(rail.scrollLeft/rail.clientWidth);
    const distance=x-event.clientX;
    settle(rail,event.type!=="pointerup"?start:endIndex!==start?endIndex:
      Math.abs(distance)>Math.min(40,rail.clientWidth*.16)?start+Math.sign(distance):start);
  };
  root.addEventListener("pointerup",end);
  root.addEventListener("pointercancel",end);
  root.addEventListener("lostpointercapture",end);
  root.addEventListener("dragstart",event=>{
    if (railAt(event)) event.preventDefault();
  });
  root.addEventListener("keydown",event=>{
    const rail=railAt(event);
    if (rail && ["ArrowLeft","ArrowRight"].includes(event.key)) {
      event.preventDefault();
      settle(rail,Math.round(rail.scrollLeft/rail.clientWidth)+(event.key==="ArrowRight"?1:-1));
    }
    if (!event.target.matches?.("[data-wenxu-loop]") || !["Enter"," "].includes(event.key) || event.repeat) return;
    const targets=Array.from(event.target.querySelectorAll("[data-wenxu-next]"));
    const hit=event.target.querySelector("[data-wenxu-tap-frame]")
      ? targets.reverse().find(rect=>{
        const transforms=rect.parentElement.transform.animVal;
        return !transforms.numberOfItems || Math.abs(transforms.getItem(0).matrix.e)<.5;
      })
      : targets.find(rect=>rect.x.animVal.value===0);
    if (!hit) return;
    event.preventDefault();
    hit.dispatchEvent(new MouseEvent("click",{bubbles:true}));
  });
}
function imageEffectSVG(item, theme, key, publish=false) {
  const mode = Object.hasOwn(imageModes,item.variant) ? item.variant : "switch";
  const images = item.images.filter(url=>safeURL(url,{image:true})).slice(0,mode==="transform"?2:8);
  const height = ({wide:202,square:360,portrait:432})[item.ratio] ?? 202;
  const ratio = item.ratio === "square" ? "1" : item.ratio === "portrait" ? "5 / 6" : "16 / 9";
  const caption = esc(plain(item.label) || imageModes[mode]);
  const duration = number(item.duration,.4,3,.48);
  const zoneY = item.trigger==="bottom" ? Math.round(height*.68) : 0;
  const hit = id => '<rect id="'+id+'hit" x="0" y="'+zoneY+'" width="100%" height="'+(height-zoneY)+'" fill="transparent" pointer-events="visiblePainted"></rect>';
  const picture = (url,y=0) => imageArtwork(url,360,height,y);
  const badge = (label,rightLabel) => '<rect x="0" y="'+(height-39)+'" width="100%" height="39" fill="#17352a" opacity=".72"></rect>'
    +'<text x="15" y="'+(height-15)+'" fill="#ffffff" font-size="13" font-weight="600">'+label+'</text>'
    +'<text x="95%" y="'+(height-15)+'" fill="#ffffff" font-size="13" text-anchor="end">'+rightLabel+'</text>';
  const header = '<svg xmlns="'+XML+'" xmlns:xlink="'+XL+'" width="100%" role="img" aria-label="'+caption+'" ';
  if (images.length < 2) return '<section style="padding:18px;background:'+theme+'16;border-radius:7px;color:'+theme+'">添加至少两张图片以生成 SVG 互动。</section>';
  if (mode === "expand") {
    const full = height*images.length;
    const show = eventKey(key)+"open";
    const hide = eventKey(key)+"close";
    return header+'height="'+height+'" style="display:block;overflow:hidden;max-width:100%">'+transition("height",full,show+"hit")+transition("height",height,hide+"hit")
      +images.map((url,i)=>picture(url,i*height)).join("")
      +'<g id="'+show+'">'+transition("visibility","hidden",show+"hit")+transition("visibility","visible",hide+"hit")+badge(caption,"＋")+hit(show)+'</g>'
      +'<g id="'+hide+'" visibility="hidden">'+transition("visibility","visible",show+"hit")+transition("visibility","hidden",hide+"hit")+badge("点击收起","－")+hit(hide)+'</g></svg>';
  }
  const frames = images.map((url,i)=>{
    const variation = mode==="transform" && i===1 ? "切回原图" : caption;
    return picture(url)+badge(variation,mode==="transform"?"↔":(i+1)+" / "+images.length);
  });
  if (mode==="swipe") return swipeFrames(frames,360,height,caption);
  return '<svg xmlns="'+XML+'" xmlns:xlink="'+XL+'" width="100%" role="group" tabindex="0" data-wenxu-loop="true" aria-label="'+caption+'"'
    +' viewBox="0 0 360 '+height+'" style="display:block;width:100%;height:auto;aspect-ratio:'+ratio+';overflow:hidden;background:'+theme+';cursor:pointer;touch-action:manipulation">'
    +(publish?tapThroughFrames:loopFrames)(frames,{key,width:360,height,zoneY,duration})+'</svg>';
}
function publicationLoops(source) {
  return source.replace(/(<svg\b[^>]*\bdata-wenxu-loop="true"[^>]*>)([\s\S]*?)(<\/svg>)/gi,(whole,open,contents,close)=>{
    const size=open.match(/\bviewBox="0 0 ([\d.]+) ([\d.]+)"/i);
    const triggers=[...contents.matchAll(/<rect id="[\w.-]+" data-wenxu-next="true"[^>]* y="([\d.]+)"[^>]* aria-label="([^"]*)">/g)];
    const groups=contents.split(/<g pointer-events="none" opacity="[01]">(?=<animate attributeName="opacity")/g);
    if (!size || triggers.length<2 || groups.length!==triggers.length+1 || groups[0].trim()) return whole;
    const frames=groups.slice(1).map(group=>group.replace(/^(?:<animate\b[^>]*><\/animate>){2}/,"").replace(/<\/g>(?:<rect id="[\w.-]+" data-wenxu-next="true"[\s\S]*)?$/,""));
    const duration=Number(contents.match(/\bdur="([\d.]+)s"/)?.[1]) || .48;
    const options={width:Number(size[1]),height:Number(size[2]),zoneY:Number(triggers[0][1]),duration,labels:triggers.slice(0,-1).map(match=>plain(match[2]))};
    return open+tapThroughFrames(frames,options)+close;
  });
}
function namespace(source,key) {
  const ids = new Map();
  source = source.replace(/(<[a-z][^<>]*?\s)id="([\w:.-]+)"/gi,(_,start,id)=>{
    if (!ids.has(id)) ids.set(id,eventKey(key)+"id"+(ids.size+1));
    return start+'id="'+ids.get(id)+'"';
  });
  return source.replace(/((?:href="#|url\(#))([\w:.-]+)/g,(_,pre,id)=>pre+(ids.get(id) ?? id))
    .replace(/((?:begin|end)=")([^"]*)/g,(_,pre,body)=>pre+body.replace(/(^|;\s*)([\w:.-]+)(?=\.)/g,(match,start,id)=>start+(ids.get(id) ?? id)));
}
function freeze(source) {
  return source.replace(/<details\b[^>]*>/gi,"<section>").replace(/<\/details>/gi,"</section>").replace(/<summary\b/gi,"<p").replace(/<\/summary>/gi,"</p>")
    .replace(/<(animate|animatetransform|animatemotion|set|mpath)\b[^>]*(?:\/>|>[\s\S]*?<\/\1>)/gi,"");
}
function importedTextFold(source,theme,key) {
  // Convert only short, text-only disclosures; never flatten media or nested structure to SVG text.
  const match = /^<details( open)?><summary>([^<]*)<\/summary>([\s\S]*?)<\/details>$/i.exec(source.trim());
  if (!match) return "";
  const [,open,summary,body] = match;
  if (/<(?!\/?p>|br\s*\/?>)/i.test(body)) return "";
  const label = plain(summary);
  const value = plain(body);
  if (!label || label.length > 23 || !value || value.length > 600 || value.split(/\n+/).reduce((sum,line)=>sum+Math.ceil(Array.from(line).length/19),0)>55) return "";
  return foldSVG({label:summary,text:body,open:Boolean(open)},theme,key);
}
function layerCSS(layer,index) {
  return {position:"absolute",top:layer.y+"%",left:layer.x+"%",width:layer.width+"%",padding:"0",margin:"0",
    transform:"translate(-50%, -50%) rotate("+layer.rotate+"deg)",opacity:layer.opacity/100,"z-index":(layer.depth==="back"?1:36)+index};
}
function stickerSvgSource(source) {
  const match=/^data:image\/svg\+xml;base64,([a-z0-9+/=]+)$/i.exec(source);
  if (!match) return "";
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(match[1]),char=>char.charCodeAt(0)));
  } catch {return "";}
}
const stickerShapes = set("svg g path rect circle ellipse line polyline polygon title desc");
function stickerVector(tree) {
  const node=tree.children.find(item=>item.name==="svg");
  if (!node) return null;
  const independent=item=>("text" in item) || stickerShapes.has(item.name)
    && !Object.keys(item.attrs).some(key=>key==="href" || key.endsWith(":href") || key.startsWith("on"))
    && !Object.values(item.attrs).some(value=>/url\s*\(/i.test(value))
    && item.children.every(independent);
  if (!independent(node)) return null;
  const size=value=>/^\d+(?:\.\d+)?(?:px)?$/.test(value ?? "")?parseFloat(value):0;
  const viewBox=node.attrs.viewbox
    ? node.attrs.viewbox.trim().split(/[\s,]+/).map(Number)
    : [0,0,size(node.attrs.width),size(node.attrs.height)];
  if (viewBox.length!==4 || viewBox.some(n=>!Number.isFinite(n) || Math.abs(n)>1e6) || viewBox[2]<=0 || viewBox[3]<=0) return null;
  // Move inherited root paint onto a group so the article only needs a
  // single viewport for an ordinary sticker.
  const rootPaint=set("fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset opacity transform");
  const stripIds=item=>("text" in item)?item:{...item,attrs:Object.fromEntries(Object.entries(item.attrs).filter(([key])=>key!=="id")),children:item.children.map(stripIds)};
  const attrs=Object.fromEntries(Object.entries(node.attrs).filter(([key])=>rootPaint.has(key)));
  const source=cleanNode(stripIds({...node,name:"g",attrs}),{report:{removed:0,images:0,svg:0},base:""},true);
  return {viewBox:viewBox.join(" "),source};
}
const stickerLayoutWidth = 375;
const svgCoord = value => Math.round(value*10000)/10000;
function stickerGraphic(layer, artwork, x, y, width) {
  const art = artwork.get(layer.src) ?? {
    viewBox:"0 0 100 100",source:'<image href="'+esc(layer.src)+'" xlink:href="'+esc(layer.src)+'" width="100" height="100" preserveAspectRatio="xMidYMid meet"></image>'
  };
  const [left,top,w,h]=art.viewBox.split(" ").map(Number);
  const transform='translate('+svgCoord(x)+' '+svgCoord(y)+') rotate('+layer.rotate+') scale('+svgCoord(width/w)+') translate('+svgCoord(-left-w/2)+' '+svgCoord(-top-h/2)+')';
  return '<g role="img" aria-label="'+esc(layer.name)+'" opacity="'+layer.opacity/100+'" pointer-events="none" transform="'+transform+'">'+art.source+'</g>';
}
function attachSvgStickers(html,layers,artwork,anchors) {
  if (!anchors?.size) return {html,layers};
  const used=new Set();
  let start=0,depth=0,index=0;
  const edits=[];
  for (const tag of html.matchAll(/<\/?svg\b[^>]*>/gi)) {
    if (tag[0][1]!=="/") {
      if (depth++===0) start=tag.index+tag[0].length;
      if (tag[0].endsWith("/>") && --depth===0) index++;
      continue;
    }
    if (--depth!==0) continue;
    const targets=[...anchors].filter(([,anchor])=>anchor.index===index);
    index++;
    if (!targets.length) continue;
    const tops=[],backs=[];
    for (const [id,anchor] of targets) {
      const layer=layers.find(item=>item.id===id);
      if (!layer) continue;
      const graphic=stickerGraphic(layer,artwork,anchor.x,anchor.y,anchor.width);
      (layer.depth==="back"?backs:tops).push(graphic);
      used.add(id);
    }
    // A leading rect is commonly the full-bleed background. Keep back
    // layers above it so they remain visible behind the illustration.
    const background=html.slice(start,tag.index).match(/^\s*<rect\b[^>]*(?:\/>|>\s*<\/rect>)/i);
    edits.push([start+(background?.[0].length ?? 0),backs.join("")],[tag.index,tops.join("")]);
  }
  for (const [at,string] of edits.reverse()) html=html.slice(0,at)+string+html.slice(at);
  return {html,layers:layers.filter(layer=>!used.has(layer.id))};
}
function stickerViewport(content,width,height,overlay) {
  // Use SVG compositing for overlays so their paint order follows the article.
  return '<svg xmlns="'+XML+'" xmlns:xlink="'+XL+'" width="100%" viewBox="0 0 '+svgCoord(width)+' '+svgCoord(height)
    +'" overflow="visible" pointer-events="none" style="display:block;width:100%;height:auto;overflow:visible;pointer-events:none'
    +(overlay?';opacity:0.9999':'')+'">'+content+'</svg>';
}
function estimateStickerHeight(item,html,settings,width) {
  const size=item.style.size ?? settings.size;
  const line=size*(item.style.leading ?? settings.leading);
  if (item.type==="heading") return size*1.4*1.45+(Object.hasOwn(headingArtwork,item.variant)?28:0);
  if (item.type==="image") return width/(photoRatios[item.ratio] ?? photoRatios.classic)+(item.caption ? line : 0);
  if (item.type==="spacer") return item.style.size ?? 20;
  const svg=html.match(/^<svg\b[^>]*>/i)?.[0];
  const viewBox=svg?.match(/\bviewBox="[^"]*?([\d.]+)\s+([\d.]+)"/i);
  if (viewBox && Number(viewBox[1])>0) return width*Number(viewBox[2])/Number(viewBox[1]);
  const svgHeight=svg?.match(/\sheight="(\d+(?:\.\d+)?)(?:px)?"/i);
  if (svgHeight) return Number(svgHeight[1]);
  const charsPerLine=Math.max(1,Math.floor(width/size));
  const lines=plain(html).split("\n").reduce((sum,value)=>sum+Math.max(1,Math.ceil(Array.from(value).length/charsPerLine)),0);
  return line*lines+({quote:26,card:30,button:14,fold:20}[item.type] ?? 0);
}
function publicationStickers(item,html,settings,render) {
  const {stickerArt,stickerLayout}=render;
  const metric=stickerLayout?.get(item.id);
  const width=metric?.width || Math.max(1,stickerLayoutWidth-2*(item.style.padding ?? 0));
  const attached=attachSvgStickers(html,item.layers,stickerArt,render.stickerAnchors?.get(item.id));
  html=attached.html;
  const layers=attached.layers;
  const graphic=(list,offset,height)=>list.map(layer=>stickerGraphic(layer,stickerArt,width*layer.x/100,height*(layer.y/100+offset),width*layer.width/100)).join("");
  const backs=layers.filter(layer=>layer.depth==="back");
  const fronts=layers.filter(layer=>layer.depth!=="back");
  if (item.type==="stickers") {
    const height=number(item.stageHeight,45,750,145);
    return stickerViewport(graphic([...backs,...fronts],0,height),width,height,false);
  }
  // Each overlay travels with its own content block. SVG coordinates place
  // the art, so losing HTML absolute positioning never changes the flow.
  const height=metric?.height || estimateStickerHeight(item,html,settings,width);
  const overlay=(list,offset)=>list.length ? '<section style="height:0;line-height:0;font-size:0;overflow:visible">'
    +stickerViewport(graphic(list,offset,height),width,1,true)+'</section>' : "";
  return overlay(backs,0)+html+overlay(fronts,-1);
}
function withStickers(item,html,render = {}) {
  if (!item.layers?.length) return html;
  const layer = render.layer ?? ((data,index)=>'<span'+css({...layerCSS(data,index),"pointer-events":"none"})+'>'+photo(data.src,data.name)+'</span>');
  return '<section class="sticker-frame" style="position:relative;isolation:isolate"><div style="position:relative;z-index:26">'+html+'</div>'+item.layers.map(layer).join("")+'</section>';
}
function viewBlock(item, settings, r = {}) {
  const {theme} = settings;
  const portableTap = r.mode==="wx-tap";
  const word = r.mode==="word";
  const mode = word ? "stable" : portableTap || r.mode==="xiumi" ? "svg" : r.mode ?? "web";
  const field = r.field ?? ((k,v)=>v);
  const get = k => field(k,item[k] ?? "");
  const graphic = r.graphic ?? (html=>html);
  const caption = () => item.caption || r.field ? '<figcaption style="font-size:12px;color:#627468;text-align:center;margin:5px 0 0">'+get("caption")+'</figcaption>' : "";
  const placeholder = r.placeholder ?? "";
  const key = (r.prefix ?? "article")+"-"+item.id;
  let html = "";
  switch (item.type) {
    case "paragraph": html = "<div>"+get("text")+"</div>";break;
    case "heading": {
      const heading = {"font-size":"1.4em","font-weight":750,margin:"0","line-height":1.45,color:item.style.color ?? theme};
      const artwork=Object.hasOwn(headingArtwork,item.variant)?headingArtwork[item.variant]:null;
      if (artwork) {
        if (word) {
          Object.assign(heading,{background:artwork.background,color:item.style.color ?? artwork.ink,"text-align":item.style.align ?? "center"});
          html='<h2'+css(heading)+'>'+get("text")+'</h2>';
          break;
        }
        if (mode==="stable" || mode==="svg") {
          Object.assign(heading,{overflow:"hidden",background:artwork.background,color:item.style.color ?? artwork.ink,"border-radius":"8px","text-align":item.style.align ?? "center"});
          html='<h2'+css(heading)+'><span style="display:block;height:0;line-height:0"><svg xmlns="'+XML+'" viewBox="0 0 200 80" width="100%" preserveAspectRatio="xMaxYMid meet" aria-hidden="true" pointer-events="none" style="display:block;width:100%;height:calc(1.45em + 28px);pointer-events:none">'+artwork.art+'</svg></span><span style="display:block;padding:14px 20px">'+get("text")+'</span></h2>';
          break;
        }
        Object.assign(heading,{position:"relative",overflow:"hidden",background:artwork.background,color:item.style.color ?? artwork.ink,"border-radius":"8px",padding:"14px 20px","text-align":item.style.align ?? "center"});
        html='<h2'+css(heading)+'><svg xmlns="'+XML+'" viewBox="0 0 200 80" preserveAspectRatio="xMaxYMid meet" aria-hidden="true" style="position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none">'+artwork.art+'</svg><span style="position:relative">'+get("text")+'</span></h2>';
        break;
      }
      if (item.variant === "label") Object.assign(heading,{display:"inline-block",background:theme,color:"#fff","border-radius":"4px",padding:"5px 12px"});
      else if (item.variant === "center") Object.assign(heading,{"text-align":"center",padding:"5px 0","border-bottom":"1px solid "+theme+"55"});
      else if (item.variant !== "plain") Object.assign(heading,{"border-left":"3px solid "+theme,"padding-left":"11px"});
      html = '<h2'+css(heading)+'>'+get("text")+'</h2>';break;
    }
    case "quote": {
      const quote = item.variant === "editorial" ? {"text-align":"center","font-size":"1.15em","border-top":"1px solid "+theme+"55","border-bottom":"1px solid "+theme+"55"} : {"border-left":"3px solid "+theme+"8f",background:theme+"0f"};
      html = '<blockquote'+css({margin:"0",padding:"13px 16px",...quote})+'>'+get("text")+'</blockquote>';break;
    }
    case "card": {
      const card = item.variant === "dark" ? {background:theme,color:"#fff"} : item.variant === "outline" ? {border:"1px solid "+theme+"55"} : {background:theme+"14"};
      html = '<section'+css({padding:"15px 16px","border-radius":"9px",...card})+'><div style="font-weight:700;margin-bottom:4px">'+get("label")+'</div><div>'+get("text")+'</div></section>';break;
    }
    case "image": {
      if (Object.hasOwn(photoFrames,item.frame)) {
        const frame=framedPhoto(item,photoFrames[item.frame],r.frame?placeholder:"",Boolean(r.frame));
        html='<figure style="margin:0">'+(r.frame?r.frame(item,frame):frame)+caption()+'</figure>';
        break;
      }
      const ratio = Object.hasOwn(photoRatios,item.ratio)?photoRatios[item.ratio]:null;
      const img = photo(item.src,item.alt,ratio ? {"aspect-ratio":ratio,"object-fit":"cover"} : {});
      const href = safeURL(item.url);
      html = '<figure style="margin:0;border-radius:inherit;overflow:hidden">'+(img ? graphic(href && !r.field ? '<a href="'+esc(href)+'">'+img+'</a>' : img) : placeholder)+caption()+'</figure>';break;
    }
    case "gallery": {
      const images = item.images.filter(Boolean).map(url=>photo(url,plain(item.caption)));
      const grid = item.variant === "grid";
      const stacked = item.variant === "stack" || mode === "stable" && !grid;
      const strip = '<div'+css({overflow:"auto","white-space":stacked||grid ? "normal" : "nowrap"})+'>'+images.map(img=>'<span'+css({display:stacked?"block":"inline-block",width:stacked?"100%":grid?"49%":"85%","vertical-align":"top",margin:stacked?"0 0 7px":"0 1% 0 0"})+'>'+img+'</span>').join("")+'</div>';
      html = '<figure style="margin:0">'+(images.length ? graphic(strip) : placeholder)+caption()+'</figure>';break;
    }
    case "columns": {
      const column = (a,b) => '<td'+css({width:"50%",padding:"9px 10px","vertical-align":"top",background:theme+"12",border:"3px solid "+settings.background})+'><div style="font-weight:700">'+get(a)+'</div><div>'+get(b)+'</div></td>';
      html = '<table style="width:100%;table-layout:fixed;border-collapse:collapse"><tbody><tr>'+column("label","text")+column("label2","text2")+'</tr></tbody></table>';break;
    }
    case "divider":
      html = item.variant === "dots" ? '<div'+css({color:theme,"text-align":"center","letter-spacing":".65em"})+'>•••</div>' : '<hr'+css({margin:"6px auto",width:item.variant === "short"?"22%":"100%",border:"0","border-top":"1px solid "+theme+"55"})+'>';break;
    case "spacer": html = '<div aria-hidden="true" style="height:'+(item.style.size ?? 20)+'px"></div>';break;
    case "list": {
      const tag = item.variant === "number" ? "ol" : "ul";
      html = '<'+tag+' style="margin:0;padding-left:1.6em">'+get("text")+'</'+tag+'>';break;
    }
    case "table": html = '<div style="overflow:auto;max-width:100%">'+get("text")+'</div>';break;
    case "button": {
      const href = r.field ? "" : safeURL(item.url);
      const name = href ? "a" : "span";
      html = '<div style="text-align:center"><'+name+(href ? ' href="'+esc(href)+'"' : "")+css({display:"inline-block",background:theme,color:"#fff",padding:"7px 17px","border-radius":"6px","text-decoration":"none","font-weight":680})+'>'+get("text")+'</'+name+'></div>';break;
    }
    case "fold": {
      if (mode === "svg") {html = foldSVG(item,theme,key);break;}
      const head = css({padding:"10px 13px",color:theme,background:theme+"1a","font-weight":690,cursor:"pointer"});
      const body = '<div'+css({padding:"12px 13px",background:theme+"0d"})+'>'+get("text")+'</div>';
      html = mode === "stable" ? '<section><div'+head+'>'+get("label")+'</div>'+body+'</section>' : '<details class="fold-edit" style="border-radius:8px;overflow:hidden"'+(item.open||r.field?" open":"")+'><summary'+head+'>'+get("label")+'</summary>'+body+'</details>';break;
    }
    case "motion": html = graphic(motion(item,theme,mode !== "stable"));break;
    case "swap": html = mode === "stable" ? item.images.map(url=>photo(url,plain(item.label),{"margin-bottom":"6px"})).join("") : graphic(swapSVG(item,theme,key,portableTap) || placeholder);break;
    case "imagefx": html = mode === "stable" ? item.images.map(url=>photo(url,plain(item.label),{"margin-bottom":"6px"})).join("") : graphic(imageEffectSVG(item,theme,key,portableTap));break;
    case "stickers": html = '<div aria-hidden="true" style="min-height:'+number(item.stageHeight,45,750,145)+'px"></div>';break;
    case "svg": html = item.source ? graphic(namespace(mode === "stable" && !word ? freeze(item.source) : portableTap ? publicationLoops(item.source) : item.source,key)) : placeholder;break;
    case "html": html = r.field ? get("source") : (mode === "svg" && importedTextFold(item.source,theme,key)) || namespace(mode === "stable" && !word ? freeze(item.source) : portableTap ? publicationLoops(item.source) : item.source,key);break;
  }
  const publicationLayers=item.layers?.length && (r.stickerArt || r.measureStickers);
  const htmlOverflow={overflow:"auto","overflow-wrap":"anywhere"};
  if (publicationLayers) {
    // Keep imported HTML's scroll containment on the contents, so its outer
    // block doesn't clip the attached SVG layers.
    html='<section style="'+(item.type==="html"?styles(htmlOverflow):"display:flow-root")+'">'+html+'</section>';
    if (!r.measureStickers) html=publicationStickers(item,html,settings,r);
  } else html=withStickers(item,html,r);
  const measure=r.measureStickers && publicationLayers ? ' data-wenxu-measure="'+esc(item.id)+'"' : "";
  return r.inner ? html : '<section'+measure+css({...dimensions(item,settings),...(item.type==="html" && !publicationLayers ? htmlOverflow : {})})+'>'+html+'</section>';
}
function article(project,o = {}) {
  const s = project.settings;
  // An imported document can already begin with the article's own styled H1.
  const first = project.blocks[0];
  const importedTitle = first?.type === "html" && /^(?:<h1\b[^>]*>[\s\S]*<\/h1>)$/i.test(first.source.trim()) && plain(first.source) === project.title.trim();
  const header = !(o.includeTitle || o.includeSummary || o.includeCover) ? "" : '<header style="margin:0 0 24px">'
    +(o.includeTitle && project.kicker ? '<p'+css({color:s.theme,"font-size":"12px","letter-spacing":".12em","font-weight":700,margin:"0 0 12px"})+'>'+esc(project.kicker)+'</p>' : "")
    +(o.includeTitle && !importedTitle ? '<h1 style="font-size:29px;line-height:1.35;margin:0 0 10px;white-space:pre-wrap">'+esc(project.title || "未命名图文")+'</h1>' : "")
    +(o.includeTitle && project.author ? '<p style="color:#627468;font-size:13px;margin:0 0 10px">'+esc(project.author)+'</p>' : "")
    +(o.includeSummary && project.summary ? '<p>'+esc(project.summary)+'</p>' : "")
    +(o.includeCover && project.cover ? photo(project.cover,project.title) : "")+'</header>';
  const blocks = project.blocks.map(item=>viewBlock(item,s,{mode:o.mode,prefix:"wx-"+project.id,stickerArt:o.stickerArt,stickerLayout:o.stickerLayout,stickerAnchors:o.stickerAnchors,measureStickers:o.measureStickers})).join("");
  return '<section class="article-doc"'+css({margin:"0 auto","max-width":"680px",padding:o.padding ?? "0","box-sizing":"border-box",background:s.background,color:s.ink,"font-family":'"PingFang SC","Microsoft YaHei",sans-serif',"font-size":s.size+"px","line-height":s.leading,"letter-spacing":s.tracking+"px","overflow-wrap":"anywhere"})+'>'+header+blocks+'</section>';
}
function page(project,o = {}) {
  const markup=article(project,{includeTitle:true,includeSummary:true,padding:"22px 16px",...o});
  const gestures=o.enhanceImages && /data-wenxu-(?:swipe|loop)=/.test(markup)
    ? '<script>('+enableImageGestures.toString()+')(document);<\/script>' : "";
  return '<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="'+esc(project.summary)+'"><title>'+esc(project.title || "未命名图文")+'</title></head><body style="margin:0;background:'+project.settings.background+'">'+markup+gestures+'</body></html>';
}
function relocate(project,map) {
  const doc = clone(project);
  const convert = v=>v ? map(v) : v;
  doc.cover = convert(doc.cover);
  for (const item of doc.blocks) {
    if ("src" in item) item.src = convert(item.src);
    if ("images" in item) item.images = item.images.map(convert);
    if (item.layers) item.layers = item.layers.map(layer=>({...layer,src:convert(layer.src)}));
    for (const k of ["source","text","text2","label","label2","caption"]) {
      if (item[k]) item[k] = item[k].replace(/(\b(?:src|href|xlink:href)=")([^"]*)"/g,(_,start,value)=>start+esc(convert(plain(value)))+'"');
    }
  }
  return doc;
}
const Wenxu = {uid,esc,clone,text,number,color,types,defaults,block,blank,safeURL,safeStyle,parseBrowser,publicationTree,sanitizeBrowser,sanitizeTree,xiumiSource,importTree,shape,repair,plain,markdown,styles,css,dimensions,viewBlock,article,page,relocate,imageModes,imageEffectSVG,loopFrames,tapThroughFrames,publicationLoops,enableImageGestures,sticker,layerCSS,stickerVector,stickerSvgSource,stickerLayoutWidth,attachSvgStickers,photoFrames,photoRatios,photoPose,headingArtwork};
global.Wenxu = Wenxu;
if (typeof module === "object") module.exports = Wenxu;
})(globalThis);

