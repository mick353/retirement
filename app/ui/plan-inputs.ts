import { cashDollars, clamp, money, pct } from "./format";
import { modelledPaymentCalendar, type CalendarSettings } from "../retirement-payment-calendar";
import {
  COMMAND_CENTRE_DEFAULT_FLOOR, assessSpending,
  calculateFlatRetirementLedger as calculateCanonicalFlatRetirementLedger, commandCentreSpend,
  CASH_BRIDGE_EVENT_LABELS, retirementCashBridge, laterInvestmentCheckAge, optionalNonNegative,
  type CashBridgeEvent,
} from "../retirement-core";
import {
  type ScenarioState, type CommandImportInputs, HOME_BASELINE, POOL_C_DRAG, PSS_PROJECTION_BASES,
  normaliseProjectionBasis, normaliseElectionForBasis, railFor,
} from "./command-model";

export function normaliseCommandPlan(candidate: Partial<ScenarioState>): ScenarioState {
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
export function commandCashChanges(before: CalendarSettings | null, after: CalendarSettings | null) {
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

export function commandImportFields({ current, calendar, riskEssentials, washCycles }: CommandImportInputs) {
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
