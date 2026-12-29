"use client";

import { Badge, PlanNumberInput } from "./ui/controls";
import { Evidence } from "./ui/evidence";
import { cashDollars, money, preciseReturn } from "./ui/format";
import { MAX_FLAT_SPEND } from "./ui/scenario";
import RetirementAi from "./retirement-ai";
import { laterInvestmentCheckAge, optionalNonNegative } from "./retirement-core";
import { type RailKey, type PssElectionKey, type PssProjectionBasisKey } from "./engine/types";
import { type SectionKey, PSS_ELECTIONS, PSS_PRUDENT_ELECTIONS } from "./ui/command-model";
import { commandCashChanges, commandImportFields } from "./ui/plan-inputs";
import { NAV, SCENARIO_TOOLS, SECTION_GUIDES, SCENARIO_GUIDES } from "./ui/navigation";
import { renderOverview } from "./ui/section-overview";
import { renderPre60 } from "./ui/section-pre60";
import { renderPss } from "./ui/section-pss";
import { renderEstate } from "./ui/section-estate";
import { renderVr } from "./ui/section-vr";
import { renderBenchmark } from "./ui/section-benchmark";
import { renderReview } from "./ui/section-review";
import { renderScenarioWorkspace } from "./ui/section-scenarioworkspace";
import { adviserContext } from "./ui/adviser-context";
import { useDashboardModel } from "./ui/dashboard-model";

export type { Rail, TaxYear, PssProjectionBasis } from "./engine/types";
export type { SectionKey, ScenarioTool, ScenarioState, Theme } from "./ui/command-model";

export default function RetirementDashboard() {
  const model = useDashboardModel();
  const {
    investmentFloor, targetAge, laterCheckAge, planControlsRef, railKey, rail, spend, realReturn,
    setRailKey, pssProjectionBasis, chooseProjectionBasis, effectivePssElection, setPssElection,
    activePssElectionKeys, activePssElections, setSpend, setRealReturn, changeTargetAge,
    setInvestmentFloor, setLaterCheckAge, homeValue, setHomeValue, carryGoalsToV23, setCarryGoalsToV23,
    v23SpendPlanUrl, commandPlan, simulationSeed, importedPlan, scenarioHydrated, theme, section,
    scenarioTool, navMenuRef, menuExpanded, navAsDrawer, setNavOpen, setNavCollapsed, projectionBasis,
    setTheme, navCollapsed, navOpen, go, v23DecisionUrl, v23PolicyUrl, exportDialog, setPreparedSettings,
    omitCalendar, setOmitCalendar, planPreview, downloadSettings, importDialog, setPendingImport,
    pendingImport, localImportInputs, incomingFields, activeCalendar, confirmImport,
  } = model;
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

  const content = section === "overview" ? renderOverview(model) : section === "scenario" ? renderScenarioWorkspace(model) : section === "pre60" ? renderPre60(model) : section === "pss" ? renderPss(model) : section === "estate" ? renderEstate(model) : section === "vr" ? renderVr(model) : section === "benchmark" ? renderBenchmark(model) : section === "review" ? renderReview(model) : <Evidence />;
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
          <button aria-label={theme === "dark" ? "Light — toggle colour theme" : "Dark — toggle colour theme"} className="icon-button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? "Light" : "Dark"}</button>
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
      <RetirementAi context={adviserContext(model)} />
    </div>
  );
}
