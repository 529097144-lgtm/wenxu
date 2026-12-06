
import {createInterface} from "node:readline";
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";

const cli = fileURLToPath(new URL("./wenxu.mjs",import.meta.url));
const server = process.env.WENXU_SERVER ?? "http://127.0.0.1:4173";
const versions = ["2025-11-25","2025-06-18","2025-03-26","2024-11-05"];
const str = description => ({type:"string",minLength:1,description});
const id = str("文序草稿 ID。通过 wenxu_list_drafts 获取。");
const block = str("文序区块 ID。通过 wenxu_get_draft 获取。");
const data = {type:"object",description:"文序草稿或区块字段，例如 text、label、style，也支持 HTML 富文本。"};
const index = {type:"integer",minimum:0,description:"从 0 开始的位置。"};
const tools = new Map();
function tool(name,description,properties,required,command,readOnlyHint = false) {
  tools.set(name,{schema:{name,description,inputSchema:{type:"object",properties,required,additionalProperties:false},annotations:{readOnlyHint,openWorldHint:false}},command});
}
const flag = (name,value) => value===undefined ? [] : ["--"+name+"="+value];
tool("wenxu_list_drafts","列出文序本地工作区里的草稿。",{},[],()=>({args:["draft","list"]}),true);
tool("wenxu_templates","列出文序支持的区块模板和整篇模板。",{},[],()=>({args:["templates"]}),true);
tool("wenxu_get_draft","读取文序草稿、元信息及区块结构。",{draft:id},["draft"],p=>({args:["draft","get",...flag("draft",p.draft)]}),true);
tool("wenxu_create_draft","创建文序草稿，或以整篇模板为起点。",{title:str("文章标题"),template:str("可选整篇模板 ID")},[],p=>({args:["draft","create",...flag("title",p.title),...flag("template",p.template)]}));
tool("wenxu_import_html","把 HTML 导入为新草稿，或追加到指定草稿。",{html:str("HTML 源码，可以包含内联样式、图片、表格和 SVG"),draft:id,base:str("用于解析相对资源的原始网页完整地址"),title:str("新草稿标题")},["html"],p=>({args:["import","--format=html","--input=-",...flag("draft",p.draft),...flag("base",p.base),...flag("title",p.title)],stdin:p.html}));
tool("wenxu_update_draft","修改标题、作者、摘要、封面和主题设置。",{draft:id,data},["draft","data"],p=>({args:["draft","update",...flag("draft",p.draft),"--data-file=-"],stdin:JSON.stringify(p.data)}));
tool("wenxu_add_block","插入指定类型或模板的区块。",{draft:id,type:str("区块类型，例如 paragraph、fold、svg 或 html"),template:str("区块模板 ID"),index,data},["draft"],p=>({args:["block","add",...flag("draft",p.draft),...flag("type",p.type),...flag("template",p.template),...flag("index",p.index),"--data-file=-"],stdin:JSON.stringify(p.data ?? {})}));
tool("wenxu_update_block","修改指定区块的内容或样式。",{draft:id,block,data},["draft","block","data"],p=>({args:["block","update",...flag("draft",p.draft),...flag("id",p.block),"--data-file=-"],stdin:JSON.stringify(p.data)}));
tool("wenxu_move_block","调整文章中区块的顺序。",{draft:id,block,index},["draft","block","index"],p=>({args:["block","move",...flag("draft",p.draft),...flag("id",p.block),...flag("index",p.index)]}));
tool("wenxu_export_html","生成公众号或秀米导入所需的 HTML。",{draft:id,mode:{type:"string",enum:["stable","wx-tap","svg","web","xiumi"],description:"stable 用于公众号静态，wx-tap 用于公众号逐张点击，svg 保留循环互动，web 用于独立网页，xiumi 用于秀米的 HTML 代码导入。"},fragment:{type:"boolean",description:"只生成正文 HTML 片段"},include_title:{type:"boolean",description:"在正文包含标题"}},["draft"],p=>({args:["export",...flag("draft",p.draft),...flag("mode",p.mode),...(p.fragment?["--fragment"]:[]),...(p.include_title?["--include-title"]:[])]}),true);

function valid(schema,params) {
  if (!params || typeof params!=="object" || Array.isArray(params)) return false;
  if (schema.required.some(key=>!Object.hasOwn(params,key))) return false;
  return Object.entries(params).every(([key,value])=>{
    const props=schema.properties[key];
    if (!props) return false;
    if (props.enum && !props.enum.includes(value)) return false;
    if (props.type==="integer") return Number.isInteger(value)&&value>=props.minimum;
    if (props.type==="object") return value && typeof value==="object" && !Array.isArray(value);
    return typeof value===props.type && (props.type!=="string" || value.length>0);
  });
}
function run({args,stdin}) {
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[cli,...args,"--server="+server],{windowsHide:true,stdio:["pipe","pipe","pipe"]});
    let stdout="";
    let stderr="";
    const timer=setTimeout(()=>child.kill(),60000);
    child.stdout.setEncoding("utf8").on("data",text=>{
      stdout+=text;
      if (stdout.length>20*1024*1024) {child.kill();reject(Error("返回内容超过 20 MB，请使用 CLI 写入文件。"));}
    });
    child.stderr.setEncoding("utf8").on("data",text=>stderr=(stderr+text).slice(-12000));
    child.stdin.on("error",()=>{});
    child.on("error",error=>{clearTimeout(timer);reject(error);});
    child.on("close",code=>{
      clearTimeout(timer);
      if (code===0) resolve(stdout);
      else reject(Error(stderr.trim() || "文序 CLI 超时或执行失败"));
    });
    child.stdin.end(stdin);
  });
}
const send = value => process.stdout.write(JSON.stringify(value)+"\n");
const success = (id,result) => send({jsonrpc:"2.0",id,result});
const failure = (id,code,message) => send({jsonrpc:"2.0",id,error:{code,message}});
const text = message => [{type:"text",text:message}];
async function handle(line) {
  let message;
  try {message=JSON.parse(line);}
  catch {failure(null,-32700,"Invalid JSON");return;}
  if (message?.jsonrpc!=="2.0" || typeof message.method!=="string") {failure(message?.id ?? null,-32600,"Invalid request");return;}
  if (!Object.hasOwn(message,"id")) return;
  const {id,method,params={}}=message;
  if (method==="initialize") {
    const version=versions.includes(params.protocolVersion)?params.protocolVersion:versions[0];
    success(id,{protocolVersion:version,capabilities:{tools:{}},serverInfo:{name:"wenxu",version:"1.0.0"}});
  } else if (method==="ping") success(id,{});
  else if (method==="tools/list") success(id,{tools:[...tools.values()].map(item=>item.schema)});
  else if (method==="tools/call") {
    const tool=tools.get(params.name);
    const values=params.arguments ?? {};
    if (!tool || !valid(tool.schema.inputSchema,values)) {failure(id,-32602,"Unknown tool or invalid tool arguments");return;}
    try {success(id,{content:text(await run(tool.command(values)))});}
    catch (error) {success(id,{isError:true,content:text(error.message)});}
  } else failure(id,-32601,"Method not found");
}
const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
for await (const line of lines) {
  if (line.trim()) await handle(line);
}
