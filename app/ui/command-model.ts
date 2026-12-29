import {
  RAIL_A_SOURCE, PSS_PROJECTION_BASES, PSS_ELECTION_ORDER, PSS_WASH_ANNUAL_LIMIT, POOL_C_MODELLED_DRAG, calculateWashOutcome as calculateCanonicalWashOutcome,
  normaliseElectionForBasis as normaliseCanonicalElectionForBasis,
  normaliseProjectionBasis as normaliseCanonicalProjectionBasis, planReceipt,
  railBOpeningPosition as calculateCanonicalRailBOpeningPosition,
} from "../retirement-core";
import { type CalendarSettings } from "../retirement-payment-calendar";
import {
  type Rail, type TaxYear, type RailKey, type PssElectionKey, type PssProjectionBasisKey,
} from "../engine/types";

export type SectionKey =
  | "overview"
  | "scenario"
  | "visuals"
  | "compare"
  | "pre60"
  | "pss"
  | "frontier"
  | "risk"
  | "estate"
  | "vr"
  | "benchmark"
  | "review"
  | "evidence";

export type ScenarioTool = "lab" | "explore" | "compare" | "frontier" | "surface" | "risk";

export type ScenarioState = {
  rail: RailKey;
  pssElection: PssElectionKey;
  pssProjectionBasis: PssProjectionBasisKey;
  spend: number;
  realReturn: number;
  targetAge: number;
  investmentFloor: number;
  laterCheckAge: number | null;
  homeValue: number;
  taxYear: TaxYear;
  liquidityMonths: number;
  simulationSeed: number;
};

export type Theme = "dark" | "light";

export type ComparisonPlan = Pick<ScenarioState, "rail" | "spend"> & {
  label: string;
  intent: string;
};

export type ReviewSnapshot = ScenarioState & {
  capturedAt: string;
  endCapital: number;
  estate: number;
  annualForecast?: Record<number, ReviewForecast>;
  plan?: ReturnType<typeof planReceipt>;
};

export type SavedCommandPlan = ScenarioState & {
  plan?: ReturnType<typeof planReceipt>;
  calendar?: CalendarSettings | null;
  riskEssentials?: number | null;
  washCycles?: number;
};

export type ReviewForecast = { capital: number; spending: number; pension: number };

export type ActualReviewCheckpoint = {
  reviewedAt: string;
  capital: number | null;
  spending: number | null;
  pension: number | null;
  note: string;
  baseline?: ReviewForecast & { capturedAt: string; origin: "snapshot" | "first-entry" };
};

export type CommandImportInputs = {
  current: ScenarioState;
  riskEssentials: number | null;
  calendar: CalendarSettings | null;
  washCycles: number;
};
export type CommandReviewRecords = {
  saved: Record<string, SavedCommandPlan>;
  reviewSnapshot: ReviewSnapshot | null;
  reviewChecks: Record<string, boolean>;
  actualCheckpoints: Record<number, ActualReviewCheckpoint>;
};
export type ImportedCommandReceipt = { planId?: string; modelRevision?: string } | null;
export type CommandUndo = { inputs: CommandImportInputs; records: CommandReviewRecords; after: Partial<CommandReviewRecords>; receipt: ImportedCommandReceipt };
export const COMMAND_RECOVERY_KEY = "robinson-retirement-command-recovery";
export type CommandImport = {
  recoveryDate?: string;
  retainedCalendar: boolean;
  inputs: CommandImportInputs;
  records: Partial<CommandReviewRecords>;
  receipt: ImportedCommandReceipt;
};

export const EMPTY_CHECKPOINT: ActualReviewCheckpoint = { reviewedAt: "", capital: null, spending: null, pension: null, note: "" };
export const forecastForReview = (row: { ending: number; spend: number; pension: number }): ReviewForecast => ({
  capital: row.ending, spending: row.spend, pension: row.pension,
});
export const RISK_ESSENTIALS_KEY = "robinson-retirement-risk-essentials";
export const PAYMENT_CALENDAR_KEY = "robinson-retirement-payment-calendar";

export const HOME_BASELINE = 500_000;
export const POOL_C_DRAG = POOL_C_MODELLED_DRAG;
export { PSS_ELECTIONS, PSS_PRUDENT_ELECTIONS, PSS_ELECTION_ORDER, PSS_PROJECTION_BASES } from "../retirement-core";

export function normaliseProjectionBasis(value: unknown): PssProjectionBasisKey {
  return normaliseCanonicalProjectionBasis(value);
}

export function electionsForBasis(basisKey: PssProjectionBasisKey) {
  return PSS_PROJECTION_BASES[basisKey].elections;
}

export function electionKeysForBasis(basisKey: PssProjectionBasisKey) {
  const elections = electionsForBasis(basisKey);
  return PSS_ELECTION_ORDER.filter((key) => Boolean(elections[key]));
}

export function normaliseElectionForBasis(basisKey: PssProjectionBasisKey, value: unknown): PssElectionKey {
  return normaliseCanonicalElectionForBasis(basisKey, value);
}

export function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1);
}

export function railBForElection(electionKey: PssElectionKey, basisKey: PssProjectionBasisKey = "source-825"): Rail {
  const engine = calculateCanonicalRailBOpeningPosition(electionKey, basisKey);
  return {
    key: "B",
    short: `Spending frontier · ${engine.label}`,
    name: `Rail B — ${engine.label}`,
    purpose: `Tests the selected ${lowerFirst(engine.basisLabel)} election against spending, TBC, drawdown, tax and estate objectives.`,
    source: engine.source,
    grossPension: engine.grossPension,
    netPension: engine.netPension,
    lumpSum: engine.lumpSum,
    hostplus: engine.hostplus,
    capital: engine.capital,
    dbSpecialValue: engine.dbSpecialValue,
    poolA: engine.poolA,
    poolC: engine.poolC,
    fas: engine.fas,
    electionKey: engine.key,
    electionLabel: engine.label,
    pensionPercent: engine.pensionPercent,
    lumpPercent: engine.lumpPercent,
    lumpTaxFree: engine.lumpTaxFree,
    lumpTaxableTaxed: engine.lumpTaxableTaxed,
    lumpTaxableUntaxed: engine.lumpTaxableUntaxed,
    tbcHeadroom: engine.tbcHeadroom,
    tbcExcess: engine.tbcExcess,
    washTaxableShare: engine.washTaxableShare,
    washEvidence: engine.washEvidence,
  };
}

export const RAILS: Record<RailKey, Rail> = {
  A: {
    key: "A",
    short: "Conservative wealth rail",
    name: "Rail A — conservative wealth / investment benchmark",
    purpose: "Tests the V5.0 three-pool engine against investment-only age-75 targets.",
    source: "March iEstimator / V5.0 / V23",
    ...RAIL_A_SOURCE,
    electionKey: "rail-a",
    electionLabel: "March 2026 60/40 control",
    pensionPercent: 60,
    lumpPercent: 40,
    washEvidence: "Direct March 2026 CSC component split: 75.37% taxable-taxed, 24.63% tax-free and 0% untaxed. Washing is limited to the original PSS lump; Hostplus components remain unresolved.",
  },
  B: railBForElection("60-40"),
};

export function railFor(railKey: RailKey, electionKey: PssElectionKey, basisKey: PssProjectionBasisKey = "source-825") {
  return railKey === "A" ? RAILS.A : railBForElection(electionKey, basisKey);
}

export function washOutcome(rail: Rail, cycles: number, annualAmount = PSS_WASH_ANNUAL_LIMIT) {
  return calculateCanonicalWashOutcome(rail, cycles, annualAmount);
}
