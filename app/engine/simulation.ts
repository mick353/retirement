import type { Rail, TaxYear } from "./types";
import {
  COMMAND_CENTRE_DEFAULT_FLOOR, POOL_C_MODELLED_DRAG as POOL_C_DRAG,
  calculateFlatRetirementLedger as calculateCanonicalFlatRetirementLedger,
  fundingPathCounts, countFundingPath, fundingMissTimeline, grossForNet, type PathFundingMisses,
} from "../retirement-core";

export function seededGenerator(seed: number) {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state >>> 0) / 4_294_967_296;
  };
}

export function normalSample(random: () => number) {
  const u = Math.max(1e-9, random());
  const v = Math.max(1e-9, random());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function quantile(values: number[], q: number) {
  const ordered = [...values].sort((a, b) => a - b);
  const index = Math.min(ordered.length - 1, Math.max(0, Math.round((ordered.length - 1) * q)));
  return ordered[index] ?? 0;
}

export function commandMarketPath(rail: Rail, mean: number, volatility: number, seed: number, run: number, replayV2316 = false) {
  // Freeze the old prudent 70/30 offset for everyone. Only a historical replay
  // should vary market returns with opening capital.
  const streamOffset = replayV2316 ? Math.round(rail.capital) : 804_588;
  const random = seededGenerator(seed + run * 7_919 + streamOffset);
  return Array.from({ length: 35 }, () => Math.min(0.45, Math.max(-0.55, mean + volatility * normalSample(random))));
}

export function monteCarloFan(rail: Rail, spend: number, mean: number, taxYear: TaxYear, volatility = 0.12, runs = 600, seed = 20260814, essentials: number | null = null, floor = COMMAND_CENTRE_DEFAULT_FLOOR, replayV2316 = false) {
  const ages = Array.from({ length: 36 }, (_, index) => 60 + index);
  const paths = Array.from({ length: ages.length }, () => [] as number[]);
  const funding = fundingPathCounts(ages.length);
  const misses: PathFundingMisses[] = [];
  for (let run = 0; run < runs; run += 1) {
    const annualReturns = commandMarketPath(rail, mean, volatility, seed, run, replayV2316);
    const path = calculateCanonicalFlatRetirementLedger({
      poolA: rail.poolA, poolC: rail.poolC, netPension: rail.netPension,
      spend, realReturn: mean, poolCDrag: POOL_C_DRAG, annualReturns,
    });
    path.forEach((row, year) => paths[year].push(row.ending));
    misses.push(countFundingPath(funding, path.map(row => ({
      age: row.age, capital: row.ending, planned: row.spend, funded: row.fundedSpend,
    })), floor, essentials));
  }
  return {
    ages,
    p10: paths.map((values) => quantile(values, 0.10)),
    p25: paths.map((values) => quantile(values, 0.25)),
    p50: paths.map((values) => quantile(values, 0.50)),
    p75: paths.map((values) => quantile(values, 0.75)),
    p90: paths.map((values) => quantile(values, 0.90)),
    paths,
    funding,
    misses: { budget: fundingMissTimeline(misses, "budget"), essentials: fundingMissTimeline(misses, "essentials") },
  };
}

export function operationalLedger(rail: Rail, spend: number, realReturn: number, taxYear: TaxYear, annualReturns?: number[]) {
  return calculateCanonicalFlatRetirementLedger({
    poolA: rail.poolA,
    poolC: rail.poolC,
    netPension: rail.netPension,
    spend,
    realReturn,
    poolCDrag: POOL_C_DRAG,
    startAge: 60,
    endAge: 95,
    annualReturns,
  }).map((row) => {
    if (row.isOpening) {
      return {
        year: "Opening position",
        period: "21 Dec 2033",
        ageLabel: "60",
        age: row.age,
        isOpening: true,
        opening: row.opening,
        pension: 0,
        accumulation: 0,
        abp: row.poolA,
        poolC: row.poolC,
        draw: 0,
        spend: 0,
        fundedSpend: 0,
        shortfall: 0,
        reinvestment: 0,
        tax: 0,
        investmentGrowth: 0,
        netIncome: 0,
        grossEquivalent: 0,
        ending: row.ending,
      };
    }
    const startYear = 2033 + row.age - 61;
    return {
      year: `Year ${row.age - 60}`,
      period: `21 Dec ${startYear} → 21 Dec ${startYear + 1}`,
      ageLabel: `${row.age - 1}→${row.age}`,
      age: row.age,
      isOpening: false,
      opening: row.opening,
      pension: row.pension,
      accumulation: 0,
      abp: row.poolA,
      poolC: row.poolC,
      draw: row.draw,
      spend: row.spend,
      fundedSpend: row.fundedSpend,
      shortfall: row.shortfall,
      reinvestment: row.reinvestment,
      tax: row.externalTaxDrag,
      investmentGrowth: row.investmentGrowth,
      netIncome: row.netIncome,
      grossEquivalent: grossForNet(row.netIncome, taxYear),
      ending: row.ending,
    };
  });
}

export function ledgerEndingAtAge(rail: Rail, spend: number, realReturn: number, targetAge: number, taxYear: TaxYear = "2026-27", annualReturns?: number[]) {
  const rows = operationalLedger(rail, spend, realReturn, taxYear, annualReturns);
  return rows.find((row) => row.age === targetAge)?.ending ?? rows[rows.length - 1]?.ending ?? rail.capital;
}
