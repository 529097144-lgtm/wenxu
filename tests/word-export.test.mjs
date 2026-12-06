import test from "node:test";
import assert from "node:assert/strict";
import C from "../dist/content.js";

test("Word rendering expands native folds and includes every image in an interaction",()=>{
  const doc=C.blank("Word 测试");
  doc.blocks.push(
    C.block("fold",{label:"流程",text:"展开后的正文"}),
    C.block("imagefx",{variant:"switch",images:["https://example.org/first.png","https://example.org/second.png"]}),
    C.block("heading",{variant:"leaf",text:"仍可编辑的标题"})
  );
  const body=C.article(doc,{mode:"word"});
  assert.match(body,/展开后的正文/);
  assert.match(body,/<img src="https:\/\/example\.org\/first\.png"/);
  assert.match(body,/<img src="https:\/\/example\.org\/second\.png"/);
  assert.match(body,/<h2[^>]*background:#cbe9f2[^>]*>仍可编辑的标题<\/h2>/);
  assert.doesNotMatch(body,/<svg|<details/);
});

test("Word renderer passes imported SVG frames through to the static media converter",()=>{
  const doc=C.blank("导入");
  const frames=C.tapThroughFrames(["<circle cx=\"20\" cy=\"20\" r=\"8\"></circle>","<rect width=\"80\" height=\"35\"></rect>"],{width:80,height:35});
  const svg='<svg viewBox="0 0 80 35" data-wenxu-loop="true">'+frames+'</svg>';
  doc.blocks.push(C.block("html",{source:svg}),C.block("svg",{source:svg}));
  const body=C.article(doc,{mode:"word"});
  assert.equal((body.match(/data-wenxu-tap-frame="true"/g) ?? []).length,2);
  assert.match(body,/<animateTransform [^>]*begin="click"/);
});
