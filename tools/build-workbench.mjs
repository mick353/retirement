import { readFileSync, readdirSync, writeFileSync } from "node:fs";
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

// Every financial script is a TypeScript classic script. Check both the entire
// engine and its contract with the surrounding untyped page before packaging.
const engineFiles = readdirSync(new URL("engine/", source)).map(name => "engine/" + name);
const pathFor = name => fileURLToPath(new URL(name, source));
const program = ts.createProgram(engineFiles.map(pathFor), {
  strict: true, noEmit: true, types: [], erasableSyntaxOnly: true,
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
});
const errors = ts.getPreEmitDiagnostics(program);
if (errors.length) throw new Error(ts.formatDiagnostics(errors, {
  getCurrentDirectory: () => process.cwd(), getCanonicalFileName: file => file, getNewLine: () => "\n",
}));

// Preserve the workbench's existing JavaScript source, including comments and
// whitespace relied on by audit tooling. Strip only syntax identified by the
// compiler, rejecting anything that would differ from its own JS emitter.
function emitClassicEngine(name) {
  const tree = program.getSourceFile(pathFor(name));
  if (!tree || tree.isDeclarationFile || ts.isExternalModule(tree)) {
    throw new Error("Expected a classic engine script: " + name);
  }
  const ranges = [];
  function collect(node) {
    if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node)) {
      ranges.push([node.expression.end, node.end]);
      collect(node.expression);
      return;
    }
    if (node.type && (ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isFunctionDeclaration(node))) {
      const colon = node.getChildren(tree).find(t => t.kind === ts.SyntaxKind.ColonToken);
      ranges.push([colon.getStart(tree), node.type.end]);
    }
    if (!ts.isTypeNode(node)) ts.forEachChild(node, collect);
  }
  collect(tree);
  let js = tree.text;
  for (const [start, end] of ranges.sort((a,b) => b[0] - a[0])) js = js.slice(0,start) + js.slice(end);
  const compile = text => ts.transpileModule(text, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None, removeComments: true },
  }).outputText;
  if (compile(js) !== compile(tree.text)) throw new Error("Engine emit mismatch in " + name);
  return js.replaceAll("\r\n", "\n");
}

const used = new Set();
const html = read(new URL("shell.html", source))
  .replace(/^@@include ([a-z-]+\/[a-z-]+\.(?:ts|js|css|html))\n/gm, (_, name) => {
    if (used.has(name)) throw new Error("Duplicate workbench source " + name);
    used.add(name);
    const content = name.startsWith("engine/") ? emitClassicEngine(name) : read(new URL(name, source));
    if (/\.[jt]s$/.test(name)) new Script(content, { filename: name });
    return content.endsWith("\n") ? content : content + "\n";
  })
  .replace(/@@number\(([A-Z_]+)\)/g, (_, name) => {
    if (!Number.isFinite(engine[name])) throw new Error("Missing engine number " + name);
    return String(engine[name]);
  });
for (const file of engineFiles) {
  if (!file.endsWith(".d.ts") && !used.has(file)) throw new Error("Unreferenced engine source " + file);
}
if (/@@(?:include|number)/.test(html)) throw new Error("Unresolved workbench directive");

for (const [index, match] of [...html.matchAll(/<script(?: id="[^"]+")?>([\s\S]*?)<\/script>/g)].entries()) {
  new Script(match[1], { filename: "deep-model.html script " + (index + 1) });
}
writeFileSync(output, html);
console.log("Built public/deep-model.html from", used.size, "workbench sources");
