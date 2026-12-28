import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Exercise the actual module imports. Only React and presentational controls
// are replaced in these event-handler tests. Keep probe exports test-only.
export function loadInstruments(hooks = {}, jsx) {
  const modules = new Map([
    ["react", hooks],
    ["react/jsx-runtime", { jsx, jsxs: jsx, Fragment: "fragment" }],
    ["./controls", { Badge: "badge" }],
  ]);
  const files = {
    "../retirement-core": "retirement-core.ts",
    "./format": "ui/format.ts",
    "./solver": "ui/solver.ts",
    "./scenario": "ui/scenario.ts",
    "./solve": "ui/solve.tsx",
    "./surface": "ui/surface.tsx",
  };
  const probes = {
    "./surface": "surfaceProjection",
  };
  function load(name) {
    if (modules.has(name)) return modules.get(name);
    if (!Object.hasOwn(files, name)) throw new Error("Unexpected instrument dependency " + name);
    const fileName = files[name];
    const source = readFileSync(new URL("../app/" + fileName, import.meta.url), "utf8");
    const probe = probes[name] ? "\nObject.assign(exports, {" + probes[name] + "});" : "";
    const { outputText } = ts.transpileModule(source + probe, {
      fileName,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    });
    const exports = {};
    modules.set(name, exports);
    vm.runInNewContext(outputText, { exports, require: load }, { filename: fileName });
    return exports;
  }
  return load;
}
