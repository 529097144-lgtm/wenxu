import {execFileSync} from "node:child_process";
import {cp, mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename, join, resolve} from "node:path";
import {packager} from "@electron/packager";

if (process.platform !== "darwin") throw new Error("请在 macOS 上构建和签名桌面版。");
const arch = process.argv[2] ?? process.arch;
if (!["arm64", "x64"].includes(arch)) throw new Error("目标架构使用 arm64（Apple 芯片）或 x64（Intel）。");

const desktop = import.meta.dirname;
const project = resolve(desktop, "../..");
const {version, description, license} = JSON.parse(await readFile(join(project, "package.json"), "utf8"));
const {devDependencies} = JSON.parse(await readFile(join(desktop, "package.json"), "utf8"));
const output = join(project, ".wenxu", "macos");
await mkdir(output, {recursive: true});
const staging = await mkdtemp(join(tmpdir(), "wenxu-mac-"));

try {
  await cp(join(project, "dist"), join(staging, "dist"), {
    recursive: true,
    filter: path => !basename(path).startsWith("_qa-")
  });
  for (const file of ["main.cjs", "host.cjs"]) await cp(join(desktop, file), join(staging, file));
  await cp(join(project, "LICENSE"), join(staging, "LICENSE"));
  await writeFile(join(staging, "package.json"), JSON.stringify({
    name: "wenxu", productName: "文序", description, license, version, main: "main.cjs"
  }));

  const [bundle] = await packager({
    dir: staging, out: output, platform: "darwin", arch, overwrite: true,
    electronVersion: devDependencies.electron, asar: true,
    appBundleId: "app.wenxu.editor", appCategoryType: "public.app-category.productivity",
    icon: join(desktop, "wenxu.icns"),
    extendInfo: {LSMinimumSystemVersion: "13.0"},
    osxSign: {identity: "-", identityValidation: false, preAutoEntitlements: false, continueOnError: false}
  });
  const app = join(bundle, "文序.app");
  const archive = join(output, "Wenxu-macOS-" + version + "-" + arch + ".zip");
  execFileSync("codesign", ["--verify", "--deep", "--strict", app], {stdio: "inherit"});
  execFileSync("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", app, archive], {stdio: "inherit"});
  console.log(archive);
} finally {
  await rm(staging, {recursive: true, force: true});
}
