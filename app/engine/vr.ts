import type { Rail, PssProjectionBasis } from "./types";
import { TRANSFER_BALANCE_CAP as TBC, TRANSFER_BALANCE_BUFFER as TSB_BUFFER } from "../retirement-core";

export type VrMode = "immediate" | "preserve";

export type VrScenario = {
  age: number;
  mode: VrMode;
  abmRatio: number;
  pensionStart: number;
  pension60: number;
  netPf60: number;
  pssLumpAtExit: number;
  pssLumpAt60: number;
  vrCashAtExit: number;
  vrCashAt60: number;
  pre60GrossPension: number;
  tbcCredit: number;
  headroom: number;
  superEligibleAt60: number;
  potentialAbpAt60: number;
  superOutsideAbp: number;
  flexibleCapitalAt60: number;
};

export const VR_AGES = [57, 58, 59, 60] as const;
export const VR_AGE_FACTORS: Record<number, { abmRatio: number; pcf: number }> = {
  57: { abmRatio: 0.907, pcf: 11.6 },
  58: { abmRatio: 0.938, pcf: 11.4 },
  59: { abmRatio: 0.969, pcf: 11.2 },
  60: { abmRatio: 1, pcf: 11 },
};
export const VR_CURRENT_SALARY = 143_099;
export const VR_PACKAGE_WEEKS = 48;

export function definedBenefitAt60(rail: Rail) {
  const pensionShare = rail.pensionPercent / 100;
  const lumpShare = rail.lumpPercent / 100;
  if (pensionShare > 0) return rail.grossPension * 11 / pensionShare;
  if (lumpShare > 0) return rail.lumpSum / lumpShare;
  return rail.fas * 10;
}

export function vrScenarioPath(rail: Rail, _basis: PssProjectionBasis, realReturn: number, age: number, mode: VrMode): VrScenario {
  const factors = VR_AGE_FACTORS[age] ?? VR_AGE_FACTORS[60];
  const years = Math.max(0, 60 - age);
  const pensionShare = rail.pensionPercent / 100;
  const lumpShare = rail.lumpPercent / 100;
  const definedAt60 = definedBenefitAt60(rail);
  const definedAtExit = definedAt60 * factors.abmRatio;
  // Every rail is already a CPI-reduced, today-dollar provider result. Keep the
  // VR bridge on that same price basis: indexed pension is flat in real terms,
  // while investable cash compounds only at the selected real return.
  const investmentGrowth = Math.pow(1 + realReturn, years);
  const vrCashAtExit = age < 60 ? VR_CURRENT_SALARY * VR_PACKAGE_WEEKS / 52 : 0;
  const vrCashAt60 = vrCashAtExit * investmentGrowth;
  const pensionStart = age === 60 ? rail.grossPension : definedAtExit * pensionShare / factors.pcf;
  const immediatePension60 = pensionStart;
  const immediateLumpAtExit = age === 60 ? rail.lumpSum : definedAtExit * lumpShare;
  const preservedDefinedAt60 = definedAtExit;
  const preservedPension60 = age === 60 ? rail.grossPension : preservedDefinedAt60 * pensionShare / 11;
  const preservedLumpAt60 = age === 60 ? rail.lumpSum : preservedDefinedAt60 * lumpShare;
  const pension60 = mode === "immediate" ? immediatePension60 : preservedPension60;
  const pssLumpAtExit = mode === "immediate" ? immediateLumpAtExit : 0;
  const pssLumpAt60 = mode === "immediate" ? immediateLumpAtExit * investmentGrowth : preservedLumpAt60;
  const tbcPension = mode === "immediate" ? pensionStart : pension60;
  const tbcCredit = tbcPension * 16;
  const headroom = Math.max(0, TBC - tbcCredit);
  const superEligibleAt60 = rail.hostplus + pssLumpAt60;
  const potentialAbpAt60 = Math.min(superEligibleAt60, Math.max(0, headroom - TSB_BUFFER));
  const pre60GrossPension = mode === "immediate"
    ? pensionStart * years
    : 0;
  return {
    age,
    mode,
    abmRatio: factors.abmRatio,
    pensionStart: mode === "immediate" ? pensionStart : 0,
    pension60,
    netPf60: rail.grossPension > 0 ? pension60 * (rail.netPension / rail.grossPension) / 26 : 0,
    pssLumpAtExit,
    pssLumpAt60,
    vrCashAtExit,
    vrCashAt60,
    pre60GrossPension,
    tbcCredit,
    headroom,
    superEligibleAt60,
    potentialAbpAt60,
    superOutsideAbp: Math.max(0, superEligibleAt60 - potentialAbpAt60),
    flexibleCapitalAt60: pssLumpAt60 + vrCashAt60,
  };
}
