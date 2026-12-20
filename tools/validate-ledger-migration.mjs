import assert from "node:assert/strict";
import vm from "node:vm";
import { legacyDashboardSource, legacyAtlasSource, legacyMonteCarloSource } from "./fixtures/pass2-legacy-ledgers.mjs";

export function validateLedgerMigration({ core, browserEngine, dashboard, atlasSource, compile, runCommonJs }) {
  // Freeze the old minimum-rate convention too, so sharing the new core cannot
  // make the old and new implementations agree accidentally.
  const frozenMinimum = (age) => age < 65 ? .04 : age < 75 ? .05 : age < 80 ? .06 : age < 85 ? .07 : age < 90 ? .09 : age < 95 ? .11 : .14;
  const oldDashboard = runCommonJs(compile(
    "const POOL_C_DRAG=.0035; const abpMinimumRateAtAgeOn1July=" + frozenMinimum.toString() + ";\n" +
    legacyDashboardSource + "\nconst clamp=(v,min,max)=>Math.max(min,Math.min(max,v));\n" +
    legacyMonteCarloSource + "\nmodule.exports={operationalLedger,monteCarloFan,grossForNet};"
  ), () => { throw new Error("Frozen ledger has no dependencies"); });
  function atlasModel(source) {
    const context = { URLSearchParams, location: { search: "" }, globalThis: { RetirementEngine: browserEngine } };
    vm.createContext(context);
    vm.runInContext(source + "\nthis.ledger=operationalLedger;", context);
    return context;
  }
  const oldAtlas = atlasModel('const POOL_C_DRAG=.0035; const state={taxYear:"2026-27"};\n' + legacyAtlasSource);
  const currentAtlas = atlasModel(atlasSource.slice(atlasSource.indexOf('"use strict";'), atlasSource.indexOf("  function endingAt(")));
  const rails = [core.RAIL_A_SOURCE, ...Object.entries(core.PSS_PROJECTION_BASES).flatMap(([basis, config]) =>
    Object.keys(config.elections).map((key) => core.railBOpeningPosition(key, basis)))];
  // Include non-Robinson inputs to guard the calculation interface, without
  // adding a public template or changing personal source assumptions.
  rails.push({poolA:0,poolC:0,netPension:0}, {poolA:120000,poolC:45000,netPension:20000});
  const json = (value) => JSON.parse(JSON.stringify(value));
  let cases = 0;
  let correctedRows = 0;
  // The frozen converters clipped top-bracket income. Test the exact inverse
  // independently and retain strict comparison for every other field.
  const inverse = (net, year) => 500000 + (net - (year === "2026-27" ? 299130 : 299398)) / .53;
  const verifyRows = (actual, expected, year, message) => {
    const rows = json(actual);
    rows.forEach((row,i) => {
      const gross = inverse(expected[i].netIncome, year);
      if (gross <= 500000) return;
      assert.equal(expected[i].grossEquivalent, 500000);
      assert.ok(Math.abs(row.grossEquivalent - gross) < 1e-6, message + " uncapped salary");
      row.grossEquivalent = 500000;
    });
    assert.deepEqual(rows, json(expected), message);
  };
  for (const year of ["2026-27", "2027-28"]) {
    for (const net of [300000, 650000]) {
      assert.ok(Math.abs(dashboard.grossForNet(net, year) - inverse(net, year)) < 1e-6);
      assert.ok(Math.abs(vm.runInContext('grossForNet('+net+',"'+year+'")', currentAtlas) - inverse(net, year)) < 1e-6);
    }
  }
  for (const rail of rails) for (const spend of [0,76000,90000,110000,167104,300000]) {
    for (const rate of [0,.02,.05,.065,.075]) for (const taxYear of ["2026-27","2027-28"]) {
      const expected = oldDashboard.operationalLedger(rail,spend,rate,taxYear);
      const actual = dashboard.operationalLedger(rail,spend,rate,taxYear);
      verifyRows(actual,expected,taxYear, "Command Centre full-row parity");
      vm.runInContext("state.taxYear="+JSON.stringify(taxYear),oldAtlas);
      vm.runInContext("state.taxYear="+JSON.stringify(taxYear),currentAtlas);
      verifyRows(currentAtlas.ledger(rail,spend,rate),oldAtlas.ledger(rail,spend,rate),taxYear, "Atlas full-row parity");
      const input={...rail,spend,realReturn:rate};
      const engineRows=core.calculateFlatRetirementLedger(input);
      assert.deepEqual(json(browserEngine.calculateFlatRetirementLedger(input)),json(engineRows),"Browser/source engine parity");
      engineRows.forEach((row,i)=>{
        assert.equal(row.ending,expected[i].ending);
        assert.equal(row.poolA,expected[i].abp);
        assert.equal(row.poolC,expected[i].poolC);
        assert.equal(row.shortfall,expected[i].shortfall);
        if(i) {
          assert.ok(Math.abs(row.fundedSpend+row.shortfall-spend)<1e-7,"Spending reconciles");
          assert.ok(row.poolA>=0 && row.poolC>=0,"Balances remain non-negative");
        }
      });
      cases++;
    }
    for (const sequence of [
      Array.from({length:35},(_,i)=>i===0?-.55:.065),
      Array.from({length:35},(_,i)=>i%2?-.2:.3),
      [.02,0,-.1],
    ]) {
      const taxYear = "2026-27";
      const legacy = oldDashboard.operationalLedger(rail, spend, .05, taxYear, sequence);
      const expected = legacy.map((row, index) => {
        if (index === 0) return row;
        const rate = sequence[index - 1] ?? .05;
        const available = legacy[index - 1].abp * (1 + rate);
        if (row.draw <= available) return row;
        correctedRows++;
        const netIncome = row.pension + available;
        return {
          ...row,
          draw: available,
          netIncome,
          fundedSpend: Math.min(spend, netIncome),
          shortfall: Math.max(0, spend - netIncome),
          grossEquivalent: oldDashboard.grossForNet(netIncome, taxYear),
        };
      });
      verifyRows(dashboard.operationalLedger(rail, spend, .05, taxYear, sequence), expected, taxYear, "Volatile rows match the frozen ledger except for corrected withdrawal cash flow");
      const input = { ...rail, spend, realReturn: .05, annualReturns: sequence };
      const engineRows = core.calculateFlatRetirementLedger(input);
      assert.deepEqual(json(browserEngine.calculateFlatRetirementLedger(input)), json(engineRows), "Browser/source engine parity for sampled returns");
      assert.deepEqual(Array.from(engineRows, row => row.ending), Array.from(legacy, row => row.ending), "Sampled balances match the frozen ledger");
      for (const row of engineRows) {
        assert.ok(Math.abs(row.ending - (row.opening + row.investmentGrowth - row.draw + row.reinvestment)) < 1e-7, "Volatile ledger reconciles");
      }
      cases++;
    }
  }
  for (const rail of rails.slice(0,8)) for (const spend of [90000,167104]) {
    const { funding, misses, ...legacyShape } = dashboard.monteCarloFan(rail,spend,.065,"2026-27",.12,30,20260814,null,500000,true);
    assert.deepEqual(json(legacyShape),
      json(oldDashboard.monteCarloFan(rail,spend,.065,"2026-27",.12,30,20260814)),
      "Seeded Monte Carlo: every path and percentile matches the frozen baseline");
    assert.equal(funding.length, legacyShape.ages.length);
    assert.equal(misses.budget.at(-1)?.cumulative ?? 0, 30 - funding.at(-1).lifestyle);
  }
  const auditRail=dashboard.railBForElection("70-30","prudent-630");
  // Independently reconstruct the common stream using the frozen implementation.
  // The old capital term only seeded that generator. The trial rail still supplies
  // the pension and both starting pools. Do not alter the historical fixtures.
  for (const rail of rails.slice(0,9)) {
    const shared = dashboard.monteCarloFan(rail,130000,.05,"2026-27",.12,30,20260814);
    const expected = oldDashboard.monteCarloFan({...rail, capital:804588},130000,.05,"2026-27",.12,30,20260814);
    assert.deepEqual(json(shared.paths),json(expected.paths),"Returns match across elections and rails");
  }
  const comparison = dashboard.monteCarloFan(auditRail,130000,.05,"2026-27",.12,600,20260814);
  assert.equal(comparison.funding[15].capital,451,"Compare and Risk share the full 600 histories");
  assert.equal(comparison.paths[15].slice(0,360).filter(value=>value>=500000).length,280,"Historical Compare prefix");
  const audit=dashboard.monteCarloFan(auditRail,160000,.05,"2026-27",.12,600,20260814,122000);
  assert.deepEqual(json(audit.funding[15]), {
    capital: 427, lifestyle: 11, lifestyleAndCapital: 11, essentials: 16, essentialsAndCapital: 16,
  }, "Capital and funded-budget outcomes are counted on the same 600 paths");
  const paths = Array.from({length:600}, (_, i) => dashboard.commandMarketPath(auditRail,.05,.12,20260814,i));
  for (const rail of [core.RAIL_A_SOURCE, dashboard.railBForElection("100","prudent-630")]) {
    const results = dashboard.monteCarloFan(rail,130000,.05,"2026-27",.12,600,20260814);
    const actual = {capital:0, lifestyle:0, lifestyleAndCapital:0};
    paths.forEach((annualReturns,i) => {
      const rows = core.calculateFlatRetirementLedger({...rail,spend:130000,realReturn:.05,annualReturns,endAge:75});
      const funded = rows.slice(1).every(row => row.shortfall < .005);
      const capital = rows[15].ending >= 500000;
      assert.equal(results.paths[15][i],rows[15].ending);
      actual.capital += Number(capital);
      actual.lifestyle += Number(funded);
      actual.lifestyleAndCapital += Number(funded && capital);
    });
    for (const [metric,value] of Object.entries(actual)) assert.equal(results.funding[15][metric],value);
  }
  const plan = {...auditRail, realReturn:.05, spend:160000};
  const [early, late] = core.compareFlatBudgets(plan,170000,[75,85],500000,paths);
  for (const {current,preview} of [early,late]) {
    const match = audit.funding[current.age - 60];
    assert.equal(current.fundedPaths,match.lifestyle);
    assert.equal(current.jointPaths,match.lifestyleAndCapital);
    assert.equal(preview.fundedPaths,paths.filter(path => dashboard.operationalLedger(auditRail,170000,.05,"2026-27",path)
      .slice(1,current.age - 59).every(row => row.shortfall < .005)).length);
  }
  assert.deepEqual([early.current,early.preview].map(x=>[x.years,Math.round(x.capital),Math.round(x.funded),Math.round(x.unpaid),x.first]),
    [[15,717616,1985945,414055,69],[15,717616,1968596,581404,68]]);
  assert.equal(audit.funding[25].capital, 518);
  assert.equal(audit.funding[25].lifestyleAndCapital, 0);
  assert.equal(audit.misses.budget.findLast(group => group.age <= 75).cumulative, 589);
  assert.equal(audit.misses.essentials.findLast(group => group.age <= 75).cumulative, 584);
  console.log("Legacy replay parity: 16 scenarios, 480 paths and all percentiles unchanged. Shared 600-path funding counts verified.");
  assert.ok(correctedRows > 0, "Sampled fixtures must exercise the corrected loss-year withdrawal");
  const lossYear = { poolA: 100_000, poolC: 50_000, netPension: 100_000, spend: 200_000, realReturn: .05, annualReturns: [-.30], poolCDrag: 0, endAge: 61 };
  const reserve = core.calculateFlatRetirementLedger(lossYear)[1];
  assert.deepEqual([reserve.draw, reserve.fundedSpend, reserve.shortfall, reserve.ending], [70_000, 170_000, 30_000, 35_000]);
  const gapCover = core.calculateFlatRetirementLedger({ ...lossYear, drawPoolCForShortfall: true })[1];
  assert.deepEqual([gapCover.draw, gapCover.poolCDraw, gapCover.fundedSpend, gapCover.shortfall, gapCover.ending], [70_000, 30_000, 200_000, 0, 5_000]);
  assert.equal(core.calculateFlatRetirementLedger({poolA:100,poolC:0,netPension:0,spend:0,realReturn:0,startAge:57,endAge:60}).length,4);
  console.log(`Pass 2 frozen-ledger parity: ${cases} scenarios. The ${correctedRows} corrected volatile cash-flow rows reconcile and all balances match the frozen baseline.`);
}
