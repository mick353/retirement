import { SectionHeading } from "./controls";
import { EXPLORER_PANELS, VisualExplorerPanel } from "./explorer";
import { type DashboardModel } from "./dashboard-model";

export function renderExplorer(model: DashboardModel) {
  const {
    explorerPanel, setExplorerPanel, currentScenario, theme, visualView, setSpend, setVisualView,
  } = model;
  return <>
    <SectionHeading eyebrow="Explore the plan" title="One plan. Different ways to understand it." copy="The former Atlas illustrations now live here. All views use the active plan above; only the way you inspect it changes. V23 remains your age-band workbench." />
    <div className="explorer-panel-tabs" role="group" aria-label="Choose plan exploration">
      {EXPLORER_PANELS.map(item=><button type="button" key={item.key} aria-pressed={explorerPanel===item.key} className={explorerPanel===item.key?"active":""} onClick={()=>setExplorerPanel(item.key)}>{item.label}</button>)}
    </div>
    <p className="explorer-panel-copy">{EXPLORER_PANELS.find(item=>item.key===explorerPanel)?.copy}</p>
    <VisualExplorerPanel key={explorerPanel} scenario={currentScenario} theme={theme} panel={explorerPanel} view={visualView} onSpend={setSpend} onView={setVisualView}/>
  </>;
}
