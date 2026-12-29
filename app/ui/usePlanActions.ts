import { readStoredScenario } from "./plan-storage";
import { useEffect } from "react";
import { EXPLORER_PANELS, type ExplorerPanel } from "./explorer";
import { SCENARIO_DEFAULTS_VERSION, WASH_CYCLES_KEY, siteAsset, usePlanPersistence } from "./scenario";
import {
  PSS_WASH_ANNUAL_LIMIT, COMMAND_CENTRE_GOALS_STORAGE_KEY, laterInvestmentCheckAge, optionalNonNegative,
} from "../retirement-core";
import { readCalendarSettings, type CalendarSettings } from "../retirement-payment-calendar";
import { type PssElectionKey, type PssProjectionBasisKey } from "../engine/types";
import {
  type SectionKey, type ScenarioTool, type ScenarioState, type ComparisonPlan, type ReviewSnapshot,
  COMMAND_RECOVERY_KEY, EMPTY_CHECKPOINT, forecastForReview, RISK_ESSENTIALS_KEY, PAYMENT_CALENDAR_KEY,
  normaliseProjectionBasis, normaliseElectionForBasis, railBForElection,
} from "./command-model";
import { normaliseCommandPlan } from "./plan-inputs";
import { NAV, SCENARIO_TOOLS } from "./navigation";
import { useDashboardState } from "./useDashboardState";
import { useProjection } from "./useProjection";

export function usePlanActions(model: ReturnType<typeof useDashboardState> & ReturnType<typeof useProjection>) {
  const {
    setImportMessage, protectStoredPlan, setProtectStoredPlan, setRailKey, setPssElection, setPssProjectionBasis, setSpend, setRealReturn, setTargetAge, setHomeValue,
    setTaxYear, setLiquidityMonths, setSimulationSeed, setInvestmentFloor, setLaterCheckAge,
    planControlsRef, pssProjectionBasis, pssElection, setSection, setScenarioTool, setExplorerPanel,
    setVisualView, setHasRecovery, setCalendar, setWashCycles, setRiskEssentials, setSaved,
    setReviewSnapshot, setReviewChecks, setActualCheckpoints, setScenarioHydrated, currentScenario,
    scenarioHydrated, theme, section, scenarioTool, explorerPanel, visualView, washCycles, setNavOpen,
    navOpen, navMenuRef, saved, commandPlan, activeCalendar, riskEssentials, effectivePssElection, ledger,
    endCapital, estate, reviewChecks, actualCheckpoints, actualReviewAge, reviewSnapshot,
  } = model;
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
        const { cached, savedGoals, damaged } = readStoredScenario(activeScenario, localStorage.getItem(COMMAND_CENTRE_GOALS_STORAGE_KEY));
        if (damaged) {
          setProtectStoredPlan(true);
          setImportMessage("Saved settings could not be read. Automatic saving is paused to preserve them. Review a recovery copy or import a valid backup.");
        }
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

  usePlanPersistence({ currentScenario, scenarioHydrated: scenarioHydrated && !protectStoredPlan, theme, section, scenarioTool, explorerPanel, visualView, washCycles });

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

  return {
    applyCommandPlan, changeTargetAge, editInvestmentGoals, go, openScenarioTool, saveSlot, loadSlot,
    applyComparisonPlan, chooseProjectionBasis, captureReview, toggleReviewCheck, updateActualCheckpoint,
    updateActualCheckpointNote, applyRiskEssentials, applyCalendar,
  };
}
