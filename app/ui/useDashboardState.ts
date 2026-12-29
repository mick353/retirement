import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { type ExplorerPanel } from "./explorer";
import { type VrMode } from "../engine/vr";
import { monteCarloFan } from "../engine/simulation";
import { type CalendarSettings } from "../retirement-payment-calendar";
import { COMMAND_CENTRE_DEFAULT_FLOOR, HOSTPLUS_BASELINE_RETURN, type FundingMissKind } from "../retirement-core";
import { type TaxYear, type RailKey, type PssElectionKey, type PssProjectionBasisKey } from "../engine/types";
import {
  type SectionKey, type ScenarioTool, type Theme, type ReviewSnapshot, type SavedCommandPlan,
  type ActualReviewCheckpoint, type ImportedCommandReceipt, type CommandUndo, type CommandImport,
  HOME_BASELINE,
} from "./command-model";
import { THEME_STORAGE_KEY, NAV_DRAWER_MEDIA, initialTheme } from "./navigation";

export function useDashboardState() {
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
  const [protectStoredPlan, setProtectStoredPlan] = useState(false);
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

  return {
    section, setSection, scenarioTool, setScenarioTool, explorerPanel, setExplorerPanel, visualView,
    setVisualView, railKey, setRailKey, pssElection, setPssElection, pssProjectionBasis,
    setPssProjectionBasis, spend, setSpend, riskEssentials, setRiskEssentials, calendar, setCalendar,
    importedPlan, setImportedPlan, realReturn, setRealReturn, targetAge, setTargetAge, investmentFloor,
    setInvestmentFloor, laterCheckAge, setLaterCheckAge, carryGoalsToV23, setCarryGoalsToV23, homeValue,
    setHomeValue, taxYear, setTaxYear, liquidityMonths, setLiquidityMonths, simulationSeed,
    setSimulationSeed, scenarioHydrated, setScenarioHydrated, protectStoredPlan, setProtectStoredPlan, theme, setTheme, navAsDrawer, setNavAsDrawer,
    navOpen, setNavOpen, navCollapsed, setNavCollapsed, navMenuRef, menuExpanded, showLedger,
    setShowLedger, washCycles, setWashCycles, vrAge, setVrAge, vrMode, setVrMode, phase2, setPhase2,
    phase3, setPhase3, nominalReturn, setNominalReturn, cashflowAge, setCashflowAge, saved, setSaved,
    reviewSnapshot, setReviewSnapshot, reviewChecks, setReviewChecks, actualReviewAge, setActualReviewAge,
    actualCheckpoints, setActualCheckpoints, importRef, importDialog, importButton, importRequest,
    pendingImport, setPendingImport, importMessage, setImportMessage, importUndo, setImportUndo,
    hasRecovery, setHasRecovery, omitCalendar, setOmitCalendar, exportDialog, preparedSettings,
    setPreparedSettings, planControlsRef, riskTraceRef, riskMissKind, setRiskMissKind, riskExample,
    setRiskExample,
  };
}
