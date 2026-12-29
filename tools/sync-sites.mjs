import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const dest = resolve(root, "../chatgpt-sites");
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trimEnd();
const prepare = process.argv[2] === "--prepare";
const apply = process.argv[2] === "--apply" || prepare;
const identity = JSON.parse(readFileSync(join(dest, ".openai/hosting.json"), "utf8"));
if (!git(dest, "remote", "get-url", "origin").endsWith("/" + identity.project_id + ".git") ||
    JSON.parse(readFileSync(join(dest, "package.json"), "utf8")).name !== "robinson-retirement" ||
    !existsSync(join(dest, "app/api/retirement-ai/route.ts"))) throw Error("Wrong Sites checkout");
if (apply && [root, dest].some(dir => git(dir, "status", "--porcelain"))) throw Error("Commit or review pending changes first");

// Keep deployment, identity, credentials, Hostplus import and service-specific files local.
const shared = git(root, "ls-files", "app", "public", "tools", "tests", "v23").split("\n")
  .filter(file => /^(app\/(globals\.css|retirement-|ui\/|data\/|engine\/)|public\/|tools\/(?!visual-regression\/|sync-sites\.mjs)|tests\/|v23\/)/.test(file))
  .filter(file => file !== "public/manifest.webmanifest");
const normalise = (file, source) => {
  const text = source.replaceAll("\r\n", "\n");
  return ["public/sw.js","public/atlas.html","public/deep-model.html"].includes(file)
    ? text.replace(/\?v=\d+/g, "?v=BUILD").replace(/CACHE_PREFIX\}v\d+/, "CACHE_PREFIX}vBUILD") : text;
};
// One-time migration from the reviewed V24 classic sources. Refuse to
// replace independent Sites edits. Unknown retirements always need review.
const previous = git(dest, "ls-files", "v23/engine").split("\n").filter(name => name && existsSync(join(dest, name)));
const renames = [];
for (const file of previous.filter(name => !shared.includes(name))) {
  const next = file.replace(/\.js$/, ".ts");
  if (!shared.includes(next) || next === file || existsSync(join(dest, next)) ||
      git(root, "rev-parse", "9a652b521f94e94e39782e2483117f62659b5116:" + file) !== git(dest, "rev-parse", "HEAD:" + file)) {
    throw Error("Review Sites-only workbench source " + file);
  }
  renames.push([file, next]);
}
if (prepare) {
  // GitHub Pages CI builds this exact commit. Never publish on a
  // successful local return alone. A drifted regeneration stops packaging.
  const check = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: "inherit" });
  check(process.execPath, ["tools/build-retirement-engine.mjs"]);
  if (git(root, "status", "--porcelain")) throw Error("Commit regenerated outputs before release");
  check(process.execPath, ["tools/assurance/matrix.mjs"]);
  check(process.platform === "win32" ? "python" : "python3", ["tools/assurance/oracle.py", ...process.argv.slice(3)]);
}
if (apply) for (const [file, next] of renames) renameSync(join(dest, file), join(dest, next));
const drift = [];
for (const file of shared) {
  const target = join(dest, file);
  const source = readFileSync(join(root, file), "utf8");
  if (existsSync(target) && normalise(file, readFileSync(target, "utf8")) === normalise(file, source)) continue;
  drift.push(file);
  if (apply) {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, source);
  }
}
console.log(shared.length, "shared files,", drift.length, apply ? "updated" : "differences", drift);
if (drift.length && !apply) process.exitCode = 1;
if (prepare) {
  const win = process.platform === "win32";
  execFileSync(win ? "powershell.exe" : "npm", win
    ? ["-NoProfile", "-Command", "npm.cmd run build; exit $LASTEXITCODE"]
    : ["run", "build"], { cwd: dest, stdio: "inherit" });
  execFileSync(process.execPath, [fileURLToPath(import.meta.url)], { cwd: root, stdio: "inherit" });
  execFileSync(process.execPath, ["tools/verify-retirement-browser.mjs", "--artifact", "sites"], { cwd: dest, stdio: "inherit" });
  console.log("Sites candidate verified from GitHub source", git(root, "rev-parse", "HEAD"));
}
