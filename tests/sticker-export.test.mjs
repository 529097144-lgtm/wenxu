import assert from "node:assert/strict";
import test from "node:test";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import C from "../dist/content.js";

const cli=fileURLToPath(new URL("../wenxu.mjs",import.meta.url));
const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 20" fill="#5a7264"><path d="M1 18 L12 2 L23 18 Z"/></svg>';
const src="data:image/svg+xml;base64,"+Buffer.from(svg).toString("base64");

test("both clipboard export modes emit inline vector stickers around editable text",()=>{
  const project=C.blank("贴纸");
  project.blocks.push(C.block("heading",{text:"一行原始标题",layers:[
    C.sticker({name:"文字下方",src,depth:"back",x:31,y:45,width:22,rotate:-12,opacity:67}),
    C.sticker({name:"文字上方",src,depth:"front",x:73,y:58,width:30})
  ]}));
  project.blocks.push(C.block("stickers",{stageHeight:145,layers:[C.sticker({name:"独立贴纸",src})]}));
  project.blocks.push(C.block("fold",{label:"点击展开",text:"互动原文"}));
  for (const mode of ["stable","svg"]) {
    const exported=spawnSync(process.execPath,[cli,"export","--file=-","--fragment","--mode="+mode],{input:JSON.stringify(project),encoding:"utf8"});
    assert.equal(exported.status,0,exported.stderr);
    const body=exported.stdout;
    assert.doesNotMatch(body,/data:image|<script/);
    assert.equal((body.match(/<path d="M1 18/g)||[]).length,3);
    assert.match(body,/aria-label="文字下方" opacity="0\.67" pointer-events="none" transform="translate\(116\.25 14\.616\) rotate\(-12\) scale\(3\.4375\)/);
    assert.match(body,/aria-label="文字上方" opacity="1" pointer-events="none" transform="translate\(273\.75 -13\.6416\)/);
    assert.doesNotMatch(body,/position:absolute|z-index|top:45%|left:31%/);
    assert.ok(body.indexOf('aria-label="文字下方"')<body.indexOf("一行原始标题"));
    assert.ok(body.indexOf("一行原始标题")<body.indexOf('aria-label="文字上方"'));
    assert.match(body,/viewBox="0 0 375 145"[^>]*><g role="img" aria-label="独立贴纸"/);
    if (mode==="svg") assert.match(body,/<set attributeName="height"/);
  }
});

test("browser-measured overlays stay with each block and export title art in flow",()=>{
  const project=C.blank("贴纸");
  const first=C.block("html",{source:'<article><h1>文章开头</h1><p>正文测试</p></article>',layers:[
    C.sticker({name:"进口文章贴纸",src,x:20,y:75,width:20}),
  ]});
  project.blocks.push(first,C.block("heading",{variant:"leaf",text:"后面的小标题"}));
  const art=new Map([[src,{viewBox:"0 0 24 20",source:'<path d="M1 18 L12 2 L23 18 Z"/>'}]]);
  const html=C.article(project,{mode:"svg",stickerArt:art,stickerLayout:new Map([[first.id,{width:340,height:640}]])});
  assert.match(html,/height:0;line-height:0;font-size:0;overflow:visible"><svg[^>]* viewBox="0 0 340 1" overflow="visible"[^>]*><g[^>]*translate\(68 -160\)/);
  assert.ok(html.indexOf("进口文章贴纸")<html.indexOf("后面的小标题"));
  assert.doesNotMatch(html,/position:absolute/);
});

test("import extracts the article from both current and older Codex copy pages",()=>{
  for (const marker of [" data-wenxu-body",""]) {
    const page='<html><head><title>你好，我是 Codex · 公众号发布稿</title></head><body>'
      +'<header>公众号发布稿工具栏</header><main><div><article id="article"'+marker+' style="color:#19344a">'
      +'<h1>文章开头</h1><p>正文测试</p></article></div><p>查看浏览器互动版</p></main>'
      +'<dialog><p>已选中可粘贴的正文。请按 Ctrl+C 或 ⌘C。</p></dialog></body></html>';
    const imported=spawnSync(process.execPath,[cli,"import","--format=html","--input=-","--output=-"],{input:page,encoding:"utf8"});
    assert.equal(imported.status,0,imported.stderr);
    const {project}=JSON.parse(imported.stdout);
    assert.equal(project.blocks.length,1);
    assert.match(project.blocks[0].source,/<article style="color:#19344a"><h1>文章开头<\/h1><p>正文测试<\/p><\/article>/);
    assert.doesNotMatch(JSON.stringify(project.blocks),/已选中|工具栏|浏览器互动版/);
  }
});

test("standalone sticker vectors reject external references and executable attributes",()=>{
  const base={name:"svg",attrs:{viewbox:"0 0 24 20"},children:[]};
  for (const child of [
    {name:"image",attrs:{href:"https://example.com/foo"},children:[]},
    {name:"rect",attrs:{onclick:"alert(1)"},children:[]},
    {name:"path",attrs:{fill:"url(#gradient)"},children:[]}
  ]) assert.equal(C.stickerVector({children:[{...base,children:[child]}]}),null);
});

test("existing imported stickers are embedded in their chosen SVG, not after an expanding block",()=>{
  const doc=C.blank("标题贴纸");
  const layer=C.sticker({name:"小花",src,x:8.3,y:9.2,width:25});
  const item=C.block("html",{source:'<h1><svg viewBox="0 0 720 291"><rect width="720" height="291"></rect><path d="M1 0H20"></path></svg></h1><svg height="66"><set attributeName="height" to="150" begin="click"></set></svg>',layers:[layer]});
  doc.blocks.push(item);
  const art=new Map([[src,{viewBox:"0 0 24 20",source:'<path d="M1 18 L12 2 L23 18 Z"/>'}]]);
  const anchors=new Map([[item.id,new Map([[layer.id,{index:0,x:59.76,y:234.04,width:180}]])]]);
  const markup=C.article(doc,{mode:"svg",stickerArt:art,stickerAnchors:anchors});
  assert.match(markup,/<h1><svg[^>]*viewBox="0 0 720 291"[^>]*>.*aria-label="小花"[^>]*translate\(59\.76 234\.04\).*<\/svg><\/h1><svg height="66">/);
  assert.doesNotMatch(markup,/height:0|overflow:visible|<img /);
  assert.equal((markup.match(/aria-label="小花"/g) ?? []).length,1);
});
