import { LineChart } from "./charts";
import { AdjustableControl, Badge, Metric, SectionHeading } from "./controls";
import { clamp, money, pct, preciseReturn } from "./format";
import { MAX_FLAT_SPEND } from "./scenario";
import { InverseSolveLab } from "./solve";
import { PSS_WASH_ANNUAL_LIMIT, abpMinimumRateAtAgeOn1July } from "../retirement-core";
import RetirementPaymentCalendar from "../retirement-payment-calendar";
import { type TaxYear, type RailKey } from "../engine/types";
import {
  HOME_BASELINE, POOL_C_DRAG, normaliseProjectionBasis, normaliseElectionForBasis, railBForElection,
} from "./command-model";
import { type DashboardModel } from "./dashboard-model";

export function renderScenario(model: DashboardModel) {
  const {
    v23SpendPlanUrl, railKey, setRailKey, pssProjectionBasis, chooseProjectionBasis, effectivePssElection,
    activePssElections, setPssElection, setWashCycles, activePssElectionKeys, spend, setSpend, realReturn,
    setRealReturn, liquidityMonths, setLiquidityMonths, targetAge, changeTargetAge, homeValue,
    setHomeValue, taxYear, setTaxYear, applyCommandPlan, setCarryGoalsToV23, pssSurplus, portfolioDraw,
    rail, endCapital, investmentFloor, grossEquivalent, liquidityTarget, liquidityGap, projectionBasis,
    trajectoryLabels, trajectorySeries, saveSlot, saved, loadSlot, exportSettings, importButton, importRef,
    importUndo, undoImport, hasRecovery, reviewRecovery, importSettings, importMessage, setShowLedger,
    showLedger, ledger, calendar, applyCalendar, firstUnfundedYear,
  } = model;
  return (
    <>
      <SectionHeading eyebrow="Decision engine" title="Scenario lab" copy="Test one flat real annual-spend assumption at a time, preserve rail identity, and see capital, income and estate effects immediately. Set an age-by-age schedule in V23." />
      <section className="scenario-layout">
        <aside className="control-panel">
          <div className="control-hint"><Badge tone="modelled">Flat comparison lens</Badge><p>The spending control below is held constant in real dollars each year. Use V23 when the plan needs different age bands or drawdown periods.</p><a href={v23SpendPlanUrl} target="_blank" rel="noreferrer">Set age bands in V23 ↗</a></div>
          <label>Modelling rail<select value={railKey} onChange={(e) => setRailKey(e.target.value as RailKey)}><option value="A">Rail A — conservative wealth</option><option value="B">Rail B — spending frontier</option></select></label>
          <label>PSS projection basis<select value={pssProjectionBasis} onChange={(e) => chooseProjectionBasis(normaliseProjectionBasis(e.target.value))}><option value="source-825">Current source · 8.2% / 5% / 2.5% · 4 elections</option><option value="prudent-630">Prudent · 6% / 5% / 3% · 4 elections</option></select><small className="control-help">This provider basis creates the retirement-day PSS figures. It does not replace the separate real-return control below.</small></label>
          <label>PSS election<select value={effectivePssElection} onChange={(e) => { const next = normaliseElectionForBasis(pssProjectionBasis, e.target.value); const option = activePssElections[next]!; setPssElection(next); setRailKey("B"); setWashCycles(option.lumpSum > 0 ? Math.ceil(option.lumpSum / PSS_WASH_ANNUAL_LIMIT) : 0); }}>{activePssElectionKeys.map((key) => activePssElections[key]!).map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}</select><small className="control-help">Selecting an election updates pension, lump, TBC, pools, drawdown, surplus and wash capacity everywhere. Both provider bases have four direct elections; the prudent 100% pension estimate is from 9 September, after the other prudent estimates.</small></label>
          <AdjustableControl label="Flat net annual spend" value={spend} min={76_000} max={MAX_FLAT_SPEND} step={1_000} baseline={110_000} format={money} onChange={setSpend} />
          <AdjustableControl label="Real investment return" value={realReturn} min={0.02} max={0.075} step={0.005} baseline={0.05} scale={100} format={preciseReturn} onChange={setRealReturn} />
          <AdjustableControl label="Liquid reserve target" value={liquidityMonths} min={0} max={24} step={3} baseline={12} format={(value) => `${Math.round(value)} months of starting gap`} onChange={setLiquidityMonths} />
          <AdjustableControl label="Target age" value={targetAge} min={70} max={95} step={1} baseline={75} format={(value) => `${Math.round(value)}`} onChange={changeTargetAge} />
          <AdjustableControl label="Real home value" value={homeValue} min={300_000} max={1_000_000} step={25_000} baseline={HOME_BASELINE} format={money} onChange={setHomeValue} />
          <label>Salary-equivalent tax year<select value={taxYear} onChange={(e) => setTaxYear(e.target.value as TaxYear)}><option>2026-27</option><option>2027-28</option></select></label>
          <button className="secondary wide" onClick={() => { applyCommandPlan({ pssElection: "70-30" }); setWashCycles(4); setCarryGoalsToV23(false); }}>Reset central baseline</button>
        </aside>
        <div className="scenario-results">
          <div className="metrics three">
            <Metric label={pssSurplus > 0 ? "PSS surplus to reinvest" : "Requested gap above net PSS"} value={money(pssSurplus > 0 ? pssSurplus : portfolioDraw)} sub={pssSurplus > 0 ? `PSS covers ${pct(rail.netPension / spend, 1)} of spending; Pool A draw is $0 unless a statutory minimum applies` : `${pct(rail.netPension / spend, 1)} of spending covered by PSS`} tone="violet" />
            <Metric label={`Ending investment capital @${targetAge}`} value={money(endCapital)} sub={`${pct(realReturn, 1)} real return · ${money(endCapital - investmentFloor)} vs ${money(investmentFloor)} investment floor`} tone={endCapital >= investmentFloor ? "green" : "amber"} />
            <Metric label="Selected spend gross equivalent" value={money(grossEquivalent)} sub={`${taxYear} resident rates + 2% Medicare`} />
          </div>
          <section className="assumption-brief" aria-label="Active scenario assumptions">
            <article><span>Active return basis</span><b>{pct(realReturn, 1)} real p.a.</b><p>After inflation. Choose a rate net of fees: Pool A uses the stated rate; Pool C applies a separate {pct(POOL_C_DRAG, 2)} annual drag.</p></article>
            <article><span>Reserve policy</span><b>{liquidityMonths} months = {money(liquidityTarget)}</b><p>Measured against the starting portfolio gap. Pool C currently holds {money(rail.poolC)} and is an invested ETF reserve, not cash.{liquidityGap > 0 ? ` The policy gap is ${money(liquidityGap)}.` : ""}</p></article>
            <article><span>Election and hand-off</span><b>{rail.electionLabel}</b><p>{projectionBasis.label}: {pct(projectionBasis.fundEarnings, 1)} fund earnings, {pct(projectionBasis.salaryGrowth, 1)} salary growth and {pct(projectionBasis.cpi, 1)} CPI before retirement. V23 receives this basis plus the separate {pct(realReturn, 1)} post-retirement real return.</p></article>
          </section>
          <section className="panel compact"><LineChart labels={trajectoryLabels} series={trajectorySeries} height={260} /></section>
          <div className="scenario-actions">
            {["A", "B", "C"].map((slot) => <div key={slot}><button className="secondary" onClick={() => saveSlot(slot)}>Save {slot}</button><button className="text-button" disabled={!saved[slot]} onClick={() => loadSlot(slot)}>Load</button></div>)}
            <button className="secondary" onClick={exportSettings}>Export settings</button>
            <button className="secondary" ref={importButton} onClick={() => importRef.current?.click()}>Import</button>
            {importUndo && <button className="secondary" onClick={undoImport}>Undo import</button>}
            {hasRecovery && <button className="secondary" id="cc-recovery" onClick={reviewRecovery}>Review recovery copy</button>}
            <a className="primary" href={v23SpendPlanUrl} target="_blank" rel="noreferrer">Continue to V23 spending plan ↗</a>
            <input ref={importRef} hidden type="file" accept="application/json" onChange={event => {
              void importSettings(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }} />
          </div>
          {importMessage && <p className="note" role="status">{importMessage}</p>}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><div><h3>Reconciled annual planning ledger</h3><p>The opening position is capital on retirement day before annual cashflow. Each following row is a birthday-to-birthday planning year, not a fund payment instruction.</p></div><button className="secondary" onClick={() => setShowLedger(!showLedger)}>{showLedger ? "Hide table" : "Show full retirement ledger"}</button></div>
        <div className="first-year-explainer"><Badge tone="exact">OPENING POSITION</Badge><span>{money(ledger[0].ending)} on 21 Dec 2033</span><b>→</b><Badge tone="modelled">FIRST PLANNING YEAR</Badge><span>{money(ledger[1].pension)} PSSDB + {money(ledger[1].draw)} planning portfolio draw funds {money(ledger[1].fundedSpend)} spending{ledger[1].reinvestment > 0 ? ` and reinvests ${money(ledger[1].reinvestment)} surplus` : ""}</span></div>
        <RetirementPaymentCalendar settings={calendar} openingPoolA={rail.poolA} annualBudget={spend} netPension={rail.netPension} planningMinimum={rail.poolA * abpMinimumRateAtAgeOn1July(60)} onChange={applyCalendar} />
        {firstUnfundedYear ? <div className="note warn"><b>Funding shortfall:</b> {firstUnfundedYear.year} has {money(firstUnfundedYear.shortfall)} of the selected spending target unfunded after PSSDB and Pool A draw. Pool C is deliberately not spent automatically—choose and model a separate draw policy before treating it as income.</div> : <div className="note"><b>Funding check:</b> all displayed planning years are funded by PSSDB plus Pool A at this setting. Pool C remains a reserve and is not silently counted as spending money.</div>}
        <div className="table-wrap desktop-ledger" role="region" aria-label="Yearly retirement ledger" tabIndex={0}><table><thead><tr><th>Period</th><th>Age span</th><th>Opening capital</th><th>PSSDB pension</th><th>Hostplus accumulation</th><th>Hostplus pension</th><th>Pool C</th><th>Planning portfolio draw</th><th>Target spend</th><th>Funded spend</th><th>Shortfall</th><th>Reinvestment</th><th>Net investment growth</th><th>Pool C drag</th><th>Net income</th><th>Gross equivalent of income</th><th>Capital at period end</th></tr></thead><tbody>{ledger.slice(0, showLedger ? ledger.length : 6).map((r) => <tr key={r.age} className={r.isOpening ? "opening-row" : ""}><td><b>{r.year}</b><small className="ledger-period">{r.period}</small></td><td>{r.ageLabel}</td><td>{money(r.opening)}</td><td>{r.isOpening ? "—" : money(r.pension)}</td><td>{money(r.accumulation)}</td><td>{money(r.abp)}</td><td>{money(r.poolC)}</td><td>{r.isOpening ? "—" : money(r.draw)}</td><td>{r.isOpening ? "—" : money(r.spend)}</td><td>{r.isOpening ? "—" : money(r.fundedSpend)}</td><td>{r.isOpening ? "—" : r.shortfall > 0 ? money(r.shortfall) : "—"}</td><td>{r.isOpening ? "—" : money(r.reinvestment)}</td><td>{r.isOpening ? "—" : money(r.investmentGrowth)}</td><td>{r.isOpening ? "—" : money(r.tax)}</td><td>{r.isOpening ? "—" : money(r.netIncome)}</td><td>{r.isOpening ? "—" : money(r.grossEquivalent)}</td><td><b>{money(r.ending)}</b></td></tr>)}</tbody></table></div>
        <div className="mobile-ledger">{ledger.slice(0, showLedger ? ledger.length : 6).map((row) => row.isOpening ? <article className="opening-position" key={row.age}><header><div><span>Opening position</span><b>Age 60 · 21 Dec 2033</b></div><strong>{money(row.ending)}<small>opening capital</small></strong></header><p>No annual income or spending belongs in this snapshot. Your first retirement-year cashflow starts in the next card.</p><dl><div><dt>Hostplus pension</dt><dd>{money(row.abp)}</dd></div><div><dt>Pool C</dt><dd>{money(row.poolC)}</dd></div></dl></article> : <article key={row.age}><header><div><span>{row.year} · {row.period}</span><b>Age {row.ageLabel}</b></div><strong>{money(row.ending)}<small>ending capital</small></strong></header><dl><div><dt>PSSDB pension received</dt><dd>{money(row.pension)}</dd></div><div><dt>Planning portfolio draw</dt><dd>{money(row.draw)}</dd></div><div><dt>Target annual spending</dt><dd>{money(row.spend)}</dd></div><div><dt>Funded spending</dt><dd>{money(row.fundedSpend)}</dd></div>{row.shortfall > 0 && <div><dt>Unfunded target</dt><dd>{money(row.shortfall)}</dd></div>}<div><dt>Reinvested surplus</dt><dd>{money(row.reinvestment)}</dd></div><div><dt>Net investment growth</dt><dd>{money(row.investmentGrowth)}</dd></div><div><dt>Net income received</dt><dd>{money(row.netIncome)}</dd></div><div><dt>Gross salary equivalent</dt><dd>{money(row.grossEquivalent)}</dd></div><div><dt>Pool C at year end</dt><dd>{money(row.poolC)}</dd></div></dl></article>)}</div>
        <div className="ledger-equation"><b>Annual reconciliation:</b> ending capital = opening capital + net investment growth − planning portfolio draw + reinvested surplus. The table separates the target spend from the amount actually funded; Pool C is a reserve unless an explicit draw policy is modelled.</div>
        <div className="assumption-row"><Badge tone="modelled">Birthday-year planning bands</Badge><Badge tone="modelled">Current ABP rates, provider-calculated by FY</Badge><Badge tone="modelled">Pool C 0.35% annual drag</Badge><Badge tone="modelled">Real dollars</Badge><Badge tone="speculative">Current law held constant</Badge></div>
      </section>

      <InverseSolveLab
        rail={rail}
        spend={spend}
        realReturn={realReturn}
        targetAge={targetAge}
        electionOptions={activePssElectionKeys.map((key) => {
          const option = railBForElection(key, pssProjectionBasis);
          return { key, label: option.electionLabel, grossPension: option.grossPension, poolA: option.poolA };
        })}
        onAdopt={(next) => {
          if (next.spend !== undefined) setSpend(clamp(next.spend, 76_000, MAX_FLAT_SPEND));
          if (next.realReturn !== undefined) setRealReturn(clamp(next.realReturn, 0.02, 0.075));
        }}
      />
    </>
  );
}
