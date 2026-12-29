import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { loadCore } from "../tools/assurance/load.mjs";

const html = readFileSync(new URL("../public/deep-model.html", import.meta.url), "utf8");
const script = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map(match => match[1]).find(text => text.includes("function runModel("));

function fixture() {
  const noop = () => {};
  const queue = new Map();
  let time = 0, token = 0;
  const status = {}, results = { style: {} }, table = { replaceChildren: noop };
  const context = vm.createContext({
    window: { RetirementEngine: loadCore(), location: { search: "" } },
    document: { addEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    Chart: { register: noop, defaults: { plugins: { legend: { labels: {} } } } },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    console, Math, JSON, Intl, URLSearchParams, requestAnimationFrame: noop,
    setTimeout(fn) { queue.set(++token, fn); return token; },
    clearTimeout(id) { queue.delete(id); },
    // Advance the virtual clock by a full slice at each check.
    performance: { now: () => time += 11 },
  });
  vm.runInContext(script, context);
  context.document.getElementById = id => ({ pr_status: status, pr_results: results, pr_tbl: table })[id];
  const state = vm.runInContext("STATE", context);
  Object.assign(state, { runs: 137, targetAge: 95, vol: .20, likely: .075, simulationSeed: 20260814 });
  function tick() {
    assert.equal(queue.size, 1);
    const [[id, fn]] = queue;
    queue.delete(id);
    fn();
  }
  return { context, state, queue, status, results, tick };
}

test("Probability matches raw annual balances and all seven return sweeps across partial batches", () => {
  const { context, state } = fixture();
  for (const age of [70, 95]) {
    state.targetAge = age;
    const job = context.probabilityResults();
    let step = job.next(), yields = 0;
    while (!step.done) {
      yields++;
      step = job.next();
    }
    assert.equal(yields, 8 * Math.floor((state.runs - 1) / 64));
    const { mc, p, byReturn, returnRates } = step.value;
    const full = context.runMC({});
    assert.deepEqual(mc.samples, full.samples);
    assert.deepEqual(mc.samplesAtTarget, full.samplesAtTarget);
    assert.equal(byReturn.length, 7);
    let i = 0;
    for (let mean = .03; mean <= .09 + 1e-9; mean += .01) {
      assert.equal(returnRates[i], mean);
      const balances = context.runMC({ mean }).samplesAtTarget;
      for (const key of ["floor", "target", "strong"]) {
        const hits = balances.filter(v => v >= p[key] * 1000).length;
        assert.equal(byReturn[i][key], hits / state.runs * 100);
      }
      i++;
    }
  }
});

test("Probability yields, cancels stale controls and finishes print immediately without a pending write", () => {
  const { context, state, queue, tick, status, results } = fixture();
  const rendered = [];
  context.displayProbability = result => rendered.push(result.mc.samplesAtTarget);
  context.renderProbability();
  tick();
  assert.equal(results.style.visibility, "hidden");
  assert.equal(status.hidden, false);
  assert.equal(rendered.length, 0);
  state.simulationSeed++;
  state.runs = 100;
  context.renderProbability();
  for (let i = 0; queue.size && i < 20; i++) tick();
  assert.equal(queue.size, 0);
  assert.deepEqual(rendered, [context.runMC({}).samplesAtTarget]);
  assert.equal(results.style.visibility, "");
  assert.equal(status.hidden, true);
  context.renderProbability();
  tick();
  context.cancelProbability();
  assert.equal(queue.size, 0);
  assert.equal(rendered.length, 1);
  context.renderProbability();
  tick();
  state.targetAge = 75;
  context.renderProbability(true);
  assert.equal(queue.size, 0);
  assert.equal(rendered.length, 2);
  assert.deepEqual(rendered[1], context.runMC({}).samplesAtTarget);
});
