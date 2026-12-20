import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

function atlas() {
  const dom = {};
  const read = file => readFileSync(new URL("../public/" + file, import.meta.url), "utf8");
  const draws = [];
  const context = new Proxy({}, { get: (_, key) => (...args) => {
    if (key === "fillText") draws.push(args);
    return { addColorStop() {}, width: 42 };
  } });
  const sandbox = vm.createContext({
    Chart: class {
      constructor(canvas,config) { canvas.data = config.data; }
      destroy() {}
    },
    getComputedStyle: () => ({ getPropertyValue: name => name }),
    matchMedia: () => ({ matches: true }),
    URLSearchParams, window: { devicePixelRatio: 1 },
    location: { search: "?basis=prudent-630&rail=B&pss=70-30&age=75&spend=170000&return=.05" },
    document: {
      documentElement: { dataset: { theme: "dark" } },
      getElementById: id => dom[id] ??= {
        style: {}, dataset: {}, setAttribute() {}, querySelectorAll: () => [], classList: { toggle() {} },
        getBoundingClientRect: () => ({ width: 356, height: 390 }), getContext: () => context,
      },
    },
  });
  vm.runInContext(read("retirement-engine.js"), sandbox);
  const src = read("atlas.js");
  vm.runInContext(src.slice(src.indexOf('"use strict";'), src.indexOf('  $("railA").addEventListener')), sandbox);
  const state = vm.runInContext("state", sandbox);
  const rows = () => sandbox.operationalLedger(sandbox.currentRail(), state.spend, state.realReturn);
  return { api: sandbox, dom, state, rows, context, draws };
}

test("Frontier reads actual annual funding including depletion, the floor and mandatory surplus", () => {
  const { api, dom, state } = atlas();
  const rail = api.currentRail();
  const refresh = spend => {
    state.spend = spend;
    api.renderTradeTable(rail, api.frontierPoints(rail));
    return dom.spendDeltaDetail.textContent;
  };
  const note = refresh(170000);
  assert.match(note, /paid.*\+\$17,349/i);
  assert.match(note, /unpaid.*−\$167,349/i);
  assert.match(note, /invested.*no change/i);
  assert.match(refresh(76000), /minimum/i);
  assert.match(refresh(80000), /−\$60,000/);
  assert.match(refresh(110000), /paid.*−\$150,000/i);
  assert.match(dom.tradeRows.innerHTML, /\$110,000<\/td><td>\$14,566<\/td><td>\$17,667/);
});

test("All six views compare the inspected year using real balances and Table shows both rails", () => {
  const { api, dom, state, rows } = atlas();
  Object.assign(state, { pssElection: "100", spend: 160000, selectedCapitalAge: 60 });
  const ledger = rows();
  api.renderVisualStudio(ledger);
  assert.equal(dom.visualInspectorDraw.textContent, "$0 p.a.");
  for (const visualMode of ["horizon", "river", "waterfall", "orbit", "sunburst", "table"]) {
    Object.assign(state, { visualMode, selectedCapitalAge: 61, compareRail: true });
    api.renderVisualStudio(ledger);
    assert.equal(dom.visualInspectorDraw.textContent, "$0 p.a.");
    assert.equal(dom.visualInspectorGap.textContent, "$24,424 p.a.");
    assert.equal(dom.visualInspectorUnpaid.textContent, "$24,424 p.a.");
    assert.equal(dom.visualInspectorPaid.textContent, "$135,576 p.a.");
    assert.match(dom.visualRailComparison.innerHTML, /Rail B[\s\S]*\$332,209/);
    assert.match(dom.visualRailComparison.innerHTML, /Rail A/);
    assert.equal(dom.visualRailComparison.hidden, false);
  }
  assert.equal(dom.visualTableBody.innerHTML.match(/data-visual-row-age=/g).length, 72);
  assert.match(dom.visualTableBody.innerHTML, /\$24,424/);
  state.compareRail = false;
  api.renderVisualStudio(ledger);
  assert.equal(dom.visualRailComparison.hidden, true);
  assert.equal(dom.visualTableBody.innerHTML.match(/data-visual-row-age=/g).length, 36);
});

test("Return and horizon series identify the unrounded selected rate once", () => {
  const { api, state, dom, rows } = atlas();
  for (const rate of [.05 - .005, .052534, .065, .04, .02, .075]) {
    state.realReturn = rate;
    const activeRows = rows();
    api.renderCapitalChart(api.currentRail(),activeRows);
    const active = dom.capitalChart.data.datasets.filter(series => /active/.test(series.label));
    assert.equal(active.length,1);
    assert.deepEqual(active[0].data,activeRows.map(row => row.ending));
    for (const rates of [[.02,.04,.065,.075], [.04,.065]]) {
      const series = api.returnSeries(rates);
      assert.equal(series.filter(s => s.active).length, 1);
      assert.equal(series.find(s => s.active).rate, rate);
      assert.equal(new Set(series.map(s => s.rate)).size, series.length);
    }
  }
});

test("Annual cells reconcile gap, draw, spending and savings even after depletion", () => {
  const { api, dom, state, rows } = atlas();
  const dollars = new Intl.NumberFormat("en-AU", {style:"currency",currency:"AUD"});
  for(const spend of [76000,110000,170000]) {
    state.spend = spend;
    const ledger = rows();
    api.renderVisualTable(ledger,null);
    const cells = [...dom.visualTableBody.innerHTML.matchAll(/<tr [^>]+>([\s\S]+?)<\/tr>/g)]
      .map(match => [...match[1].matchAll(/<td>([^<]+)<\/td>/g)].map(value => value[1]));
    assert.equal(cells.length,36);
    for(const [i,row] of ledger.entries()) {
      assert.deepEqual(cells[i].slice(3),[
        row.pension,row.spend,Math.max(0,row.spend-row.pension),row.mandatory,row.draw,row.fundedSpend,row.shortfall,
        row.reinvestment,row.externalTaxDrag,row.poolA,row.poolC,row.ending,row.ending+state.home
      ].map(value => dollars.format(value)));
      assert.ok(Math.abs(row.pension+row.draw-row.fundedSpend-row.reinvestment)<.005);
      assert.ok(Math.abs(row.spend-row.fundedSpend-row.shortfall)<.005);
    }
  }
});

test("Sunburst places the legend outside the canvas and bounds its centre text", () => {
  const { api, state, rows, dom, context, draws } = atlas();
  Object.assign(state, { pssElection: "100", spend: 160000, selectedCapitalAge: 75 });
  for (const width of [320, 356, 360, 390, 768, 960]) {
    draws.length = 0;
    api.drawSunburst({ context, width, height: 390 }, rows());
    assert.match(dom.estateLegend.innerHTML, /Pool C[\s\S]*\$627,712/);
    assert.match(dom.estateLegend.innerHTML, /84\.7%/);
    assert.equal(draws.length, 2);
    for (const [, x, y, maxWidth] of draws) {
      assert.ok(x - maxWidth / 2 > 0 && x + maxWidth / 2 < width && y > 75 && y < 350);
    }
  }
});
