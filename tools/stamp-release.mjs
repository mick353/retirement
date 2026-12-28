import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

// Public files remain directly usable by existing offline and audit tooling.
// Exclude the stamps themselves from the digest to make rebuilds idempotent.
export function stampRelease(root) {
  const read = file => readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");
  const engine = runInNewContext(read("public/retirement-engine.js") + "\nRetirementEngine");
  const hash = createHash("sha256");
  const pages = ["atlas.html", "deep-model.html", "sw.js", "model-reference.html", "model-reference.txt"];
  const outputs = new Map();
  for (const dir of ["app", "public", "github-pages"]) {
    let files;
    try {
      files = readdirSync(join(root, dir), { recursive: true, withFileTypes: true });
    } catch (error) {
      if (dir === "github-pages" && error.code === "ENOENT") continue;
      throw error;
    }
    const names = files.filter(file => file.isFile()).map(file =>
      join(file.parentPath, file.name).slice(root.length).replaceAll("\\", "/").replace(/^\//, ""));
    for (const file of names.sort()) {
      if (!/\.(?:tsx?|jsx?|css|html|txt|svg|webmanifest)$/.test(file)) continue;
      let source = read(file);
      if (pages.some(name => file === "public/" + name)) {
        source = source.replace(/\?v=\d+/g, "?v=@@revision").replace(/(CACHE_PREFIX\}v)\d+/, "$1@@revision");
        if (file.includes("model-reference")) {
          source = source.replace(/(Canonical retirement-engine version(?:<\/strong>)? )\d{4}-\d\d-\d\d\.\d+/,
            (_, label) => label + engine.RETIREMENT_ENGINE_VERSION);
          if (!source.includes(engine.RETIREMENT_ENGINE_VERSION)) throw Error("Missing model version in " + file);
        }
        outputs.set(file, source);
      }
      hash.update(file + "\0" + source + "\0");
    }
  }
  hash.update(read("package-lock.json"));
  const revision = BigInt("0x" + hash.digest("hex").slice(0, 16)).toString();
  if (outputs.size !== pages.length) throw Error("Incomplete release assets");
  for (const [file, source] of outputs) {
    const stamped = source.replaceAll("@@revision", revision);
    if (read(file) !== stamped) writeFileSync(join(root, file), stamped);
  }
  console.log("V24 architecture / model", engine.RETIREMENT_ENGINE_VERSION, "/ offline revision", revision);
}
