import { useEffect } from "react";
import { COMMAND_CENTRE_GOALS_STORAGE_KEY } from "../retirement-core";
import type { ScenarioState, ScenarioTool, SectionKey, Theme } from "../retirement-dashboard";
import type { ExplorerPanel } from "./explorer";

export const MAX_FLAT_SPEND = 300_000;
export const SCENARIO_DEFAULTS_VERSION = 2; // 2 = Rail B 70/30 default (2026-10-03)
export const WASH_CYCLES_KEY = "robinson-retirement-wash-cycles";

export function siteAsset(path: string) {
  const cleanPath = path.replace(/^\/+/, "");
  return `./${cleanPath}`;
}

function sharedScenarioParams(scenario: ScenarioState, theme?: Theme, carryGoals = true) {
  const params = new URLSearchParams({
    shared: "1",
    rail: scenario.rail,
    pss: scenario.pssElection,
    basis: scenario.pssProjectionBasis,
    spend: String(Math.round(scenario.spend)),
    return: String(scenario.realReturn),
    age: String(scenario.targetAge),
    home: String(Math.round(scenario.homeValue)),
    taxYear: scenario.taxYear,
    reserveMonths: String(scenario.liquidityMonths),
    seed: String(scenario.simulationSeed),
  });
  if (carryGoals) {
    params.set("floor", String(scenario.investmentFloor));
    params.set("checkAge", scenario.laterCheckAge === null ? "none" : String(scenario.laterCheckAge));
  }
  if (theme) params.set("theme", theme);
  return params.toString();
}

export function sharedPageUrl(path: string, scenario: ScenarioState, theme?: Theme, carryGoals = true) {
  return `${siteAsset(path)}${path.includes("?") ? "&" : "?"}${sharedScenarioParams(scenario, theme, carryGoals)}`;
}

export function scenarioWrites(currentScenario: ScenarioState, washCycles: number) {
  return {
    "robinson-retirement-shared-scenario": JSON.stringify({
      version: 7, defaultsVersion: SCENARIO_DEFAULTS_VERSION, updatedAt: new Date().toISOString(), ...currentScenario,
    }),
    [COMMAND_CENTRE_GOALS_STORAGE_KEY]: JSON.stringify({
      investmentFloor: currentScenario.investmentFloor, laterCheckAge: currentScenario.laterCheckAge,
    }),
    [WASH_CYCLES_KEY]: String(washCycles),
  };
}

// Keep the shared URL and browser preferences in step only after initial hydration.
export function usePlanPersistence({
  currentScenario, scenarioHydrated, theme, section, scenarioTool, explorerPanel, visualView, washCycles,
}: {
  currentScenario: ScenarioState;
  scenarioHydrated: boolean;
  theme: Theme;
  section: SectionKey;
  scenarioTool: ScenarioTool;
  explorerPanel: ExplorerPanel;
  visualView: string;
  washCycles: number;
}) {
  useEffect(() => {
    if (!scenarioHydrated) return;
    try {
      for (const [key, value] of Object.entries(scenarioWrites(currentScenario, washCycles))) localStorage.setItem(key, value);
    } catch { /* local preference only */ }
    const query=new URLSearchParams(sharedScenarioParams(currentScenario,theme));
    query.set("section",section);
    if(section==="scenario"){
      query.set("tool",scenarioTool);
      if(scenarioTool==="explore"){query.set("panel",explorerPanel);query.set("view",visualView);}
    }
    window.history.replaceState(null,"",`${window.location.pathname}?${query}`);
  }, [currentScenario, scenarioHydrated, theme, section, scenarioTool, explorerPanel, visualView, washCycles]);
}
