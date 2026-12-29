import test from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "../tools/assurance/load.mjs";
import { readFileSync } from "node:fs";

const engine = loadCore();
const baseline = JSON.parse(readFileSync(new URL("../app/data/rules-2026-12-20.2.json",import.meta.url)));
test("the V24 rule snapshot and provider figures survive future catalogue additions", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(engine.RULE_LIBRARY[baseline.revision])), baseline.rules);
  assert.equal(engine.RETIREMENT_ENGINE_VERSION, engine.MODEL_RULES.revision);
  for (const key of Object.keys(baseline.rules)) {
    const entry = baseline.register.find(item => item.fields.includes(key));
    assert.ok(entry?.units && entry.source && entry.status && entry.period, key);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(engine.PSS_PROJECTION_BASES)), baseline.elections);
  assert.deepEqual(JSON.parse(JSON.stringify(engine.RAIL_A_SOURCE)), baseline.railA);
});
