import { calculateFlatRetirementLedger as calculateCanonicalFlatRetirementLedger, POOL_C_MODELLED_DRAG as POOL_C_DRAG, abpMinimumRateForEndingAge as drawRate } from "../retirement-core";
import type { Rail } from "../retirement-dashboard";
import { clamp } from "./format";

/* ---------------------------------------------------------------------------
   Scenario instruments — shared reads of the canonical ledger.
   Nothing here introduces retirement arithmetic: every number is produced by
   calculateFlatRetirementLedger in app/retirement-core.ts, or by inverting it
   numerically. Pool A is the only pool the flat ledger ever draws from, so it
   is the series these instruments plot.
--------------------------------------------------------------------------- */
export type PoolPath = { age: number; poolA: number; poolC: number; total: number };

export function poolPath(rail: Rail, spend: number, realReturn: number, annualReturns?: number[]): PoolPath[] {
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
  }).map((row) => ({ age: row.age, poolA: row.poolA, poolC: row.poolC, total: row.ending }));
}

export function poolAAtAge(rail: Rail, spend: number, realReturn: number, age: number) {
  const index = clamp(Math.round(age) - 60, 0, 35);
  return poolPath(rail, spend, realReturn)[index]?.poolA ?? 0;
}

/* The highest Pool A path available at a given return: spend only what the
   pension plus the statutory minimum draw already delivers. */
export function poolACeilingPath(rail: Rail, realReturn: number) {
  return poolPath(rail, rail.netPension, realReturn);
}

/* At or below this spend the statutory minimum draw already covers the
   lifestyle gap, so every spend produces one identical Pool A path. */
export function deadZoneCeiling(rail: Rail) {
  return rail.netPension + rail.poolA * drawRate(61);
}

/* Pool A at `age` falls monotonically in spend, so bisection is exact. */
export function solveSpendForPoolA(rail: Rail, age: number, target: number, realReturn: number) {
  let lo = rail.netPension;
  let hi = 900_000;
  for (let i = 0; i < 60; i += 1) {
    const mid = (lo + hi) / 2;
    if (poolAAtAge(rail, mid, realReturn, age) > target) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export function solveReturnForPoolA(rail: Rail, age: number, target: number, spend: number) {
  let lo = -0.08;
  let hi = 0.25;
  for (let i = 0; i < 60; i += 1) {
    const mid = (lo + hi) / 2;
    if (poolAAtAge(rail, spend, mid, age) < target) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/* The spend interval over which Pool A at `age` actually moves. Outside it the
   answer is either the statutory ceiling or zero, and solving is ill-posed. */
export function liveSpendBand(rail: Rail, age: number, realReturn: number) {
  const ceiling = poolAAtAge(rail, rail.netPension, realReturn, age);
  if (ceiling <= 0.5) return null;
  return {
    ceiling,
    lo: solveSpendForPoolA(rail, age, ceiling - 1, realReturn),
    hi: solveSpendForPoolA(rail, age, 0.5, realReturn),
  };
}

/* Pin one Pool A level, then scan spend for a second level the same plan hits.
   The return solve is only valid over part of the spend range, so this looks
   for a bracketing pair of VALID samples instead of trusting the interval ends. */
type JointSolution =
  | { ok: true; spend: number; realReturn: number }
  | { ok: false; reason: "contradictory"; min: number; max: number; sampled: number };

export function solveSpendAndReturn(rail: Rail, pin: { age: number; value: number }, point: { age: number; value: number }): JointSolution {
  const residual = (candidateSpend: number) => {
    const candidateReturn = solveReturnForPoolA(rail, pin.age, pin.value, candidateSpend);
    if (candidateReturn <= -0.0795 || candidateReturn >= 0.2495) return Number.NaN;
    return poolAAtAge(rail, candidateSpend, candidateReturn, point.age) - point.value;
  };
  const low = rail.netPension + 1;
  const high = 700_000;
  const samples = 96;
  const xs: number[] = [];
  const fs: number[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const share = i / samples;
    const candidate = low + (high - low) * share * share;
    xs.push(candidate);
    fs.push(residual(candidate));
  }
  let lo: number | null = null;
  let hi = 0;
  let fLo = 0;
  let previous = -1;
  for (let i = 0; i <= samples; i += 1) {
    if (Number.isNaN(fs[i])) continue;
    if (previous >= 0 && fs[previous] * fs[i] < 0) { lo = xs[previous]; fLo = fs[previous]; hi = xs[i]; break; }
    previous = i;
  }
  if (lo === null) {
    let min = Infinity;
    let max = -Infinity;
    let sampled = 0;
    for (let i = 0; i <= samples; i += 1) {
      if (Number.isNaN(fs[i])) continue;
      sampled += 1;
      const value = fs[i] + point.value;
      if (value < min) min = value;
      if (value > max) max = value;
    }
    return { ok: false, reason: "contradictory", min: Number.isFinite(min) ? min : 0, max: Number.isFinite(max) ? max : 0, sampled };
  }
  let left = lo;
  for (let i = 0; i < 60; i += 1) {
    const mid = (left + hi) / 2;
    const value = residual(mid);
    if (Number.isNaN(value)) break;
    if (fLo * value <= 0) hi = mid; else { left = mid; fLo = value; }
  }
  const solvedSpend = (left + hi) / 2;
  const solvedReturn = solveReturnForPoolA(rail, pin.age, pin.value, solvedSpend);
  if (solvedReturn <= -0.0795 || solvedReturn >= 0.2495) return { ok: false, reason: "contradictory", min: 0, max: 0, sampled: 0 };
  return { ok: true, spend: solvedSpend, realReturn: solvedReturn };
}
