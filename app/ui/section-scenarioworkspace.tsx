import { SCENARIO_TOOLS } from "./navigation";
import { renderScenario } from "./section-scenario";
import { renderCompare } from "./section-compare";
import { renderFrontier } from "./section-frontier";
import { renderRisk } from "./section-risk";
import { renderExplorer } from "./section-explorer";
import { renderSurface } from "./section-surface";
import { type DashboardModel } from "./dashboard-model";

export function renderScenarioWorkspace(model: DashboardModel) {
  const {
    scenarioTool, openScenarioTool,
  } = model;
  const selected=SCENARIO_TOOLS.find(item=>item.key===scenarioTool)!;
  const body=scenarioTool==="explore"?renderExplorer(model):scenarioTool==="compare"?renderCompare(model):scenarioTool==="frontier"?renderFrontier(model):scenarioTool==="surface"?renderSurface(model):scenarioTool==="risk"?renderRisk(model):renderScenario(model);
  return <>
    <section className="scenario-hub" aria-labelledby="scenario-hub-title">
      <div><span>Scenario workspace</span><h2 id="scenario-hub-title">One active plan. Six ways to work with it.</h2><p>{selected.hint} The active comparison plan above applies to every tab.</p></div>
      <div className="scenario-hub-tabs" role="tablist" aria-label="Scenario tools">
        {SCENARIO_TOOLS.map(item=><button type="button" role="tab" aria-selected={scenarioTool===item.key} className={scenarioTool===item.key?"active":""} key={item.key} onClick={()=>openScenarioTool(item.key)}><b>{item.label}</b><small>{item.hint}</small></button>)}
      </div>
    </section>
    <div role="tabpanel" aria-label={`Scenario ${selected.label}`}>{body}</div>
  </>;
}
