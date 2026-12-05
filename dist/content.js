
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
const data = {
  paragraph:{text:"在这里输入正文。"},heading:{text:"输入小标题",variant:"line"},quote:{text:"写下要引用的句子。",variant:"simple"},
  card:{label:"小提示",text:"把需要让读者留意的信息放在这里。",variant:"soft"},
  image:{src:"",alt:"",caption:"",ratio:"natural",url:""},gallery:{images:["",""],caption:"",variant:"swipe"},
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
const styleNames = set("color background background-color background-image background-size background-position background-repeat border border-width border-style border-color border-top border-right border-bottom border-left border-radius border-collapse border-spacing padding padding-top padding-right padding-bottom padding-left margin margin-top margin-right margin-bottom margin-left font-family font-size font-weight font-style line-height letter-spacing text-align text-indent text-decoration text-decoration-color text-decoration-line vertical-align white-space word-break overflow-wrap overflow overflow-x overflow-y display width height min-width max-width min-height max-height opacity box-shadow box-sizing list-style list-style-type object-fit object-position aspect-ratio gap flex flex-wrap justify-content align-items grid-template-columns float clear transform transform-origin filter position top right bottom left z-index isolation pointer-events cursor touch-action -webkit-tap-highlight-color");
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
const drop = set("script style iframe object embed template noscript form input button textarea select option video audio canvas base head title meta link math foreignobject");
const htmlAttrs = set("style title lang dir align width height colspan rowspan start open color size face src alt href aria-label");
const names = keys => new Map(keys.split(" ").map(k=>[k.toLowerCase(),k]));
const svgTags = names("svg g defs symbol path rect circle ellipse line polyline polygon text tspan title desc image use linearGradient radialGradient stop clipPath mask pattern animate animateTransform animateMotion mpath set");
const svgAttrs = names("id viewBox xmlns xmlns:xlink version x y x1 y1 x2 y2 width height rx ry cx cy r d points fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset opacity transform vector-effect font-family font-size font-weight letter-spacing text-anchor dominant-baseline dx dy offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod fx fy fr clip-path clip-rule clipPathUnits mask maskUnits maskContentUnits patternUnits patternContentUnits patternTransform preserveAspectRatio href xlink:href overflow display visibility pointer-events attributeName attributeType begin end dur min max restart repeatCount repeatDur from to by values keyTimes keySplines keyPoints calcMode additive accumulate type path rotate style role aria-label tabindex");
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
  const body = doc.body.querySelector(":scope > [data-wenxu-body]") ?? doc.body;
  return {title:doc.querySelector("title")?.textContent ?? "",summary:doc.querySelector('meta[name="description" i]')?.content ?? "",base:doc.querySelector("base[href]")?.getAttribute("href") ?? "",children:Array.from(body.childNodes,domNode).filter(Boolean)};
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
function swapSVG(item,theme,key) {
  key = eventKey(key);
  const urls = item.images.filter(Boolean);
  if (!urls.length) return "";
  const layers = urls.map((url,i)=>{
    const id = key+"pic"+i;
    const previous = key+"pic"+((i+urls.length-1)%urls.length);
    const src = esc(safeURL(url,{image:true}));
    return '<g id="'+id+'" visibility="'+(i?"hidden":"visible")+'">'+(urls.length>1 ? transition("visibility","hidden",id+"hit")+transition("visibility","visible",previous+"hit") : "")+'<image href="'+src+'" xlink:href="'+src+'" width="360" height="204" preserveAspectRatio="xMidYMid slice"></image><rect id="'+id+'hit" width="360" height="204" fill="transparent" pointer-events="visiblePainted"></rect></g>';
  });
  return '<svg xmlns="'+XML+'" xmlns:xlink="'+XL+'" viewBox="0 0 360 204" width="100%" style="display:block;cursor:pointer" role="img" aria-label="'+esc(plain(item.label))+'">'+layers.join("")+'</svg>';
}
const imageModes = {transform:"点击转换",expand:"点击展开 / 收起",switch:"点击切换"};
function imageEffectSVG(item, theme, key) {
  key = eventKey(key);
  const mode = Object.hasOwn(imageModes,item.variant) ? item.variant : "switch";
  const images = item.images.filter(url=>safeURL(url,{image:true})).slice(0,mode==="transform"?2:8);
  const height = ({wide:202,square:360,portrait:432})[item.ratio] ?? 202;
  const ratio = item.ratio === "square" ? "1" : item.ratio === "portrait" ? "5 / 6" : "16 / 9";
  const caption = esc(plain(item.label) || imageModes[mode]);
  const duration = number(item.duration,.4,3,.4);
  const zoneY = item.trigger==="bottom" ? Math.round(height*.68) : 0;
  const hit = id => '<rect id="'+id+'hit" x="0" y="'+zoneY+'" width="100%" height="'+(height-zoneY)+'" fill="transparent" pointer-events="visiblePainted"></rect>';
  const picture = (url,y=0) => {
    const src = esc(safeURL(url,{image:true}));
    return '<image href="'+src+'" xlink:href="'+src+'" x="0" y="'+y+'" width="100%" height="'+height+'" preserveAspectRatio="xMidYMid slice"></image>';
  };
  const badge = (label,rightLabel) => '<rect x="0" y="'+(height-39)+'" width="100%" height="39" fill="#17352a" opacity=".72"></rect>'
    +'<text x="15" y="'+(height-15)+'" fill="#ffffff" font-size="13" font-weight="600">'+label+'</text>'
    +'<text x="95%" y="'+(height-15)+'" fill="#ffffff" font-size="13" text-anchor="end">'+rightLabel+'</text>';
  const header = '<svg xmlns="'+XML+'" xmlns:xlink="'+XL+'" width="100%" role="img" aria-label="'+caption+'" ';
  if (images.length < 2) return '<section style="padding:18px;background:'+theme+'16;border-radius:7px;color:'+theme+'">添加至少两张图片以生成 SVG 互动。</section>';
  if (mode === "expand") {
    const full = height*images.length;
    const show = key+"open";
    const hide = key+"close";
    return header+'height="'+height+'" style="display:block;overflow:hidden;max-width:100%">'+transition("height",full,show+"hit")+transition("height",height,hide+"hit")
      +images.map((url,i)=>picture(url,i*height)).join("")
      +'<g id="'+show+'">'+transition("visibility","hidden",show+"hit")+transition("visibility","visible",hide+"hit")+badge(caption,"＋")+hit(show)+'</g>'
      +'<g id="'+hide+'" visibility="hidden">'+transition("visibility","visible",show+"hit")+transition("visibility","hidden",hide+"hit")+badge("点击收起","－")+hit(hide)+'</g></svg>';
  }
  const layers = images.map((url,i)=>{
    const id = key+"stage"+i;
    const previous = key+"stage"+((i+images.length-1)%images.length);
    const arrive = mode === "transform" ? '<animate attributeName="opacity" values="0;1" dur="'+duration+'s" begin="'+previous+'hit.click" fill="freeze"></animate>' : "";
    const variation = mode==="transform" && i===1 ? "切回原图" : caption;
    return '<g id="'+id+'" visibility="'+(i?"hidden":"visible")+'">'+transition("visibility","hidden",id+"hit")+transition("visibility","visible",previous+"hit")
      +'<g>'+arrive+picture(url)+'</g>'+badge(variation,mode==="transform"?"↔":(i+1)+" / "+images.length)+hit(id)+'</g>';
  }).join("");
  return header+'viewBox="0 0 360 '+height+'" style="display:block;width:100%;height:auto;aspect-ratio:'+ratio+';overflow:hidden">'+layers+'</svg>';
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
function layerCSS(layer,index) {
  return {position:"absolute",top:layer.y+"%",left:layer.x+"%",width:layer.width+"%",padding:"0",margin:"0",
    transform:"translate(-50%, -50%) rotate("+layer.rotate+"deg)",opacity:layer.opacity/100,"z-index":(layer.depth==="back"?1:36)+index};
}
function withStickers(item,html,render = {}) {
  if (!item.layers?.length) return html;
  const layer = render.layer ?? ((data,index)=>'<span'+css({...layerCSS(data,index),"pointer-events":"none"})+'>'+photo(data.src,data.name)+'</span>');
  return '<section class="sticker-frame" style="position:relative;isolation:isolate"><div style="position:relative;z-index:26">'+html+'</div>'+item.layers.map(layer).join("")+'</section>';
}
function viewBlock(item, settings, r = {}) {
  const {theme} = settings;
  const mode = r.mode ?? "web";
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
      const ratio = item.ratio === "wide" ? "2.45 / 1" : item.ratio === "square" ? "1" : null;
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
    case "swap": html = mode === "stable" ? item.images.map(url=>photo(url,plain(item.label),{"margin-bottom":"6px"})).join("") : graphic(swapSVG(item,theme,key) || placeholder);break;
    case "imagefx": html = mode === "stable" ? item.images.map(url=>photo(url,plain(item.label),{"margin-bottom":"6px"})).join("") : graphic(imageEffectSVG(item,theme,key));break;
    case "stickers": html = '<div aria-hidden="true" style="min-height:'+number(item.stageHeight,45,750,145)+'px"></div>';break;
    case "svg": html = item.source ? graphic(namespace(mode === "stable" ? freeze(item.source) : item.source,key)) : placeholder;break;
    case "html": html = r.field ? get("source") : namespace(mode === "stable" ? freeze(item.source) : item.source,key);break;
  }
  html = withStickers(item,html,r);
  return r.inner ? html : '<section'+css({...dimensions(item,settings),...(item.type === "html" ? {overflow:"auto","overflow-wrap":"anywhere"} : {})})+'>'+html+'</section>';
}
function article(project,o = {}) {
  const s = project.settings;
  const header = !(o.includeTitle || o.includeSummary || o.includeCover) ? "" : '<header style="margin:0 0 24px">'
    +(o.includeTitle && project.kicker ? '<p'+css({color:s.theme,"font-size":"12px","letter-spacing":".12em","font-weight":700,margin:"0 0 12px"})+'>'+esc(project.kicker)+'</p>' : "")
    +(o.includeTitle ? '<h1 style="font-size:29px;line-height:1.35;margin:0 0 10px;white-space:pre-wrap">'+esc(project.title || "未命名图文")+'</h1>' : "")
    +(o.includeTitle && project.author ? '<p style="color:#627468;font-size:13px;margin:0 0 10px">'+esc(project.author)+'</p>' : "")
    +(o.includeSummary && project.summary ? '<p>'+esc(project.summary)+'</p>' : "")
    +(o.includeCover && project.cover ? photo(project.cover,project.title) : "")+'</header>';
  const blocks = project.blocks.map(item=>viewBlock(item,s,{mode:o.mode,prefix:"wx-"+project.id})).join("");
  return '<section class="article-doc"'+css({margin:"0 auto","max-width":"680px",padding:o.padding ?? "0","box-sizing":"border-box",background:s.background,color:s.ink,"font-family":'"PingFang SC","Microsoft YaHei",sans-serif',"font-size":s.size+"px","line-height":s.leading,"letter-spacing":s.tracking+"px","overflow-wrap":"anywhere"})+'>'+header+blocks+'</section>';
}
function page(project,o = {}) {
  return '<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="'+esc(project.summary)+'"><title>'+esc(project.title || "未命名图文")+'</title></head><body style="margin:0;background:'+project.settings.background+'">'+article(project,{includeTitle:true,includeSummary:true,padding:"22px 16px",...o})+'</body></html>';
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
const Wenxu = {uid,esc,clone,text,number,color,types,defaults,block,blank,safeURL,safeStyle,parseBrowser,sanitizeBrowser,sanitizeTree,importTree,shape,repair,plain,markdown,styles,css,dimensions,viewBlock,article,page,relocate,imageModes,imageEffectSVG,sticker,layerCSS};
global.Wenxu = Wenxu;
if (typeof module === "object") module.exports = Wenxu;
})(globalThis);

