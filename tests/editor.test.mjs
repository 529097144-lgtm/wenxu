
import assert from "node:assert/strict";
import {test} from "node:test";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";

const require=createRequire(import.meta.url);
const C=require("../dist/content.js");
const {file}=require("../dist/export-file.js");
const cli=fileURLToPath(new URL("../wenxu.mjs",import.meta.url));
const remote="https://example.com/image.png";

test("HTML import preserves layout, resolves relative resources and keeps SMIL",()=>{
  const source='<html><head><title>导入测试</title><base href="https://example.com/articles/"></head><body><section style="padding:15px;background:#eef3ed"><table><tr><td colspan="2">内容</td></tr></table><img src="cover.jpg" onerror="untrusted()"><svg viewBox="0 0 60 20"><rect width="60" height="20" role="button" tabindex="0" style="touch-action:manipulation"><animate attributeName="opacity" dur="2s" values="1;.5;1" begin="touchstart; click; load"/></rect></svg><script>untrusted()</script></section></body></html>';
  const result=spawnSync(process.execPath,[cli,"import","--format=html","--input=-","--output=-"],{encoding:"utf8",input:source});
  assert.equal(result.status,0,result.stderr);
  const {project}=JSON.parse(result.stdout);
  const markup=project.blocks[0].source;
  assert.equal(project.title,"导入测试");
  assert.match(markup,/padding:15px/);
  assert.match(markup,/<td colspan="2">内容/);
  assert.match(markup,/src="https:\/\/example\.com\/articles\/cover\.jpg"/);
  assert.match(markup,/<animate attributeName="opacity"/);
  assert.match(markup,/begin="touchstart;click"/);
  assert.match(markup,/tabindex="0"/);
  assert.match(markup,/touch-action:manipulation/);
  assert.doesNotMatch(markup,/untrusted|onerror|<script/);
});
test("image interactions have unique alphanumeric event targets and static mode includes all pictures",()=>{
  const doc=C.blank("交互");
  for(const variant of ["transform","expand","switch"]) doc.blocks.push(C.block("imagefx",{variant,images:[remote,remote.replace("image","next")]}));
  const interactive=C.article(doc,{mode:"svg"});
  const targets=[...interactive.matchAll(/begin="([^"]+)\.click"/g)].map(match=>match[1]);
  const ids=[...interactive.matchAll(/ id="([^"]+)"/g)].map(match=>match[1]);
  assert.ok(targets.length>10);
  assert.ok(targets.every(id=>/^[a-z]\w*$/i.test(id) && ids.includes(id)));
  assert.equal(new Set(ids).size,ids.length);
  assert.match(interactive,/attributeName="height" to="404"/);
  assert.match(interactive,/<animate attributeName="opacity"/);
  const stable=C.article(doc,{mode:"stable"});
  assert.equal([...stable.matchAll(/<img /g)].length,6);
  assert.doesNotMatch(stable,/<set |<animate/);
});
test("stickers are retained in the project and emitted in their own inline layers",()=>{
  const doc=C.blank("贴纸测试");
  doc.blocks.push(C.block("paragraph",{text:"正文",layers:[
    {name:"底层",src:remote,depth:"back",x:72.5,y:30,width:18,rotate:-17,opacity:70},
    {name:"前景",src:remote,depth:"front",x:35,y:55,width:20}
  ]}));
  const restored=C.shape(doc);
  assert.equal(restored.blocks[0].layers[0].x,72.5);
  const exported=file(restored,{mode:"stable",includeTitle:false});
  assert.match(exported,/data-wenxu-body/);
  assert.match(exported,/复制公众号正文/);
  assert.match(exported,/left:72\.5%[^"]*rotate\(-17deg\);opacity:0\.7;z-index:1/);
  assert.match(exported,/left:35%[^"]*z-index:37/);
  assert.match(exported,/setData\("text\/html"/);
  assert.match(exported,/setData\("text\/plain"/);
  assert.doesNotMatch(C.article(restored,{mode:"stable"}),/copy-bar|<script/);
});

