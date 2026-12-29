import { useMemo } from "react";
import { clamp, preciseReturn } from "./format";
import { sharedPageUrl } from "./scenario";
import { VR_AGES, vrScenarioPath } from "../engine/vr";
import { monteCarloFan, operationalLedger } from "../engine/simulation";
import {
  grossForNet, COMMAND_CENTRE_DEFAULT_FLOOR, PLANNED_RETIREMENT_DATE, RETIREMENT_ENGINE_VERSION,
  firstPensionFinancialYear, FUNDING_TOLERANCE, planReceipt, pssEstimateDate,
} from "../retirement-core";
import {
  type ScenarioState, PSS_PROJECTION_BASES, electionsForBasis, electionKeysForBasis,
  normaliseElectionForBasis, railFor, washOutcome,
} from "./command-model";
import { useDashboardState } from "./useDashboardState";

export function useProjection(model: ReturnType<typeof useDashboardState>) {
  const {
    pssProjectionBasis, pssElection, railKey, spend, realReturn, taxYear, targetAge, homeValue,
    simulationSeed, riskEssentials, investmentFloor, liquidityMonths, laterCheckAge, calendar, washCycles,
    vrAge, vrMode, theme, carryGoalsToV23,
  } = model;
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
  // Each projection already covers every birthday. Reuse the active ledger
  // and run the model only once per distinct comparison rate.
  const { trajectoryLabels, trajectorySeries } = useMemo(() => {
    const trajectoryLabels = Array.from({ length: Math.max(1, targetAge - 60 + 1) }, (_, i) => 60 + i);
    const rates = [
      { rate: realReturn, active: true },
      ...[.04, .065].filter(rate => Math.abs(rate - realReturn) > 1e-12).map(rate => ({ rate, active: false })),
    ].sort((a, b) => a.rate - b.rate);
    const trajectorySeries = rates.map(({ rate, active }, i) => {
      const rows = active ? ledger : operationalLedger(rail, spend, rate, taxYear);
      return {
        name: `${preciseReturn(rate)} real${active ? " · active" : " · comparison"}`,
        color: active ? "#47d6a0" : ["#f3a950", "#6f8cff", "#9d79ff"][i],
        values: rows.slice(0, trajectoryLabels.length).map(row => row.ending),
      };
    });
    return { trajectoryLabels, trajectorySeries };
  }, [ledger, rail, spend, realReturn, taxYear, targetAge]);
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

  return {
    projectionBasis, activePssElections, activePssElectionKeys, effectivePssElection, rail, portfolioDraw,
    firstYearStatutoryMinimum, pssSurplus, ledger, firstUnfundedYear, endCapital, estate, grossEquivalent,
    fan, trajectoryLabels, trajectorySeries, currentPf, retirementPf, yearsToTarget,
    fundedPf, liquidityTarget, liquidityGap, currentScenario, activeCalendar, commandPlan, vrBasis,
    vrImmediatePaths, vrPreservePaths, selectedVrImmediate, selectedVrPreserve, selectedVrPath,
    v23SpendPlanUrl, v23DecisionUrl, v23PolicyUrl, atlasUrl, targetIndex, targetProbability, wash,
    taxableStart, taxableRemaining, dbtStart, dbtRemaining, dbtSaved,
  };
}
