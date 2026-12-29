import { LineChart } from "./charts";
import { Badge, CollapsiblePanel, Metric } from "./controls";
import { cashDollars, fmt1, money, pct } from "./format";
import { PSS_WASH_ANNUAL_LIMIT } from "../retirement-core";
import { SpendingSummary } from "../retirement-spending";
import { type RailKey } from "../engine/types";
import { lowerFirst, railBForElection, RAILS } from "./command-model";
import { type DashboardModel } from "./dashboard-model";

export function renderOverview(model: DashboardModel) {
  const {
    go, v23SpendPlanUrl, v23DecisionUrl, railKey, setRailKey, effectivePssElection, pssProjectionBasis,
    rail, projectionBasis, realReturn, activePssElectionKeys, activePssElections, setPssElection,
    setWashCycles, targetAge, endCapital, estate, homeValue, spend, laterCheckAge, retirementPf,
    grossEquivalent, fundedPf, currentPf, trajectoryLabels, trajectorySeries,
  } = model;
  return (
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
          <div className="projection-basis-compact" role="group" aria-label="Active PSS projection basis">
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
}
