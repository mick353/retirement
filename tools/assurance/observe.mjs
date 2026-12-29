// Observation side only. The Python verifier owns expected values, schedules,
// source-input snapshots and statistical calculations.
import { bases, elections, loadCore, loadEngineModule, loadWorkbench } from "./load.mjs";
const core = loadCore();
const sim = loadEngineModule(core, "simulation");
const vr = loadEngineModule(core, "vr");
const wb = loadWorkbench(core);
const emit = (kind, data) => console.log(JSON.stringify({ kind, ...data }));

for (const year of ["2026-27", "2027-28"]) {
  for (const boundary of [0, 18200, 45000, 135000, 190000, 500000, 2000000]) {
    for (const change of [-.01, 0, .01]) {
      const gross = boundary + change;
      if (gross < 0) continue;
      const net = core.salaryNet(gross, year);
      emit("tax", { year, gross, tax: core.incomeTax(gross, year), net, inverse: core.grossForNet(net, year) });
    }
  }
}
for (let age = 55; age <= 105; age++) {
  emit("rates", { age, birthday: core.abpMinimumRateForEndingAge(age), july: core.abpMinimumRateAtAgeOn1July(age) });
}

for (const sacrifice of [0, 500, 650]) for (const phase3 of [0, 650, 1200]) {
  for (const rate of [-.1, 0, .04, .08]) {
    emit("pre60", { sacrifice, phase3, rate, capital: core.projectHostplusAt60(sacrifice, phase3, rate) });
  }
}

const opening = (basis, key, rail) => {
  const wash = [0, 1, 2, 3, 4, 5, 6, 99].map(cycles => ({ cycles, ...core.calculateWashOutcome(rail, cycles) }));
  emit("opening", { basis, key, rail, wash });
};
opening("rail-a", "60-40", core.RAIL_A_SOURCE);

const bands = [
  { age: 60, unit: "totalDollar", amount: 145000, startOnBirthday: true },
  { age: 70, unit: "totalDollar", amount: 98000, startOnBirthday: true },
  { age: 82, unit: "totalDollar", amount: 112000, startOnBirthday: true },
];
const cases = [
  { poolCPolicy: "after-abp", startAcc: 100000, oneOff: 0, policy: { mode: "adaptive", essentialTotal: 70000 } },
  { poolCPolicy: "preserve", startAcc: 0, oneOff: 0 },
  { poolCPolicy: "after-abp", startAcc: 80000, oneOff: 50000 },
  { poolCPolicy: "above-reserve", poolCReserve: 85000, startAcc: 10000, oneOff: 200000, useReserveForOneOffs: true },
  { poolCPolicy: "above-reserve", poolCReserve: 130000, startAcc: 60000, oneOff: 500000, useReserveForOneOffs: false },
];

for (const basis of bases) for (const key of elections) {
  const rail = core.railBOpeningPosition(key, basis), profile = wb.railBProfileForElection(key, basis);
  opening(basis, key, rail);
  for (const age of [57, 58, 59, 60]) for (const mode of ["immediate", "preserve"]) {
    for (const rate of [-.1, 0, .05]) {
      emit("vr", { basis, key, rate, age, mode,
        outcome: vr.vrScenarioPath(rail, core.PSS_PROJECTION_BASES[basis], rate, age, mode) });
    }
  }
  for (const spend of [76000, 120000, 165000]) for (const rate of [-.12, 0, .065]) {
    for (const allow of [true, false]) {
      const rows = core.calculateFlatRetirementLedger({ ...rail, spend, realReturn: rate, drawPoolCForShortfall: allow });
      emit("flat", { basis, key, spend, rate, allow, rows });
    }
  }
  for (const rate of [-.12, 0, .065]) for (const variant of cases) {
    const opts = {
      ...variant, poolCDrag: .0035, spendMode: "fixed", totalSpendTarget: null, gapGrowth: 0,
      gapBands: bands, abpReturn: rate, oneOffAge: 68, oneOffSpread: 2,
    };
    const { rows } = wb.runModel({ ...opts, profile, healthCostsByAge: new Map([[60, 8000], [83, 32000]]) });
    emit("workbench", { basis, key, opts, rows });
  }
  for (const seed of [17, 20260814, 923570]) {
    const runs = 20, spend = 138000;
    const fan = sim.monteCarloFan(rail, spend, .05, "2026-27", .12, runs, seed, 110000, 500000);
    wb.STATE.simulationSeed = seed;
    wb.STATE.targetAge = 85;
    wb.STATE.essentialSpending = 110000;
    const sampled = wb.runMC({ profile, mean: .05, sd: .12, runs, totalSpendTarget: spend, gapGrowth: 0,
      oneOff: 0, poolCDrag: .0035, poolCPolicy: "preserve", includeFunding: true });
    emit("replay", {
      basis, key, seed, spend, runs, fan, samples: sampled.samples.map(values => Array.from(values)),
      percentiles: sampled.percentiles, funding: sampled.funding, probs: sampled.probs,
      returns: Array.from({length: runs}, (_, run) => sim.commandMarketPath(rail, .05, .12, seed, run)),
    });
  }
}

for (const year of [2032, 2033, 2034]) for (const date of ["01-01", "05-31", "06-01", "06-30", "07-01", "12-21"]) {
  for (const age of [60, 65, 75, 80, 85, 90, 95]) {
    const outcome = core.firstPensionFinancialYear(840887.36, age, year + "-" + date);
    emit("calendar", { age, ...outcome });
  }
}
const estate = loadWorkbench(core);
Object.assign(estate.STATE, {
  totalSpendTarget: 110000, gapGrowth: 0, poolCPolicy: "preserve", oneOff: 0, targetAge: 85,
  likely: .05, poolCDrag: .0035, wash: { enabled: true, startAge: 61, cutoffAge: 75, maxWashes: 6,
    annual: 130000, targetDBT: 0, method: "separate" },
});
for (const basis of bases) for (const key of elections) {
  const profile = estate.railBProfileForElection(key, basis);
  emit("chart", { basis, key, series: estate.estateChart(profile) });
}

// Isolate the planning-only wash ledger, including the prior-snapshot cutoff
// and a declining eligible balance. No Hostplus component split is assumed.
for (const method of ["merged", "separate"]) {
  const profile = { dbSpecialValue: 1400000, washSourceGross: 630000, lumpTaxableTaxed: 420000, washMax: 6 };
  const rows = [700000, 699999.99, 700000.01, 440000, 300000, 900000, 80000, 50000, 0, 420000]
    .map((abp, i) => ({ age: i + 60, abp, acc: 0, launchSnapshot: i === 0 }));
  const schedule = wb.computeWashPath(profile, rows,
    { enabled: true, startAge: 61, cutoffAge: 75, maxWashes: 6, annual: 150000, targetDBT: 0, method });
  emit("estate", { method, rows, schedule });
}
