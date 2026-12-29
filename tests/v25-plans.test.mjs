import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import vm from "node:vm";

const source = readFileSync(new URL("../app/ui/plan-storage.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const api = {};
vm.runInNewContext(outputText, { exports: api });
const { writePlan, reviewWrites, checkPlanFile, matchesCurrentPlan, PlanRollbackError } = api;
const original = { recovery: "old copy", bills: "old bills", untouched: "original", plan: "old plan" };
const changes = { recovery: "new copy", calendar: "new", bills: null, plan: "new plan" };
function store(onWrite = () => {}) {
  const state = new Map(Object.entries(original));
  return {
    state,
    getItem: key => state.get(key) ?? null,
    setItem(key, value) { onWrite(key, value, state); state.set(key, value); },
    removeItem(key) { onWrite(key, null, state); state.delete(key); },
  };
}

test("successful import writes recovery first and changes only named keys", () => {
  const keys = [];
  const browser = store(key => keys.push(key));
  writePlan(browser, changes);
  assert.deepEqual(keys, Object.keys(changes));
  assert.deepEqual(Object.fromEntries(browser.state), {
    recovery: "new copy", untouched: "original", calendar: "new", plan: "new plan",
  });
});

test("every partial failure restores exact old bytes including deleted records and recovery", () => {
  for (const failed of Object.keys(changes)) {
    const browser = store(key => { if (key === failed) throw Error("quota"); });
    assert.throws(() => writePlan(browser, changes), /quota/);
    assert.deepEqual(Object.fromEntries(browser.state), original);
  }
});

test("rollback never overwrites a competing tab or reports a partial recovery as successful", () => {
  const browser = store((key, _value, state) => {
    if (key === "plan") {
      state.set("calendar", "user edit");
      throw Error("unavailable");
    }
  });
  assert.throws(() => writePlan(browser, changes), PlanRollbackError);
  assert.equal(browser.state.get("calendar"), "user edit");
  assert.equal(browser.state.get("plan"), "old plan");
});

test("partial and legacy plans remain readable and plan-only files cannot erase review records", () => {
  for (const file of [
    { current: { spend: "125000" } },
    { current: { rail: "A", laterCheckAge: null } },
    { calendar: { abpAge: 60 } },
    { exportScope: "plan-only", saved: { A: "ignored" } },
    { exportScope: "backup", saved: { A: { spend: 120000 } }, actualCheckpoints: { 75: { note: "old" } } },
    { exportScope: "backup", reviewSnapshot: null },
  ]) assert.doesNotThrow(() => checkPlanFile(file, () => true));
  assert.deepEqual(Object.keys(reviewWrites({})), []);
  assert.deepEqual(Object.keys(reviewWrites({ reviewChecks: { tax: true } })), ["robinson-retirement-review-checks"]);
});

test("corruption in one record blocks the whole backup before application", () => {
  for (const fragment of [
    { exportScope: "future-export" }, { washCycles: -1 }, { current: { spend: "bad" } },
    { current: { rail: ["A"] } }, { current: { realReturn: Infinity } },
    { saved: { A: { spend: 120000 }, B: null } }, { saved: { A: { rail: "B", calendar: {} } } },
    { reviewChecks: { tax: true, spending: "no" } }, { actualCheckpoints: { 80: { note: {} } } },
    { reviewSnapshot: { capturedAt: "test", spend: 110000, endCapital: 0, annualForecast: { 61: {} } } },
  ]) assert.throws(() => checkPlanFile({ exportScope: "backup", ...fragment }, () => false));
});

test("duplicate detection tolerates key ordering while respecting changed data and repeated bills", () => {
  const input = { current: { rail: "B", spend: 115000 }, calendar: { bills: [200, 200] } };
  const copy = { calendar: { bills: [200, 200] }, current: { spend: 115000, rail: "B" } };
  const records = { reviewChecks: { tax: true }, saved: { A: { rail: "B" } } };
  assert.equal(matchesCurrentPlan(input, copy, records, {}), true);
  assert.equal(matchesCurrentPlan(input, copy, records, { saved: {} }), false);
  assert.equal(matchesCurrentPlan(input, copy, records, { reviewChecks: { tax: false } }), false);
  copy.calendar.bills.pop();
  assert.equal(matchesCurrentPlan(input, copy, records, {}), false);
});

test("invalid and future storage is protected while legacy values and intact goals remain readable", () => {
  for (const active of ["{", "null", '{"version":8,"rail":"A"}']) {
    const result = api.readStoredScenario(active, '{"investmentFloor":100000}');
    assert.equal(result.damaged, true);
    assert.equal(result.savedGoals.investmentFloor, 100000);
  }
  assert.equal(api.readStoredScenario('{"rail":"A"}',null).cached.rail,"A");
  assert.equal(api.readStoredScenario('{"version":7,"rail":"A"}','{"laterCheckAge":null}').damaged,false);
  assert.equal(api.readStoredScenario(null,null).damaged,false);
});
