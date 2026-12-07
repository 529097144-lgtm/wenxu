"use strict";

const assert = require("node:assert/strict");
const {app, session} = require("electron");
const {mkdtempSync, readFileSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {setTimeout: pause} = require("node:timers/promises");
const {startEditor} = require("./host.cjs");

const profile = mkdtempSync(join(tmpdir(), "wenxu-desktop-test-"));
app.setPath("userData", profile);
const limit = setTimeout(() => {
  console.error("Desktop smoke test timed out.");
  app.exit(1);
}, 30000);

async function smoke() {
  const window = await startEditor({show: false});
  const {webContents} = window;
  const page = script => webContents.executeJavaScript(script, true);
  async function ready() {
    while (!await page("Boolean(state.doc)")) await pause(50);
  }

  await ready();
  assert.deepEqual(await page("[location.origin, isSecureContext, typeof process, state.server]"),
    ["wenxu://editor", true, "undefined", false]);
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNg+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const source = '<h1>Mac 验证稿</h1><p>测试可编辑的正文。</p><img alt="测试图片" src="' + png + '">';
  await page(`(() => {
    document.querySelector('[data-action="import"]').click();
    document.querySelector('#import-source').value = ${JSON.stringify(source)};
    updateImport();
    document.querySelector('[data-action="do-import"][data-value="new"]').click();
  })()`);
  assert.equal(await page("state.doc.title"), "Mac 验证稿");

  const shortcut = await page(`(() => {
    const key = new KeyboardEvent('keydown', {key: 's', metaKey: true, bubbles: true, cancelable: true});
    document.body.dispatchEvent(key);
    return key.defaultPrevented;
  })()`);
  assert.equal(shortcut, true);
  while (await page("state.dirty")) await pause(50);
  await webContents.loadURL("wenxu://editor/index.html");
  await ready();
  assert.equal(await page("state.doc.title"), "Mac 验证稿");

  await page(`(() => {
    const images = Array(2).fill(${JSON.stringify(png)});
    state.doc.blocks.push(C.block('imagefx', {variant: 'swipe', images}));
    preview();
  })()`);
  let previewFrame;
  while (!previewFrame) {
    previewFrame = webContents.mainFrame.frames.find(frame => frame.url === "about:srcdoc");
    if (!previewFrame) await pause(50);
  }
  assert.equal(await previewFrame.executeJavaScript(`(() => {
    const rail = document.querySelector('[data-wenxu-swipe]');
    return !rail.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true, cancelable: true}));
  })()`), true);

  const file = join(profile, "word-smoke.docx");
  const downloaded = new Promise(resolve => {
    session.defaultSession.once("will-download", (_event, item) => {
      item.setSavePath(file);
      item.once("done", (_event, state) => resolve(state));
    });
  });
  await page(`(() => {
    exportDialog();
    const format = document.querySelector('#exportFormat');
    format.value = 'word';
    format.dispatchEvent(new Event('change', {bubbles: true}));
    document.querySelector('[data-action="export-article"]').click();
  })()`);
  assert.equal(await downloaded, "completed");
  const word = readFileSync(file);
  assert.equal(word.subarray(0, 4).toString("hex"), "504b0304");
  assert.ok(word.includes(Buffer.from("word/media/")));

  await page(`(() => {
    closeDialog();
    document.querySelector('#article-title').value = '退出前保存';
    document.querySelector('#article-title').dispatchEvent(new Event('input', {bubbles: true}));
  })()`);
  await new Promise(resolve => {
    window.once("closed", resolve);
    window.close();
  });
  console.log("Desktop loaded securely, imported HTML, saved with Command+S, restored the draft and downloaded a Word document.");
}

smoke().then(() => {
  clearTimeout(limit);
  app.exit(0);
}).catch(error => {
  console.error(error);
  app.exit(1);
});
