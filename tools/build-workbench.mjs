import { readFileSync, writeFileSync } from "node:fs";
import { Script, runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// Keep classic-script order, lexical bindings and offline loading exactly as in V23.17.
// shell.html is the ordered manifest. Each source is also parsed in isolation so
// a split through the middle of a function fails with the original filename.
const source = new URL("../v23/", import.meta.url);
const output = new URL("../public/deep-model.html", import.meta.url);
const read = url => readFileSync(url, "utf8").replaceAll("\r\n", "\n");
const engine = runInNewContext(
  read(new URL("./retirement-engine.js", output)) + "\nRetirementEngine",
  {}, { filename: "retirement-engine.js" },
);

// Scope strict checking to the extracted numerical adapters. Classic UI scripts
// share page globals, so those receive syntax and runtime checks instead.
const program = ts.createProgram(
  ["engine/globals.d.ts", "engine/planning-rules.js"].map(name => fileURLToPath(new URL(name, source))),
  {
    allowJs: true, checkJs: true, strict: true, noEmit: true, skipLibCheck: true, types: [],
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
  },
);
const errors = ts.getPreEmitDiagnostics(program);
if (errors.length) throw new Error(ts.formatDiagnostics(errors, {
  getCurrentDirectory: () => process.cwd(), getCanonicalFileName: file => file, getNewLine: () => "\n",
}));

const used = new Set();
const html = read(new URL("shell.html", source))
  .replace(/^@@include ([a-z-]+\/[a-z-]+\.(?:js|css|html))\n/gm, (_, name) => {
    if (used.has(name)) throw new Error("Duplicate workbench source " + name);
    used.add(name);
    const content = read(new URL(name, source));
    if (name.endsWith(".js")) new Script(content, { filename: name });
    return content.endsWith("\n") ? content : content + "\n";
  })
  .replace(/@@number\(([A-Z_]+)\)/g, (_, name) => {
    if (!Number.isFinite(engine[name])) throw new Error("Missing engine number " + name);
    return String(engine[name]);
  });
if (/@@(?:include|number)/.test(html)) throw new Error("Unresolved workbench directive");

for (const [index, match] of [...html.matchAll(/<script(?: id="[^"]+")?>([\s\S]*?)<\/script>/g)].entries()) {
  new Script(match[1], { filename: "deep-model.html script " + (index + 1) });
}
writeFileSync(output, html);
console.log("Built public/deep-model.html from", used.size, "workbench sources");
