#!/usr/bin/env node
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {resolve,dirname,extname,sep,basename} from "node:path";
import {readFile,writeFile,mkdir,rename,realpath} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {createServer} from "node:http";

const require = createRequire(import.meta.url);
const C = require("./dist/content.js");
require("./dist/library.js");
const L = globalThis.WenxuLibrary;
const E = require("./dist/export-file.js");
const root = dirname(fileURLToPath(import.meta.url));
const maxBytes = 85*1024*1024;
const maxInput = 16*1024*1024;
const portDefault = 4173;
const formats = ["html","markdown","json"];
const modes = ["stable","wx-tap","svg","web","xiumi"];
const browser = "http://127.0.0.1:";
const type = {".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".webp":"image/webp",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".gif":"image/gif",".avif":"image/avif"};
const labels = {
  "serve":"启动本地编辑器与 CLI 工作区。用 --port 指定端口，用 --workspace 指定存储文件。",
  "help --json":"返回命令、参数约定和可用区块类型。",
  "templates":"列出区块模板与整篇模板。",
  "draft list":"列出本地服务中的草稿 ID、标题、区块数。",
  "draft get --draft ID":"读取草稿和区块 ID。使用 --output PATH 保存项目 JSON。",
  "draft create --title TITLE":"创建空白草稿。可用 --template ID 创建整篇模板。",
  "draft update --draft ID --data JSON":"更新标题、作者、摘要、栏目标记、封面或 settings。",
  "import --format html --input PATH":"导入 HTML、Markdown 或 JSON。--draft ID 时追加区块。HTML 支持 --base URL，--format 默认按扩展名判断。",
  "block add --draft ID --type TYPE --data JSON":"插入区块。可用 --template ID 使用模板，--index 指定从零开始的位置。",
  "block update --draft ID --id BLOCK --data JSON":"编辑区块的文字、资源及样式。",
  "block move --draft ID --id BLOCK --index N":"移动区块到从零开始的位置。",
  "block remove --draft ID --id BLOCK":"移除指定区块。",
  "export --draft ID --output PATH":"导出 HTML。--mode stable|wx-tap|svg|web|xiumi，--fragment 仅输出正文。"
};
const help = {name:"wenxu",version:1,language:"zh-CN",commands:labels,blockTypes:C.types,
  options:{"--server":"正在运行的文序本地地址，默认 "+browser+portDefault,"--file":"离线读取 .wenxu.json 草稿。修改时同文件保存，或指定 --output。","--input":"输入文件。使用 - 从标准输入读入。","--output":"输出文件。使用 - 将内容写到标准输出。","--data":"JSON 对象。PowerShell 可使用 --data-file PATH 避免多层引号。","--data-file":"用文件传递 JSON 对象，支持 -。","--include-title":"正文包含标题和作者","--include-cover":"正文包含封面","--include-summary":"正文包含摘要。"}};

function args(values) {
  const opts = {};
  const positional = [];
  const flags = new Set(["json","fragment","include-title","include-cover","include-summary","help"]);
  const known = new Set([...flags,"port","workspace","server","file","input","output","data","data-file","draft","id","title","type","template","index","format","base","mode"]);
  for (let i=0;i<values.length;i++) {
    const item = values[i];
    if (!item.startsWith("--")) {positional.push(item);continue;}
    const [key,inline] = item.slice(2).split(/=(.*)/s,2);
    if (!known.has(key)) throw Error("未知参数 --"+key);
    if (flags.has(key)) opts[key]=inline === undefined || inline === "true";
    else {
      const v = inline ?? values[++i];
      if (!v || v.startsWith("--")) throw Error("--"+key+" 缺少参数");
      opts[key]=v;
    }
  }
  return {opts,positional};
}
const print = value => process.stdout.write(JSON.stringify(value,null,2)+"\n");
const pack = project => ({format:"wenxu-project",version:1,project});
async function output(path,value) {
  const data = typeof value === "string" ? value : JSON.stringify(value,null,2)+"\n";
  if (!path || path==="-") process.stdout.write(data);
  else await writeFile(resolve(path),data,"utf8");
}
async function input(path) {
  if (!path) throw Error("请提供输入文件");
  let raw;
  if (path==="-") {
    const chunks = [];
    let count = 0;
    for await (const chunk of process.stdin) {
      count+=chunk.length;
      if (count>maxBytes) throw Error("输入太大");
      chunks.push(chunk);
    }
    raw=Buffer.concat(chunks);
  } else raw = await readFile(resolve(path));
  if (raw.length>maxBytes) throw Error("输入太大");
  const charset = raw.subarray(0,4096).toString("ascii").match(/charset\s*=\s*["']?\s*(gb2312|gbk|gb18030|big5)/i)?.[1];
  return new TextDecoder(charset || "utf-8").decode(raw);
}
function tree(sources) {
  if (!sources.length) return [];
  const helper = resolve(root,"html_tree.py");
  const pythons = process.env.WENXU_PYTHON ? [[process.env.WENXU_PYTHON,[]]] : process.platform==="win32" ? [["python",[]],["py",["-3"]],["python3",[]]] : [["python3",[]],["python",[]]];
  for (const [cmd,flags] of pythons) {
    const result = spawnSync(cmd,[...flags,"-I",helper],{input:JSON.stringify(sources),encoding:"utf8",maxBuffer:maxBytes*2,windowsHide:true});
    if (result.error?.code==="ENOENT") continue;
    if (result.error || result.status!==0) throw Error("HTML 解析失败 "+(result.error?.message ?? (result.stderr || "").trim().split("\n").at(-1)));
    return JSON.parse(result.stdout).map(C.publicationTree);
  }
  throw Error("HTML 导入或含富文本的草稿操作需要 Python 3，可通过 WENXU_PYTHON 指定解释器路径");
}
function stickerArtwork(doc,mode) {
  if (mode==="web") return {};
  const layers=doc.blocks.flatMap(item=>item.layers ?? []);
  if (!layers.length) return {};
  const stickers=[...new Set(layers.map(layer=>layer.src))].map(src=>[src,C.stickerSvgSource(src)]).filter(([,svg])=>svg);
  const trees=tree(stickers.map(([,svg])=>svg));
  const art=new Map();
  for (const [i,[src]] of stickers.entries()) {
    const vector=C.stickerVector(trees[i]);
    if (vector) art.set(src,vector);
  }
  const linked=src=>/^(?:https:)?\/\/mmbiz\.(?:qpic|qlogo)\.cn\//i.test(src);
  const needsProcessing=layers.some(layer=>!art.has(layer.src) && !linked(layer.src));
  const note=needsProcessing?"部分贴纸仍使用原图片地址，可在文序编辑器重新导出以转换位图贴纸。":"";
  return {stickerArt:art,note};
}
function sanitized(doc) {
  const project = C.shape(doc.project ?? doc);
  const rich = [];
  for (const item of project.blocks) {
    for (const key of ["source","text","text2","label","label2","caption"]) {
      if (typeof item[key] === "string" && /[<&]/.test(item[key])) rich.push([item,key]);
    }
  }
  const trees = tree(rich.map(([item,key])=>item[key]));
  for (let i=0;i<rich.length;i++) rich[i][0][rich[i][1]]=C.sanitizeTree(trees[i]);
  return project;
}
function localDraftURL(value) {
  const url = new URL(value || (browser+portDefault));
  if (url.protocol!=="http:" || !["127.0.0.1","localhost"].includes(url.hostname) || url.username || url.password || url.pathname!=="/" || url.search || url.hash) throw Error("--server 只接受文序本地地址，例如 "+browser+portDefault);
  return new URL("/api/workspace",url).href;
}
async function api(opts, change) {
  let response;
  try {
    response=await fetch(localDraftURL(opts.server),change ? {method:"PUT",headers:{"Content-Type":"application/json","X-Wenxu-Client":"cli"},body:JSON.stringify(change)} : {});
  } catch (error) {throw Error("无法连接文序本地服务，请先运行 node wenxu.mjs serve，或使用 --file 离线操作",{cause:error});}
  if (response.status===409) throw Error("工作区刚被编辑器或其他 CLI 更新，请重新读取草稿并重试");
  if (!response.ok) throw Error("工作区请求失败（"+response.status+"）");
  const result = await response.json();
  if (!Number.isInteger(result.revision) || !Array.isArray(result.data?.docs)) throw Error("服务器不是文序工作区");
  return result;
}
function find(data,id) {
  const target = id ?? data.current;
  const doc = data.docs.find(value=>value.id===target);
  if (!doc) throw Error("找不到草稿，请用 draft list 查询 ID");
  return doc;
}
async function lookup(opts) {
  return opts.file ? sanitized(JSON.parse(await input(opts.file))) : sanitized(find((await api(opts)).data,opts.draft));
}
async function change(opts,transform) {
  if (opts.file) {
    const doc = sanitized(JSON.parse(await input(opts.file)));
    transform(doc);
    doc.updated=Date.now();
    const corrected=sanitized(doc);
    await output(opts.output ?? opts.file,pack(corrected));
    return corrected;
  }
  const snapshot=await api(opts);
  const doc=find(snapshot.data,opts.draft);
  const project=sanitized(doc);
  transform(project);
  project.updated=Date.now();
  const corrected=sanitized(project);
  snapshot.data.docs[snapshot.data.docs.indexOf(doc)]=corrected;
  snapshot.data.current=corrected.id;
  await api(opts,snapshot);
  await output(opts.output,pack(corrected));
  return corrected;
}
async function create(opts,doc) {
  if (!opts.output) {
    const snapshot=await api(opts);
    snapshot.data.docs.unshift(doc);
    snapshot.data.current=doc.id;
    await api(opts,snapshot);
  }
  await output(opts.output,pack(doc));
}
function bodyId(doc,id) {
  const index = doc.blocks.findIndex(item=>item.id===id);
  if (index<0) throw Error("找不到区块 ID，请先使用 draft get 查看");
  return index;
}
const pos = (v,length) => {
  if (v === undefined) return length;
  const index=Number(v);
  if (!Number.isInteger(index)||index<0||index>length) throw Error("--index 需要是 0 至 "+length+" 的整数");
  return index;
};
async function payload(opts) {
  const value=JSON.parse(opts["data-file"] ? await input(opts["data-file"]) : (opts.data ?? "{}"));
  if (!value || Array.isArray(value) || typeof value!=="object") throw Error("区块或草稿数据需要是 JSON 对象");
  return value;
}
async function embedded(doc) {
  const assets = new Map();
  for (const asset of L.builtin) {
    const path = resolve(root,"dist",asset.src);
    const content = await readFile(path);
    assets.set(asset.src,"data:"+type[extname(path)]+";base64,"+content.toString("base64"));
  }
  return C.relocate(doc,url=>assets.get(url) ?? url);
}
function json(response,status,data) {
  response.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
  response.end(JSON.stringify(data));
}
function validState(body) {
  return body && Number.isInteger(body.revision) && body.data && Array.isArray(body.data.docs) && Array.isArray(body.data.assets) && Array.isArray(body.data.favorites) && body.data.docs.length<=2000;
}
async function serve(opts) {
  const port=opts.port===undefined ? portDefault : Number(opts.port);
  if (!Number.isInteger(port)||port<0||port>65535) throw Error("端口需要是 0 至 65535 的整数");
  const workspace=resolve(opts.workspace ?? resolve(root,".wenxu","workspace.json"));
  const base=await realpath(resolve(root,"dist"));
  const basePath=base+sep;
  let record={revision:0,data:{docs:[],current:null,assets:[],favorites:[]}};
  try {
    const existing=JSON.parse(await readFile(workspace,"utf8"));
    if (!validState(existing)) throw Error("工作区文件格式无效");
    record=existing;
  } catch (error) {if (error.code!=="ENOENT") throw error;}
  let queue=Promise.resolve();
  const server=createServer(async (request,response)=>{
    try {
      const expected="127.0.0.1:"+server.address().port;
      if (![expected,"localhost:"+server.address().port].includes(request.headers.host)) {json(response,403,{error:"Host rejected"});return;}
      const path=new URL(request.url,"http://"+expected).pathname;
      if (path==="/api/workspace") {
        if (request.method==="GET") {json(response,200,record);return;}
        const origin=request.headers.origin;
        if (request.method!=="PUT" || !["studio","cli"].includes(request.headers["x-wenxu-client"]) || !request.headers["content-type"]?.startsWith("application/json") || origin && !["http://"+expected,"http://localhost:"+server.address().port].includes(origin)) {
          json(response,403,{error:"Workspace client rejected"});return;
        }
        const parts=[];
        let size=0;
        for await (const chunk of request) {
          size+=chunk.length;
          if (size>maxBytes) {json(response,413,{error:"Workspace too large"});return;}
          parts.push(chunk);
        }
        let body;
        try {body=JSON.parse(Buffer.concat(parts).toString("utf8"));} catch {json(response,400,{error:"Invalid JSON"});return;}
        if (!validState(body)) {json(response,400,{error:"Invalid workspace data"});return;}
        const save=queue.then(async()=>{
          if (body.revision!==record.revision) {json(response,409,{revision:record.revision});return;}
          const next={revision:record.revision+1,data:body.data};
          await mkdir(dirname(workspace),{recursive:true});
          const temporary=workspace+"."+process.pid+".tmp";
          await writeFile(temporary,JSON.stringify(next),"utf8");
          await rename(temporary,workspace);
          record=next;
          json(response,200,{revision:record.revision});
        });
        queue=save.catch(()=>{});
        await save;
        return;
      }
      if (!["GET","HEAD"].includes(request.method)) {json(response,405,{error:"Bad method"});return;}
      const route=path==="/" ? "/index.html" : decodeURIComponent(path);
      const extension=extname(route).toLowerCase();
      if (!type[extension]) {json(response,404,{error:"Not found"});return;}
      const target=resolve(base,"."+route);
      if (!target.startsWith(basePath)) {json(response,404,{error:"Not found"});return;}
      const file=await realpath(target);
      if (!file.startsWith(basePath)) {json(response,404,{error:"Not found"});return;}
      const content=await readFile(file);
      response.writeHead(200,{"Content-Type":type[extension],"Content-Length":content.length,"Cache-Control":"no-cache","X-Content-Type-Options":"nosniff"});
      response.end(request.method==="HEAD"?undefined:content);
    } catch(error) {
      if (!response.headersSent) json(response,error.code==="ENOENT"?404:500,{error:error.code==="ENOENT"?"Not found":"Workspace error"});
      if (error.code!=="ENOENT") process.stderr.write(error.message+"\n");
    }
  });
  await new Promise((resolveListen,reject)=>{server.once("error",reject);server.listen(port,"127.0.0.1",resolveListen);});
  print({url:browser+server.address().port,workspace});
}
async function main() {
  const {opts,positional}=args(process.argv.slice(2));
  const [top,sub]=positional;
  if (top==="help" || !top || opts.help) {
    if (opts.json) print(help);
    else process.stdout.write("文序 CLI\n\n"+Object.entries(labels).map(([name,description])=>"node wenxu.mjs "+name+"\n  "+description).join("\n\n")+"\n");
  } else if (top==="serve") await serve(opts);
  else if (top==="templates") print({blocks:L.list.map(({id,name,type,category})=>({id,name,type,category})),articles:L.editions.map(({id,name})=>({id,name}))});
  else if (top==="draft" && sub==="list") print((await api(opts)).data.docs.map(doc=>({id:doc.id,title:doc.title,blocks:doc.blocks.length,updated:doc.updated})));
  else if (top==="draft" && sub==="get") await output(opts.output,pack(await lookup(opts)));
  else if (top==="draft" && sub==="create") {
    const doc=opts.template ? L.makeEdition(opts.template) : C.blank();
    if (opts.title) doc.title=C.text(opts.title,160);
    await create(opts,doc);
  } else if (top==="draft" && sub==="update") {
    const data=await payload(opts);
    await change(opts,doc=>{
      for (const field of ["title","author","summary","cover","kicker"]) if (Object.hasOwn(data,field)) doc[field]=data[field];
      if (data.settings) doc.settings={...doc.settings,...data.settings};
    });
  } else if (top==="import") {
    const source=await input(opts.input);
    const extension=extname(opts.input).toLowerCase();
    const format=opts.format ?? (extension===".json"?"json":[".md",".markdown",".txt"].includes(extension)?"markdown":"html");
    if (!formats.includes(format)) throw Error("--format 使用 html、markdown 或 json");
    if (source.length>maxInput) throw Error("单次导入请使用小于 16 MB 的文件");
    if (opts.base && !/^https?:\/\//i.test(opts.base)) throw Error("--base 必须是完整的 HTTP(S) 网页地址");
    let doc;
    if (format==="html") {
      const parsed=C.importTree(tree([source])[0],{base:opts.base,title:opts.input==="-"?"":basename(opts.input,extension)});
      doc=parsed.project;
      process.stderr.write(JSON.stringify(parsed.report)+"\n");
    } else if (format==="markdown") doc=C.markdown(source);
    else doc=sanitized(JSON.parse(source));
    if (!doc.blocks.length && format!=="json") throw Error("没有找到可导入的正文");
    if (opts.title) doc.title=C.text(opts.title,160);
    if (opts.draft || opts.file) await change(opts,active=>{active.blocks.push(...doc.blocks.map(item=>({...item,id:C.uid()})));});
    else await create(opts,{...doc,id:C.uid(),updated:Date.now()});
  } else if (top==="block" && ["add","update","move","remove"].includes(sub)) {
    const values=await payload(opts);
    await change(opts,doc=>{
      if (sub==="add") {
        const sample=opts.template ? L.list.find(item=>item.id===opts.template) : undefined;
        if (opts.template&&!sample) throw Error("找不到模板，请使用 templates 查看");
        const template=C.block(sample?.type ?? opts.type,{...sample?.values,...values});
        template.id=C.uid();
        template.type=sample?.type ?? opts.type;
        doc.blocks.splice(pos(opts.index,doc.blocks.length),0,template);
        return;
      }
      const index=bodyId(doc,opts.id);
      if (sub==="update") {
        const current=doc.blocks[index];
        doc.blocks[index]={...current,...values,id:current.id,type:current.type,style:{...current.style,...values.style}};
      } else if (sub==="remove") doc.blocks.splice(index,1);
      else {
        const target=pos(opts.index,doc.blocks.length-1);
        const [item]=doc.blocks.splice(index,1);
        doc.blocks.splice(target,0,item);
      }
    });
  } else if (top==="export") {
    const mode=opts.mode ?? "stable";
    if (!modes.includes(mode)) throw Error("--mode 使用 stable、wx-tap、svg、web 或 xiumi");
    const doc=await embedded(await lookup(opts));
    const options={mode,includeTitle:Boolean(opts["include-title"]),includeCover:Boolean(opts["include-cover"]),includeSummary:Boolean(opts["include-summary"]),...stickerArtwork(doc,mode)};
    if (mode==="xiumi") {
      const source=C.xiumiSource(tree([C.article(doc,options)])[0]);
      await output(opts.output,opts.fragment ? source : E.xiumiFile(source,doc.title));
    } else {
      await output(opts.output,opts.fragment ? C.article(doc,options) : E.file(doc,options));
    }
  } else throw Error("找不到该命令，请运行 node wenxu.mjs help");
}
main().catch(error=>{process.stderr.write("文序 CLI · "+error.message+"\n");process.exitCode=1;});
