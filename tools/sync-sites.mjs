import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const dest = resolve(root, "../chatgpt-sites");
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trimEnd();
const apply = process.argv[2] === "--apply";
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
