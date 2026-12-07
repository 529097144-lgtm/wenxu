"use strict";

const {app, dialog} = require("electron");
const {startEditor} = require("./host.cjs");

startEditor().catch(error => {
  dialog.showErrorBox("文序无法打开", error.message);
  app.exit(1);
});
