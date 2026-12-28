"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FanChart, LineChart } from "./ui/charts";
import { AdjustableControl, Badge, CollapsiblePanel, Metric, PlanNumberInput, SectionHeading } from "./ui/controls";
import { Evidence, SOURCES } from "./ui/evidence";
import { EXPLORER_PANELS, type ExplorerPanel, VisualExplorerPanel } from "./ui/explorer";
import { cashDollars, clamp, compactMoney, fmt1, money, pct, preciseReturn } from "./ui/format";
import { FrontierCurve, capitalTone } from "./ui/frontier";
import { MAX_FLAT_SPEND, SCENARIO_DEFAULTS_VERSION, WASH_CYCLES_KEY, sharedPageUrl, siteAsset, usePlanPersistence } from "./ui/scenario";
import { InverseSolveLab } from "./ui/solve";
import { DecisionSurface } from "./ui/surface";
import { ProbabilityVolume } from "./ui/volume";
import { ASFA_MARCH_2026 } from "./data/benchmarks";
import { VR_AGES, VR_AGE_FACTORS, VR_CURRENT_SALARY, VR_PACKAGE_WEEKS, definedBenefitAt60, vrScenarioPath, type VrMode, type VrScenario } from "./engine/vr";
import { commandMarketPath, monteCarloFan, operationalLedger, ledgerEndingAtAge, quantile } from "./engine/simulation";
import { TRANSFER_BALANCE_CAP as TBC, TRANSFER_BALANCE_BUFFER as TSB_BUFFER, abpMinimumRateForEndingAge as drawRate, PSS_WASH_ANNUAL_LIMIT, grossForNet } from "./retirement-core";
import RetirementAi from "./retirement-ai";
import { SpendingSummary, SpendingTradeoffs } from "./retirement-spending";
import RetirementPaymentCalendar, { modelledPaymentCalendar, readCalendarSettings, type CalendarSettings } from "./retirement-payment-calendar";
import {
  COMMAND_CENTRE_DEFAULT_FLOOR,
  COMMAND_CENTRE_GOALS_STORAGE_KEY,
  HOSTPLUS_BASELINE_RETURN,
  HOSTPLUS_STARTING_BALANCE,
  PLANNED_RETIREMENT_DATE,
  POOL_C_MODELLED_DRAG,
  TRANSFER_BALANCE_BUFFER,
  TRANSFER_BALANCE_CAP,
  abpMinimumRateAtAgeOn1July,
  assessSpending,
  calculateFlatRetirementLedger as calculateCanonicalFlatRetirementLedger,
  calculateWashOutcome as calculateCanonicalWashOutcome,
  RETIREMENT_ENGINE_VERSION,
  commandCentreSpend,
  countFundingPath,
  firstPensionFinancialYear,
  fundingMissTimeline,
  fundingPathCounts,
  FUNDING_TOLERANCE,
  CASH_BRIDGE_EVENT_LABELS,
  retirementCashBridge,
  laterInvestmentCheckAge,
  normaliseElectionForBasis as normaliseCanonicalElectionForBasis,
  normaliseProjectionBasis as normaliseCanonicalProjectionBasis,
  optionalNonNegative,
  planReceipt,
  pssEstimateDate,
  projectHostplusAt60,
  railBOpeningPosition as calculateCanonicalRailBOpeningPosition,
  undoImportedEntries,
  type CashBridgeEvent,
  type FundingMissKind,
  type PathFundingMisses,
} from "./retirement-core";

import type { Rail, TaxYear, RailKey, PssElectionKey, PssProjectionBasisKey, PssElection, PssProjectionBasis } from "./engine/types";
export type { Rail, TaxYear, PssProjectionBasis } from "./engine/types";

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

type ComparisonPlan = Pick<ScenarioState, "rail" | "spend"> & {
  label: string;
  intent: string;
};

type ReviewSnapshot = ScenarioState & {
  capturedAt: string;
  endCapital: number;
  estate: number;
  annualForecast?: Record<number, ReviewForecast>;
  plan?: ReturnType<typeof planReceipt>;
};

type SavedCommandPlan = ScenarioState & {
  plan?: ReturnType<typeof planReceipt>;
  calendar?: CalendarSettings | null;
  riskEssentials?: number | null;
  washCycles?: number;
};

type ReviewForecast = { capital: number; spending: number; pension: number };

type ActualReviewCheckpoint = {
  reviewedAt: string;
  capital: number | null;
  spending: number | null;
  pension: number | null;
  note: string;
  baseline?: ReviewForecast & { capturedAt: string; origin: "snapshot" | "first-entry" };
};

type CommandImportInputs = {
  current: ScenarioState;
  riskEssentials: number | null;
  calendar: CalendarSettings | null;
  washCycles: number;
};
type CommandReviewRecords = {
  saved: Record<string, SavedCommandPlan>;
  reviewSnapshot: ReviewSnapshot | null;
  reviewChecks: Record<string, boolean>;
  actualCheckpoints: Record<number, ActualReviewCheckpoint>;
};
type ImportedCommandReceipt = { planId?: string; modelRevision?: string } | null;
type CommandUndo = { inputs: CommandImportInputs; records: CommandReviewRecords; after: Partial<CommandReviewRecords>; receipt: ImportedCommandReceipt };
const COMMAND_RECOVERY_KEY = "robinson-retirement-command-recovery";
type CommandImport = {
  recoveryDate?: string;
  retainedCalendar: boolean;
  inputs: CommandImportInputs;
  records: Partial<CommandReviewRecords>;
  receipt: ImportedCommandReceipt;
};

const EMPTY_CHECKPOINT: ActualReviewCheckpoint = { reviewedAt: "", capital: null, spending: null, pension: null, note: "" };
const forecastForReview = (row: { ending: number; spend: number; pension: number }): ReviewForecast => ({
  capital: row.ending, spending: row.spend, pension: row.pension,
});
const RISK_ESSENTIALS_KEY = "robinson-retirement-risk-essentials";
const PAYMENT_CALENDAR_KEY = "robinson-retirement-payment-calendar";

const HOME_BASELINE = 500_000;
const POOL_C_DRAG = POOL_C_MODELLED_DRAG;
const PSS_ELECTIONS: Record<PssElectionKey, PssElection> = {
  "60-40": { key: "60-40", label: "60% pension / 40% lump", pensionPercent: 60, lumpPercent: 40, grossPension: 91_776.03, netPensionPf: 3_316.93, netPension: 86_240.18, lumpSum: 673_024.21, lumpTaxFree: 160_278.23, lumpTaxableTaxed: 512_745.98, lumpTaxableUntaxed: 0, fas: 168_256.05, source: "1 Sep 2026 CSC iEstimator · 60/40" },
  "65-35": { key: "65-35", label: "65% pension / 35% lump", pensionPercent: 65, lumpPercent: 35, grossPension: 99_424.03, netPensionPf: 3_611.09, netPension: 93_888.34, lumpSum: 588_896.19, lumpTaxFree: 140_243.46, lumpTaxableTaxed: 448_652.73, lumpTaxableUntaxed: 0, fas: 168_256.05, source: "1 Sep 2026 CSC iEstimator · 65/35" },
  "70-30": { key: "70-30", label: "70% pension / 30% lump", pensionPercent: 70, lumpPercent: 30, grossPension: 107_072.03, netPensionPf: 3_905.24, netPension: 101_536.24, lumpSum: 504_768.16, lumpTaxFree: 120_208.67, lumpTaxableTaxed: 384_559.49, lumpTaxableUntaxed: 0, fas: 168_256.05, source: "1 Sep 2026 CSC iEstimator · 70/30" },
  "100": { key: "100", label: "100% pension / no lump", pensionPercent: 100, lumpPercent: 0, grossPension: 152_960.05, netPensionPf: 5_504.01, netPension: 143_104.26, lumpSum: 0, lumpTaxFree: 0, lumpTaxableTaxed: 0, lumpTaxableUntaxed: 0, fas: 168_256.05, source: "1 Sep 2026 CSC iEstimator · 100% pension" },
};
const PSS_PRUDENT_ELECTIONS: Partial<Record<PssElectionKey, PssElection>> = {
  "60-40": { key: "60-40", label: "60% pension / 40% lump", pensionPercent: 60, lumpPercent: 40, grossPension: 88_571.01, netPensionPf: 3_102.79, netPension: 80_672.54, lumpSum: 649_520.78, lumpTaxFree: 177_975.75, lumpTaxableTaxed: 471_545.03, lumpTaxableUntaxed: 0, fas: 162_380.20, source: "1 Sep 2026 CSC iEstimator · 60/40 · 6/5/3" },
  "65-35": { key: "65-35", label: "65% pension / 35% lump", pensionPercent: 65, lumpPercent: 35, grossPension: 95_951.93, netPensionPf: 3_386.67, netPension: 88_053.42, lumpSum: 568_330.69, lumpTaxFree: 155_728.77, lumpTaxableTaxed: 412_601.91, lumpTaxableUntaxed: 0, fas: 162_380.20, source: "1 Sep 2026 CSC iEstimator · 65/35 · 6/5/3" },
  "70-30": { key: "70-30", label: "70% pension / 30% lump", pensionPercent: 70, lumpPercent: 30, grossPension: 103_332.85, netPensionPf: 3_670.55, netPension: 95_434.30, lumpSum: 487_140.59, lumpTaxFree: 133_481.80, lumpTaxableTaxed: 353_658.78, lumpTaxableUntaxed: 0, fas: 162_380.20, source: "1 Sep 2026 CSC iEstimator · 70/30 · 6/5/3" },
  "100": { key: "100", label: "100% pension / no lump", pensionPercent: 100, lumpPercent: 0, grossPension: 147_713.96, netPensionPf: 5_214.45, netPension: 135_575.70, lumpSum: 0, lumpTaxFree: 0, lumpTaxableTaxed: 0, lumpTaxableUntaxed: 0, fas: 162_485.36, source: "9 Sep 2026 CSC iEstimator · 100% pension · 6/5/3" },
};
const PSS_ELECTION_ORDER: PssElectionKey[] = ["60-40", "65-35", "70-30", "100"];

const PSS_PROJECTION_BASES: Record<PssProjectionBasisKey, PssProjectionBasis> = {
  "source-825": {
    key: "source-825",
    label: "Current CSC source basis",
    shortLabel: "8.2 / 5 / 2.5",
    fundEarnings: 0.082,
    salaryGrowth: 0.05,
    cpi: 0.025,
    realFundEarnings: (1.082 / 1.025) - 1,
    realSalaryGrowth: (1.05 / 1.025) - 1,
    sourceStatus: "source-backed",
    sourceDate: "1 September 2026",
    elections: PSS_ELECTIONS,
    note: "All four election outputs and their tax components are read directly from the active CSC iEstimator PDFs.",
  },
  "prudent-630": {
    key: "prudent-630",
    label: "Prudent sensitivity basis",
    shortLabel: "6 / 5 / 3",
    fundEarnings: 0.06,
    salaryGrowth: 0.05,
    cpi: 0.03,
    realFundEarnings: (1.06 / 1.03) - 1,
    realSalaryGrowth: (1.05 / 1.03) - 1,
    sourceStatus: "source-backed",
    sourceDate: "1 and 9 September 2026",
    elections: PSS_PRUDENT_ELECTIONS,
    note: "All four elections are direct CSC outputs. The 60/40, 65/35 and 70/30 estimates use the 1 September snapshot and FAS $162,380.20; the 100% pension estimate uses the later 9 September snapshot and FAS $162,485.36.",
  },
};

function normaliseProjectionBasis(value: unknown): PssProjectionBasisKey {
  return normaliseCanonicalProjectionBasis(value);
}

function electionsForBasis(basisKey: PssProjectionBasisKey) {
  return PSS_PROJECTION_BASES[basisKey].elections;
}

function electionKeysForBasis(basisKey: PssProjectionBasisKey) {
  const elections = electionsForBasis(basisKey);
  return PSS_ELECTION_ORDER.filter((key) => Boolean(elections[key]));
}

function normaliseElectionForBasis(basisKey: PssProjectionBasisKey, value: unknown): PssElectionKey {
  return normaliseCanonicalElectionForBasis(basisKey, value);
}

function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1);
}

function railBForElection(electionKey: PssElectionKey, basisKey: PssProjectionBasisKey = "source-825"): Rail {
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

const RAILS: Record<RailKey, Rail> = {
  A: {
    key: "A",
    short: "Conservative wealth rail",
    name: "Rail A — conservative wealth / investment benchmark",
    purpose: "Tests the V5.0 three-pool engine against investment-only age-75 targets.",
    source: "March iEstimator / V5.0 / V23",
    grossPension: 78_382.04,
    netPension: 76_041.68,
    lumpSum: 574_801.66,
    hostplus: 317_447.66,
    capital: 892_249.32,
    dbSpecialValue: 1_254_112.64,
    poolA: 840_887.36,
    poolC: 51_361.96,
    fas: 143_700.42,
    electionKey: "rail-a",
    electionLabel: "March 2026 60/40 control",
    pensionPercent: 60,
    lumpPercent: 40,
    lumpTaxFree: 141_581.47,
    lumpTaxableTaxed: 433_220.20,
    lumpTaxableUntaxed: 0,
    tbcHeadroom: 845_887.36,
    tbcExcess: 0,
    washTaxableShare: 433_220.20 / 574_801.66,
    washEvidence: "Direct March 2026 CSC component split: 75.37% taxable-taxed, 24.63% tax-free and 0% untaxed. Washing is limited to the original PSS lump; Hostplus components remain unresolved.",
  },
  B: railBForElection("60-40"),
};

function railFor(railKey: RailKey, electionKey: PssElectionKey, basisKey: PssProjectionBasisKey = "source-825") {
  return railKey === "A" ? RAILS.A : railBForElection(electionKey, basisKey);
}

function washOutcome(rail: Rail, cycles: number, annualAmount = PSS_WASH_ANNUAL_LIMIT) {
  return calculateCanonicalWashOutcome(rail, cycles, annualAmount);
}

const NAV: { key: SectionKey; label: string; group: string }[] = [
  { key: "overview", label: "Command Centre", group: "Decide" },
  { key: "scenario", label: "Scenario", group: "Decide" },
  { key: "pre60", label: "Present → 60", group: "Build" },
  { key: "pss", label: "PSS & three pools", group: "Build" },
  { key: "estate", label: "Tax & estate", group: "Protect" },
  { key: "vr", label: "VR option", group: "Protect" },
  { key: "benchmark", label: "Global position", group: "Context" },
  { key: "review", label: "Annual review", group: "Context" },
  { key: "evidence", label: "Evidence & audit", group: "Context" },
];

const SCENARIO_TOOLS: { key: ScenarioTool; label: string; hint: string }[] = [
  { key: "lab", label: "Lab", hint: "Adjust one plan and see its immediate income, capital and estate effects." },
  { key: "explore", label: "Explore", hint: "See the plan as six interactive illustrations, annual income, return paths or a strategy map." },
  { key: "compare", label: "Compare", hint: "Compare the balanced, lifestyle-led and estate-first presets on like-for-like assumptions." },
  { key: "frontier", label: "Frontier", hint: "Trade annual spending against later investment capital and estate." },
  { key: "surface", label: "Surface", hint: "Compare what stays invested after spending from your pension and both investment pools." },
  { key: "risk", label: "Risk", hint: "Stress sequence, volatility and capital-routing outcomes." },
];

type GuideCopy = { use: string; read: string; limit: string };
const SECTION_GUIDES: Partial<Record<SectionKey, GuideCopy>> = {
  overview: { use: "Open Active comparison plan to check your pension election, annual spending, investment return and target age.", read: "Planned spending is your budget. Funded spending is what the pension and allowed withdrawals pay. A shortfall is the unpaid part of the budget.", limit: "Investment balances exclude the home. Gross estate adds your home before costs and tax. The payslip shows pay after payroll deductions. Household bills are unknown, so the comparison cannot show spare cash." },
  pre60: { use: "Follow the dated contribution phases and change the contribution inputs to test the balance at 60.", read: "Compare the projected Hostplus balance with the source-backed retirement opening; a sensitivity is not a new provider estimate.", limit: "Contribution timing and investment returns are assumptions. Check actual balances and contribution records before using a result." },
  pss: { use: "Select one CSC projection basis and one PSS election, then inspect the pension, lump sum and Pool A/B/C opening.", read: "A larger pension may leave a smaller lump and less Pool A headroom; compare spending support as well as capital.", limit: "The two provider bases use different source snapshots. Hostplus tax components and future provider execution remain unresolved." },
  estate: { use: "Review gross and illustrative after-tax estate separately, then inspect the source-limited NCC wash assumptions.", read: "Notice which assets are in super, outside super and in the home before comparing outcomes.", limit: "Beneficiary status, actual tax components, gains and contribution eligibility must be confirmed; these are modelled tax comparisons." },
  vr: { use: "Choose an age and pathway, then inspect the age-60 source anchor and the illustrated bridge from earlier retirement.", read: "Compare pension start, investable cash and the capital at 60 for each pathway.", limit: "Ages 57–59 are illustrations, not CSC quotations. Obtain formal estimates and tax components before deciding." },
  benchmark: { use: "Use the external spending figures as context beside your own after-tax cashflow and active plan.", read: "Compare household type and assumptions before drawing a conclusion from a benchmark.", limit: "The pay reference is after payroll deductions. Household costs are unknown. Check funded retirement spending in Risk before comparing budgets." },
  review: { use: "Select Capture current snapshot before recording actual spending or investment balances. Use the checklist to record your review.", read: "Compare the snapshot, actuals and latest forecast for the same age. Recorded actuals stay tied to their saved forecast.", limit: "Review records are saved in this browser. Use Export settings and Download full backup to include them." },
  evidence: { use: "Check the source register and the EXACT, ESTIMATED, MODELLED and SPECULATIVE labels.", read: "Trace an important figure to its active rail, election, provider basis and dated source.", limit: "The site publishes derived figures, not the private source PDFs; revisit source and rule changes before acting." },
};
const SCENARIO_GUIDES: Record<ScenarioTool, GuideCopy> = {
  lab: { use: "Set an annual after-tax budget and read the ledger. Use Solve and spend to preview a spending or return change. Open First retirement year and fund payment dates to enter starting bank cash, dated deposits and extra bills.", read: "Compare spending paid and unpaid with investments left. Select Update calendar for date changes and Calculate cash balance for deposits and bills. The lowest bank balance checks opening cash and each closing balance. The first day short checks closing cash only. Apply a Solve and spend result when you want to use it in the active plan.", limit: "The cash estimate depends on the dates and amounts you enter. Check your investment goal separately in Risk." },
  explore: { use: "Choose an illustration or Income by year. Tap the chart or move the age control to inspect a year.", read: "Use Income by year to see what funded spending. Open Table for the full ledger. The gap is the budget above net PSS. Gross draw is the actual withdrawal, including any surplus saved. Select Compare Rail for both sets of balances at the inspected age. Changing the age you inspect keeps the plan's investment checkpoint in Active comparison plan.", limit: "Explore uses Command Centre's flat budget and keeps Pool C invested. Set spending by age and other Pool C rules in V23." },
  compare: { use: "Read the preset cards with the current investment return and target age. Select Use spend & rail to adopt a card's budget and rail here. Preview this example in V23 opens a temporary, read-only copy. Your working plans stay put until you explicitly apply a change.", read: "Read spending, investments and gross estate together. The joint count requires every annual budget to be paid and the investment goal to be reached. Compare and Risk test both rails against the same 600 histories. Add a later age in Active comparison plan to see that balance too.", limit: "A higher investment balance can come from spending less. Use Risk to check whether the budget is paid in every year." },
  frontier: { use: "Select a spending point or move the annual spending control. Use Active comparison plan to change the target age.", read: "Compare what you requested with what was actually paid. When withdrawals run out, a smaller request can fund more spending over time. The estate figure adds the selected home value.", limit: "A triangle flags unpaid spending. Red marks investments below your goal. Preview the next budget before applying it. Open Risk for the year-by-year breakdown." },
  surface: { use: "Tap a point or select it with the arrow keys to preview an annual budget and assumed real return. The preview stays visible after selection.", read: "Compare keeping Pool C invested with drawing it after Pools A and B. Read the amount unfunded alongside investments left at your target age.", limit: "Apply updates the budget and return in Command Centre, where Pool C stays invested. Open the V23 draft to test Pool C withdrawals." },
  risk: { use: "Open Edit investment goal and ages to set your minimum and the birthdays to check. Enter an essentials budget to check it separately.", read: "The joint check counts histories that pay the budget every year and reach the investment minimum at the chosen age. When spending first falls short counts each history once. The typical gap is the median unpaid amount in that first year. Select Inspect one path to see how it was funded.", limit: "The funding and investment checks use the same 600 histories with 12% volatility and keep Pool C invested. If essentials exceed the annual budget, preview spending that amount first. A gap can come from the lower spending instruction alone. The 3D volume uses a separate sample with its own size and volatility. Its filters track Pool A at 95. Only the annual funding checks tell you whether bills were paid." },
};

const FRONTIER_SPENDS = [90_000, 100_000, 110_000, 120_000, 130_000];
const RETURNS = [0.04, 0.05, 0.065];
function normaliseCommandPlan(candidate: Partial<ScenarioState>): ScenarioState {
  const basis = normaliseProjectionBasis(candidate.pssProjectionBasis);
  const finite = (value: unknown, fallback: number) => (
    (typeof value === "number" || typeof value === "string" && value.trim() !== "") && Number.isFinite(Number(value))
      ? Number(value) : fallback
  );
  const targetAge = Math.round(clamp(finite(candidate.targetAge, 75), 70, 95));
  return {
    rail: candidate.rail === "A" ? "A" : "B",
    pssElection: normaliseElectionForBasis(basis, candidate.pssElection),
    pssProjectionBasis: basis,
    spend: commandCentreSpend(finite(candidate.spend, 110_000)),
    realReturn: clamp(finite(candidate.realReturn, .05), .02, .075),
    targetAge,
    investmentFloor: optionalNonNegative(candidate.investmentFloor) ?? COMMAND_CENTRE_DEFAULT_FLOOR,
    laterCheckAge: laterInvestmentCheckAge(candidate.laterCheckAge, targetAge),
    homeValue: clamp(finite(candidate.homeValue, HOME_BASELINE), 300_000, 1_000_000),
    taxYear: candidate.taxYear === "2027-28" ? "2027-28" : "2026-27",
    liquidityMonths: Math.round(clamp(finite(candidate.liquidityMonths, 12), 0, 24)),
    simulationSeed: Math.round(clamp(finite(candidate.simulationSeed, 20260814), 1, 2_147_483_647)),
  };
}

// Match equal entries first, one for one. This keeps repeated bills visible
// and avoids showing a change when a file only reordered the same payments.
function commandCashChanges(before: CalendarSettings | null, after: CalendarSettings | null) {
  const incoming = [...(after?.cashBridge?.events ?? [])];
  const take = (match: (item: CashBridgeEvent) => boolean) => {
    const index = incoming.findIndex(match);
    return index < 0 ? undefined : incoming.splice(index, 1)[0];
  };
  const rows = (before?.cashBridge?.events ?? []).map(old => ({
    old, next: take(item => old.date === item.date && old.kind === item.kind && old.amount === item.amount),
  }));
  for (const row of rows) row.next ??= take(item => item.date === row.old.date && item.kind === row.old.kind);
  const text = (item?: CashBridgeEvent) => item ? `${item.date} · ${CASH_BRIDGE_EVENT_LABELS[item.kind]} · ${cashDollars(item.amount)}` : "—";
  return [
    ...rows.map(({ old, next }) => ({ before: text(old), after: text(next), status: !next ? "Removed" : next.amount !== old.amount ? "Changed" : "" })),
    ...incoming.map(item => ({ before: "—", after: text(item), status: "Added" })),
  ];
}

function commandImportFields({ current, calendar, riskEssentials, washCycles }: CommandImportInputs) {
  const { rail: railKey, pssElection, pssProjectionBasis, spend, realReturn, taxYear, investmentFloor, targetAge, laterCheckAge } = current;
  const rail = railFor(railKey, pssElection, pssProjectionBasis);
  const rows = calculateCanonicalFlatRetirementLedger({
    poolA: rail.poolA, poolC: rail.poolC, netPension: rail.netPension, spend, realReturn, poolCDrag: POOL_C_DRAG,
  });
  const dates = !calendar || calendar.useModelledCalendar ? modelledPaymentCalendar(rail.poolA) : calendar;
  const cash = calendar?.cashBridge && retirementCashBridge(dates.retirementDate, spend, calendar.cashBridge);
  const years = rows.map(row => ({ age: row.age, capital: row.ending, planned: row.spend, funded: row.fundedSpend }));
  const checkpoint = (age: number) => {
    const balance = assessSpending(years, age, investmentFloor, riskEssentials);
    return `Age ${age} · ${money(balance.funded)} funded · ${money(Math.max(0, balance.planned - balance.funded))} unfunded · ${money(balance.capital ?? 0)} invested`;
  };
  return [
    ["Pension and source", `${cashDollars(rail.netPension)}/yr net · ${rail.electionLabel} · ${railKey === "A" ? "March control" : PSS_PROJECTION_BASES[pssProjectionBasis].label}`],
    ["Opening investments", cashDollars(rail.capital)],
    ["Annual spending", `${money(spend)}/yr flat budget`],
    ["Essentials", riskEssentials === null ? "Unset" : `${money(riskEssentials)}/yr`],
    ["Real return / volatility / Pool C drag", `${pct(realReturn, 1)} / 12% / ${pct(POOL_C_DRAG, 2)}`],
    ["Pool C", "Keep invested"],
    ["Minimum investment goal", money(investmentFloor)],
    ["Target check", checkpoint(targetAge)],
    ["Later check", laterCheckAge === null ? "Off" : checkpoint(laterCheckAge)],
    ["Home value / tax year", `${money(current.homeValue)} / ${taxYear}`],
    ["Reserve policy / wash cycles", `${current.liquidityMonths} months / ${washCycles}`],
    ["Risk sample", `600 paths · seed ${current.simulationSeed}`],
    ["Payment calendar", calendar && !calendar.useModelledCalendar ? `Entered dates from ${calendar.retirementDate}` : "Modelled dates"],
    ["Retirement date / first PSS payday", `${dates.retirementDate} / ${dates.firstPssPayday ?? "Unset"}`],
    ["Account-based pension start", `${dates.abpStart} · age ${dates.abpAge} · ${cashDollars(dates.abpOpening)}`],
    ["Next 1 July", `Age ${dates.nextJulyAge} · ${dates.nextJulyBalance === null ? "Balance unset" : cashDollars(dates.nextJulyBalance)}`],
    ["Starting bank cash and dated payments", calendar?.cashBridge
      ? `${cashDollars(calendar.cashBridge.startingCash)} starting cash · ${calendar.cashBridge.days} days · ${calendar.cashBridge.events.length} dated movements`
      : "Cash estimate unset"],
    ["Lowest bank balance", cash ? `${cashDollars(cash.lowest.balance)} · ${cash.lowest.date} ${cash.lowest.atOpening ? "at opening" : "at close"}` : "Unset"],
    ["First negative day", cash ? cash.firstNegative ?? "None in this window" : "Unset"],
    ["Movements outside the cash window", cash ? String(cash.outsideWindow.length) : "Unset"],
  ];
}
const THEME_STORAGE_KEY = "robinson-retirement-theme";
const NAV_DRAWER_MEDIA = "(max-width: 1180px)";

function normaliseTheme(value: string | null | undefined): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}

function initialTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  const queryTheme = normaliseTheme(new URLSearchParams(window.location.search).get("theme"));
  if (queryTheme) return queryTheme;
  try {
    return normaliseTheme(window.localStorage.getItem(THEME_STORAGE_KEY))
      ?? normaliseTheme(window.localStorage.getItem("robinson-atlas-theme"))
      ?? "dark";
  } catch {
    return "dark";
  }
}

const COMPARISON_PLANS: Record<string, ComparisonPlan> = {
  baseline: { label: "Balanced baseline", intent: "Central lifestyle and estate compromise", rail: "B", spend: 110_000 },
  lifestyle: { label: "Lifestyle-led", intent: "More active-retirement spending", rail: "B", spend: 130_000 },
  estate: { label: "Estate-first", intent: "Lower draw and conservative rail", rail: "A", spend: 90_000 },
};

function HistoricalRiskSample({ rail, spend, mean, taxYear, seed, floor, age }: {
  rail: Rail; spend: number; mean: number; taxYear: TaxYear; seed: number; floor: number; age: number;
}) {
  const [open, setOpen] = useState(false);
  const historical = useMemo(() => {
    if (!open) return null;
    const sample = monteCarloFan(rail, spend, mean, taxYear, .12, 600, seed, null, floor, true);
    const balances = sample.paths[age - 60];
    return [360, 600].map(size => balances.slice(0, size).filter(value => value >= floor).length);
  }, [open, rail, spend, mean, taxYear, seed, floor, age]);
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Reproduce a V23.16 investment check</summary>
    <p>Use the original inputs and seed. The earlier method varied the market sample with starting capital. This replay only explains older results. Your current checks stay on the shared sample.</p>
    {historical && <p>Rail {rail.key} · {money(spend)}/yr · seed {seed} · investments of at least {money(floor)} at {age}. Old Compare sample {historical[0]} of 360. Old Risk sample {historical[1]} of 600.</p>}
  </details>;
}

function endingWithShock(rail: Rail, spend: number, mean: number, targetAge: number, shockAge: number, shock: number, taxYear: TaxYear) {
  const annualReturns = Array.from({ length: 35 }, (_, index) => 61 + index === shockAge ? shock : mean);
  return ledgerEndingAtAge(rail, spend, mean, targetAge, taxYear, annualReturns);
}

function contributionWhatIf(phase2: number, phase3: number, nominalReturn: number) {
  return projectHostplusAt60(phase2, phase3, nominalReturn);
}

