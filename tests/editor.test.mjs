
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
test("web image interactions keep their event targets and static mode includes all pictures",()=>{
  const doc=C.blank("交互");
  for(const variant of ["transform","expand","switch","swipe"]) doc.blocks.push(C.block("imagefx",{variant,images:[remote,remote.replace("image","next")]}));
  const interactive=C.article(doc,{mode:"svg"});
  const targets=[...interactive.matchAll(/begin="([^"]+)"/g)].flatMap(match=>match[1].split(";")).map(event=>event.split(".")[0]);
  const ids=[...interactive.matchAll(/ id="([^"]+)"/g)].map(match=>match[1]);
  assert.ok(targets.length>10);
  assert.ok(targets.every(id=>/^[a-z]\w*$/i.test(id) && ids.includes(id)));
  assert.equal(new Set(ids).size,ids.length);
  assert.match(interactive,/attributeName="height" to="404"/);
  assert.match(interactive,/<animate attributeName="opacity"/);
  assert.match(interactive,/begin="wx[a-z0-9]+\.touchstart;wx[a-z0-9]+\.click"/i);
  assert.match(interactive,/data-wenxu-swipe="true"[^>]+overflow-x:auto/);
  assert.doesNotMatch(interactive,/<script/);
  const stable=C.article(doc,{mode:"stable"});
  assert.equal([...stable.matchAll(/<img /g)].length,8);
  assert.doesNotMatch(stable,/<set |<animate/);
});
test("the last click restarts the first of three frames and export enhancements stay outside the copy zone",()=>{
  const doc=C.blank("三幅图");
  const images=[remote,remote.replace("image","next"),remote.replace("image","third")];
  doc.blocks.push(C.block("imagefx",{variant:"switch",images}));
  const body=C.article(doc,{mode:"svg"});
  const hits=[...body.matchAll(/<rect id="([^"]+)" data-wenxu-next="true"/g)].map(match=>match[1]);
  assert.equal(hits.length,3);
  assert.match(body,new RegExp('attributeName="x" values="720;0" begin="'+hits[2]+'\\.touchstart;'+hits[2]+'\\.click"'));
  assert.doesNotMatch(body,/restart="never"|<script/);
  const exported=file(doc,{mode:"svg"});
  const article=exported.match(/<main class="sheet" data-wenxu-body>([\s\S]*?)<\/main>/)[1];
  assert.match(exported,/enableImageGestures/);
  assert.doesNotMatch(article,/enableImageGestures|<script/);
});
test("公众号 tap-through uses local click events, including after HTML round-trip",()=>{
  const doc=C.blank("三幅图");
  const images=[remote,remote.replace("image","next"),remote.replace("image","third")];
  doc.blocks.push(C.block("imagefx",{variant:"switch",images,trigger:"bottom"}));
  const exported=C.article(doc,{mode:"wx-tap"});
  const original=C.article(doc,{mode:"web"});
  const upgraded=C.publicationLoops(original);
  for (const markup of [exported,upgraded]) {
    assert.equal((markup.match(/begin="click"/g) ?? []).length,2);
    assert.equal((markup.match(/data-wenxu-next="true"/g) ?? []).length,2);
    assert.equal((markup.match(/<image /g) ?? []).length,3);
    assert.equal((markup.match(/data-wenxu-next="true" x="0" y="137"/g) ?? []).length,2);
    assert.doesNotMatch(markup,/ id=|\.touchstart|\.click|<script/);
  }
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


test("HTML disclosure stays editable and exports as a clickable SVG without replacing it with a GIF",()=>{
  const source='<details open><summary>点击查看</summary><p>导入的正文</p></details><p><img src="https://example.com/loop.gif"></p>';
  const result=spawnSync(process.execPath,[cli,"import","--format=html","--input=-","--output=-"],{encoding:"utf8",input:source});
  assert.equal(result.status,0,result.stderr);
  const {project}=JSON.parse(result.stdout);
  assert.equal(project.blocks[0].type,"html");
  assert.match(C.article(project,{mode:"web"}),/<details open><summary>点击查看/);
  const interactive=C.article(project,{mode:"svg"});
  assert.match(interactive,/<svg [^>]*height="96"/);
  assert.match(interactive,/begin="[^"]+\.click"/);
  assert.match(interactive,/导入的正文/);
  const stable=C.article(project,{mode:"stable"});
  assert.match(stable,/导入的正文/);
  assert.match(stable,/loop\.gif/);
  assert.doesNotMatch(stable,/<details|<set /);
});
test("rich imported disclosure keeps its original image and link instead of flattening contents",()=>{
  const project=C.blank("富文本");
  project.blocks.push(C.block("html",{source:'<details><summary>查看图文</summary><p><a href="https://example.com">原文</a></p><img src="https://example.com/image.png"></details>'}));
  const html=C.article(project,{mode:"svg"});
  assert.match(html,/<details>/);
  assert.match(html,/<a href=/);
  assert.match(html,/image\.png/);
});

test("matching imported H1 is not duplicated in phone preview or export",()=>{
  const project=C.blank("验收样稿");
  project.blocks.push(C.block("html",{source:'<h1 style="color:#346b84">验收样稿</h1>'}));
  const same=C.page(project,{mode:"web",includeTitle:true});
  assert.equal([...same.matchAll(/<h1\b/g)].length,1);
  assert.match(same,/<h1 style="color:#346b84">验收样稿/);
  project.title="新文章标题";
  const edited=C.page(project,{mode:"web",includeTitle:true});
  assert.match(edited,/新文章标题/);
  assert.match(edited,/验收样稿/);
});
