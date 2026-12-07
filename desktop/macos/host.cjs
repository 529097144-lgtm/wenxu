"use strict";

const {app, BrowserWindow, dialog, Menu, net, protocol, screen, session} = require("electron");
const {createHash} = require("node:crypto");
const {basename, join, resolve, sep} = require("node:path");
const {pathToFileURL} = require("node:url");

const origin = "wenxu://editor";
const home = origin + "/index.html";
const title = "文序 · 公众号排版工作台";

function serveEditor(root) {
  const index = join(root, "index.html");
  const {enableImageGestures} = require(join(root, "content.js"));
  // The sandboxed article preview includes this exact inline script.
  const source = ("(" + enableImageGestures.toString() + ")(document);").replace(/\r\n?/g, "\n");
  const hash = createHash("sha256").update(source).digest("base64");
  const policy = "default-src 'none'; script-src 'self' 'sha256-" + hash + "'; style-src 'self' 'unsafe-inline'; "
    + "img-src 'self' data: blob: https: http:; connect-src 'self' data: blob: https: http:; "
    + "media-src 'self' data: blob: https: http:; frame-src 'self'; base-uri 'none'; form-action 'none'";
  protocol.handle("wenxu", async request => {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, {status: 405});
    const url = new URL(request.url);
    if (url.host !== "editor") return new Response(null, {status: 404});
    try {
      const name = decodeURIComponent(url.pathname);
      if (/[\\:\0]/.test(name)) return new Response(null, {status: 400});
      const file = resolve(root, "." + (name === "/" ? "/index.html" : name));
      if (!file.startsWith(root + sep)) return new Response(null, {status: 404});
      const response = await net.fetch(pathToFileURL(file).href, {method: request.method});
      if (file !== index) return response;
      const headers = new Headers(response.headers);
      headers.set("Content-Security-Policy", policy);
      return new Response(response.body, {status: response.status, headers});
    } catch {
      return new Response(null, {status: 404});
    }
  });
}

function editorMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label: "文序", submenu: [
      {role: "about", label: "关于文序"},
      {type: "separator"},
      {role: "hide", label: "隐藏文序"},
      {role: "hideOthers", label: "隐藏其他应用"},
      {role: "unhide", label: "显示全部"},
      {type: "separator"},
      {role: "quit", label: "退出文序"}
    ]},
    {label: "文件", submenu: [{role: "close", label: "关闭窗口"}]},
    {label: "编辑", submenu: [
      {role: "cut", label: "剪切"},
      {role: "copy", label: "复制"},
      {role: "paste", label: "粘贴"},
      {role: "selectAll", label: "全选"}
    ]},
    {label: "视图", submenu: [
      {role: "resetZoom", label: "实际大小"},
      {role: "zoomIn", label: "放大"},
      {role: "zoomOut", label: "缩小"},
      {role: "togglefullscreen", label: "切换全屏"}
    ]},
    {role: "windowMenu", label: "窗口"}
  ]));
}

async function saveDraft(window) {
  if (window.webContents.getURL() !== home) return true;
  let timeout;
  try {
    return await Promise.race([
      window.webContents.executeJavaScript("typeof saveBeforeExit !== 'function' || saveBeforeExit()"),
      new Promise(resolve => {timeout = setTimeout(() => resolve(false), 5000);})
    ]);
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function startEditor({show = true} = {}) {
  app.setName("文序");
  if (app.isPackaged) app.setPath("userData", join(app.getPath("appData"), "Wenxu"));
  protocol.registerSchemesAsPrivileged([{scheme: "wenxu", privileges: {standard: true, secure: true, supportFetchAPI: true}}]);
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return null;
  }

  await app.whenReady();
  serveEditor(app.isPackaged ? join(__dirname, "dist") : resolve(__dirname, "../../dist"));
  if (process.platform === "darwin") editorMenu();

  const browserSession = session.defaultSession;
  const canWriteClipboard = (permission, url) => permission === "clipboard-sanitized-write" && (url === origin || url === home);
  browserSession.setPermissionCheckHandler((_contents, permission, requestingOrigin) => canWriteClipboard(permission, requestingOrigin));
  browserSession.setPermissionRequestHandler((_contents, permission, callback, details) => callback(canWriteClipboard(permission, details.requestingUrl)));
  browserSession.on("will-download", (_event, item, contents) => {
    if (contents.getURL() !== home || item.getInitiatorOrigin() !== origin) {
      item.cancel();
      return;
    }
    item.setSaveDialogOptions({
      title: "保存导出文件",
      defaultPath: join(app.getPath("downloads"), basename(item.getFilename()))
    });
    item.once("done", (_event, state) => {
      if (contents.isDestroyed()) return;
      const message = state === "completed" ? "已保存 " + basename(item.getSavePath())
        : state === "cancelled" ? "已取消保存。" : "文件保存失败，请重新导出。";
      contents.executeJavaScript("notify(" + JSON.stringify(message) + ")").catch(() => {});
    });
  });

  let window;
  let quitting = false;
  let closeApproved = false;
  let checking = false;

  async function openWindow() {
    closeApproved = false;
    checking = false;
    const {width, height} = screen.getPrimaryDisplay().workAreaSize;
    const editor = new BrowserWindow({
      title, width: Math.min(width, 1360), height: Math.min(height, 900),
      minWidth: Math.min(width, 760), minHeight: Math.min(height, 570),
      backgroundColor: "#f2f3f6", show: false,
      webPreferences: {sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: !app.isPackaged}
    });
    window = editor;
    editor.webContents.on("will-navigate", event => {
      if (event.url !== home) event.preventDefault();
    });
    editor.webContents.on("will-redirect", event => event.preventDefault());
    editor.webContents.setWindowOpenHandler(() => ({action: "deny"}));
    if (show) editor.once("ready-to-show", () => editor.show());

    editor.on("close", event => {
      if (closeApproved) return;
      event.preventDefault();
      if (checking) return;
      checking = true;
      void (async () => {
        const saved = await saveDraft(editor);
        if (editor.isDestroyed()) return;
        if (!saved) {
          const {response} = await dialog.showMessageBox(editor, {
            type: "warning", title: "文序", message: "草稿尚未确认保存。",
            buttons: ["返回编辑", "仍要关闭"], defaultId: 0, cancelId: 0
          });
          if (response === 0) {
            checking = false;
            quitting = false;
            return;
          }
        }
        closeApproved = true;
        if (quitting) app.quit();
        else editor.close();
      })().catch(error => {
        checking = false;
        quitting = false;
        dialog.showErrorBox("文序无法关闭", error.message);
      });
    });
    editor.on("closed", () => {window = null;});
    await editor.loadURL(home);
    return editor;
  }

  app.on("activate", () => {
    if (window) window.show();
    else openWindow().catch(error => dialog.showErrorBox("文序无法打开", error.message));
  });
  app.on("second-instance", () => {
    if (window) {
      if (window.isMinimized()) window.restore();
      window.focus();
    }
  });
  app.on("before-quit", event => {
    if (!window || closeApproved) return;
    event.preventDefault();
    quitting = true;
    window.close();
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  return openWindow();
}

module.exports = {startEditor};
