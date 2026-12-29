import { Badge, Metric, SectionHeading } from "./controls";
import { money, pct } from "./format";
import { PSS_WASH_ANNUAL_LIMIT } from "../retirement-core";
import { washOutcome } from "./command-model";
import { type DashboardModel } from "./dashboard-model";

export function renderEstate(model: DashboardModel) {
  const {
    rail, washCycles, setWashCycles, targetAge, estate, endCapital, homeValue, realReturn,
  } = model;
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
}