export default function RetirementDashboard() {
  const [section, setSection] = useState<SectionKey>("overview");
  const [scenarioTool,setScenarioTool]=useState<ScenarioTool>("lab");
  const [explorerPanel,setExplorerPanel]=useState<ExplorerPanel>("studio");
  const [visualView,setVisualView]=useState("horizon");
  const [railKey, setRailKey] = useState<RailKey>("B");
  const [pssElection, setPssElection] = useState<PssElectionKey>("70-30");
  const [pssProjectionBasis, setPssProjectionBasis] = useState<PssProjectionBasisKey>("source-825");
  const [spend, setSpend] = useState(110_000);
  const [riskEssentials, setRiskEssentials] = useState<number | null>(null);
  const [calendar, setCalendar] = useState<CalendarSettings | null>(null);
  const [importedPlan, setImportedPlan] = useState<ImportedCommandReceipt>(null);
  const [realReturn, setRealReturn] = useState(0.05);
  const [targetAge, setTargetAge] = useState(75);
  const [investmentFloor, setInvestmentFloor] = useState(COMMAND_CENTRE_DEFAULT_FLOOR);
  const [laterCheckAge, setLaterCheckAge] = useState<number | null>(null);
  const [carryGoalsToV23, setCarryGoalsToV23] = useState(false);
  const [homeValue, setHomeValue] = useState(HOME_BASELINE);
  const [taxYear, setTaxYear] = useState<TaxYear>("2026-27");
  const [liquidityMonths, setLiquidityMonths] = useState(12);
  const [simulationSeed, setSimulationSeed] = useState(20260814);
  const [scenarioHydrated, setScenarioHydrated] = useState(false);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [navAsDrawer, setNavAsDrawer] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try { return window.localStorage.getItem("robinson-retirement-nav-collapsed") === "1"; } catch { return false; }
  });
  const navMenuRef = useRef<HTMLButtonElement>(null);
  const menuExpanded = navAsDrawer ? navOpen : !navCollapsed;

  useEffect(() => {
    const viewport = window.matchMedia(NAV_DRAWER_MEDIA);
    const updateMode = () => {
      setNavAsDrawer(viewport.matches);
      setNavOpen(false);
    };
    updateMode();
    viewport.addEventListener("change", updateMode);
    return () => viewport.removeEventListener("change", updateMode);
  }, []);

  useEffect(() => {
    try { window.localStorage.setItem("robinson-retirement-nav-collapsed", navCollapsed ? "1" : "0"); } catch { /* storage unavailable */ }
  }, [navCollapsed]);

  useEffect(() => {
    try { window.localStorage.setItem(THEME_STORAGE_KEY, theme); } catch { /* preference only */ }
    const pageUrl = new URL(window.location.href);
    if (pageUrl.searchParams.get("theme") !== theme) {
      pageUrl.searchParams.set("theme", theme);
      window.history.replaceState(null, "", `${pageUrl.pathname}${pageUrl.search}${pageUrl.hash}`);
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#071321" : "#eef3fb");
  }, [theme]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      if (event.key === "Escape" && navOpen) {
        setNavOpen(false);
        navMenuRef.current?.focus();
        return;
      }
      if (typing || event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "[" && navMenuRef.current) {
        event.preventDefault();
        if (document.getElementById("retirement-sidebar")?.contains(target)) navMenuRef.current.focus();
        navMenuRef.current.click();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);
  const [showLedger, setShowLedger] = useState(false);
  const [washCycles, setWashCycles] = useState(6);
  const [vrAge, setVrAge] = useState(57);
  const [vrMode, setVrMode] = useState<VrMode>("immediate");
  const [phase2, setPhase2] = useState(650);
  const [phase3, setPhase3] = useState(1_200);
  const [nominalReturn, setNominalReturn] = useState(HOSTPLUS_BASELINE_RETURN);
  const [cashflowAge, setCashflowAge] = useState(65);
  const [saved, setSaved] = useState<Record<string, SavedCommandPlan>>({});
  const [reviewSnapshot, setReviewSnapshot] = useState<ReviewSnapshot | null>(null);
  const [reviewChecks, setReviewChecks] = useState<Record<string, boolean>>({});
  const [actualReviewAge, setActualReviewAge] = useState(75);
  const [actualCheckpoints, setActualCheckpoints] = useState<Record<number, ActualReviewCheckpoint>>({});
  const importRef = useRef<HTMLInputElement>(null);
  const importDialog = useRef<HTMLDialogElement>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  const importRequest = useRef(0);
  const [pendingImport, setPendingImport] = useState<CommandImport | null>(null);
  useLayoutEffect(() => {
    // The asynchronous file read can finish a frame before React commits the
    // preview. Only present the dialog once its comparison rows are mounted.
    if (pendingImport && !importDialog.current?.open) importDialog.current?.showModal();
  }, [pendingImport]);
  const [importMessage, setImportMessage] = useState("");
  const [importUndo, setImportUndo] = useState<CommandUndo | null>(null);
  const [hasRecovery, setHasRecovery] = useState(false);
  const [omitCalendar, setOmitCalendar] = useState(false);
  const exportDialog = useRef<HTMLDialogElement>(null);
  const [preparedSettings, setPreparedSettings] = useState<{ name: string; plan: string; sharing: string; backup: string } | null>(null);
  const planControlsRef = useRef<HTMLDetailsElement>(null);
  const riskTraceRef = useRef<HTMLElement>(null);
  const [riskMissKind, setRiskMissKind] = useState<FundingMissKind>("budget");
  const [riskExample, setRiskExample] = useState<{ fan: ReturnType<typeof monteCarloFan>; pathIndex: number } | null>(null);

  const projectionBasis = PSS_PROJECTION_BASES[pssProjectionBasis];
  const activePssElections = electionsForBasis(pssProjectionBasis);
  const activePssElectionKeys = electionKeysForBasis(pssProjectionBasis);
  const effectivePssElection = normaliseElectionForBasis(pssProjectionBasis, pssElection);
  const rail = useMemo(() => railFor(railKey, effectivePssElection, pssProjectionBasis), [railKey, effectivePssElection, pssProjectionBasis]);
  const portfolioDraw = Math.max(0, spend - rail.netPension);
  const firstYearStatutoryMinimum = firstPensionFinancialYear(rail.poolA, 60, PLANNED_RETIREMENT_DATE).minimum;
  const pssSurplus = Math.max(0, rail.netPension - spend);
  const ledger = useMemo(() => operationalLedger(rail, spend, realReturn, taxYear), [rail, spend, realReturn, taxYear]);
  const firstUnfundedYear = ledger.find((row) => !row.isOpening && row.shortfall >= FUNDING_TOLERANCE);
  const endCapital = ledger.find((row) => row.age === targetAge)?.ending ?? rail.capital;
  const estate = endCapital + homeValue;
  const grossEquivalent = grossForNet(spend, taxYear);
  const fan = useMemo(() => monteCarloFan(rail, spend, realReturn, taxYear, .12, 600, simulationSeed, riskEssentials, investmentFloor), [rail, spend, realReturn, taxYear, simulationSeed, riskEssentials, investmentFloor]);
  const trajectoryLabels = Array.from({ length: Math.max(1, targetAge - 60 + 1) }, (_, i) => 60 + i);
  const trajectoryReturns = [
    { rate: realReturn, active: true },
    ...[.04, .065].filter(rate => Math.abs(rate - realReturn) > 1e-12).map(rate => ({ rate, active: false })),
  ].sort((a, b) => a.rate - b.rate);
  const trajectorySeries = trajectoryReturns.map(({ rate: r, active }, i) => ({
    name: `${preciseReturn(r)} real${active ? " · active" : " · comparison"}`,
    color: active ? "#47d6a0" : ["#f3a950", "#6f8cff", "#9d79ff"][i],
    values: trajectoryLabels.map((age) => ledgerEndingAtAge(rail, spend, r, age, taxYear)),
  }));
  const currentPf = 2_908.56;
  const retirementPf = spend / 26;
  const yearsToTarget = targetAge - 60;
  const fundedPf = ledger.slice(1, yearsToTarget + 1).reduce((sum, row) => sum + row.fundedSpend, 0) / (yearsToTarget * 26);
  const liquidityTarget = portfolioDraw * liquidityMonths / 12;
  const liquidityGap = Math.max(0, liquidityTarget - rail.poolC);
  const currentScenario = useMemo<ScenarioState>(() => ({ rail: railKey, pssElection: effectivePssElection, pssProjectionBasis, spend, realReturn, targetAge, homeValue, taxYear, liquidityMonths, simulationSeed, investmentFloor, laterCheckAge }), [railKey, effectivePssElection, pssProjectionBasis, spend, realReturn, targetAge, homeValue, taxYear, liquidityMonths, simulationSeed, investmentFloor, laterCheckAge]);
  const activeCalendar = useMemo(() => calendar?.useModelledCalendar ? { ...calendar, abpOpening: rail.poolA } : calendar, [calendar, rail.poolA]);
  const commandPlan = useMemo(() => planReceipt({
    workspace: "command-centre", modelRevision: RETIREMENT_ENGINE_VERSION, source: rail.source,
    sourceDate: pssEstimateDate(currentScenario.rail, currentScenario.pssProjectionBasis, currentScenario.pssElection),
    poolCPolicy: "preserve", periodConvention: "Birthday to birthday · opening balance at age 60",
    simulationSeed: currentScenario.simulationSeed,
    assumptions: {
      ...currentScenario,
      investmentFloor: currentScenario.investmentFloor === COMMAND_CENTRE_DEFAULT_FLOOR ? undefined : currentScenario.investmentFloor,
      laterCheckAge: currentScenario.laterCheckAge ?? undefined,
      netPension: rail.netPension, openingA: rail.poolA, openingC: rail.poolC, riskEssentials, washCycles, calendar: activeCalendar,
    },
  }), [currentScenario, rail, riskEssentials, washCycles, activeCalendar]);
  const applyCommandPlan = (candidate: Partial<ScenarioState>) => {
    const s = normaliseCommandPlan(candidate);
    setRailKey(s.rail); setPssElection(s.pssElection); setPssProjectionBasis(s.pssProjectionBasis);
    setSpend(s.spend); setRealReturn(s.realReturn); setTargetAge(s.targetAge); setHomeValue(s.homeValue);
    setTaxYear(s.taxYear); setLiquidityMonths(s.liquidityMonths); setSimulationSeed(s.simulationSeed);
    setInvestmentFloor(s.investmentFloor); setLaterCheckAge(s.laterCheckAge);
  };
  const changeTargetAge = (age: number) => {
    setTargetAge(age);
    setLaterCheckAge(previous => laterInvestmentCheckAge(previous, age));
  };
  const editInvestmentGoals = () => {
    if (planControlsRef.current) planControlsRef.current.open = true;
    document.getElementById("cc-investment-floor")?.focus();
  };
  const vrBasis = railKey === "A" ? PSS_PROJECTION_BASES["source-825"] : projectionBasis;
  const vrImmediatePaths = VR_AGES.map((age) => vrScenarioPath(rail, vrBasis, realReturn, age, "immediate"));
  const vrPreservePaths = VR_AGES.map((age) => vrScenarioPath(rail, vrBasis, realReturn, age, "preserve"));
  const selectedVrImmediate = vrImmediatePaths.find((row) => row.age === vrAge)!;
  const selectedVrPreserve = vrPreservePaths.find((row) => row.age === vrAge)!;
  const selectedVrPath = vrMode === "immediate" ? selectedVrImmediate : selectedVrPreserve;
  const v23SpendPlanUrl = sharedPageUrl("deep-model.html?page=income", currentScenario, theme, carryGoalsToV23);
  const v23DecisionUrl = sharedPageUrl("deep-model.html?page=decisionbrief", currentScenario, theme, carryGoalsToV23);
  const v23PolicyUrl = sharedPageUrl("deep-model.html?page=guardrails", currentScenario, theme, carryGoalsToV23);
  const atlasUrl = sharedPageUrl("?section=scenario&tool=explore", currentScenario, theme);
  const targetIndex = clamp(targetAge - 60, 0, fan.ages.length - 1);
  const targetProbability = fan.funding[targetIndex].capital / Math.max(1, fan.paths[targetIndex].length);
  const wash = washOutcome(rail, washCycles);
  const taxableStart = wash.taxableStart;
  const taxableRemaining = wash.taxableRemaining;
  const dbtStart = taxableStart * 0.17;
  const dbtRemaining = taxableRemaining * 0.17;
  const dbtSaved = dbtStart - dbtRemaining;
  const aiContext: Record<string, unknown> = {
    metadata: {
      modelVersion: RETIREMENT_ENGINE_VERSION,
      baselineDate: "September 2026 PSS election release",
      currency: "AUD",
      valueBasis: "Real dollars unless specifically labelled nominal",
      activeSection: section,
      retirementDate: "2033-12-21",
      retirementAge: 60,
    },
    activeScenario: {
      rail: railKey,
      pssElection: effectivePssElection,
      pssProjectionBasis,
      pssProjectionBasisLabel: projectionBasis.label,
      pssElectionLabel: rail.electionLabel,
      railName: rail.name,
      railPurpose: rail.purpose,
      railSource: rail.source,
      requestedAnnualNetSpending: spend,
      annualNetSpending: ledger[1].fundedSpend,
      annualPortfolioDraw: ledger[1].draw,
      annualFigureBasis: "Annual net spending and portfolio draw are funded first-year amounts. Later years may differ. Pool C stays invested.",
      realReturn,
      targetAge,
      homeValue,
      taxYear,
      liquidityMonths,
      liquidityTarget,
      simulationSeed,
      requestedAnnualGapAboveNetPension: portfolioDraw,
      annualPssSurplusBeforePortfolioDraw: pssSurplus,
      firstUnfundedPlanningYear: firstUnfundedYear?.year ?? null,
      firstUnfundedPlanningYearShortfall: firstUnfundedYear?.shortfall ?? 0,
      firstFinancialYearMinimumIllustration: firstYearStatutoryMinimum,
      modelledInvestmentCapitalAtTarget: endCapital,
      modelledGrossEstateAtTarget: estate,
      salaryGrossEquivalent: grossEquivalent,
      requestedBudgetPerFortnight: retirementPf,
      averageFundedSpendingPerFortnightThroughTargetAge: fundedPf,
      payrollReference: "10 September 2026 net pay after payroll deductions. Household expenses unknown. Do not infer spare cash from the difference between pay and retirement spending.",
      netPayAfterPayrollDeductionsPerFortnight: currentPf,
    },
    governedRails: RAILS,
    governedPssElections: activePssElections,
    governedPssProjectionBases: PSS_PROJECTION_BASES,
    controls: {
      generalTransferBalanceCap: TRANSFER_BALANCE_CAP,
      transferBalanceBuffer: TRANSFER_BALANCE_BUFFER,
      poolCModelledDistributionDrag: POOL_C_DRAG,
      retirementDollarBasis: "real",
      railDifference: "Rail B uses the selected 1 September 2026 CSC election. Rail A preserves the March/V5 control baseline. Spending does not create the pension difference.",
      providerProjectionAssumptions: `${projectionBasis.label}: ${pct(projectionBasis.fundEarnings, 1)} fund earnings, ${pct(projectionBasis.salaryGrowth, 1)} salary growth and ${pct(projectionBasis.cpi, 1)} CPI before retirement. This source basis is separate from the active post-retirement ${pct(realReturn, 1)} real-return assumption.`,
    },
    deterministicTrajectories: trajectorySeries.map((series) => ({ name: series.name, ages: trajectoryLabels, values: series.values })),
    probabilityLens: {
      method: "600 reproducible three-pool simulations with the selected flat-spend lens, annual statutory draws, Pool C routing, a constant selected mean and 12% annual volatility",
      seed: simulationSeed,
      targetThreshold: investmentFloor,
      probabilityAtSelectedTarget: targetProbability,
      ages: fan.ages,
      percentile10: fan.p10,
      percentile25: fan.p25,
      percentile50: fan.p50,
      percentile75: fan.p75,
      percentile90: fan.p90,
      limitation: "A stress-test frequency, not a forecast probability. It preserves the Command Centre's flat-spend, three-pool routing but excludes market regimes, product fees, future legislation, provider financial-year payment timing and personal spending shocks. Raw paths are omitted from the chat payload; governed percentile curves and the exact target test are supplied.",
    },
    operationalLedger: ledger,
    nccWash: {
      componentEvidence: rail.washEvidence,
      completedCycles: washCycles,
      availableCycles: wash.maxCycles,
      totalPssLumpWashed: wash.washed,
      annualWash: PSS_WASH_ANNUAL_LIMIT,
      taxableShare: rail.washTaxableShare,
      deathBenefitTaxRate: 0.17,
      taxableComponentAtStart: taxableStart,
      taxableComponentRemaining: taxableRemaining,
      illustrativeDeathBenefitTaxAtStart: dbtStart,
      illustrativeDeathBenefitTaxRemaining: dbtRemaining,
      illustrativeDeathBenefitTaxSaved: dbtSaved,
      executionControl: "Commute from the original taxable interest and recontribute as a distinct tax-free interest. Confirm Hostplus can maintain the required separate interests before acting.",
      comparators: ["Separate-interest strategy", "Merged-interest warning comparator"],
    },
    voluntaryRedundancy: {
      classification: "Illustrative scenario calibrated to the March/V5 age factors; not a CSC estimate",
      selectedAge: vrAge,
      selectedMode: vrMode,
      activeRail: railKey,
      activeElection: rail.electionLabel,
      providerBasis: railKey === "A" ? "March/V5 historical control" : projectionBasis.label,
      providerCpi: vrBasis.cpi,
      postRetirementRealReturn: realReturn,
      immediatePensionPath: vrImmediatePaths,
      preserveTo60Path: vrPreservePaths,
      formalEvidenceRequired: "CSC VR estimates at ages 57, 58 and 59 for each election under consideration, including pension and lump tax components",
    },
    preRetirement: { phase2ContributionPerFortnight: phase2, phase3ContributionPerFortnight: phase3, nominalReturn, hostplusStartingBalance: HOSTPLUS_STARTING_BALANCE, workbookReconciledAt8Percent: projectHostplusAt60(650, 1_200, HOSTPLUS_BASELINE_RETURN), upperPlanningAnchor: 317_447.66 },
    savedScenarios: saved,
    annualReview: { snapshot: reviewSnapshot, checks: reviewChecks, actualCheckpoints },
    comparisonPlans: COMPARISON_PLANS,
    sourceRegister: SOURCES,
    links: { activeV23Scenario: v23SpendPlanUrl, activeAtlasScenario: atlasUrl, modelReference: "/model-reference.html", modelReferenceText: "/model-reference.txt" },
  };

  useEffect(() => {
    const normalised = normaliseElectionForBasis(pssProjectionBasis, pssElection);
    if (normalised !== pssElection) setPssElection(normalised);
  }, [pssProjectionBasis, pssElection]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const params = new URLSearchParams(window.location.search);
        const requestedSection=params.get("section");
        const legacyTool:Partial<Record<SectionKey,ScenarioTool>>={scenario:"lab",visuals:"explore",compare:"compare",frontier:"frontier",risk:"risk"};
        if(requestedSection && legacyTool[requestedSection as SectionKey]){
          setSection("scenario");
          const requestedTool=params.get("tool");
          setScenarioTool(SCENARIO_TOOLS.some(item=>item.key===requestedTool)?requestedTool as ScenarioTool:legacyTool[requestedSection as SectionKey]!);
        }else if(NAV.some(item=>item.key===requestedSection))setSection(requestedSection as SectionKey);
        if(EXPLORER_PANELS.some(item=>item.key===params.get("panel")))setExplorerPanel(params.get("panel") as ExplorerPanel);
        if(["horizon","river","orbit","waterfall","sunburst","table"].includes(params.get("view")||""))setVisualView(params.get("view")!);
        const activeScenario = localStorage.getItem("robinson-retirement-shared-scenario");
        const savedGoals = JSON.parse(localStorage.getItem(COMMAND_CENTRE_GOALS_STORAGE_KEY) || "null") as Pick<ScenarioState, "investmentFloor" | "laterCheckAge"> | null;
        const raw = localStorage.getItem("robinson-retirement-scenarios");
        const snapshot = localStorage.getItem("robinson-retirement-review-snapshot");
        const checks = localStorage.getItem("robinson-retirement-review-checks");
        const actuals = localStorage.getItem("robinson-retirement-actual-checkpoints");
        setHasRecovery(Boolean(localStorage.getItem(COMMAND_RECOVERY_KEY)));
        const savedCalendar = localStorage.getItem(PAYMENT_CALENDAR_KEY);
        if (savedCalendar) {
          try { setCalendar(readCalendarSettings(JSON.parse(savedCalendar))); } catch { /* use the modelled calendar */ }
        }
        const storedWashCycles = localStorage.getItem(WASH_CYCLES_KEY);
        if (storedWashCycles !== null && Number.isInteger(Number(storedWashCycles)) && Number(storedWashCycles) >= 0) setWashCycles(Number(storedWashCycles));
        const savedEssentials = localStorage.getItem(RISK_ESSENTIALS_KEY);
        if (savedEssentials !== null && Number.isFinite(Number(savedEssentials)) && Number(savedEssentials)>=0) {
          setRiskEssentials(Number(savedEssentials));
        }
        const cached = activeScenario ? JSON.parse(activeScenario) as Partial<ScenarioState> & { defaultsVersion?: number } : null;
        if (params.get("shared") === "1") {
          const optionalNumber = (key: string) => params.has(key) && params.get(key) !== "" ? Number(params.get(key)) : undefined;
          applyCommandPlan({ rail: params.get("rail") === "A" ? "A" : "B", pssElection: (["60-40", "65-35", "70-30", "100"] as string[]).includes(String(params.get("pss"))) ? params.get("pss") as PssElectionKey : "70-30", pssProjectionBasis: normaliseProjectionBasis(params.get("basis")), spend: optionalNumber("spend"), realReturn: optionalNumber("return"), targetAge: optionalNumber("age"), homeValue: optionalNumber("home"), taxYear: params.get("taxYear") === "2027-28" ? "2027-28" : "2026-27", liquidityMonths: optionalNumber("reserveMonths"), simulationSeed: optionalNumber("seed"),
            investmentFloor: optionalNonNegative(params.get("floor")) ?? savedGoals?.investmentFloor,
            laterCheckAge: params.has("checkAge") ? optionalNumber("checkAge") ?? null : savedGoals?.laterCheckAge,
          });
        } else if (cached) {
          // Default operating basis since 2026-10-03: Rail B 70/30. Caches written before defaultsVersion 2 that still
          // sit on the old defaults (Rail A, or Rail B 60/40 on the current source basis) migrate once; later choices are kept.
          const legacyDefault = Number(cached.defaultsVersion || 0) < SCENARIO_DEFAULTS_VERSION && (cached.rail === "A" || ((cached.pssElection ?? "60-40") === "60-40" && normaliseProjectionBasis(cached.pssProjectionBasis) === "source-825"));
          applyCommandPlan({ ...cached, ...savedGoals, ...(legacyDefault ? { rail: "B", pssElection: "70-30", pssProjectionBasis: "source-825" } as const : {}) });
        }
        if (raw) setSaved(JSON.parse(raw));
        if (snapshot) setReviewSnapshot(JSON.parse(snapshot));
        if (checks) setReviewChecks(JSON.parse(checks));
        if (actuals) setActualCheckpoints(JSON.parse(actuals));
      } catch { /* local preference only */ }
      setScenarioHydrated(true);
    }, 0);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register(siteAsset("sw.js")).catch(() => undefined);
    return () => clearTimeout(timer);
  }, []);

  usePlanPersistence({ currentScenario, scenarioHydrated, theme, section, scenarioTool, explorerPanel, visualView, washCycles });

  const go = (key: SectionKey) => {
    const tools:Partial<Record<SectionKey,ScenarioTool>>={scenario:"lab",visuals:"explore",compare:"compare",frontier:"frontier",risk:"risk"};
    if(tools[key]){setScenarioTool(tools[key]!);setSection("scenario");}
    else setSection(key);
    setNavOpen(false);
    if (navOpen) navMenuRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openScenarioTool=(tool:ScenarioTool)=>{
    setScenarioTool(tool);
    setSection("scenario");
    setNavOpen(false);
    window.scrollTo({top:0,behavior:"smooth"});
  };

  const saveSlot = (slot: string) => {
    const next = { ...saved, [slot]: { ...currentScenario, plan: commandPlan, calendar: activeCalendar, riskEssentials, washCycles } };
    setSaved(next);
    localStorage.setItem("robinson-retirement-scenarios", JSON.stringify(next));
  };

  const loadSlot = (slot: string) => {
    const s = saved[slot];
    if (!s) return;
    applyCommandPlan(s);
    if (s.calendar !== undefined) applyCalendar(s.calendar);
    if (s.riskEssentials !== undefined) applyRiskEssentials(s.riskEssentials);
    if (typeof s.washCycles === "number") setWashCycles(s.washCycles);
  };

  const applyComparisonPlan = (plan: ComparisonPlan) => {
    setRailKey(plan.rail);
    setSpend(plan.spend);
  };

  const chooseProjectionBasis = (basisKey: PssProjectionBasisKey) => {
    const nextBasis = normaliseProjectionBasis(basisKey);
    const nextElection = normaliseElectionForBasis(nextBasis, effectivePssElection);
    const nextRail = railBForElection(nextElection, nextBasis);
    setPssProjectionBasis(nextBasis);
    setPssElection(nextElection);
    setRailKey("B");
    setWashCycles(nextRail.lumpSum > 0 ? Math.ceil(nextRail.lumpSum / PSS_WASH_ANNUAL_LIMIT) : 0);
  };

  const captureReview = () => {
    const annualForecast = Object.fromEntries(ledger.filter(row=>!row.isOpening).map(row=>[row.age,forecastForReview(row)]));
    const snapshot: ReviewSnapshot = { ...currentScenario, capturedAt: new Date().toISOString(), endCapital, estate, annualForecast, plan: commandPlan };
    setReviewSnapshot(snapshot);
    localStorage.setItem("robinson-retirement-review-snapshot", JSON.stringify(snapshot));
  };

  const toggleReviewCheck = (key: string) => {
    const next = { ...reviewChecks, [key]: !reviewChecks[key] };
    setReviewChecks(next);
    localStorage.setItem("robinson-retirement-review-checks", JSON.stringify(next));
  };

  const updateActualCheckpoint = (field: "capital" | "spending" | "pension", rawValue: string) => {
    const value = rawValue === "" ? null : Number(rawValue);
    if (value !== null && (!Number.isFinite(value) || value < 0)) return;
    const current = actualCheckpoints[actualReviewAge] ?? EMPTY_CHECKPOINT;
    const reviewedAt = new Date().toISOString();
    const hasActual = [current.capital,current.spending,current.pension].some(item=>typeof item==="number");
    const snapshotRow = reviewSnapshot?.annualForecast?.[actualReviewAge];
    const ledgerRow = ledger.find(row=>row.age===actualReviewAge&&!row.isOpening);
    let baseline = current.baseline;
    if (!baseline && !hasActual && value !== null && ledgerRow) {
      baseline = snapshotRow && reviewSnapshot
        ? { ...snapshotRow, capturedAt: reviewSnapshot.capturedAt, origin: "snapshot" }
        : { ...forecastForReview(ledgerRow), capturedAt: reviewedAt, origin: "first-entry" };
    }
    const next = { ...actualCheckpoints, [actualReviewAge]: { ...current, [field]: value, reviewedAt, baseline } };
    setActualCheckpoints(next);
    localStorage.setItem("robinson-retirement-actual-checkpoints", JSON.stringify(next));
  };

  const updateActualCheckpointNote = (note: string) => {
    const current = actualCheckpoints[actualReviewAge] ?? EMPTY_CHECKPOINT;
    const next = { ...actualCheckpoints, [actualReviewAge]: { ...current, note, reviewedAt: new Date().toISOString() } };
    setActualCheckpoints(next);
    localStorage.setItem("robinson-retirement-actual-checkpoints", JSON.stringify(next));
  };

  const applyRiskEssentials = (value: number | null) => {
    setRiskEssentials(value);
    if (value === null) localStorage.removeItem(RISK_ESSENTIALS_KEY);
    else localStorage.setItem(RISK_ESSENTIALS_KEY, String(value));
  };
  const applyCalendar = (value: CalendarSettings | null) => {
    setCalendar(value);
    try {
      if (value === null) localStorage.removeItem(PAYMENT_CALENDAR_KEY);
      else localStorage.setItem(PAYMENT_CALENDAR_KEY, JSON.stringify(value));
    } catch { /* the calendar remains usable in this session */ }
  };

  const exportSettings = () => {
    const payload = { version: RETIREMENT_ENGINE_VERSION, exportedAt: new Date().toISOString(), current: currentScenario, plan: commandPlan, riskEssentials, calendar: activeCalendar, washCycles };
    setOmitCalendar(false);
    // A partial plan has no full-plan ID. Import keeps the recipient’s calendar.
    setPreparedSettings({
      name: commandPlan.planId,
      plan: JSON.stringify({ ...payload, exportScope: "plan-only" }, null, 2),
      sharing: JSON.stringify({ ...payload, calendar: undefined, plan: { ...commandPlan, planId: undefined }, exportScope: "plan-only" }, null, 2),
      backup: JSON.stringify({ ...payload, exportScope: "backup", saved, reviewSnapshot, reviewChecks, actualCheckpoints }, null, 2),
    });
    const preview = exportDialog.current?.querySelector("details");
    if (preview) preview.open = false;
    exportDialog.current?.showModal();
  };
  const planPreview = omitCalendar ? preparedSettings?.sharing : preparedSettings?.plan;
  const downloadSettings = (scope: "plan-only" | "backup") => {
    if (!preparedSettings || !planPreview) return;
    const blob = new Blob([scope === "plan-only" ? planPreview : preparedSettings.backup], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `robinson-retirement-${scope === "plan-only" && omitCalendar ? "without-calendar" : preparedSettings.name}-${scope}.json`; a.click(); URL.revokeObjectURL(url);
    exportDialog.current?.close();
  };

  const localImportInputs = { current: currentScenario, calendar: activeCalendar, riskEssentials, washCycles };
  const localReviewRecords = { saved, reviewSnapshot, reviewChecks, actualCheckpoints };
  const incomingFields = pendingImport ? commandImportFields(pendingImport.inputs) : [];
  const applyImportInputs = (inputs: CommandImportInputs) => {
    applyCommandPlan(inputs.current);
    applyRiskEssentials(inputs.riskEssentials);
    applyCalendar(inputs.calendar);
    setWashCycles(inputs.washCycles);
  };
  const applyReviewRecords = (records: Partial<CommandReviewRecords>) => {
    if (records.saved !== undefined) {
      localStorage.setItem("robinson-retirement-scenarios", JSON.stringify(records.saved));
      setSaved(records.saved);
    }
    if (records.reviewSnapshot !== undefined) {
      if (records.reviewSnapshot === null) localStorage.removeItem("robinson-retirement-review-snapshot");
      else localStorage.setItem("robinson-retirement-review-snapshot", JSON.stringify(records.reviewSnapshot));
      setReviewSnapshot(records.reviewSnapshot);
    }
    if (records.reviewChecks !== undefined) {
      localStorage.setItem("robinson-retirement-review-checks", JSON.stringify(records.reviewChecks));
      setReviewChecks(records.reviewChecks);
    }
    if (records.actualCheckpoints !== undefined) {
      localStorage.setItem("robinson-retirement-actual-checkpoints", JSON.stringify(records.actualCheckpoints));
      setActualCheckpoints(records.actualCheckpoints);
    }
  };
  const reverseRecordChanges = ({ records, after }: Pick<CommandUndo, "records" | "after">): Partial<CommandReviewRecords> => ({
    ...(after.saved && { saved: undoImportedEntries(saved, records.saved, after.saved) }),
    ...(after.reviewChecks && { reviewChecks: undoImportedEntries(reviewChecks, records.reviewChecks, after.reviewChecks) }),
    ...(after.actualCheckpoints && { actualCheckpoints: undoImportedEntries(actualCheckpoints, records.actualCheckpoints, after.actualCheckpoints) }),
    ...(after.reviewSnapshot !== undefined && JSON.stringify(reviewSnapshot) === JSON.stringify(after.reviewSnapshot) && { reviewSnapshot: records.reviewSnapshot }),
  });
  const importSettings = async (file?: File, recoveryDate?: string) => {
    if (!file) return;
    const request = ++importRequest.current;
    try {
      const parsed = JSON.parse(await file.text());
      if (request !== importRequest.current) return;
      const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
      if (!isRecord(parsed)) throw new Error("Choose a Command Centre settings file.");
      const receipt = isRecord(parsed.plan) ? parsed.plan : {};
      if (receipt.workspace === "v23" || parsed.state && !parsed.current) throw new Error("Open this detailed plan export in V23.");
      const candidate = parsed.current;
      if (candidate !== undefined && (!isRecord(candidate) || !Object.keys(currentScenario).some(key => Object.hasOwn(candidate, key)))) {
        throw new Error("Choose a file with Command Centre plan settings.");
      }
      const incomingCalendar = parsed.calendar == null ? null : readCalendarSettings(parsed.calendar);
      if (parsed.calendar != null && !incomingCalendar) throw new Error("Check the calendar dates and amounts in the file.");
      const incomingEssentials = optionalNonNegative(parsed.riskEssentials);
      if (parsed.riskEssentials != null && incomingEssentials === null) throw new Error("Check the essentials budget in the file.");
      const records: Partial<CommandReviewRecords> = {};
      if (parsed.exportScope !== "plan-only") {
        if (isRecord(parsed.saved)) records.saved = Object.fromEntries(Object.entries(parsed.saved)
          .filter(([key, value]) => ["A", "B", "C"].includes(key) && isRecord(value))) as CommandReviewRecords["saved"];
        const snapshot = parsed.reviewSnapshot;
        if (recoveryDate && snapshot === null) records.reviewSnapshot = null;
        if (isRecord(snapshot) && typeof snapshot.capturedAt === "string" && Number.isFinite(snapshot.endCapital)) records.reviewSnapshot = snapshot as ReviewSnapshot;
        if (isRecord(parsed.reviewChecks)) records.reviewChecks = Object.fromEntries(Object.entries(parsed.reviewChecks)
          .filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"));
        if (isRecord(parsed.actualCheckpoints)) records.actualCheckpoints = Object.fromEntries(Object.entries(parsed.actualCheckpoints)
          .filter(([age, value]) => Number.isInteger(Number(age)) && isRecord(value))) as CommandReviewRecords["actualCheckpoints"];
      }
      if (candidate === undefined && !Object.keys(records).length && parsed.calendar === undefined
        && parsed.riskEssentials === undefined && parsed.washCycles === undefined) throw new Error("Choose a Command Centre settings file.");
      setPendingImport({
        recoveryDate,
        retainedCalendar: parsed.calendar === undefined,
        inputs: {
          current: candidate === undefined ? currentScenario : normaliseCommandPlan(candidate as Partial<ScenarioState>),
          riskEssentials: parsed.riskEssentials === undefined ? riskEssentials : incomingEssentials,
          calendar: parsed.calendar === undefined ? activeCalendar : incomingCalendar,
          washCycles: typeof parsed.washCycles === "number" && Number.isInteger(parsed.washCycles) && parsed.washCycles >= 0 ? parsed.washCycles : washCycles,
        },
        records,
        receipt: {
          planId: typeof receipt.planId === "string" ? receipt.planId : undefined,
          modelRevision: typeof receipt.modelRevision === "string" ? receipt.modelRevision : undefined,
        },
      });
      setImportMessage("");
    } catch (error) {
      if (request === importRequest.current) setImportMessage(error instanceof Error && !(error instanceof SyntaxError) ? error.message : "Could not read this settings JSON.");
    }
  };
  const reviewRecovery = () => {
    try {
      const copy = JSON.parse(localStorage.getItem(COMMAND_RECOVERY_KEY) ?? "null");
      if (!copy?.inputs?.current || !copy.savedAt || !copy.after || !copy.records) throw new Error();
      const prior = { ...copy.inputs, plan: copy.plan, ...reverseRecordChanges(copy) };
      void importSettings(new File([JSON.stringify(prior)], "local-recovery.json"), copy.savedAt);
    } catch {
      setImportMessage("Could not read this browser’s recovery copy. The active plan is unchanged.");
    }
  };
  const confirmImport = () => {
    if (!pendingImport) return;
    const undo = { inputs: localImportInputs, records: localReviewRecords, after: pendingImport.records, receipt: importedPlan };
    try {
      // Store only record collections affected by this import. Plan-only
      // recovery never needs an extra copy of review notes or saved plans.
      const records = Object.fromEntries(Object.entries(localReviewRecords).filter(([key]) => Object.hasOwn(undo.after, key)));
      localStorage.setItem(COMMAND_RECOVERY_KEY, JSON.stringify({
        savedAt: new Date().toISOString(), plan: commandPlan, inputs: undo.inputs, records, after: undo.after,
      }));
      setHasRecovery(true);
    } catch {
      importDialog.current?.close();
      setImportMessage("Import stopped. The browser could not save a recovery copy. The active plan is unchanged.");
      return;
    }
    try {
      applyReviewRecords(pendingImport.records);
      applyImportInputs(pendingImport.inputs);
      setImportUndo(undo);
      setImportedPlan(pendingImport.receipt);
      setImportMessage("Import applied. Use Undo import in this tab or Review recovery copy after reloading this browser.");
    } catch {
      applyReviewRecords(localReviewRecords);
      applyImportInputs(localImportInputs);
      setImportMessage("Could not apply the import. The previous plan has been restored.");
    } finally {
      importDialog.current?.close();
    }
  };
  const undoImport = () => {
    if (!importUndo) return;
    const { inputs, receipt } = importUndo;
    applyReviewRecords(reverseRecordChanges(importUndo));
    applyImportInputs(inputs);
    setImportedPlan(receipt);
    setImportUndo(null);
    setImportMessage("Import undone. Your previous plan is active. Later edits to saved records were kept.");
    importButton.current?.focus();
  };

  const renderOverview = () => (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">Integrated retirement command centre · September 2026 PSS election release</div>
          <h1>Your pension provides an indexed base.<br /><span>Your capital supports choices.</span></h1>
          <p>Use the model to test how today's spending affects later capital and estate value, then check the assumptions and shortfall years before choosing a plan.</p>
          <div className="hero-actions">
            <button className="primary" onClick={() => go("scenario")}>Run a scenario</button>
            <button className="secondary" onClick={() => go("frontier")}>Inspect the frontier</button>
            <a className="secondary" href={v23SpendPlanUrl} target="_blank" rel="noreferrer">Set age-band spending in V23 ↗</a>
            <a className="secondary" href={v23DecisionUrl} target="_blank" rel="noreferrer">Open V23 Decision Brief</a>
            <button className="secondary" onClick={() => go("visuals")}>Explore the plan</button>
          </div>
        </div>
        <div className="hero-rail">
          <div className="rail-switch" role="group" aria-label="Select modelling rail">
            {(["A", "B"] as RailKey[]).map((key) => <button type="button" key={key} className={railKey === key ? "active" : ""} aria-pressed={railKey === key} onClick={() => setRailKey(key)}><b>Rail {key}</b><span>{key === "A" ? RAILS.A.short : railBForElection(effectivePssElection, pssProjectionBasis).short}</span></button>)}
          </div>
          <div className="rail-note"><Badge tone={railKey === "A" ? "modelled" : "exact"}>{rail.source}</Badge><p>{rail.purpose}</p><p><b>Two return systems:</b> Rail B’s pension and lump figures come from the {lowerFirst(projectionBasis.label)} ({pct(projectionBasis.fundEarnings, 1)} fund earnings · {pct(projectionBasis.salaryGrowth, 1)} salary growth · {pct(projectionBasis.cpi, 1)} CPI before retirement). The site’s {pct(realReturn, 1)} control begins at retirement and is a separate real investment return.</p></div>
          <div className="projection-basis-compact" aria-label="Active PSS projection basis">
            <div><span>Before retirement · CSC source</span><b>{projectionBasis.shortLabel}%</b><small>Fund / salary / CPI · {pct(projectionBasis.realFundEarnings, 2)} real fund equivalent</small></div>
            <i aria-hidden="true">→</i>
            <div><span>After retirement · site model</span><b>{pct(realReturn, 1)} real</b><small>Active portfolio return · automatically updates projections</small></div>
          </div>
          <div className="election-switch" role="group" aria-label="Select PSS retirement election">
            {activePssElectionKeys.map((key) => activePssElections[key]!).map((option) => <button type="button" key={option.key} className={effectivePssElection === option.key && railKey === "B" ? "active" : ""} aria-pressed={effectivePssElection === option.key && railKey === "B"} onClick={() => { setPssElection(option.key); setRailKey("B"); setWashCycles(option.lumpSum > 0 ? Math.ceil(option.lumpSum / PSS_WASH_ANNUAL_LIMIT) : 0); }}><b>{option.key === "100" ? "100% pension" : option.key}</b><span>{money(option.netPension)} net · {money(option.lumpSum)} lump</span></button>)}
          </div>
        </div>
      </section>

      <div className="metrics four">
        <Metric label="Indexed PSS net floor" value={money(rail.netPension)} sub={`${fmt1.format(rail.netPension / 26)} per fortnight · ${rail.electionLabel}`} tone="violet" />
        <Metric label="Flexible capital at 60" value={money(rail.capital)} sub={`${money(rail.lumpSum)} PSS lump + ${money(rail.hostplus)} Hostplus`} />
        <Metric label={`Investments at ${targetAge}`} value={money(endCapital)} sub={`${pct(realReturn, 1)} real · reconciled age-${targetAge} ledger`} tone="green" />
        <Metric label={`Gross modelled estate at ${targetAge}`} value={money(estate)} sub={`${pct(realReturn, 1)} real · includes ${money(homeValue)} home · before costs and residual DBT`} tone="amber" />
      </div>

      <SpendingSummary rail={rail} spend={spend} realReturn={realReturn} targetAge={targetAge} laterCheckAge={laterCheckAge} />
      <section className="panel decision-banner">
        <div><Badge tone="modelled">Reference spending range</Badge><h3>$100,000–$110,000 net a year</h3><p>A useful flat-spending comparison under the stated assumptions. Check funded spending, later capital and your own needs before choosing a target.</p></div>
        <div className="comparison-stat"><span>Requested budget</span><strong>{cashDollars(retirementPf)} / pf</strong><small>{money(grossEquivalent)} salary equivalent per year</small></div>
        <div className="comparison-stat"><span>Average funded spending</span><strong>{cashDollars(fundedPf)} / pf</strong><small>Age 60 to {targetAge} at {pct(realReturn, 1)} real return with Pool C preserved</small></div>
        <div className="comparison-stat"><span>Net pay after payroll deductions</span><strong>{cashDollars(currentPf)} / pf</strong><small>10 September 2026 payslip. Household expenses are unknown, so we cannot calculate spare cash.</small></div>
      </section>

      <section className="panel explorer-intro"><div><Badge tone="good">Now together in Command Centre</Badge><h3>Your whole plan, six ways to see it.</h3><p>Explore the 3D horizon, financial river, legacy orbit, waterfall, sunburst and exact annual table. They use this same {pct(realReturn,1)} real return and {money(spend)} flat annual spend.</p></div><button type="button" className="primary" onClick={()=>go("visuals")}>Open interactive explorer</button></section>

      <section className="panel spending-handoff" aria-labelledby="spending-handoff-title">
        <div className="spending-handoff-copy">
          <Badge tone="modelled">Two-level spending plan</Badge>
          <h3 id="spending-handoff-title">Command Centre tests a flat annual-spending lens.</h3>
          <p>The selected {money(spend)} is held constant in real dollars for every retirement year here. That makes the capital, estate and risk trade-offs comparable, but it is a starting point—not your detailed spending schedule.</p>
        </div>
        <div className="spending-handoff-cta">
          <span>Fine-tune the actual plan in V23</span>
          <b>Set the gap and drawdown periods by age</b>
          <small>For example, set different gaps from ages 60, 63 and 75. V23 applies those bands across its income, drawdown and capital views.</small>
          <a className="primary" href={v23SpendPlanUrl} target="_blank" rel="noreferrer">Set age bands in Income &amp; draws ↗</a>
        </div>
      </section>

      <section className="next-actions" aria-label="Recommended next actions">
        <button onClick={() => go("compare")}><span>1</span><div><b>Compare three plans</b><small>Baseline · lifestyle · estate</small></div></button>
        <button onClick={() => go("risk")}><span>2</span><div><b>Stress the plan</b><small>Simulations · sequence · cashflow</small></div></button>
        <button onClick={() => go("review")}><span>3</span><div><b>Complete annual review</b><small>Changes · sources · action checklist</small></div></button>
      </section>

      <CollapsiblePanel title="Quick capital comparison" copy={`Same spending · ${pct(realReturn,1)} real active return · home excluded`} meta="Open return paths">
        <LineChart labels={trajectoryLabels} series={trajectorySeries} />
      </CollapsiblePanel>
    </>
  );

  const renderScenario = () => (
    <>
      <SectionHeading eyebrow="Decision engine" title="Scenario lab" copy="Test one flat real annual-spend assumption at a time, preserve rail identity, and see capital, income and estate effects immediately. Set an age-by-age schedule in V23." />
      <section className="scenario-layout">
        <aside className="control-panel">
          <div className="control-hint"><Badge tone="modelled">Flat comparison lens</Badge><p>The spending control below is held constant in real dollars each year. Use V23 when the plan needs different age bands or drawdown periods.</p><a href={v23SpendPlanUrl} target="_blank" rel="noreferrer">Set age bands in V23 ↗</a></div>
          <label>Modelling rail<select value={railKey} onChange={(e) => setRailKey(e.target.value as RailKey)}><option value="A">Rail A — conservative wealth</option><option value="B">Rail B — spending frontier</option></select></label>
          <label>PSS projection basis<select value={pssProjectionBasis} onChange={(e) => chooseProjectionBasis(normaliseProjectionBasis(e.target.value))}><option value="source-825">Current source · 8.2% / 5% / 2.5% · 4 elections</option><option value="prudent-630">Prudent · 6% / 5% / 3% · 4 elections</option></select><small className="control-help">This provider basis creates the retirement-day PSS figures. It does not replace the separate real-return control below.</small></label>
          <label>PSS election<select value={effectivePssElection} onChange={(e) => { const next = normaliseElectionForBasis(pssProjectionBasis, e.target.value); const option = activePssElections[next]!; setPssElection(next); setRailKey("B"); setWashCycles(option.lumpSum > 0 ? Math.ceil(option.lumpSum / PSS_WASH_ANNUAL_LIMIT) : 0); }}>{activePssElectionKeys.map((key) => activePssElections[key]!).map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}</select><small className="control-help">Selecting an election updates pension, lump, TBC, pools, drawdown, surplus and wash capacity everywhere. Both provider bases have four direct elections; the prudent 100% pension estimate is from 9 September, after the other prudent estimates.</small></label>
          <AdjustableControl label="Flat net annual spend" value={spend} min={76_000} max={MAX_FLAT_SPEND} step={1_000} baseline={110_000} format={money} onChange={setSpend} />
          <AdjustableControl label="Real investment return" value={realReturn} min={0.02} max={0.075} step={0.005} baseline={0.05} scale={100} format={preciseReturn} onChange={setRealReturn} />
          <AdjustableControl label="Liquid reserve target" value={liquidityMonths} min={0} max={24} step={3} baseline={12} format={(value) => `${Math.round(value)} months of starting gap`} onChange={setLiquidityMonths} />
          <AdjustableControl label="Target age" value={targetAge} min={70} max={95} step={1} baseline={75} format={(value) => `${Math.round(value)}`} onChange={changeTargetAge} />
          <AdjustableControl label="Real home value" value={homeValue} min={300_000} max={1_000_000} step={25_000} baseline={HOME_BASELINE} format={money} onChange={setHomeValue} />
          <label>Salary-equivalent tax year<select value={taxYear} onChange={(e) => setTaxYear(e.target.value as TaxYear)}><option>2026-27</option><option>2027-28</option></select></label>
          <button className="secondary wide" onClick={() => { applyCommandPlan({ pssElection: "70-30" }); setWashCycles(4); setCarryGoalsToV23(false); }}>Reset central baseline</button>
        </aside>
        <div className="scenario-results">
          <div className="metrics three">
            <Metric label={pssSurplus > 0 ? "PSS surplus to reinvest" : "Requested gap above net PSS"} value={money(pssSurplus > 0 ? pssSurplus : portfolioDraw)} sub={pssSurplus > 0 ? `PSS covers ${pct(rail.netPension / spend, 1)} of spending; Pool A draw is $0 unless a statutory minimum applies` : `${pct(rail.netPension / spend, 1)} of spending covered by PSS`} tone="violet" />
            <Metric label={`Ending investment capital @${targetAge}`} value={money(endCapital)} sub={`${pct(realReturn, 1)} real return · ${money(endCapital - investmentFloor)} vs ${money(investmentFloor)} investment floor`} tone={endCapital >= investmentFloor ? "green" : "amber"} />
            <Metric label="Selected spend gross equivalent" value={money(grossEquivalent)} sub={`${taxYear} resident rates + 2% Medicare`} />
          </div>
          <section className="assumption-brief" aria-label="Active scenario assumptions">
            <article><span>Active return basis</span><b>{pct(realReturn, 1)} real p.a.</b><p>After inflation. Choose a rate net of fees: Pool A uses the stated rate; Pool C applies a separate {pct(POOL_C_DRAG, 2)} annual drag.</p></article>
            <article><span>Reserve policy</span><b>{liquidityMonths} months = {money(liquidityTarget)}</b><p>Measured against the starting portfolio gap. Pool C currently holds {money(rail.poolC)} and is an invested ETF reserve, not cash.{liquidityGap > 0 ? ` The policy gap is ${money(liquidityGap)}.` : ""}</p></article>
            <article><span>Election and hand-off</span><b>{rail.electionLabel}</b><p>{projectionBasis.label}: {pct(projectionBasis.fundEarnings, 1)} fund earnings, {pct(projectionBasis.salaryGrowth, 1)} salary growth and {pct(projectionBasis.cpi, 1)} CPI before retirement. V23 receives this basis plus the separate {pct(realReturn, 1)} post-retirement real return.</p></article>
          </section>
          <section className="panel compact"><LineChart labels={trajectoryLabels} series={trajectorySeries} height={260} /></section>
          <div className="scenario-actions">
            {["A", "B", "C"].map((slot) => <div key={slot}><button className="secondary" onClick={() => saveSlot(slot)}>Save {slot}</button><button className="text-button" disabled={!saved[slot]} onClick={() => loadSlot(slot)}>Load</button></div>)}
            <button className="secondary" onClick={exportSettings}>Export settings</button>
            <button className="secondary" ref={importButton} onClick={() => importRef.current?.click()}>Import</button>
            {importUndo && <button className="secondary" onClick={undoImport}>Undo import</button>}
            {hasRecovery && <button className="secondary" id="cc-recovery" onClick={reviewRecovery}>Review recovery copy</button>}
            <a className="primary" href={v23SpendPlanUrl} target="_blank" rel="noreferrer">Continue to V23 spending plan ↗</a>
            <input ref={importRef} hidden type="file" accept="application/json" onChange={event => {
              void importSettings(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }} />
          </div>
          {importMessage && <p className="note" role="status">{importMessage}</p>}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><div><h3>Reconciled annual planning ledger</h3><p>The opening position is capital on retirement day before annual cashflow. Each following row is a birthday-to-birthday planning year, not a fund payment instruction.</p></div><button className="secondary" onClick={() => setShowLedger(!showLedger)}>{showLedger ? "Hide table" : "Show full retirement ledger"}</button></div>
        <div className="first-year-explainer"><Badge tone="exact">OPENING POSITION</Badge><span>{money(ledger[0].ending)} on 21 Dec 2033</span><b>→</b><Badge tone="modelled">FIRST PLANNING YEAR</Badge><span>{money(ledger[1].pension)} PSSDB + {money(ledger[1].draw)} planning portfolio draw funds {money(ledger[1].fundedSpend)} spending{ledger[1].reinvestment > 0 ? ` and reinvests ${money(ledger[1].reinvestment)} surplus` : ""}</span></div>
        <RetirementPaymentCalendar settings={calendar} openingPoolA={rail.poolA} annualBudget={spend} netPension={rail.netPension} planningMinimum={rail.poolA * abpMinimumRateAtAgeOn1July(60)} onChange={applyCalendar} />
        {firstUnfundedYear ? <div className="note warn"><b>Funding shortfall:</b> {firstUnfundedYear.year} has {money(firstUnfundedYear.shortfall)} of the selected spending target unfunded after PSSDB and Pool A draw. Pool C is deliberately not spent automatically—choose and model a separate draw policy before treating it as income.</div> : <div className="note"><b>Funding check:</b> all displayed planning years are funded by PSSDB plus Pool A at this setting. Pool C remains a reserve and is not silently counted as spending money.</div>}
        <div className="table-wrap desktop-ledger"><table><thead><tr><th>Period</th><th>Age span</th><th>Opening capital</th><th>PSSDB pension</th><th>Hostplus accumulation</th><th>Hostplus pension</th><th>Pool C</th><th>Planning portfolio draw</th><th>Target spend</th><th>Funded spend</th><th>Shortfall</th><th>Reinvestment</th><th>Net investment growth</th><th>Pool C drag</th><th>Net income</th><th>Gross equivalent of income</th><th>Capital at period end</th></tr></thead><tbody>{ledger.slice(0, showLedger ? ledger.length : 6).map((r) => <tr key={r.age} className={r.isOpening ? "opening-row" : ""}><td><b>{r.year}</b><small className="ledger-period">{r.period}</small></td><td>{r.ageLabel}</td><td>{money(r.opening)}</td><td>{r.isOpening ? "—" : money(r.pension)}</td><td>{money(r.accumulation)}</td><td>{money(r.abp)}</td><td>{money(r.poolC)}</td><td>{r.isOpening ? "—" : money(r.draw)}</td><td>{r.isOpening ? "—" : money(r.spend)}</td><td>{r.isOpening ? "—" : money(r.fundedSpend)}</td><td>{r.isOpening ? "—" : r.shortfall > 0 ? money(r.shortfall) : "—"}</td><td>{r.isOpening ? "—" : money(r.reinvestment)}</td><td>{r.isOpening ? "—" : money(r.investmentGrowth)}</td><td>{r.isOpening ? "—" : money(r.tax)}</td><td>{r.isOpening ? "—" : money(r.netIncome)}</td><td>{r.isOpening ? "—" : money(r.grossEquivalent)}</td><td><b>{money(r.ending)}</b></td></tr>)}</tbody></table></div>
        <div className="mobile-ledger">{ledger.slice(0, showLedger ? ledger.length : 6).map((row) => row.isOpening ? <article className="opening-position" key={row.age}><header><div><span>Opening position</span><b>Age 60 · 21 Dec 2033</b></div><strong>{money(row.ending)}<small>opening capital</small></strong></header><p>No annual income or spending belongs in this snapshot. Your first retirement-year cashflow starts in the next card.</p><dl><div><dt>Hostplus pension</dt><dd>{money(row.abp)}</dd></div><div><dt>Pool C</dt><dd>{money(row.poolC)}</dd></div></dl></article> : <article key={row.age}><header><div><span>{row.year} · {row.period}</span><b>Age {row.ageLabel}</b></div><strong>{money(row.ending)}<small>ending capital</small></strong></header><dl><div><dt>PSSDB pension received</dt><dd>{money(row.pension)}</dd></div><div><dt>Planning portfolio draw</dt><dd>{money(row.draw)}</dd></div><div><dt>Target annual spending</dt><dd>{money(row.spend)}</dd></div><div><dt>Funded spending</dt><dd>{money(row.fundedSpend)}</dd></div>{row.shortfall > 0 && <div><dt>Unfunded target</dt><dd>{money(row.shortfall)}</dd></div>}<div><dt>Reinvested surplus</dt><dd>{money(row.reinvestment)}</dd></div><div><dt>Net investment growth</dt><dd>{money(row.investmentGrowth)}</dd></div><div><dt>Net income received</dt><dd>{money(row.netIncome)}</dd></div><div><dt>Gross salary equivalent</dt><dd>{money(row.grossEquivalent)}</dd></div><div><dt>Pool C at year end</dt><dd>{money(row.poolC)}</dd></div></dl></article>)}</div>
        <div className="ledger-equation"><b>Annual reconciliation:</b> ending capital = opening capital + net investment growth − planning portfolio draw + reinvested surplus. The table separates the target spend from the amount actually funded; Pool C is a reserve unless an explicit draw policy is modelled.</div>
        <div className="assumption-row"><Badge tone="modelled">Birthday-year planning bands</Badge><Badge tone="modelled">Current ABP rates, provider-calculated by FY</Badge><Badge tone="modelled">Pool C 0.35% annual drag</Badge><Badge tone="modelled">Real dollars</Badge><Badge tone="speculative">Current law held constant</Badge></div>
      </section>

      <InverseSolveLab
        rail={rail}
        spend={spend}
        realReturn={realReturn}
        targetAge={targetAge}
        electionOptions={activePssElectionKeys.map((key) => {
          const option = railBForElection(key, pssProjectionBasis);
          return { key, label: option.electionLabel, grossPension: option.grossPension, poolA: option.poolA };
        })}
        onAdopt={(next) => {
          if (next.spend !== undefined) setSpend(clamp(next.spend, 76_000, MAX_FLAT_SPEND));
          if (next.realReturn !== undefined) setRealReturn(clamp(next.realReturn, 0.02, 0.075));
        }}
      />
    </>
  );

  const renderCompare = () => {
    const comparisonTargetIndex = clamp(targetAge - 60, 0, 35);
    const scenarios = Object.entries(COMPARISON_PLANS).map(([key, plan]) => {
      const scenario = plan;
      const scenarioRail = railFor(scenario.rail, pssElection, pssProjectionBasis);
      const capitalAtTarget = ledgerEndingAtAge(scenarioRail, scenario.spend, realReturn, targetAge, taxYear);
      const laterCapital = laterCheckAge === null ? 0 : ledgerEndingAtAge(scenarioRail, scenario.spend, realReturn, laterCheckAge, taxYear);
      const scenarioFan = monteCarloFan(scenarioRail, scenario.spend, realReturn, taxYear, .12, 600, simulationSeed, null, investmentFloor);
      const counts = scenarioFan.funding[comparisonTargetIndex];
      const laterCounts = laterCheckAge === null ? null : scenarioFan.funding[laterCheckAge - 60];
      const runs = scenarioFan.paths[comparisonTargetIndex].length;
      return { key, ...scenario, scenarioRail, capitalAtTarget, laterCapital, estateAtTarget: capitalAtTarget + homeValue, counts, laterCounts, runs };
    });
    const baseline = scenarios[0];
    return <>
      <SectionHeading eyebrow="Decision workspace" title="Compare flat spending examples" copy={`Each card keeps its labelled annual spend and rail fixed, so the trade-offs are comparable. Your active Adjust assumptions rerun every capital, estate and simulation result below: ${pct(realReturn, 1)} real return p.a. after inflation, target age ${targetAge} and a ${money(homeValue)} real home. Using a card changes only its spend and rail; it does not reset those assumptions. For age-banded spending and drawdown periods, continue in V23.`} />
      <section className="compare-cards">{scenarios.map((scenario, index) => <article key={scenario.key} className={scenario.key === "baseline" ? "recommended" : ""}>
        <div className="compare-head"><div><Badge tone={scenario.key === "baseline" ? "good" : scenario.key === "lifestyle" ? "estimated" : "modelled"}>{scenario.key === "baseline" ? "Reference" : `Option ${index + 1}`}</Badge><h3>{scenario.label}</h3><p>{scenario.intent}</p></div><span>Rail {scenario.rail}{scenario.rail === "B" ? ` · ${activePssElections[effectivePssElection]!.label} · ${projectionBasis.shortLabel}% basis` : ""}</span></div>
        <div className="compare-spend"><span>Flat net annual spend</span><strong>{money(scenario.spend)}</strong><small>{fmt1.format(scenario.spend / 26)} per fortnight · held constant in real dollars each retirement year</small><small className="compare-assumption">Active assumptions: <b>{pct(realReturn, 1)} real return p.a.</b> after inflation · target age {targetAge} · {money(homeValue)} real home</small></div>
        <SpendingSummary rail={scenario.scenarioRail} spend={scenario.spend} realReturn={realReturn} targetAge={targetAge} laterCheckAge={laterCheckAge} />
        <dl className="compare-outcomes"><div><dt>Capital @{targetAge}</dt><dd>{money(scenario.capitalAtTarget)}</dd></div>{laterCheckAge !== null && <div><dt>Capital @{laterCheckAge}</dt><dd>{money(scenario.laterCapital)}</dd></div>}<div><dt>Gross estate @{targetAge} · incl. home</dt><dd>{money(scenario.estateAtTarget)}</dd></div><div><dt>Investment goal {money(investmentFloor)} at {targetAge}</dt><dd>{scenario.counts.capital} of {scenario.runs} · {pct(scenario.counts.capital / scenario.runs, 1)}</dd></div>
          <div><dt>Budget paid every year through {targetAge}</dt><dd>{scenario.counts.lifestyle} of {scenario.runs}</dd></div>
          <div><dt>Budget and goal both met at {targetAge}</dt><dd>{scenario.counts.lifestyleAndCapital} of {scenario.runs} · {pct(scenario.counts.lifestyleAndCapital / scenario.runs, 1)}</dd></div>
          {scenario.laterCounts && <>
            <div><dt>Investment goal at {laterCheckAge}</dt><dd>{scenario.laterCounts.capital} of {scenario.runs}</dd></div>
            <div><dt>Budget paid every year through {laterCheckAge}</dt><dd>{scenario.laterCounts.lifestyle} of {scenario.runs}</dd></div>
            <div><dt>Budget and goal both met at {laterCheckAge}</dt><dd>{scenario.laterCounts.lifestyleAndCapital} of {scenario.runs}</dd></div>
          </>}
        </dl>
        <div className="compare-delta"><span>Versus baseline</span><b>{scenario.key === "baseline" ? "Reference plan" : `${scenario.capitalAtTarget >= baseline.capitalAtTarget ? "+" : ""}${money(scenario.capitalAtTarget - baseline.capitalAtTarget)} capital @${targetAge}`}</b></div>
        <div className="compare-actions"><button className="secondary" onClick={() => { applyComparisonPlan(scenario); go("scenario"); }}>Use spend & rail</button><a className="text-button" href={sharedPageUrl("deep-model.html?page=income", { ...currentScenario, rail: scenario.rail, spend: scenario.spend }, theme, carryGoalsToV23) + "&preview=1"} target="_blank" rel="noreferrer">Preview this example in V23</a></div>
      </article>)}</section>
      <section className="panel comparison-matrix">
        <div className="panel-head"><div><h3>Trade-off matrix</h3><p>Active assumptions: {pct(realReturn, 1)} real return p.a. after inflation · target age {targetAge} · {money(homeValue)} real home. A longer bar means a larger figure. The spending bar shows the budget requested. Check how much was actually paid on each card.</p></div><Badge tone="modelled">Active assumptions</Badge></div>
        {[{ label: "Requested spending", field: "spend" as const }, { label: `Age-${targetAge} investments`, field: "capitalAtTarget" as const }, ...(laterCheckAge === null ? [] : [{ label: `Age-${laterCheckAge} investments`, field: "laterCapital" as const }]), { label: `Age-${targetAge} gross estate · incl. home`, field: "estateAtTarget" as const }].map((metric) => {
          const maximum = Math.max(...scenarios.map((scenario) => scenario[metric.field]));
          return <div className="matrix-row" key={metric.label}><b>{metric.label}</b>{scenarios.map((scenario) => <div key={scenario.key}><span>{scenario.label}</span><i><em style={{ width: `${scenario[metric.field] / Math.max(1, maximum) * 100}%` }} /></i><strong>{money(scenario[metric.field])}</strong></div>)}</div>;
        })}
      </section>
      <div className="note"><b>How to interpret:</b> compare each example's funded spending, age-{targetAge} investments and gross estate under the active {pct(realReturn, 1)} real-return assumption. Check the first unpaid year before treating a larger budget as affordable. Each card tests the same 600 market histories as Risk at 12% volatility with seed {simulationSeed}. Both rails see the same returns. The joint count shows how often the full budget was paid every year and the investment goal was reached. A V23 preview is read-only until you apply it.</div>
    </>;
  };

  const renderPre60 = () => {
    const projected = contributionWhatIf(phase2, phase3, nominalReturn);
    return <>
      <SectionHeading eyebrow="Accumulation runway" title="Present → age 60" copy="The pre-retirement plan protects liquidity first, then increases Hostplus contributions after the bank and loan targets are complete." />
      <div className="metrics four">
        <Metric label="Hostplus opening balance" value={money(HOSTPLUS_STARTING_BALANCE)} sub="April 2026 statement balance; refresh when a current Hostplus statement arrives" />
        <Metric label="Workbook-reconciled Hostplus @60" value={money(projectHostplusAt60(650, 1_200, HOSTPLUS_BASELINE_RETURN))} sub="8.0% nominal central case; $317,448 is an upper planning anchor, not the baseline" tone="green" />
        <Metric label="Latest visible net pay" value={fmt1.format(2_908.56)} sub="10 September 2026 · per fortnight after payroll deductions for tax, PSS and child support" tone="violet" />
        <Metric label="PSS contribution rate" value="10%" sub="Maintain until ABM caps near mid-2032" tone="amber" />
      </div>
      <section className="timeline">
        <article><span>1</span><div><Badge tone="modelled">Plan phase</Badge><h3>Liquidity base</h3><p>Bank to $30k; home loan to $10k. The historical plan assumed no new Hostplus contributions during this phase; check actual records.</p></div><strong>To Jul 2026</strong></article>
        <article><span>2</span><div><Badge tone="modelled">Active control</Badge><h3>Salary sacrifice</h3><p>{money(phase2)} per fortnight under the selected Phase 2 contribution setting.</p></div><strong>Jul 2026 → Mar 2028</strong></article>
        <article><span>3</span><div><Badge tone="modelled">Active control</Badge><h3>Contribution acceleration</h3><p>{money(phase3)} total per fortnight under the selected Phase 3 contribution setting.</p></div><strong>Mar 2028 → Dec 2033</strong></article>
      </section>
      <section className="panel">
        <div className="panel-head"><div><h3>Contribution sensitivity</h3><p>The calculator starts at the April 2026 {money(HOSTPLUS_STARTING_BALANCE)} balance, follows the workbook’s fractional contribution timing, nets 15% contributions tax from salary sacrifice, and treats the balance of Phase 3 as direct NCC.</p></div><Badge tone="modelled">Active {pct(nominalReturn, 1)} nominal · separate from real retirement models</Badge></div>
        <div className="sensitivity-layout">
          <div className="control-panel inline">
            <label><span>Phase 2 / fortnight <b>{money(phase2)}</b></span><input type="range" min="400" max="1000" step="50" value={phase2} onChange={(e) => setPhase2(Number(e.target.value))} /></label>
            <label><span>Phase 3 / fortnight <b>{money(phase3)}</b></span><input type="range" min="800" max="1600" step="50" value={phase3} onChange={(e) => setPhase3(Number(e.target.value))} /></label>
            <label><span>Nominal accumulation return <b>{pct(nominalReturn, 1)}</b></span><input type="range" min="0.04" max="0.10" step="0.005" value={nominalReturn} onChange={(e) => setNominalReturn(Number(e.target.value))} /></label>
          </div>
          <div className="whatif-result"><span>Workbook-timed Hostplus at 60</span><strong>{money(projected)}</strong><small>{projected >= 289_620.63 ? "+" : ""}{money(projected - 289_620.63)} versus the workbook-reconciled 8.0% central case · $317,448 remains an upper planning anchor</small></div>
        </div>
        <div className="note warn"><b>Control point:</b> payroll and CSC employment history now show a $138,394 birthday super salary, while the 2026 annual statement remains pending correction/reissue. The September iEstimators use the updated $143,099 current salary prospectively from the next birthday. Nominal and real returns are not mixed in this block.</div>
      </section>
    </>;
  };

  const renderPss = () => (
    <>
      <SectionHeading eyebrow="Source-backed election studio" title="PSS election, TBC and the three pools" copy="Choose an exact September CSC estimate. Pension income, lump sum, TBC headroom, pools, spending draw, reinvested surplus, estate and wash capacity all update together." />
      <section className="panel projection-basis-studio" aria-labelledby="projection-basis-title">
        <div className="panel-head"><div><Badge tone="modelled">Provider projection basis</Badge><h3 id="projection-basis-title">Keep pre-retirement source assumptions separate from retirement returns</h3><p>The CSC basis generates the pension, lump sum and tax components at retirement. The site’s real-return control starts from that retirement-day position and projects what happens afterwards.</p></div><Badge tone="exact">Active · {projectionBasis.shortLabel}%</Badge></div>
        <div className="projection-basis-options">
          {(Object.values(PSS_PROJECTION_BASES) as PssProjectionBasis[]).map((basis) => {
            const availableCount = electionKeysForBasis(basis.key).length;
            const active = basis.key === pssProjectionBasis;
            return <button type="button" key={basis.key} className={active ? "active" : ""} aria-pressed={active} onClick={() => chooseProjectionBasis(basis.key)}>
              <span>{basis.label}</span><b>{pct(basis.fundEarnings, 1)} fund · {pct(basis.salaryGrowth, 1)} salary · {pct(basis.cpi, 1)} CPI</b>
              <small>{pct(basis.realFundEarnings, 2)} real fund · {pct(basis.realSalaryGrowth, 2)} real salary</small>
              <em>Verified · {availableCount} of 4 elections · {basis.sourceDate}</em>
            </button>;
          })}
        </div>
        <div className="projection-flow" role="note"><span><b>1 · CSC before retirement</b>{projectionBasis.shortLabel}% source basis</span><i>→</i><span><b>2 · Retirement-day opening</b>PSS pension, lump and components</span><i>→</i><span><b>3 · Site after retirement</b>{pct(realReturn, 1)} real return · active everywhere</span></div>
        <div className="note warn"><b>6% / 5% / 3% source boundary:</b> all four elections are direct CSC outputs. The 60/40, 65/35 and 70/30 estimates use the 1 September snapshot and FAS $162,380.20; 100% pension uses the later 9 September snapshot and FAS $162,485.36. Values are never inferred or mixed between them.</div>
      </section>
      <section className="pss-election-grid">
        {PSS_ELECTION_ORDER.map((key) => { const option = activePssElections[key]; if (!option) return <article key={key} className="unavailable" aria-disabled="true"><div className="rail-card-head"><Badge tone="warn">Source required</Badge></div><h3>{key}</h3><p>This provider basis has no matching source for the selected election. No figures are borrowed from another source set.</p></article>; const optionRail = railBForElection(option.key, pssProjectionBasis); const selected = railKey === "B" && effectivePssElection === option.key; return <article key={option.key} className={selected ? "selected" : ""}>
          <div className="rail-card-head"><Badge tone="exact">CSC · {projectionBasis.sourceDate}</Badge><button type="button" onClick={() => { setPssElection(option.key); setRailKey("B"); setWashCycles(optionRail.lumpSum > 0 ? Math.ceil(optionRail.lumpSum / PSS_WASH_ANNUAL_LIMIT) : 0); }}>{selected ? "Selected" : "Use option"}</button></div>
          <h3>{option.label}</h3><p>{money(option.netPension)} estimated net income · {fmt1.format(option.netPensionPf)} per fortnight</p>
          <dl><div><dt>Gross PSS</dt><dd>{money(option.grossPension)}</dd></div><div><dt>PSS lump</dt><dd>{money(option.lumpSum)}</dd></div><div><dt>Pool A</dt><dd>{money(optionRail.poolA)}</dd></div><div><dt>Pool C</dt><dd>{money(optionRail.poolC)}</dd></div><div><dt>TBC headroom</dt><dd>{money(optionRail.tbcHeadroom)}</dd></div><div><dt>PSS wash source</dt><dd>{money(option.lumpSum)}</dd></div></dl>
          {optionRail.tbcExcess > 0 && <div className="option-warning">DB special value is {money(optionRail.tbcExcess)} above the current {money(TBC)} planning anchor. The model uses CSC’s net pension estimate; confirm defined-benefit income-cap treatment before acting.</div>}
        </article>; })}
      </section>
      <section className="panel rail-a-control"><div><Badge tone="modelled">Rail A control</Badge><h3>March/V5 historical benchmark</h3><p>{money(RAILS.A.netPension)} net pension · {money(RAILS.A.lumpSum)} lump · preserved for comparison and not blended with September estimates.</p></div><button className="secondary" type="button" onClick={() => setRailKey("A")}>{railKey === "A" ? "Rail A selected" : "Use Rail A"}</button></section>
      <CollapsiblePanel title="Transfer-balance allocation" copy={rail.name} meta={`Pool A ${money(rail.poolA)} · Pool C ${money(rail.poolC)}`} badge={<Badge tone="exact">TBC anchor {money(TBC)}</Badge>}>
        <div className="waterfall">
          <div style={{ flex: rail.dbSpecialValue }} className="wf pension"><span>DB special value</span><b>{money(rail.dbSpecialValue)}</b><small>Gross pension ×16</small></div>
          {rail.poolA > 0 && <div style={{ flex: rail.poolA }} className="wf poola"><span>Pool A · ABP</span><b>{money(rail.poolA)}</b><small>0% pension-phase earnings tax</small></div>}
          {rail.tbcExcess === 0 && <div style={{ flex: TSB_BUFFER }} className="wf buffer"><span>Buffer</span><b>$5k</b></div>}
        </div>
        <div className="metrics four">
          <Metric label={rail.tbcExcess > 0 ? "DB value above TBC anchor" : "Raw TBC headroom"} value={money(rail.tbcExcess > 0 ? rail.tbcExcess : rail.tbcHeadroom)} sub={rail.tbcExcess > 0 ? "Defined-benefit treatment requires confirmation" : "Before the planning $5k buffer"} tone={rail.tbcExcess > 0 ? "amber" : "blue"} />
          <Metric label="Pool A Day 1" value={money(rail.poolA)} sub="Primary compounding engine" tone="green" />
          <Metric label="Pool C Day 1" value={money(rail.poolC)} sub="External ETF · deposit only" tone="amber" />
          <Metric label="PSS surplus / portfolio gap" value={money(pssSurplus > 0 ? pssSurplus : portfolioDraw)} sub={pssSurplus > 0 ? "Annual PSS surplus before any mandatory ABP draw" : "Annual spending gap before mandatory ABP rules"} tone="violet" />
        </div>
      </CollapsiblePanel>
      <CollapsiblePanel title="How the three pools work" copy="Open the operating roles and tax treatment behind the selected election." meta="Pool A · Pool B transit · Pool C">
        <div className="pool-grid">
          <article><i className="pool-dot a" /><h3>Pool A</h3><strong>{money(rail.poolA)}</strong><p>Account-based pension. Earnings taxed at 0%; mandatory draws apply; commutations restore TBC headroom.</p></article>
          <article><i className="pool-dot b" /><h3>Pool B</h3><strong>$0 Day 1</strong><p>Hostplus accumulation is a transit bucket for NCC wash transactions, not a standing balance.</p></article>
          <article><i className="pool-dot c" /><h3>Pool C</h3><strong>{money(rail.poolC)}</strong><p>External indexed ETF overflow and legacy reserve. It has a 0.35% modelled distribution drag and is outside super death-benefit tax; it is not automatically used to fund spending.</p></article>
        </div>
      </CollapsiblePanel>
      <section className="panel comparator"><div><Badge tone="modelled">How 100% works here</Badge><h3>PSS surplus becomes investable cashflow</h3><p>When the selected net PSS pension exceeds spending, the ledger requires no voluntary ABP draw. Any PSS surplus—and any unavoidable statutory ABP minimum—is routed to Pool C and compounds there. With no PSS lump, the 100% option has no PSS NCC-wash source; Hostplus components remain unclassified.</p></div><strong>{effectivePssElection === "100" && railKey === "B" ? `${money(pssSurplus)} current annual surplus` : "Select 100% to model"}</strong></section>
    </>
  );

  const renderFrontier = () => {
    const rows = FRONTIER_SPENDS.map((s) => ({
      spend: s,
      gap: Math.max(0, s - rail.netPension),
      first: operationalLedger(rail, s, realReturn, taxYear)[1],
      gross: grossForNet(s, taxYear),
      values: RETURNS.map((r) => ledgerEndingAtAge(rail, s, r, targetAge, taxYear)),
      activeCapital: ledgerEndingAtAge(rail, s, realReturn, targetAge, taxYear),
    }));
    const activeCapitalAtTarget = ledgerEndingAtAge(rail, spend, realReturn, targetAge, taxYear);
    const activeEstateAtTarget = activeCapitalAtTarget + homeValue;
    return <>
      <SectionHeading eyebrow="Lifestyle ↔ legacy" title="Spending–estate frontier" copy="Each point tests one annual budget in today’s dollars. When Pool A runs out, higher budgets can leave the same investments but more unpaid spending. Pool C stays invested. Use V23 to change that rule." />
      <section className="frontier-target-context" aria-label="Active frontier target age"><div><span>Frontier decision point</span><strong>Age {targetAge}</strong><small>This is your selected comparison age—not the end of the retirement projection, which continues to age 95.</small></div><button type="button" className="secondary" onClick={() => go("scenario")}>Change target age in Adjust</button></section>
      <SpendingSummary rail={rail} spend={spend} realReturn={realReturn} targetAge={targetAge} laterCheckAge={laterCheckAge} />
      <section className="profile-strip">{FRONTIER_SPENDS.map((v, i) => <button key={v} className={spend === v ? "active" : ""} onClick={() => setSpend(v)}><span>{["Estate max", "Strong compromise", "Balanced", "Lifestyle-led", "High optionality"][i]}</span><b>{money(v)}</b><small>{fmt1.format(v / 26)} / pf</small></button>)}</section>
      <div className="metrics four">
        <Metric label="PSS coverage" value={pct(rail.netPension / spend, 1)} sub={`${money(portfolioDraw)} a year requested from investments`} tone="violet" />
        <Metric label="Selected spend gross equivalent" value={money(grossEquivalent)} sub={`${taxYear} rates`} />
        <Metric label={`Investments @${targetAge} · ${pct(realReturn, 1)}`} value={money(activeCapitalAtTarget)} sub="[MODELLED] Selected real return · home excluded" tone="green" />
        <Metric label={`Gross estate @${targetAge} · ${pct(realReturn, 1)}`} value={money(activeEstateAtTarget)} sub={`[MODELLED] Includes ${money(homeValue)} home · before estate costs / residual DBT`} tone="amber" />
      </div>
      <section className="panel">
        <div className="panel-head"><div><h3>Interactive efficient frontier</h3><p>Drag spending or select a point. A triangle above a point flags unpaid spending by age {targetAge}, regardless of the point colour. Red marks investments below your {money(investmentFloor)} goal at age {targetAge}. {investmentFloor < 1_000_000 && "Amber meets the goal with less than $1 million invested."}</p></div><Badge tone="modelled">{pct(realReturn, 1)} real · age {targetAge}</Badge></div>
        <FrontierCurve rail={rail} selectedSpend={spend} homeValue={homeValue} realReturn={realReturn} targetAge={targetAge} taxYear={taxYear} investmentFloor={investmentFloor} onSelect={setSpend} />
      </section>
      <SpendingTradeoffs rail={rail} spend={spend} realReturn={realReturn} targetAge={targetAge} laterCheckAge={laterCheckAge} simulationSeed={simulationSeed} investmentFloor={investmentFloor} marketPath={commandMarketPath} onApply={setSpend} />
      <VisualExplorerPanel scenario={currentScenario} theme={theme} panel="trade" view="table" onSpend={setSpend} onView={setVisualView}/>
      <CollapsiblePanel title="Detailed return comparison matrix" copy="Fixed comparison rates alongside the active scenario" meta={`Active ${pct(realReturn,1)} real · age ${targetAge}`}>
        <div className="panel-head"><div><h3>Full age-{targetAge} outcome matrix</h3><p>Year 1 uses the active return for age 60–61. Gross draw includes compulsory withdrawals. Paid includes pension and money spent from investments. Any surplus goes to Pool C. The fund calculates legal financial-year payments; current selected rail: {rail.short}.</p></div><Badge tone="modelled">Active {pct(realReturn, 1)} real</Badge></div>
        <div className="table-wrap"><table><thead><tr><th>Net spend</th><th>Per fortnight</th><th>Gross equivalent</th><th>Requested gap above net PSS</th><th>Gross draw · year 1</th><th>Paid · year 1</th><th>Reinvested · year 1</th><th>Unpaid · year 1</th>{RETURNS.map((r) => <th key={r}>Investments · {pct(r, 1)}</th>)}<th>Estate · active {pct(realReturn, 1)}</th></tr></thead><tbody>{rows.map((r) => <tr key={r.spend} className={spend === r.spend ? "selected-row" : ""} onClick={() => setSpend(r.spend)}><td><b>{money(r.spend)}</b></td><td>{fmt1.format(r.spend / 26)}</td><td>{money(r.gross)}</td><td>{money(r.gap)}</td><td>{money(r.first.draw)}</td><td>{money(r.first.fundedSpend)}</td><td>{money(r.first.reinvestment)}</td><td>{cashDollars(r.first.shortfall)}</td>{r.values.map((v, i) => <td key={i}>{money(v)}</td>)}<td><b>{money(r.activeCapital + homeValue)}</b></td></tr>)}</tbody></table></div>
      </CollapsiblePanel>
      <section className="panel two-models"><article><Badge tone="modelled">Fixed comparison</Badge><h3>Investment benchmarks</h3><p>$1.2m / $1.5m / $1.75m age-75 investments at 4% / 5% / 6.5%. Home excluded; these remain fixed framework benchmarks, not active-scenario outputs.</p></article><article><Badge tone="good">Model B</Badge><h3>Spending frontier</h3><p>Your {money(investmentFloor)} investment goal plus the selected {money(homeValue)} home gives {money(investmentFloor + homeValue)} gross estate at the goal.</p></article><div><strong>Active selected position · age {targetAge}</strong><p>{money(spend)} spend · {money(activeCapitalAtTarget)} investments · {money(activeEstateAtTarget)} estate at {pct(realReturn, 1)} real.</p></div></section>
    </>;
  };

  const renderRisk = () => {
    const example = riskExample?.fan === fan ? riskExample : null;
    const returns = example && commandMarketPath(rail, realReturn, .12, simulationSeed, example.pathIndex);
    const trace = returns ? operationalLedger(rail, spend, realReturn, taxYear, returns) : ledger;
    const row = trace.find((item) => item.age === cashflowAge && !item.isOpening) ?? trace[1];
    const rowIndex = trace.findIndex((item) => item.age === row.age && !item.isOpening);
    const priorRow = trace[rowIndex - 1];
    const openingPoolC = priorRow.poolC;
    const openingPoolA = Math.max(0, row.opening - openingPoolC);
    const p10 = fan.p10[targetIndex];
    const p50 = fan.p50[targetIndex];
    const p90 = fan.p90[targetIndex];
    const shockAges = [61, 63, 65, 67, 70];
    const shocks = [-.10, -.20, -.30, -.40];
    const paths = fan.paths[targetIndex].length;
    const frequency = (value: number) => `${value} of ${paths} paths`;
    const annual = ledger.map(item => ({ age: item.age, capital: item.ending, planned: item.spend, funded: item.fundedSpend }));
    const checkpoints = [targetAge, ...(laterCheckAge === null ? [] : [laterCheckAge])];
    const missKind = riskEssentials === null ? "budget" : riskMissKind;
    const shortfalls = fan.misses[missKind].filter(group => group.age <= (laterCheckAge ?? targetAge));
    const inspectYear = (age: number, pathIndex?: number) => {
      setRiskExample(pathIndex === undefined ? null : { fan, pathIndex });
      setCashflowAge(age);
      riskTraceRef.current?.focus({ preventScroll: true });
      riskTraceRef.current?.scrollIntoView({ block: "start" });
    };
    return <>
      <SectionHeading eyebrow="Uncertainty made visible" title="Risk studio" copy="See how often the pension and permitted withdrawals fund the budget, and how often your investments clear the floor." />
      <section className="panel risk-funding" aria-labelledby="risk-funding-heading">
        <div className="panel-head">
          <div><h3 id="risk-funding-heading">Spending and investment goals</h3><p>Each check looks at spending from retirement up to that birthday and investments on the birthday. {laterCheckAge === null ? `The check uses ${paths} market histories.` : `Both ages use the same ${paths} market histories.`} Pool C stays invested. Both rails and the Compare cards use the same 600 histories at 12% volatility for this seed.</p><HistoricalRiskSample rail={rail} spend={spend} mean={realReturn} taxYear={taxYear} seed={simulationSeed} floor={investmentFloor} age={targetAge} /></div>
          <label htmlFor="cc-risk-essentials">Essential spending ($/yr)
            <input key={riskEssentials ?? "unset"} id="cc-risk-essentials" type="number" defaultValue={riskEssentials ?? ""} min={0} step="any" inputMode="decimal" placeholder="Optional"
              onBlur={event => {
                const input = event.currentTarget;
                if (!input.checkValidity()) { input.value = String(riskEssentials ?? ""); return; }
                const value = input.valueAsNumber;
                applyRiskEssentials(Number.isFinite(value) ? value : null);
              }}
              onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />
          </label>
        </div>
        {riskEssentials !== null && riskEssentials - spend >= FUNDING_TOLERANCE && <div className="note warn essentials-warning">
          <b>Your budget is {cashDollars(riskEssentials - spend)} below essentials every year from 60–61 to 94–95.</b>
          <p>You asked to spend {cashDollars(spend)} a year. Even if that is paid in full, it cannot meet {cashDollars(riskEssentials)} of essentials. {rail.netPension >= riskEssentials ? "Your net pension alone could cover essentials. The current plan saves the excess instead." : "The full budget check below shows any additional gap caused by insufficient funds."}</p>
          <details><summary>Preview spending {cashDollars(riskEssentials)} a year on essentials</summary>
            <SpendingSummary rail={rail} spend={riskEssentials} realReturn={realReturn} targetAge={targetAge} laterCheckAge={laterCheckAge} />
            {commandCentreSpend(riskEssentials) === riskEssentials
              ? <button type="button" className="primary" onClick={() => setSpend(riskEssentials)}>Apply essentials as my annual budget</button>
              : <p>This amount exceeds the $300,000 annual spending control. The active budget is unchanged.</p>}
          </details>
        </div>}
        <p className="note">Investment goal {money(investmentFloor)} across your investments, excluding your home. <button className="text-button" type="button" onClick={editInvestmentGoals}>Edit investment goal and ages</button></p>
        {checkpoints.map((age, index) => {
          const steady = assessSpending(annual, age, investmentFloor, riskEssentials);
          const counts = fan.funding[age - 60];
          const miss = steady.firstBudgetMiss;
          return <section className="risk-checkpoint" key={age} aria-labelledby={`cc-risk-age-${age}`}>
            <h4 id={`cc-risk-age-${age}`}>{index === 0 ? "Target" : "Later check"} at age {age}</h4>
            <p>At {pct(realReturn, 1)} real return, {money(steady.funded)} of planned spending is paid through age {age}, {money(Math.max(0, steady.planned - steady.funded))} is unfunded, and {money(steady.capital ?? 0)} remains invested.</p>
            {miss && <button className="secondary" type="button" onClick={() => inspectYear(miss.age)}>Inspect first shortfall at age {miss.age - 1}–{miss.age}</button>}
            <div className="metrics four">
              <Metric label="Investment floor reached" value={pct(counts.capital / paths, 1)} sub={`${frequency(counts.capital)} reached ${money(investmentFloor)}`} />
              <Metric label="Full budget every year" value={pct(counts.lifestyle / paths, 1)} sub={frequency(counts.lifestyle)} />
              <Metric label="Full budget and investment floor" value={pct(counts.lifestyleAndCapital / paths, 1)} sub={frequency(counts.lifestyleAndCapital)} />
              {riskEssentials !== null && <Metric label="Essentials and investment floor" value={pct(counts.essentialsAndCapital / paths, 1)} sub={`${frequency(counts.essentialsAndCapital)} also funded ${money(riskEssentials)}/yr`} />}
            </div>
            {riskEssentials !== null && <p className="note">{frequency(counts.essentials)} funded the essential budget each year.</p>}
          </section>;
        })}
      </section>
      <section className="panel risk-shortfalls" aria-labelledby="cc-first-miss-heading">
        <div className="panel-head">
          <div><h3 id="cc-first-miss-heading">When spending first falls short</h3><p>Each history is counted once per spending check. The typical gap is the median unpaid amount in the first missed year. The investment check is shown above.</p></div>
          <label>Spending to check<select value={missKind} onChange={event => setRiskMissKind(event.target.value as FundingMissKind)}><option value="budget">Full budget</option><option value="essentials" disabled={riskEssentials === null}>Essentials</option></select></label>
        </div>
        <p role="status">{checkpoints.map(age => `${shortfalls.findLast(group => group.age <= age)?.cumulative ?? 0} of ${paths} histories first fall short by age ${age}`).join(" · ")}</p>
        {shortfalls.length > 0 && <div className="table-wrap" role="region" aria-label="First spending shortfalls by year" tabIndex={0}>
          <table><thead><tr><th scope="col">Spending year</th><th scope="col">First miss</th><th scope="col">Missed by then</th><th scope="col">Typical first-year gap</th><th scope="col">Example</th></tr></thead>
            <tbody>{shortfalls.map(group => <tr key={group.age}>
              <th scope="row">{group.age - 1}–{group.age}</th><td>{group.count}</td><td>{group.cumulative}</td><td>{cashDollars(group.median)}</td>
              <td><button type="button" className="secondary" aria-label={`Inspect one path for age ${group.age}`} onClick={() => inspectYear(group.age, group.example.pathIndex)}>Inspect one path</button></td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>
      <div className="metrics three">
        <Metric label={`P10 capital @${targetAge}`} value={money(p10)} sub="Nine in ten paths finish above this level" tone="amber" />
        <Metric label={`Median capital @${targetAge}`} value={money(p50)} sub="Middle stochastic outcome" />
        <Metric label={`P90 capital @${targetAge}`} value={money(p90)} sub="Strong-path reference, not a forecast" tone="green" />
      </div>
      <section className="panel">
        <div className="panel-head"><div><h3>Capital simulation fan</h3><p>Each path runs the same PSS income, Pool A draw and Pool C reinvestment ledger as the Scenario lab. The vertical marker follows the selected target age.</p></div><div className="panel-actions"><Badge tone="modelled">{pct(realReturn, 1)} real mean · 12% volatility</Badge><button className="secondary" onClick={() => setSimulationSeed((value) => value >= 2_147_000_000 ? 20260814 : value + 1)}>New repeatable sample</button></div></div>
        <FanChart key={`fan-${targetAge}`} fan={fan} targetAge={targetAge} />
        <div className="note warn"><b>Read the band, not just the median:</b> 600 seeded paths use a constant real mean, 12% annual volatility and a capped normal distribution. They preserve the three-pool ledger but do not forecast regimes, fees, legislation, provider financial-year payment timing or personal spending shocks. Sample seed: {simulationSeed}.</div>
      </section>

      <ProbabilityVolume rail={rail} spend={spend} realReturn={realReturn} simulationSeed={simulationSeed} theme={theme} />
      <section className="panel">
        <div className="panel-head"><div><h3>Sequence-risk heatmap</h3><p>Investments at age {targetAge} after a single early market drop. The other years use your selected real return. Red marks a balance below your {money(investmentFloor)} goal.</p></div><Badge tone="modelled">Timing sensitivity</Badge></div>
        <div className="heatmap" role="table" aria-label="Sequence risk heatmap">
          <div className="heatmap-corner">Shock</div>{shockAges.map((age) => <div className="heatmap-head" key={age}>Age {age}</div>)}
          {shocks.flatMap((shock) => [<div className="heatmap-head row" key={`label-${shock}`}>{pct(shock, 0)}</div>, ...shockAges.map((age) => {
            const outcome = endingWithShock(rail, spend, realReturn, targetAge, age, shock, taxYear);
            const severity = clamp(1 - outcome / Math.max(1, endCapital), 0, 1);
            return <div key={`${shock}-${age}`} className={`heat-cell ${capitalTone(outcome, investmentFloor)}`} style={{ opacity: .72 + severity * .28 }}><b>{compactMoney(outcome)}</b><small>{money(outcome - endCapital)} vs smooth</small></div>;
          })])}
        </div>
      </section>
      <section className="panel" ref={riskTraceRef} tabIndex={-1} aria-labelledby="cc-risk-trace">
        <div className="panel-head"><div><h3 id="cc-risk-trace">Selected-year three-pool money flow</h3><p>{example ? `Simulated market path ${example.pathIndex + 1}` : "Steady return path"} · age {row.ageLabel}.</p>
          {example && <button className="secondary" type="button" onClick={() => setRiskExample(null)}>Return to steady path</button>}
        </div><label className="age-select">Year<select value={cashflowAge} onChange={(event) => setCashflowAge(Number(event.target.value))}>{ledger.filter((item) => !item.isOpening).map((item) => <option key={item.age} value={item.age}>{item.year} · age {item.ageLabel}</option>)}</select></label></div>
        {example && <p className="note">Annual budget {cashDollars(row.spend)} · budget unpaid {cashDollars(row.shortfall)}{riskEssentials !== null && ` · essentials gap ${cashDollars(Math.max(0, riskEssentials - row.fundedSpend))} including ${cashDollars(Math.max(0, riskEssentials - row.spend))} above your spending instruction`}. Pool C stays invested.</p>}
        <div className="cashflow-map">
          <div className="flow-source pension"><span>Indexed PSS pension</span><strong>{money(row.pension)}</strong><small>Lifetime income floor</small></div>
          <div className="flow-source draw"><span>Planning portfolio draw</span><strong>{money(row.draw)}</strong><small>{pct(drawRate(row.age), 0)} current-law rate band · provider calculates FY minimum</small></div>
          <div className="flow-total"><span>Cash received</span><strong>{money(row.netIncome)}</strong><small>Before any recycled surplus</small></div>
          <div className="flow-use spend"><span>Funded lifestyle spending</span><strong>{money(row.fundedSpend)}</strong><small>{row.shortfall > 0 ? `${money(row.shortfall)} target remains unfunded` : "Selected real-dollar plan fully funded"}</small></div>
          <div className="flow-use recycle"><span>Reinvested to Pool C</span><strong>{money(row.reinvestment)}</strong><small>Unspent draw remains invested</small></div>
          <div className="flow-use drag"><span>Pool C tax drag</span><strong>{money(row.tax)}</strong><small>0.35% modelled distribution drag</small></div>
        </div>
        <div className="cashflow-capital-grid" aria-label={`Capital movement in ${row.year}`}>
          <article><span>Opening Pool A</span><b>{money(openingPoolA)}</b><small>Hostplus pension capital before the year&apos;s draw</small></article>
          <article><span>Opening Pool C</span><b>{money(openingPoolC)}</b><small>External ETF reserve before growth and drag</small></article>
          <article><span>Net investment growth</span><b>{money(row.investmentGrowth)}</b><small>{pct(returns?.[rowIndex - 1] ?? realReturn, 1)} real return less Pool C drag</small></article>
          <article><span>Ending investment capital</span><b>{money(row.ending)}</b><small>Pool A {money(row.abp)} + Pool C {money(row.poolC)}</small></article>
        </div>
      </section>
      <section className="retirement-runway" aria-label="Retirement runway">
        {[{ age: 57, title: "Optional VR window", detail: "Request formal CSC estimates" }, { age: 60, title: "Retirement transition", detail: `${rail.electionLabel} · Pool A/B/C launch` }, { age: 61, title: "NCC wash cycle", detail: rail.lumpSum > 0 ? "Source-limited separate-interest execution" : "No PSS lump wash under 100% election" }, ...checkpoints.map((age, index) => ({ age, title: index === 0 ? "Primary decision target" : "Later investment check", detail: `${money(annual[age - 60].capital)} investments at ${pct(realReturn, 1)} real` })), ...(checkpoints.includes(95) ? [] : [{ age: 95, title: "End of model", detail: "PSS pension continues for life" }])].map((milestone) => <article key={milestone.age}><span>{milestone.age}</span><div><b>{milestone.title}</b><small>{milestone.detail}</small></div></article>)}
      </section>
    </>;
  };

  const renderEstate = () => {
    const activeWash = washOutcome(rail, washCycles);
    const taxableStart = activeWash.taxableStart;
    const removedPerWash = Math.min(PSS_WASH_ANNUAL_LIMIT, rail.lumpSum) * rail.washTaxableShare;
    const taxableRemaining = activeWash.taxableRemaining;
    const dbtStart = taxableStart * 0.17;
    const dbtRemaining = taxableRemaining * 0.17;
    const dbtSaved = dbtStart - dbtRemaining;
    return <>
      <SectionHeading eyebrow="After-tax legacy" title="Tax, NCC wash and estate" copy="The estate question is not gross wealth alone. Super components, death-benefit tax and the location of capital determine what beneficiaries actually receive." />
      <div className="metrics four">
        <Metric label="Starting taxable share" value={pct(rail.washTaxableShare, 2)} sub={rail.washEvidence} tone="amber" />
        <Metric label="DBT rate on taxable component" value="17%" sub="Adult non-tax dependant planning rate" tone="violet" />
        <Metric label="DBT saved / full wash" value={money(removedPerWash * 0.17)} sub={rail.lumpSum > 0 ? `${money(removedPerWash)} taxable component removed from the original PSS lump` : "No PSS lump is available under the 100% election"} tone="green" />
        <Metric label="Pool C DBT exposure" value="$0" sub="External estate capital; ordinary tax rules remain" />
      </div>
      <section className="panel">
        <div className="panel-head"><div><h3>NCC wash simulator</h3><p>Separate-interest model: commute from the original interest; recontribute $130k as a distinct tax-free interest.</p></div><Badge tone="modelled">Modelled · provider confirmation required</Badge></div>
        <div className="wash-layout">
          <div className="control-panel inline"><label><span>Completed source-limited wash cycles <b>{activeWash.applied.length}</b></span><input type="range" min="0" max={Math.max(0, activeWash.maxCycles)} step="1" value={Math.min(washCycles, activeWash.maxCycles)} disabled={activeWash.maxCycles === 0} onChange={(e) => setWashCycles(Number(e.target.value))} /></label><div className="cycle-dots">{Array.from({ length: activeWash.maxCycles }, (_, i) => <i key={i} className={i < activeWash.applied.length ? "done" : ""}>{i + 1}</i>)}</div></div>
          <div className="wash-result"><div><span>Modelled DBT saved</span><strong>{money(dbtSaved)}</strong></div><div><span>Remaining DBT</span><strong>{money(dbtRemaining)}</strong></div><div><span>Taxable component remaining</span><strong>{money(taxableRemaining)}</strong></div></div>
        </div>
        <div className="note"><b>Execution dependency:</b> the engine now uses the direct CSC lump components for the active source and stops when that original PSS lump is exhausted. It does not assign those components to Hostplus. Confirm eligibility and whether Hostplus can preserve each clean NCC amount as a separate interest before acting.</div>
      </section>
      <section className="panel estate-composition">
        <div><h3>Selected gross estate at {targetAge}</h3><strong>{money(estate)}</strong><p>{money(endCapital)} investments + {money(homeValue)} home at {pct(realReturn, 1)} real return p.a.</p></div>
        <div className="estate-bar"><i className="investment" style={{ width: `${(endCapital / estate) * 100}%` }}><span>Investments {pct(endCapital / estate)}</span></i><i className="home" style={{ width: `${(homeValue / estate) * 100}%` }}><span>Home {pct(homeValue / estate)}</span></i></div>
        <div className="split-grid"><div><span>Gross per child · 2-way</span><b>{money(estate / 2)}</b></div><div><span>Illustrative residual DBT</span><b>−{money(dbtRemaining)}</b></div><div><span>After that DBT only</span><b>{money(estate - dbtRemaining)}</b></div></div>
        <small>Does not deduct administration, transaction costs, personal debts or tax arising outside super.</small>
      </section>
    </>;
  };

  const renderVr = () => {
    const activeSourceLabel = railKey === "A" ? "March/V5 60/40 control" : `${projectionBasis.label} · ${rail.electionLabel}`;
    const age60Headroom = Math.max(0, TBC - rail.grossPension * 16);
    const headroomDelta = selectedVrPath.headroom - age60Headroom;
    const selectedPathName = vrMode === "immediate" ? "Start PSS immediately" : "Preserve whole PSS to 60";
    const selectedLumpLabel = vrMode === "immediate" ? "PSS lump + VR cash at 60" : "Preserved PSS lump + VR cash at 60";
    return <>
      <SectionHeading eyebrow="Illustrative early-retirement lab · active scenario" title="Voluntary retirement / redundancy at 57–59" copy="See how the timing trade-off changes for the PSS basis and pension/lump election you have actually selected. The age-60 anchor is source-backed; ages 57–59 are transparent illustrations until CSC supplies formal VR estimates." />
      <section className="panel vr-source-boundary" aria-labelledby="vr-source-title">
        <div><Badge tone="modelled">Active anchor · {activeSourceLabel}</Badge><h3 id="vr-source-title">Current choices now drive the VR illustration</h3><p>The selected age-60 pension, lump and FAS form the anchor. March/V5 research supplies only the early-age ABM pattern and published pension-conversion factors. Provider CPI is already reflected in the CPI-reduced source anchor; the PSS pension therefore stays flat in real terms, while your selected {pct(realReturn, 1)} real return grows investable lump and illustrative VR cash to age 60.</p></div>
        <div className="vr-source-actions"><span><b>Direct source</b>age-60 {rail.electionLabel} values</span><span><b>Illustrative layer</b>ages 57–59 timing and cash-growth bridge</span><span><b>Before relying on it</b>obtain formal CSC VR estimates and tax components</span></div>
      </section>

      <section className="panel vr-scenario-studio" aria-label="VR scenario foundation">
        <div className="panel-head"><div><h3>1 · Choose the age-60 source anchor</h3><p>Changing either control recalculates every VR card, chart and table below.</p></div><Badge tone="exact">{activeSourceLabel}</Badge></div>
        <div className="vr-basis-grid" role="group" aria-label="Select VR provider projection basis">
          {(Object.values(PSS_PROJECTION_BASES) as PssProjectionBasis[]).map((basis) => <button type="button" key={basis.key} className={railKey === "B" && pssProjectionBasis === basis.key ? "active" : ""} aria-pressed={railKey === "B" && pssProjectionBasis === basis.key} onClick={() => chooseProjectionBasis(basis.key)}><span>{basis.label}</span><b>{basis.shortLabel}%</b><small>{electionKeysForBasis(basis.key).length} sourced elections · CPI {pct(basis.cpi, 1)}</small></button>)}
          <button type="button" className={railKey === "A" ? "active" : ""} aria-pressed={railKey === "A"} onClick={() => setRailKey("A")}><span>Historical control</span><b>March/V5</b><small>60/40 research anchor · CPI 2.5%</small></button>
        </div>
        <div className="vr-election-grid" role="group" aria-label="Select VR pension and lump election">
          {PSS_ELECTION_ORDER.map((key) => { const option = activePssElections[key]; const selected = railKey === "B" && effectivePssElection === key; return <button type="button" key={key} disabled={!option} className={selected ? "active" : ""} aria-pressed={selected} onClick={() => { if (!option) return; setPssElection(key); setRailKey("B"); }}><b>{key === "100" ? "100% pension" : key.replace("-", "/")}</b><span>{option ? `${money(option.netPension)} net · ${money(option.lumpSum)} lump` : "No matching provider PDF"}</span></button>; })}
        </div>
      </section>

      <section className="vr-controls" aria-label="Choose VR pathway and age"><div><span className="control-kicker">2 · Pathway</span><div className="segmented"><button className={vrMode === "immediate" ? "active" : ""} aria-pressed={vrMode === "immediate"} onClick={() => setVrMode("immediate")}>Start PSS immediately</button><button className={vrMode === "preserve" ? "active" : ""} aria-pressed={vrMode === "preserve"} onClick={() => setVrMode("preserve")}>Preserve whole PSS to 60</button></div></div><div><span className="control-kicker">3 · Exit / pension decision age</span><div className="segmented ages">{VR_AGES.map((age) => <button key={age} className={vrAge === age ? "active" : ""} aria-pressed={vrAge === age} onClick={() => setVrAge(age)}>Age {age}</button>)}</div></div></section>

      <section className="vr-reading-guide" aria-label="How to read this result"><div><span>Selected comparison</span><b>Age {vrAge} · {selectedPathName}</b></div><i aria-hidden="true">→</i><div><span>PSS source basis</span><b>{railKey === "A" ? "March/V5" : projectionBasis.shortLabel}% · {rail.electionLabel}</b></div><i aria-hidden="true">→</i><div><span>Real-dollar bridge to 60</span><b>{pct(realReturn, 1)} real on cash · pension flat in real $</b></div></section>

      <div className="metrics four">
        <Metric label={vrMode === "immediate" ? `Gross pension starting at ${vrAge}` : "Gross pension starting at 60"} value={money(vrMode === "immediate" ? selectedVrPath.pensionStart : selectedVrPath.pension60)} sub={vrMode === "immediate" ? `${money(selectedVrPath.pre60GrossPension)} gross pension before 60 · today's dollars` : "No PSS pension is paid before age 60"} tone="violet" />
        <Metric label="PSS pension by age 60" value={money(selectedVrPath.pension60)} sub={`${fmt1.format(selectedVrPath.netPf60)} indicative net / fortnight at 60`} />
        <Metric label="Raw TBC headroom" value={money(selectedVrPath.headroom)} sub={headroomDelta === 0 ? "No additional headroom versus the same election starting at 60" : `${headroomDelta > 0 ? "+" : "−"}${money(Math.abs(headroomDelta))} versus the same election starting at 60`} tone="green" />
        <Metric label={selectedLumpLabel} value={money(selectedVrPath.flexibleCapitalAt60)} sub={`Includes ${money(selectedVrPath.vrCashAt60)} illustrative VR cash · excludes existing Hostplus`} tone="amber" />
      </div>

      <section className="vr-path-comparison" aria-label={`Compare VR pathways at age ${vrAge}`}>
        {[selectedVrImmediate, selectedVrPreserve].map((path) => { const isActive = vrMode === path.mode; const pathTitle = path.mode === "immediate" ? "Start PSS immediately" : "Preserve whole PSS to 60"; return <button type="button" key={path.mode} className={isActive ? "active" : ""} aria-pressed={isActive} onClick={() => setVrMode(path.mode)}><div><Badge tone={path.mode === "immediate" ? "good" : "modelled"}>{path.mode === "immediate" ? "TBC timing strategy" : "Pension preservation strategy"}</Badge><h3>{pathTitle}</h3><p>{path.mode === "immediate" ? `Pension and ${rail.lumpPercent}% lump begin at ${vrAge}; the TBC credit locks then.` : `The whole PSS remains preserved; the selected ${rail.pensionPercent}/${rail.lumpPercent} election is illustrated at 60.`}</p></div><dl><div><dt>Pension by 60</dt><dd>{money(path.pension60)}</dd></div><div><dt>Raw TBC headroom</dt><dd>{money(path.headroom)}</dd></div><div><dt>Potential ABP at 60</dt><dd>{money(path.potentialAbpAt60)}</dd></div><div><dt>Super kept outside ABP</dt><dd>{money(path.superOutsideAbp)}</dd></div></dl></button>; })}
      </section>

      {selectedVrPath.headroom === 0 && <div className="note warn"><b>No ABP headroom on this illustration:</b> the selected PSS pension’s ×16 special value uses the full {money(TBC)} planning cap (or exceeds it). Existing Hostplus can remain in accumulation, but this model does not place it in a new retirement-phase ABP without headroom.</div>}
      <div className="note"><b>Money-bucket boundary:</b> “Potential ABP at 60” includes existing Hostplus plus the illustrated PSS lump, capped by raw TBC headroom less the {money(TSB_BUFFER)} planning buffer. The VR employment payment is shown separately and is not assumed to be a super rollover.</div>

      <CollapsiblePanel title="TBC headroom and pension by decision age" copy={`Active ${rail.electionLabel} · ${railKey === "A" ? "March/V5" : projectionBasis.shortLabel + "%"} provider basis · today's dollars.`} meta="Open the interactive timing curves" badge={<Badge tone="modelled">Illustrative ages 57–59</Badge>}><div className="vr-chart-stack"><div><h4>Raw TBC headroom</h4><LineChart height={240} labels={[...VR_AGES]} series={[{ name: "Start PSS immediately", values: vrImmediatePaths.map((row) => row.headroom), color: "#47d6a0" }, { name: "Preserve to 60", values: vrPreservePaths.map((row) => row.headroom), color: "#6f8cff" }]} /></div><div><h4>Gross PSS pension by age 60</h4><LineChart height={240} labels={[...VR_AGES]} series={[{ name: "Immediate start, flat in real terms", values: vrImmediatePaths.map((row) => row.pension60), color: "#9d79ff" }, { name: "Preserve whole PSS to 60", values: vrPreservePaths.map((row) => row.pension60), color: "#f3a950" }]} /></div></div></CollapsiblePanel>

      <CollapsiblePanel title="Age-by-age VR comparison" copy="The same active source anchor, election and assumptions are applied consistently across ages 57–60." meta="Open exact illustrated figures" badge={<Badge tone="exact">Scenario-aware</Badge>}><p className="mobile-scroll-cue">Swipe sideways inside the table to compare every figure.</p><div className="table-scroll" role="region" aria-label="Age-by-age VR comparison table; scroll horizontally for all columns" tabIndex={0}><table className="vr-table"><thead><tr><th>Age</th><th>Path</th><th>Gross pension at start</th><th>Pension by 60</th><th>PSS lump at 60</th><th>VR cash at 60</th><th>Raw TBC headroom</th><th>Potential ABP at 60</th></tr></thead><tbody>{VR_AGES.flatMap((age) => [vrImmediatePaths.find((row) => row.age === age)!, vrPreservePaths.find((row) => row.age === age)!]).map((path) => <tr key={`${path.age}-${path.mode}`} className={path.age === vrAge && path.mode === vrMode ? "selected" : ""}><td>{path.age}</td><td>{path.mode === "immediate" ? "Immediate" : "Preserve"}</td><td>{path.mode === "immediate" ? money(path.pensionStart) : "—"}</td><td>{money(path.pension60)}</td><td>{money(path.pssLumpAt60)}</td><td>{money(path.vrCashAt60)}</td><td>{money(path.headroom)}</td><td>{money(path.potentialAbpAt60)}</td></tr>)}</tbody></table></div></CollapsiblePanel>

      <CollapsiblePanel title="How the illustration is calculated" copy="Clear separation between sourced age-60 values and scenario assumptions." meta="Open formulas, assumptions and limitations" badge={<Badge tone="speculative">Formal CSC estimate required</Badge>}><div className="decision-grid"><article><h3>Source-backed anchor</h3><p>{activeSourceLabel}: gross pension {money(rail.grossPension)}, lump {money(rail.lumpSum)}, FAS {money(rail.fas)}. Those age-60 values are CPI-reduced provider outputs and are not interpolated between bases.</p></article><article><h3>Early-age calibration</h3><p>March/V5 research supplies ABM ratios of 90.7%, 93.8%, 96.9% and 100%, with pension-conversion factors 11.6, 11.4, 11.2 and 11.0 at ages 57–60.</p></article><article><h3>Real-dollar growth bridge</h3><p>The CPI-indexed PSS pension is held flat in today's dollars. Invested PSS lump and the illustrative 48-week VR payment grow only at the selected {pct(realReturn, 1)} real return to age 60; the provider's {pct(vrBasis.cpi, 1)} CPI assumption is not applied a second time.</p></article><article><h3>What is not assumed</h3><p>No under-60 tax-component split, ETP rollover, personal cap indexation, preserved member-component return or formal CSC redundancy quote is invented.</p></article></div></CollapsiblePanel>
      <CollapsiblePanel title="Decision logic and confirmations" copy="The pathways answer different objectives; neither is automatically better." meta="Open benefits, costs and evidence required" badge={<Badge tone="speculative">Decision gate</Badge>}><div className="decision-grid"><article><h3>Start PSS immediately</h3><p><b>Potential benefit:</b> earlier indexed income and a lower ×16 credit may leave more ABP headroom.</p><p><b>Trade-off:</b> a permanently lower pension base and uncertain under-60 tax until CSC supplies components.</p></article><article><h3>Preserve whole PSS</h3><p><b>Potential benefit:</b> keeps the whole PSS for a later pension/lump election.</p><p><b>Trade-off:</b> the TBC credit occurs at 60 and the exact preserved result depends on personal components.</p></article><article><h3>Required confirmation</h3><p>Formal CSC estimates at 57, 58 and 59 for each election being considered; pension and lump tax components; post-1995 transfer amounts; preservation growth; and written election sequencing.</p></article></div></CollapsiblePanel>
    </>;
  };

  const renderBenchmark = () => (
    <>
      <SectionHeading eyebrow="Comparative context" title="Retirement position in context" copy="The structure is unusually resilient because lifetime indexed income, flexible capital and a mortgage-free home solve different risks rather than forcing one portfolio to solve all of them." />
      <div className="benchmark-hero"><div><span>Structural assessment</span><strong>Advantaged</strong><p>Lifetime indexed income, flexible capital and owned housing create a strong structure. This site deliberately makes no personal percentile claim: it has no representative peer sample or comparable household methodology.</p></div><div><span>Economic-equivalence frame · Rail {railKey}</span><strong>~{money(1_800_000 * (rail.netPension / RAILS.A.netPension) + rail.capital + homeValue)}</strong><p>[ESTIMATED] Pension replacement value scaled to the selected rail + flexible capital + selected real home value; not liquid wealth or estate value.</p></div></div>
      <section className="risk-grid">
        {[ ["Longevity", "Pension income", "The model includes indexed PSS income for life. Check how much of your planned spending it pays."], ["Sequence risk", "Timing of returns", "Early losses can reduce how much the investments can pay in later years."], ["Inflation", "Today's dollars", "Compare the modelled pension and spending in today's dollars. The investment return setting is after inflation."], ["Depletion", "Spending coverage", "Use Risk to check what the pension and eligible withdrawals pay after investment balances fall."], ["Estate tax", "Illustrated tax", "The wash illustration uses the sourced taxable part of the PSS lump."], ["Liquidity", liquidityGap > 0 ? "Policy gap" : "Policy aligned", `Pool C is invested. Its balance is ${money(rail.poolC)} and the starting-gap comparison is ${money(liquidityTarget)} for ${liquidityMonths} months.`] ].map(([name, state, copy]) => <article key={name}><div><span>{name}</span><Badge tone={state === "Policy gap" ? "warn" : "modelled"}>{state}</Badge></div><p>{copy}</p></article>)}
      </section>
      <section className="panel calibration-panel"><div className="panel-head"><div><h3>Independent spending calibration</h3><p>Context only, not a target, recommendation or substitute for your own tracked spending.</p></div><Badge tone="estimated">ASFA · {ASFA_MARCH_2026.asAt}</Badge></div><div className="calibration-grid"><article><span>Single, comfortable</span><b>{money(ASFA_MARCH_2026.singleComfortable)} p.a.</b><small>Homeowner aged 65–84</small></article><article><span>Couple, comfortable</span><b>{money(ASFA_MARCH_2026.coupleComfortable)} p.a.</b><small>Homeowner aged 65–84</small></article><article><span>Your active flat lens</span><b>{money(spend)} p.a.</b><small>Net, real dollars; use V23 for changing age bands</small></article></div><p className="calibration-footnote">ASFA is a population spending benchmark with its own household assumptions. It does not include the particular pension, capital, health, housing or lifestyle choices in this plan.</p></section>
      <section className="panel"><div className="panel-head"><div><h3>Retirement income versus current working cashflow</h3><p>The 10 September 2026 payslip shows net pay after payroll deductions. Household expenses are unknown. The bars compare this pay with requested retirement budgets per fortnight. You requested {cashDollars(retirementPf)} a fortnight. Average funded spending is {cashDollars(fundedPf)} a fortnight to age {targetAge} at {pct(realReturn, 1)} real return, with Pool C kept invested.</p></div><Badge tone="estimated">Cashflow context</Badge></div><div className="cashflow-bars"><div><span>Net pay after payroll deductions</span><i style={{ width: `${(currentPf / 5_000) * 100}%` }} /><b>{fmt1.format(currentPf)} / pf</b></div>{[90_000, 100_000, 110_000, 120_000, 130_000].map((v) => <div key={v}><span>{money(v)} retirement budget</span><i style={{ width: `${(v / 26 / 5_000) * 100}%` }} /><b>{fmt1.format(v / 26)} / pf</b></div>)}</div></section>
      <div className="note"><b>Interpretation:</b> the pension’s replacement value is not an estate asset. It finances consumption for life. The portfolio and home create the transferable estate separately.</div>
    </>
  );

  const renderReview = () => {
    const checklist = [
      ["pss", "Refresh formal PSS estimate", "Confirm pension, lump sum, component split and transfer-balance credit."],
      ["balances", "Update Hostplus and cash balances", "Use actual statement balances before changing contribution settings."],
      ["spending", "Reconcile twelve-month spending", "Replace aspirational bands with observed lifestyle costs."],
      ["tax", "Confirm tax, TBC and NCC rules", "Review thresholds and caps before any transaction."],
      ["estate", "Review beneficiaries and estate documents", "Confirm nominations, will, powers of attorney and intended split."],
      ["risk", "Run downside and sequence tests", "Check floor margin before one-offs or permanent spending increases."],
      ["backup", "Export the new baseline", "Keep the dated JSON with the source statements used for the review."],
    ];
    const completed = checklist.filter(([key]) => reviewChecks[key]).length;
    const priorComparableCapital = reviewSnapshot
      ? ledgerEndingAtAge(railFor(reviewSnapshot.rail, reviewSnapshot.pssElection ?? "60-40", normaliseProjectionBasis(reviewSnapshot.pssProjectionBasis)), reviewSnapshot.spend, reviewSnapshot.realReturn, targetAge, reviewSnapshot.taxYear ?? "2026-27")
      : 0;
    const priorComparableEstate = reviewSnapshot ? priorComparableCapital + reviewSnapshot.homeValue : 0;
    const deltas = reviewSnapshot ? [
      { label: "Annual spending", value: spend - reviewSnapshot.spend, format: money },
      { label: "Real return assumption", value: realReturn - reviewSnapshot.realReturn, format: (value: number) => pct(value, 1) },
      { label: "Target age", value: targetAge - reviewSnapshot.targetAge, format: (value: number) => `${Math.round(value)} years` },
      { label: `Capital @${targetAge} · like-for-like horizon`, value: endCapital - priorComparableCapital, format: money },
      { label: `Gross estate @${targetAge} · incl. home`, value: estate - priorComparableEstate, format: money },
    ] : [];
    const actualReviewRow = ledger.find((row) => row.age === actualReviewAge && !row.isOpening) ?? ledger[1];
    const actualCheckpoint = actualCheckpoints[actualReviewAge] ?? EMPTY_CHECKPOINT;
    const original = actualCheckpoint.baseline;
    const revised = forecastForReview(actualReviewRow);
    const actualComparisons = [
      ["capital", "Investment capital"],
      ["pension", "PSSDB pension received"],
      ["spending", "Lifestyle spending"],
    ] as const;
    return <>
      <SectionHeading eyebrow="Governed update cycle" title="Annual retirement review" copy="Turn a complex model into a repeatable professional process: refresh evidence, compare changes, decide actions and preserve a dated baseline." />
      <section className="review-hero panel">
        <div><Badge tone={completed === checklist.length ? "good" : "warn"}>{completed === checklist.length ? "Review complete" : `${completed} of ${checklist.length} complete`}</Badge><h3>2026–27 baseline review</h3><p>Source baseline: September 2026 PSS election release. Local review data stays on this device and is included in the JSON export.</p></div>
        <div className="review-progress" aria-label={`${completed} of ${checklist.length} review tasks complete`}><i style={{ width: `${completed / checklist.length * 100}%` }} /><span>{Math.round(completed / checklist.length * 100)}%</span></div>
        <div className="review-actions"><button className="primary" onClick={captureReview}>{reviewSnapshot ? "Replace review snapshot" : "Capture current snapshot"}</button><button className="secondary" onClick={exportSettings}>Export settings</button></div>
      </section>
      <section className="panel">
        <div className="panel-head"><div><h3>What changed?</h3><p>{reviewSnapshot ? `Compared with the local snapshot captured ${new Date(reviewSnapshot.capturedAt).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" })}.` : "Capture a snapshot now; future reviews will display the exact changes here."}</p></div><Badge tone="modelled">Device-local comparison</Badge></div>
        {reviewSnapshot ? <div className="delta-grid">{deltas.map((delta) => <article key={delta.label} className={delta.value === 0 ? "neutral" : delta.value > 0 ? "up" : "down"}><span>{delta.label}</span><strong>{delta.value > 0 ? "+" : ""}{delta.format(delta.value)}</strong><small>{delta.value === 0 ? "No change" : "Since captured baseline"}</small></article>)}</div> : <div className="empty-state"><b>No earlier snapshot on this device</b><p>The site will not invent a comparison. Capture the governed current settings when you are ready to start the review cycle.</p></div>}
      </section>
      <section className="panel actual-plan-review">
        <div className="panel-head"><div><h3>Actual versus plan checkpoint</h3><p>Record the confirmed outcome after each planning year. The first entry keeps a copy of the saved forecast, or the forecast at entry when no dated snapshot is available.</p></div><label className="age-select">Planning year<select value={actualReviewAge} onChange={(event) => setActualReviewAge(Number(event.target.value))}>{ledger.filter((row) => !row.isOpening).map((row) => <option key={row.age} value={row.age}>{row.year} · age {row.ageLabel}</option>)}</select></label></div>
        <div className="actual-plan-layout">
          <div className="actual-plan-inputs">
            <label><span>Actual investment capital at year end</span><input inputMode="decimal" type="number" min="0" placeholder={String(Math.round(actualReviewRow.ending))} value={actualCheckpoint.capital ?? ""} onChange={(event) => updateActualCheckpoint("capital", event.target.value)} /><small>Combined Pool A and Pool C; enter a confirmed statement value.</small></label>
            <label><span>Actual PSSDB pension received</span><input inputMode="decimal" type="number" min="0" placeholder={String(Math.round(actualReviewRow.pension))} value={actualCheckpoint.pension ?? ""} onChange={(event) => updateActualCheckpoint("pension", event.target.value)} /><small>Total net amount actually received for that planning year.</small></label>
            <label><span>Actual lifestyle spending</span><input inputMode="decimal" type="number" min="0" placeholder={String(Math.round(actualReviewRow.spend))} value={actualCheckpoint.spending ?? ""} onChange={(event) => updateActualCheckpoint("spending", event.target.value)} /><small>Observed annual spend, not the future spending control.</small></label>
            <label className="actual-plan-note"><span>Review note</span><textarea placeholder="Source, timing or explanation for any variance" value={actualCheckpoint.note} onChange={(event) => updateActualCheckpointNote(event.target.value)} /></label>
          </div>
          <div className="actual-plan-results" aria-live="polite">{actualComparisons.map(([field,label]) => {
            const actual = actualCheckpoint[field];
            const baseline = original?.[field];
            const variance = actual === null || baseline === undefined ? null : actual - baseline;
            return <article key={field} data-review-field={field}>
              <h4>{label}</h4>
              <dl>
                <div><dt>Saved forecast</dt><dd>{baseline===undefined?"Unavailable":money(baseline)}</dd></div>
                <div><dt>Recorded actual</dt><dd>{actual===null?"Not entered":money(actual)}</dd></div>
                <div><dt>Current forecast</dt><dd>{money(revised[field])}</dd></div>
              </dl>
              {variance!==null && <small>{variance>0?"+":""}{money(variance)} vs saved forecast</small>}
            </article>;
          })}</div>
        </div>
        <p className="actual-plan-footnote">{original
          ?`Forecast saved ${new Date(original.capturedAt).toLocaleDateString("en-AU")} ${original.origin==="snapshot"?"in the plan snapshot":"when the first actual was entered"}.`
          :"Earlier actuals can have no saved forecast. Capture a dated plan snapshot before recording future years."} Records are device-local and included in the review export.</p>
      </section>
      <section className="review-grid">
        <div className="panel checklist-panel"><div className="panel-head"><div><h3>Review checklist</h3><p>Complete in order; each task preserves an auditable decision trail.</p></div><button className="text-button" onClick={() => { setReviewChecks({}); localStorage.removeItem("robinson-retirement-review-checks"); }}>Reset</button></div>{checklist.map(([key, label, detail], index) => <label className={reviewChecks[key] ? "done" : ""} key={key}><input type="checkbox" checked={Boolean(reviewChecks[key])} onChange={() => toggleReviewCheck(key)} /><span>{index + 1}</span><div><b>{label}</b><small>{detail}</small></div></label>)}</div>
        <div className="review-side">
          <section className="panel"><div className="panel-head"><div><h3>Command Centre comparison lens</h3><p>Flat assumptions shown here; the detailed V23 spending plan stays independently managed.</p></div><Badge tone={railKey === "A" ? "modelled" : "exact"}>Rail {railKey}</Badge></div><dl className="review-baseline"><div><dt>Flat spending lens</dt><dd>{money(spend)}</dd></div><div><dt>Return</dt><dd>{pct(realReturn, 1)}</dd></div><div><dt>Target</dt><dd>Age {targetAge}</dd></div><div><dt>Home</dt><dd>{money(homeValue)}</dd></div></dl><a className="primary wide-link" href={v23SpendPlanUrl} target="_blank" rel="noreferrer">Review age bands in V23 ↗</a></section>
          <section className="panel source-freshness"><div className="panel-head"><div><h3>Source freshness</h3><p>Inputs that require annual confirmation.</p></div></div>{[["PSS current-basis elections", "1 Sep 2026 · 8.2 / 5 / 2.5 · four options", "Current"], ["PSS prudent-basis elections", "1 & 9 Sep 2026 · 6 / 5 / 3 · four options", "Current"], ["Payroll / CSC salary record", "$138,394 birthday salary", "Current"], ["PSS annual statement", "2026 statement", "Pending reissue"], ["Tax and super caps", "2026–27", "Confirm annually"]].map(([name, date, status]) => <div key={name}><span><b>{name}</b><small>{date}</small></span><Badge tone={status === "Current" ? "good" : "warn"}>{status}</Badge></div>)}</section>
        </div>
      </section>
    </>;
  };

  const renderExplorer=()=> <>
    <SectionHeading eyebrow="Explore the plan" title="One plan. Different ways to understand it." copy="The former Atlas illustrations now live here. All views use the active plan above; only the way you inspect it changes. V23 remains your age-band workbench." />
    <div className="explorer-panel-tabs" role="group" aria-label="Choose plan exploration">
      {EXPLORER_PANELS.map(item=><button type="button" key={item.key} aria-pressed={explorerPanel===item.key} className={explorerPanel===item.key?"active":""} onClick={()=>setExplorerPanel(item.key)}>{item.label}</button>)}
    </div>
    <p className="explorer-panel-copy">{EXPLORER_PANELS.find(item=>item.key===explorerPanel)?.copy}</p>
    <VisualExplorerPanel key={explorerPanel} scenario={currentScenario} theme={theme} panel={explorerPanel} view={visualView} onSpend={setSpend} onView={setVisualView}/>
  </>;

  const renderSurface = () => <>
    <SectionHeading eyebrow="Decision workspace" title="Compare spending and returns" copy={`See your investments at age ${targetAge} under your current plan, then explore other spending and return assumptions.`} />
    <DecisionSurface
      rail={rail}
      spend={spend}
      realReturn={realReturn}
      targetAge={targetAge}
      theme={theme}
      draftUrl={(next) => sharedPageUrl("deep-model.html?page=decisionbrief&poolC=after-abp", { ...currentScenario, ...next }, theme, carryGoalsToV23)}
      onAdopt={({ spend: nextSpend, realReturn: nextReturn }) => {
        setSpend(clamp(nextSpend, 76_000, MAX_FLAT_SPEND));
        setRealReturn(clamp(nextReturn, 0.02, 0.075));
      }}
    />
  </>;

  const renderScenarioWorkspace=()=>{
    const selected=SCENARIO_TOOLS.find(item=>item.key===scenarioTool)!;
    const body=scenarioTool==="explore"?renderExplorer():scenarioTool==="compare"?renderCompare():scenarioTool==="frontier"?renderFrontier():scenarioTool==="surface"?renderSurface():scenarioTool==="risk"?renderRisk():renderScenario();
    return <>
      <section className="scenario-hub" aria-labelledby="scenario-hub-title">
        <div><span>Scenario workspace</span><h2 id="scenario-hub-title">One active plan. Six ways to work with it.</h2><p>{selected.hint} The active comparison plan above applies to every tab.</p></div>
        <div className="scenario-hub-tabs" role="tablist" aria-label="Scenario tools">
          {SCENARIO_TOOLS.map(item=><button type="button" role="tab" aria-selected={scenarioTool===item.key} className={scenarioTool===item.key?"active":""} key={item.key} onClick={()=>openScenarioTool(item.key)}><b>{item.label}</b><small>{item.hint}</small></button>)}
        </div>
      </section>
      <div role="tabpanel" aria-label={`Scenario ${selected.label}`}>{body}</div>
    </>;
  };

  const goalSummary = `${money(investmentFloor)} investment goal at age ${targetAge}${laterCheckAge === null ? "" : ` and ${laterCheckAge}`}`;
  const planControls=<details className="shared-plan-controls" ref={planControlsRef}>
    <summary><span className="plan-summary-title">Active comparison plan <small>Expand to adjust · applies to every Command Centre view</small></span><span className="plan-summary-values"><b>Rail {railKey} · {railKey==="B"?rail.electionLabel:"March control"}</b><b>{money(spend)}/yr</b><b>{preciseReturn(realReturn)} real return</b><b>{goalSummary}</b></span></summary>
    <div className="shared-plan-fields">
      <label>Modelling rail<select value={railKey} onChange={e=>setRailKey(e.target.value as RailKey)}><option value="B">Rail B · current CSC elections</option><option value="A">Rail A · March control</option></select></label>
      <label>CSC projection basis<select value={pssProjectionBasis} disabled={railKey==="A"} onChange={e=>chooseProjectionBasis(e.target.value as PssProjectionBasisKey)}><option value="source-825">8.2% fund / 5% salary / 2.5% CPI</option><option value="prudent-630">6% fund / 5% salary / 3% CPI</option></select></label>
      <label>PSS election<select value={effectivePssElection} disabled={railKey==="A"} onChange={e=>setPssElection(e.target.value as PssElectionKey)}>{activePssElectionKeys.map(key=><option key={key} value={key}>{activePssElections[key]!.label}</option>)}</select></label>
      <label>Flat net spending / year<PlanNumberInput value={spend} min={76000} max={MAX_FLAT_SPEND} step={1000} onChange={setSpend}/></label>
      <label>Real return after inflation (%)<PlanNumberInput value={Number((realReturn*100).toFixed(6))} min={2} max={7.5} step={0.000001} onChange={n=>setRealReturn(n/100)}/></label>
      <label>Target age<PlanNumberInput value={targetAge} min={70} max={95} onChange={changeTargetAge}/></label>
      <label>Minimum total investments ($)
        <input key={investmentFloor} id="cc-investment-floor" type="number" min={0} step="any" inputMode="decimal" defaultValue={investmentFloor}
          onBlur={event => {
            const input = event.currentTarget;
            const value = optionalNonNegative(input.valueAsNumber);
            if (value === null) { input.value = String(investmentFloor); return; }
            setInvestmentFloor(value);
          }}
          onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />
      </label>
      <label>Later check age
        <input key={`${targetAge}:${laterCheckAge}`} id="cc-later-check-age" type="number" min={targetAge + 1} max={95} step={1} inputMode="numeric" placeholder={targetAge === 95 ? "End of model" : "Optional"} defaultValue={laterCheckAge ?? ""} disabled={targetAge === 95}
          onBlur={event => {
            const input = event.currentTarget;
            if (!input.checkValidity()) { input.reportValidity(); input.value = String(laterCheckAge ?? ""); return; }
            setLaterCheckAge(laterInvestmentCheckAge(input.valueAsNumber, targetAge));
          }}
          onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />
      </label>
      <label>Real home value<PlanNumberInput value={homeValue} min={300000} max={1000000} step={10000} onChange={setHomeValue}/></label>
    </div>
    <div className="cc-goal-handoff">
      <label><input type="checkbox" checked={carryGoalsToV23} onChange={event => setCarryGoalsToV23(event.target.checked)} /> Use these investment goals when opening V23</label>
      <p>{carryGoalsToV23 ? "The V23 link carries the investment goal and the later-age setting." : "V23 uses its own investment goal and any later check that still follows the target age."} <a href={v23SpendPlanUrl}>Open V23 Income &amp; draws</a></p>
    </div>
    <p>Command Centre uses a flat budget in today's dollars. Edit goals here and see both ages together in Scenario → Risk. V23 Income &amp; draws holds your spending by age.</p>
    <p className="command-plan-id"><b>Plan ID </b><code>{commandPlan.planId}</code> · engine {commandPlan.modelRevision} · {commandPlan.sourceDate} pension source · Pool C kept in reserve · seed {simulationSeed}. Each year runs from one birthday to the next.</p>
    {importedPlan && <p role="status">{!importedPlan.planId ? "Older settings loaded. Use the current plan ID for future exports."
      : importedPlan.planId !== commandPlan.planId ? `The current plan ID differs from the imported ID ${importedPlan.planId}.`
      : importedPlan.modelRevision !== commandPlan.modelRevision ? `Plan ID matches. The file used calculation version ${importedPlan.modelRevision}.`
      : "Imported plan ID and calculation version match."}</p>}
  </details>;

  if(!scenarioHydrated)return <div className={`retirement-app ${theme}`}><main className="panel" role="status"><h1>Robinson Retirement</h1><p>Loading your saved plan and shared assumptions…</p><noscript>Enable JavaScript for the interactive model, or <a href="./model-reference.html">read the model reference</a>.</noscript></main></div>;

  const content = section === "overview" ? renderOverview() : section === "scenario" ? renderScenarioWorkspace() : section === "pre60" ? renderPre60() : section === "pss" ? renderPss() : section === "estate" ? renderEstate() : section === "vr" ? renderVr() : section === "benchmark" ? renderBenchmark() : section === "review" ? renderReview() : <Evidence />;
  const pageGuide = section === "scenario" ? SCENARIO_GUIDES[scenarioTool] : SECTION_GUIDES[section];
  const pageGuideName = section === "scenario" ? `Scenario → ${SCENARIO_TOOLS.find(item => item.key === scenarioTool)?.label}` : NAV.find(item => item.key === section)?.label;

  return (
    <div className={`retirement-app ${theme}`}>
      <header className="topbar">
        <div className="topbar-start">
          <button ref={navMenuRef} id="nav-menu-button" type="button" className="icon-button menu-button"
            aria-controls="retirement-sidebar" aria-expanded={menuExpanded}
            onClick={() => navAsDrawer ? setNavOpen(open => !open) : setNavCollapsed(collapsed => !collapsed)}>
            {menuExpanded ? "Hide menu" : "Show menu"}
          </button>
          <div className="brand"><div className="brandmark">R</div><div><b>Robinson Retirement</b><span>Command Centre · real dollars</span></div></div>
        </div>
        <div className="top-actions">
          {section === "vr" ? <Badge tone="modelled">VR · Rail {railKey}{railKey === "B" ? ` · ${effectivePssElection === "100" ? "100% pension" : effectivePssElection} · ${projectionBasis.shortLabel}` : " · March/V5"}</Badge> : <Badge tone={railKey === "A" ? "modelled" : "exact"}>Rail {railKey}{railKey === "B" ? ` · ${effectivePssElection === "100" ? "100% pension" : effectivePssElection} · ${projectionBasis.shortLabel}` : ""}</Badge>}
          <button aria-label="Toggle colour theme" className="icon-button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? "Light" : "Dark"}</button>
        </div>
      </header>
      <div className={`app-layout${!navAsDrawer && navCollapsed ? " nav-collapsed" : ""}`}>
        {navAsDrawer && navOpen && <button className="nav-backdrop" type="button" tabIndex={-1} aria-label="Close menu" onClick={() => { setNavOpen(false); navMenuRef.current?.focus(); }} />}
        <aside id="retirement-sidebar" aria-label="Retirement sections" inert={!menuExpanded} className={`sidebar${navAsDrawer && navOpen ? " open" : ""}`}>
          <div className="sidebar-context"><span>Retirement date</span><b>21 December 2033</b><small>Age 60 · preservation age 60</small></div>
          <nav>{NAV.map((item, index) => { const showGroup = index === 0 || item.group !== NAV[index - 1].group; return <div key={item.key}>{showGroup && <div className="nav-group">{item.group}</div>}<button aria-current={section === item.key ? "page" : undefined} className={section === item.key ? "active" : ""} onClick={() => go(item.key)}><span>{item.label}</span></button></div>; })}</nav>
          <a className="deep-link spending-deep-link" href={v23SpendPlanUrl} target="_blank" rel="noreferrer"><span>Set spending plan in V23</span><small>Fine-tune age-by-age gaps and drawdown periods. Command Centre spending is a flat comparison lens.</small><b>Open Income &amp; draws ↗</b></a>
          <a className="deep-link" href="./model-reference.html" target="_blank" rel="noreferrer"><span>Model reference</span><small>Static formulas, assumptions, controls and source lineage</small><b>Readable without JavaScript ↗</b></a>
          <div className="version">20 December 2026 · Command Centre + V23.17</div>
        </aside>
        <main className="content" id="command-content">
          {planControls}
          <p className="cc-print-goal">{goalSummary} · {commandPlan.planId} · engine {commandPlan.modelRevision}</p>
          <details className="workspace-guide">
            <summary>Help · how to use {pageGuideName || "this page"}</summary>
            {pageGuide && <div className="workspace-guide-steps">
              <div><h3>What to do</h3><p>{pageGuide.use}</p></div>
              <div><h3>What the result means</h3><p>{pageGuide.read}</p></div>
              <div><h3>Which assumptions it uses</h3><p>{pageGuide.limit}</p></div>
            </div>}
            <details className="workspace-guide-more">
              <summary>Plan controls, handoff and backups</summary>
              <p>Use Hide menu at the top left to give the page more room. On narrower screens, Show menu opens it over the page.</p>
              <p>Command Centre compares one annual after-tax budget in today's dollars. Its six Scenario tabs share the active comparison plan. The CSC basis sets the retirement-day pension and lump sum. The real return applies after retirement.</p>
              <p><b>Why figures differ.</b> At 100% pension, the CSC 8.2% / 5% / 2.5% basis gives {cashDollars(PSS_ELECTIONS["100"].netPension)} net a year. The prudent 6% / 5% / 3% basis gives {cashDollars(PSS_PRUDENT_ELECTIONS["100"]!.netPension)}. These estimates set the starting pension. Changing the return after retirement affects investment growth.</p>
              <p>If Pool A opens with $100,000 and loses 30%, only $70,000 is available. With $100,000 net pension and a $200,000 budget, $170,000 is paid and $30,000 is unpaid if Pool C stays invested and there is no Pool B. Gains cannot increase the annual draw beyond the opening balance.</p>
              <p>In V23 each age band can set a whole budget or an extra amount above net PSS. A $1.2 million investment minimum is harder to meet than a $1 million profile target, even though the second is called a target.</p>
              <p>Use V23 Income &amp; draws for spending that changes by age. Use the Decision Brief to check funding, investment balances and shortfall years. Select Use these investment goals when opening V23 to carry your goal and later check.</p>
              <p>In Lab or Review, select Export settings. Download plan only to share the calculation inputs. Download full backup to include saved plans, checklist and recorded actuals. In Lab, select Import and check the preview before you apply. To omit bank movements, select Omit bank cash and payment dates before downloading plan only. Undo import restores the prior plan in this tab. After a reload, use Review recovery copy in Lab to see the plan before the latest import. This local copy is replaced each time you apply an import.</p>
            </details>
            <div className="workspace-guide-links"><a href={v23SpendPlanUrl}>Open V23 Income &amp; draws</a><a href={v23DecisionUrl}>Open V23 Decision Brief</a><a href={v23PolicyUrl}>Open V23 Policy Comparator</a><a href="./model-reference.html#using-the-planner">Open the guide and model reference</a></div>
          </details>
          {content}
        </main>
      </div>
      <nav className="mobile-dock" aria-label="Primary mobile navigation">{[["overview", "Home"], ["scenario", "Scenario"], ["pss", "PSS"], ["estate", "Estate"], ["review", "Review"]].map(([key, label]) => <button key={key} aria-current={section === key ? "page" : undefined} className={section === key ? "active" : ""} onClick={() => go(key as SectionKey)}>{label}</button>)}</nav>
      <dialog className="settings-export-dialog" ref={exportDialog} aria-labelledby="cc-settings-heading" onClose={() => setPreparedSettings(null)}>
        <h2 id="cc-settings-heading">Export your Command Centre plan</h2>
        <p>Plan only includes your active assumptions and investment goals. Saved comparisons, review checklists and recorded results stay in this browser. Check the preview before sharing.</p>
        <label className="cc-export-filter"><input id="cc-omit-calendar" type="checkbox" checked={omitCalendar} onChange={event => setOmitCalendar(event.target.checked)} /> Omit bank cash and payment dates</label>
        <p>{omitCalendar ? "The plan-only file leaves out the entire calendar, bank movements and full calculation ID. Import keeps the recipient’s own calendar. Pension and investment figures are still included." : "The plan-only file includes your calculation ID and any entered payment dates, cash and bills."}</p>
        <details><summary>Preview the plan-only file</summary><pre tabIndex={0}>{planPreview}</pre></details>
        <p>The full backup always includes your calendar, bank movements, saved comparisons and review records.</p>
        <div className="panel-actions">
          <button className="primary" onClick={() => downloadSettings("plan-only")}>Download plan only</button>
          <button className="secondary" onClick={() => downloadSettings("backup")}>Download full backup</button>
          <button className="secondary" autoFocus onClick={() => exportDialog.current?.close()}>Close</button>
        </div>
      </dialog>
      <dialog className="settings-export-dialog settings-import-dialog" ref={importDialog} aria-labelledby="cc-import-heading" onClose={() => setPendingImport(null)}>
        <h2 id="cc-import-heading">Review Command Centre settings import</h2>
        {pendingImport && <>
          {pendingImport.recoveryDate && <p><b>Recovery copy from {new Date(pendingImport.recoveryDate).toLocaleString("en-AU")}.</b> Later edits to individual saved records will be kept.</p>}
          {pendingImport.retainedCalendar && <p>This file omits the calendar. Your applied calendar and bank entries will stay in place.</p>}
          <p>Apply saves a recovery copy of your current plan, applied calendar and affected records in this browser, replacing the last recovery copy. Save pending edits first.</p>
          <p>{Object.keys(pendingImport.records).length
            ? "Full backup. Saved comparisons and review records included in this file will be restored when you apply it."
            : "This file applies plan settings. Your browser’s saved comparisons and review records stay in place."}</p>
          <p>Spending and balances use each plan’s own steady return and check ages. Amounts are in today’s dollars. A change of date or payment type appears as a removal and an addition. The bank low includes starting cash. The first negative day checks each closing balance.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Current and incoming Command Centre plan">
            <table><thead><tr><th scope="col">Input or result</th><th scope="col">Current plan</th><th scope="col">Incoming plan</th></tr></thead>
              <tbody>{commandImportFields(localImportInputs).map(([label, before], index) =>
                <tr key={label} className={before !== incomingFields[index][1] ? "settings-change" : undefined}><th scope="row">{label}</th><td>{before}</td><td>{incomingFields[index][1]}</td></tr>)}
                {commandCashChanges(activeCalendar, pendingImport.inputs.calendar).map((item, index) =>
                  <tr key={index} className={item.status ? "settings-change" : undefined}><th scope="row">Cash movement {index + 1} {item.status}</th><td>{item.before}</td><td>{item.after}</td></tr>)}
              </tbody>
            </table>
          </div>
        </>}
        <div className="panel-actions">
          <button className="secondary" autoFocus onClick={() => importDialog.current?.close()}>Cancel</button>
          <button className="primary" disabled={!pendingImport} onClick={confirmImport}>Apply import</button>
        </div>
      </dialog>
      <RetirementAi context={aiContext} />
    </div>
  );
}
