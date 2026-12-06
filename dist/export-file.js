
(function (global) {
"use strict";
const core = global.Wenxu ?? require("./content.js");
function copyControls() {
  const article = document.querySelector("[data-wenxu-body] > section");
  const status = document.getElementById("copy-status");
  const articleRange = () => {
    const range = document.createRange();
    range.selectNode(article);
    return range;
  };
  const select = () => {
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(articleRange());
  };
  let captured = false;
  document.addEventListener("copy",event=>{
    const selection=getSelection();
    if (!event.clipboardData || selection.rangeCount!==1) return;
    const range=selection.getRangeAt(0);
    const expected=articleRange();
    if (range.compareBoundaryPoints(Range.START_TO_START,expected)>0 || range.compareBoundaryPoints(Range.END_TO_END,expected)<0) return;
    event.clipboardData.setData("text/html",article.outerHTML);
    event.clipboardData.setData("text/plain",article.innerText);
    event.preventDefault();
    captured=true;
  });
  document.getElementById("select-article").addEventListener("click",()=>{
    select();
    status.textContent="已选中正文，请按 Ctrl+C 或 ⌘C。";
  });
  document.getElementById("copy-article").addEventListener("click",async ()=>{
    const markup = article.outerHTML;
    const plain = article.innerText;
    select();
    captured = false;
    let copied = false;
    try {copied=document.execCommand("copy") && captured;} catch {}
    if (!copied) {
      try {
        await navigator.clipboard.write([new ClipboardItem({"text/html":new Blob([markup],{type:"text/html"}),"text/plain":new Blob([plain],{type:"text/plain"})})]);
        copied = true;
      } catch {}
    }
    if (copied) getSelection().removeAllRanges();
    status.textContent = copied ? "已复制正文富文本，可粘贴到公众号草稿。" : "已选中正文，请按 Ctrl+C 或 ⌘C。";
  });
}
function file(project,options = {}) {
  const heading = core.esc(project.title || "未命名图文");
  const body = core.article(project,{includeTitle:true,includeSummary:true,...options});
  const gestures=/data-wenxu-(?:swipe|loop)=/.test(body)?'('+core.enableImageGestures.toString()+')(document);':"";
  const note=options.note?'<p class="export-note">'+core.esc(options.note)+'</p>':"";
  return '<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="'+core.esc(project.summary)+'"><title>'+heading+'</title><style>'
    +'body{margin:0;background:#edf2eb;font-family:system-ui,sans-serif;color:#244639}.copy-bar{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid #dce7da;padding:10px 12px;display:flex;justify-content:center;align-items:center;gap:8px;flex-wrap:wrap}.copy-bar button{font:inherit;cursor:pointer;background:#245444;color:white;border:1px solid #245444;border-radius:6px;padding:7px 11px}.copy-bar button+button{background:#fff;color:#245444}.copy-bar span{font-size:13px}.sheet{box-sizing:border-box;margin:18px auto;padding:24px;width:min(100% - 20px,720px);background:white;border:1px solid #dce7da;border-radius:9px}img,svg{max-width:100%}@media print{.copy-bar{display:none}.sheet{margin:0;border:0;width:auto}}'
    +'.export-note{margin:0 auto;padding:8px 16px 0;max-width:680px;color:#46574f;font-size:13px}@media print{.export-note{display:none}}'
    +'</style></head><body><div class="copy-bar"><button id="copy-article" type="button">复制公众号正文</button><button id="select-article" type="button">选中正文</button><span id="copy-status" role="status"></span></div>'+note+'<main class="sheet" data-wenxu-body>'+body+'</main><script>('+copyControls.toString()+')();'+gestures+'<\/script></body></html>';
}
function xiumiFile(source,title) {
  return '<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'
    +core.esc(title || "未命名图文")+'</title></head><body style="margin:0">'+source+'</body></html>';
}
global.WenxuExport = {file,xiumiFile};
if (typeof module === "object") module.exports = global.WenxuExport;
})(globalThis);
