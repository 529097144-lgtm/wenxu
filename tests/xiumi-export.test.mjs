import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import C from "../dist/content.js";

const cli=fileURLToPath(new URL("../wenxu.mjs",import.meta.url));
const pix="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNg+A8AAQUBAScY42YAAAAASUVORK5CYII=";
test("Xiumi source export keeps editable text, inline styling, images, links, and SVG timing",()=>{
  const doc=C.blank("秀米导入");
  doc.blocks.push(C.block("paragraph",{text:"文序原生正文"}));
  doc.blocks.push(C.block("html",{source:
    '<article style="color:#183d50;text-align:center;background-image:url('+pix+')"><h2>可编辑标题</h2>'
    +'<div><p>正文<strong>粗体</strong><a href="https://example.org/image">链接</a></p>'
    +'<img src="'+pix+'" alt="插图"><svg viewBox="0 0 100 50"><rect width="100" height="50">'
    +'<animate attributeName="opacity" from="0" to="1" dur=".4s" begin="click"></animate></rect></svg>'
    +'<script>document.body.textContent = "removed";</script></div></article>'
  }));
  const args=[cli,"export","--file=-","--mode=xiumi"];
  const source=spawnSync(process.execPath,args,{input:JSON.stringify(doc),encoding:"utf8"});
  assert.equal(source.status,0,source.stderr);
  assert.match(source.stdout,/<title>秀米导入<\/title>/);
  assert.match(source.stdout,/<p style="margin:0;[^"]*">文序原生正文<\/p>/);
  assert.match(source.stdout,/<h2 style="[^"]*color:#183d50[^"]*">可编辑标题<\/h2>/);
  assert.match(source.stdout,/<p style="[^"]*text-align:center[^"]*">正文<strong>粗体<\/strong><a href="https:\/\/example.org\/image">链接<\/a><\/p>/);
  assert.match(source.stdout,/<img src="data:image\/png;base64,[^"]+" alt="插图" style="max-width:100%;height:auto">/);
  assert.match(source.stdout,/<svg[^>]* viewBox="0 0 100 50"/);
  assert.match(source.stdout,/<animate[^>]*\bbegin="click"/);
  assert.match(source.stdout,/background-image:url\(&quot;data:image\/png;base64,/);
  assert.doesNotMatch(source.stdout,/copy-bar|<script|<article|<div/);

  const fragment=spawnSync(process.execPath,[...args,"--fragment"],{input:JSON.stringify(doc),encoding:"utf8"});
  assert.equal(fragment.status,0,fragment.stderr);
  assert.match(fragment.stdout,/^<section/);
  assert.doesNotMatch(fragment.stdout,/<html|<head|<body/);
});
