import { Badge, CollapsiblePanel, Metric, SectionHeading } from "./controls";
import { fmt1, money, pct } from "./format";
import { TRANSFER_BALANCE_CAP as TBC, TRANSFER_BALANCE_BUFFER as TSB_BUFFER, PSS_WASH_ANNUAL_LIMIT } from "../retirement-core";
import { type PssProjectionBasis } from "../engine/types";
import { PSS_ELECTION_ORDER, PSS_PROJECTION_BASES, electionKeysForBasis, railBForElection, RAILS } from "./command-model";
import { type DashboardModel } from "./dashboard-model";

export function renderPss(model: DashboardModel) {
  const {
    projectionBasis, pssProjectionBasis, chooseProjectionBasis, realReturn, activePssElections, railKey,
    effectivePssElection, setPssElection, setRailKey, setWashCycles, rail, pssSurplus, portfolioDraw,
  } = model;
  return (
    <>
      <SectionHeading eyebrow="Source-backed election studio" title="PSS election, TBC and the three pools" copy="Choose an exact September CSC estimate. Pension income, lump sum, TBC headroom, pools, spending draw, reinvested surplus, estate and wash capacity all update together." />
      <section className="panel projection-basis-studio" aria-labelledby="projection-basis-title">
        <div className="panel-head"><div><Badge tone="modelled">Provider projection basis</Badge><h3 id="projection-basis-title">Keep pre-retirement source assumptions separate from retirement returns</h3><p>The CSC basis generates the pension, lump sum and tax components at retirement. The site’s real-return control starts from that retirement-day position and projects what happens afterwards.</p></div><Badge tone="exact">Active · {projectionBasis.shortLabel}%</Badge></div>
        <div className="projection-basis-options">
          {(Object.values(PSS_PROJECTION_BASES) as PssProjectionBasis[]).map((basis) => {
            const availableCount = electionKeysForBasis(basis.key).length;
            const active = basis.key === pssProjectionBasis;
            return <button type="button" key={basis.key} className={active ? "active" : ""} aria-pressed={active} onClick={() => chooseProjectionBasis(basis.key)}>
              <span>{basis.label}</span><b>{pct(basis.fundEarnings, 1)} fund · {pct(basis.salaryGrowth, 1)} salary · {pct(basis.cpi, 1)} CPI</b>
              <small>{pct(basis.realFundEarnings, 2)} real fund · {pct(basis.realSalaryGrowth, 2)} real salary</small>
              <em>Verified · {availableCount} of 4 elections · {basis.sourceDate}</em>
            </button>;
          })}
        </div>
        <div className="projection-flow" role="note"><span><b>1 · CSC before retirement</b>{projectionBasis.shortLabel}% source basis</span><i>→</i><span><b>2 · Retirement-day opening</b>PSS pension, lump and components</span><i>→</i><span><b>3 · Site after retirement</b>{pct(realReturn, 1)} real return · active everywhere</span></div>
        <div className="note warn"><b>6% / 5% / 3% source boundary:</b> all four elections are direct CSC outputs. The 60/40, 65/35 and 70/30 estimates use the 1 September snapshot and FAS $162,380.20; 100% pension uses the later 9 September snapshot and FAS $162,485.36. Values are never inferred or mixed between them.</div>
      </section>
      <section className="pss-election-grid">
        {PSS_ELECTION_ORDER.map((key) => { const option = activePssElections[key]; if (!option) return <article key={key} className="unavailable" aria-disabled="true"><div className="rail-card-head"><Badge tone="warn">Source required</Badge></div><h3>{key}</h3><p>This provider basis has no matching source for the selected election. No figures are borrowed from another source set.</p></article>; const optionRail = railBForElection(option.key, pssProjectionBasis); const selected = railKey === "B" && effectivePssElection === option.key; return <article key={option.key} className={selected ? "selected" : ""}>
          <div className="rail-card-head"><Badge tone="exact">CSC · {projectionBasis.sourceDate}</Badge><button type="button" onClick={() => { setPssElection(option.key); setRailKey("B"); setWashCycles(optionRail.lumpSum > 0 ? Math.ceil(optionRail.lumpSum / PSS_WASH_ANNUAL_LIMIT) : 0); }}>{selected ? "Selected" : "Use option"}</button></div>
          <h3>{option.label}</h3><p>{money(option.netPension)} estimated net income · {fmt1.format(option.netPensionPf)} per fortnight</p>
          <dl><div><dt>Gross PSS</dt><dd>{money(option.grossPension)}</dd></div><div><dt>PSS lump</dt><dd>{money(option.lumpSum)}</dd></div><div><dt>Pool A</dt><dd>{money(optionRail.poolA)}</dd></div><div><dt>Pool C</dt><dd>{money(optionRail.poolC)}</dd></div><div><dt>TBC headroom</dt><dd>{money(optionRail.tbcHeadroom)}</dd></div><div><dt>PSS wash source</dt><dd>{money(option.lumpSum)}</dd></div></dl>
          {optionRail.tbcExcess > 0 && <div className="option-warning">DB special value is {money(optionRail.tbcExcess)} above the current {money(TBC)} planning anchor. The model uses CSC’s net pension estimate; confirm defined-benefit income-cap treatment before acting.</div>}
        </article>; })}
      </section>
      <section className="panel rail-a-control"><div><Badge tone="modelled">Rail A control</Badge><h3>March/V5 historical benchmark</h3><p>{money(RAILS.A.netPension)} net pension · {money(RAILS.A.lumpSum)} lump · preserved for comparison and not blended with September estimates.</p></div><button className="secondary" type="button" onClick={() => setRailKey("A")}>{railKey === "A" ? "Rail A selected" : "Use Rail A"}</button></section>
      <CollapsiblePanel title="Transfer-balance allocation" copy={rail.name} meta={`Pool A ${money(rail.poolA)} · Pool C ${money(rail.poolC)}`} badge={<Badge tone="exact">TBC anchor {money(TBC)}</Badge>}>
        <div className="waterfall">
          <div style={{ flex: rail.dbSpecialValue }} className="wf pension"><span>DB special value</span><b>{money(rail.dbSpecialValue)}</b><small>Gross pension ×16</small></div>
          {rail.poolA > 0 && <div style={{ flex: rail.poolA }} className="wf poola"><span>Pool A · ABP</span><b>{money(rail.poolA)}</b><small>0% pension-phase earnings tax</small></div>}
          {rail.tbcExcess === 0 && <div style={{ flex: TSB_BUFFER }} className="wf buffer"><span>Buffer</span><b>$5k</b></div>}
        </div>
        <div className="metrics four">
          <Metric label={rail.tbcExcess > 0 ? "DB value above TBC anchor" : "Raw TBC headroom"} value={money(rail.tbcExcess > 0 ? rail.tbcExcess : rail.tbcHeadroom)} sub={rail.tbcExcess > 0 ? "Defined-benefit treatment requires confirmation" : "Before the planning $5k buffer"} tone={rail.tbcExcess > 0 ? "amber" : "blue"} />
          <Metric label="Pool A Day 1" value={money(rail.poolA)} sub="Primary compounding engine" tone="green" />
          <Metric label="Pool C Day 1" value={money(rail.poolC)} sub="External ETF · deposit only" tone="amber" />
          <Metric label="PSS surplus / portfolio gap" value={money(pssSurplus > 0 ? pssSurplus : portfolioDraw)} sub={pssSurplus > 0 ? "Annual PSS surplus before any mandatory ABP draw" : "Annual spending gap before mandatory ABP rules"} tone="violet" />
        </div>
      </CollapsiblePanel>
      <CollapsiblePanel title="How the three pools work" copy="Open the operating roles and tax treatment behind the selected election." meta="Pool A · Pool B transit · Pool C">
        <div className="pool-grid">
          <article><i className="pool-dot a" /><h3>Pool A</h3><strong>{money(rail.poolA)}</strong><p>Account-based pension. Earnings taxed at 0%; mandatory draws apply; commutations restore TBC headroom.</p></article>
          <article><i className="pool-dot b" /><h3>Pool B</h3><strong>$0 Day 1</strong><p>Hostplus accumulation is a transit bucket for NCC wash transactions, not a standing balance.</p></article>
          <article><i className="pool-dot c" /><h3>Pool C</h3><strong>{money(rail.poolC)}</strong><p>External indexed ETF overflow and legacy reserve. It has a 0.35% modelled distribution drag and is outside super death-benefit tax; it is not automatically used to fund spending.</p></article>
        </div>
      </CollapsiblePanel>
      <section className="panel comparator"><div><Badge tone="modelled">How 100% works here</Badge><h3>PSS surplus becomes investable cashflow</h3><p>When the selected net PSS pension exceeds spending, the ledger requires no voluntary ABP draw. Any PSS surplus—and any unavoidable statutory ABP minimum—is routed to Pool C and compounds there. With no PSS lump, the 100% option has no PSS NCC-wash source; Hostplus components remain unclassified.</p></div><strong>{effectivePssElection === "100" && railKey === "B" ? `${money(pssSurplus)} current annual surplus` : "Select 100% to model"}</strong></section>
    </>
  );
}
