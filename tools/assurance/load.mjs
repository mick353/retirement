import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const read = path => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
export const browserSource = read("public/retirement-engine.js");
export const loadCore = (source = browserSource) =>
  vm.runInNewContext(source + "\nRetirementEngine", { Math });

export function loadEngineModule(engine, moduleName) {
  const source = read("app/engine/" + moduleName + ".ts");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const context = { exports: {}, Math, require(name) {
    if (name === "../retirement-core") return engine;
    throw Error("Unknown simulation dependency " + name);
  } };
  vm.runInNewContext(outputText, context);
  return context.exports;
}

// Load the shipped classic script with a disposable browser facade. No mode
// shares localStorage or a writable document with a person's live plan.
export function loadWorkbench(engine) {
  const noop = () => {};
  function Chart() {}
  Chart.register = noop;
  Chart.defaults = { plugins: { legend: { labels: {} } } };
  const context = vm.createContext({
    console, Math, JSON, Intl, URLSearchParams, Chart,
    document: { addEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    window: { RetirementEngine: engine, location: { search: "" } },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    setTimeout: noop, clearTimeout: noop, requestAnimationFrame: noop, alert: noop,
  });
  const script = [...read("public/deep-model.html").matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1]).find(source => source.includes("function runModel("));
  if (!script) throw Error("No shipped workbench ledger");
  vm.runInContext(script, context);
  const api = vm.runInContext("({runModel,runMC,computeWashPath,railBProfileForElection,STATE})", context);
  // Use a separate instance for this observation. Stop at the renderer
  // boundary after the real estate ledger has populated all three series.
  api.estateChart = profile => {
    context.getProfile = () => profile;
    context.getThemeColors = () => ({});
    context.document.getElementById = () => ({});
    const captured = {};
    context.makeChart = (id, config) => {
      if (id !== "estate_chart") throw Error("Unexpected chart " + id);
      captured.series = config.data.datasets.map(series => series.data);
      throw captured;
    };
    try { context.renderEstate(); }
    catch (e) { if (e === captured) return captured.series; throw e; }
    throw Error("Estate chart was not rendered");
  };
  return api;
}

export const bases = ["source-825", "prudent-630"];
export const elections = ["60-40", "65-35", "70-30", "100"];
