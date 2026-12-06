import assert from "node:assert/strict";
import test from "node:test";
import C from "../dist/content.js";
import "../dist/library.js";

test("frame templates start empty and a marked HTML frame imports as a fillable image",()=>{
  const templates=globalThis.WenxuLibrary.list.filter(item=>item.mini==="photo-frame");
  assert.equal(templates.length,4);
  for (const item of templates) assert.equal(C.block(item.type,item.values).src,"");
  const {project}=C.importTree({children:[
    {name:"section",attrs:{"data-wenxu-frame":"postcard","data-wenxu-ratio":"square"},children:[{text:"\n"}]},
    {name:"p",attrs:{},children:[{text:"Keep this text"}]}
  ]});
  assert.equal(project.blocks[0].type,"image");
  assert.equal(project.blocks[0].frame,"postcard");
  assert.equal(project.blocks[0].ratio,"square");
  assert.equal(project.blocks[0].src,"");
  assert.equal(project.blocks[1].source,"<p>Keep this text</p>");
});

test("frame width, crop and layer depth survive a draft save and inline article export",()=>{
  const source=C.blank("Frames");
  source.blocks.push(C.block("image",{
    src:"https://example.com/photo.png",frame:"ink",ratio:"square",frameWidth:67.5,cropX:24,cropY:73,cropZoom:145,
    layers:[{src:"https://example.com/back.svg",depth:"back"},{src:"https://example.com/front.svg",depth:"front"}]
  }));
  const saved=C.shape(JSON.parse(JSON.stringify(source)));
  const html=C.article(saved,{mode:"svg"});
  assert.match(html,/width:67\.5%[^"]*border:3px double/);
  assert.match(html,/object-fit:cover;object-position:24% 73%;transform-origin:24% 73%;transform:scale\(1\.45\)/);
  assert.match(html,/z-index:1;pointer-events:none[^>]*><img src="https:\/\/example\.com\/back\.svg"/);
  assert.match(html,/z-index:37;pointer-events:none[^>]*><img src="https:\/\/example\.com\/front\.svg"/);
  assert.doesNotMatch(html,/photo-frame-resize|contenteditable|<script/);
  const legacy=C.block("image");
  delete legacy.cropZoom;
  delete legacy.frameWidth;
  assert.equal(C.shape({...source,blocks:[legacy]}).blocks[0].frameWidth,100);
});

test("every hand-drawn title template exports vector artwork behind live title text",()=>{
  for (const preset of Object.keys(C.headingArtwork)) {
    const title=C.block("heading",{text:"可编辑的标题",variant:preset});
    const result=C.viewBlock(title,C.defaults,{mode:"stable"});
    assert.match(result,/<h2[^>]*><span style="display:block;height:0;line-height:0"><svg[^>]*>.*<path .*<\/svg><\/span><span style="display:block;padding:14px 20px">可编辑的标题<\/span><\/h2>/);
    assert.doesNotMatch(result,/<img|<script/);
  }
});
