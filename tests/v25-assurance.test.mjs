import test from "node:test";
import assert from "node:assert/strict";
import { browserSource, loadCore } from "../tools/assurance/load.mjs";
import { checkMatrix } from "../tools/assurance/matrix.mjs";

const budgets = [76000, 95434.29, 95434.30, 95434.31, 122000, 160000, 300000];

test("both reserve policies conserve cash across eight elections and loss, zero and growth years", () => {
  const result = checkMatrix(loadCore(), budgets);
  assert.equal(result.cases, 896);
  assert.equal(result.years, 31360);
});

test("generated flat plans reconcile to one-year restarts and honour reserve restrictions", () => {
  const engine = loadCore();
  // Separate deterministic stream from either application generator.
  let state = 0x25babe;
  const random = max => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return (state / 4294967296) * max;
  };
  const close = (a, b) => assert.ok(Math.abs(a-b) < 1e-6, String(a) + " versus " + b);
  for (let i = 0; i < 500; i++) {
    const startAge = 55 + Math.floor(random(38));
    const annualReturns = Array.from({ length: 8 }, () => random(1)-.55);
    const input = {
      startAge, endAge: startAge+8, annualReturns,
      poolA: i % 5 ? random(2000000) : 0, poolC: i % 7 ? random(800000) : 0,
      spend: random(300000), netPension: random(175000), poolCDrag: random(.01),
      drawPoolCForShortfall: !!(i%2), realReturn: .05,
    };
    const path = engine.calculateFlatRetirementLedger(input);
    assert.equal(path.length, 9);
    for (let j = 0; j < 8; j++) {
      const { age, poolA, poolC } = path[j];
      const [ , restarted ] = engine.calculateFlatRetirementLedger({
        ...input, poolA, poolC, startAge: age, endAge: age+1,
        realReturn: annualReturns[j], annualReturns: undefined,
      });
      const row = path[j+1];
      assert.equal(row.age, age+1);
      close(row.annualReturn, annualReturns[j]);
      for (const field of ["draw", "fundedSpend", "poolA", "poolC", "shortfall"]) {
        close(restarted[field], row[field]);
      }
      const room = input.drawPoolCForShortfall
        ? Math.min(poolC, poolC * (1+annualReturns[j]-input.poolCDrag)) : 0;
      const expected = input.netPension + Math.min(poolA, poolA*(1+annualReturns[j])) + room;
      close(row.fundedSpend, Math.min(input.spend, expected));
      close(row.ending + row.fundedSpend,
        (poolA+poolC)*(1+annualReturns[j]) - poolC*input.poolCDrag + input.netPension);
    }
  }
});

test("financial invariants detect single faults injected in memory into the actual browser engine", () => {
  // A stale mutation site or invalid syntax fails the suite. Only a discrepancy
  // in a valid financial output counts as detecting a mutant.
  const mutations = [
    ["early birthday", "openingPoolA * abpMinimumRateForEndingAge(age)", "openingPoolA * abpMinimumRateForEndingAge(age + 1)"],
    ["omitted drag", "openingPoolC * poolCDrag", "0"],
    ["doubled reinvestment", "poolCBeforeDraw + reinvestment", "poolCBeforeDraw + 2 * reinvestment"],
    ["phantom spending", "const fundedSpend = Math.min(input.spend, netIncome)", "const fundedSpend = input.spend"],
    ["unfunded draw in loss", "Math.max(0, poolABeforeDraw), Math.max(mandatoryDraw", "openingPoolA, Math.max(mandatoryDraw"],
    ["missing reserve proceeds", "incomeBeforePoolC + poolCDraw", "incomeBeforePoolC"],
  ];
  for (const [label, before, after] of mutations) {
    assert.equal(browserSource.split(before).length, 2, "Mutation site must be unique: " + label);
    const mutant = loadCore(browserSource.replace(before, after));
    assert.throws(() => checkMatrix(mutant, budgets), /Cash identity or funding failure/, label);
  }
});
