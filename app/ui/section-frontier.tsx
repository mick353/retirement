import { Badge, CollapsiblePanel, Metric, SectionHeading } from "./controls";
import { VisualExplorerPanel } from "./explorer";
import { cashDollars, fmt1, money, pct } from "./format";
import { FrontierCurve } from "./frontier";
import { commandMarketPath, operationalLedger, ledgerEndingAtAge } from "../engine/simulation";
import { grossForNet } from "../retirement-core";
import { SpendingSummary, SpendingTradeoffs } from "../retirement-spending";
import { FRONTIER_SPENDS, RETURNS } from "./navigation";
import { type DashboardModel } from "./dashboard-model";

export function renderFrontier(model: DashboardModel) {
  const {
    rail, realReturn, taxYear, targetAge, spend, homeValue, go, laterCheckAge, setSpend, portfolioDraw,
    grossEquivalent, investmentFloor, simulationSeed, currentScenario, theme, setVisualView,
  } = model;
  const rows = FRONTIER_SPENDS.map((s) => ({
    spend: s,
    gap: Math.max(0, s - rail.netPension),
    first: operationalLedger(rail, s, realReturn, taxYear)[1],
    gross: grossForNet(s, taxYear),
    values: RETURNS.map((r) => ledgerEndingAtAge(rail, s, r, targetAge, taxYear)),
    activeCapital: ledgerEndingAtAge(rail, s, realReturn, targetAge, taxYear),
  }));
  const activeCapitalAtTarget = ledgerEndingAtAge(rail, spend, realReturn, targetAge, taxYear);
  const activeEstateAtTarget = activeCapitalAtTarget + homeValue;
  return <>
    <SectionHeading eyebrow="Lifestyle ↔ legacy" title="Spending–estate frontier" copy="Each point tests one annual budget in today’s dollars. When Pool A runs out, higher budgets can leave the same investments but more unpaid spending. Pool C stays invested. Use V23 to change that rule." />
    <section className="frontier-target-context" aria-label="Active frontier target age"><div><span>Frontier decision point</span><strong>Age {targetAge}</strong><small>This is your selected comparison age—not the end of the retirement projection, which continues to age 95.</small></div><button type="button" className="secondary" onClick={() => go("scenario")}>Change target age in Adjust</button></section>
    <SpendingSummary rail={rail} spend={spend} realReturn={realReturn} targetAge={targetAge} laterCheckAge={laterCheckAge} />
    <section className="profile-strip">{FRONTIER_SPENDS.map((v, i) => <button key={v} className={spend === v ? "active" : ""} onClick={() => setSpend(v)}><span>{["Estate max", "Strong compromise", "Balanced", "Lifestyle-led", "High optionality"][i]}</span><b>{money(v)}</b><small>{fmt1.format(v / 26)} / pf</small></button>)}</section>
    <div className="metrics four">
      <Metric label="PSS coverage" value={pct(rail.netPension / spend, 1)} sub={`${money(portfolioDraw)} a year requested from investments`} tone="violet" />
      <Metric label="Selected spend gross equivalent" value={money(grossEquivalent)} sub={`${taxYear} rates`} />
      <Metric label={`Investments @${targetAge} · ${pct(realReturn, 1)}`} value={money(activeCapitalAtTarget)} sub="[MODELLED] Selected real return · home excluded" tone="green" />
      <Metric label={`Gross estate @${targetAge} · ${pct(realReturn, 1)}`} value={money(activeEstateAtTarget)} sub={`[MODELLED] Includes ${money(homeValue)} home · before estate costs / residual DBT`} tone="amber" />
    </div>
    <section className="panel">
      <div className="panel-head"><div><h3>Interactive efficient frontier</h3><p>Drag spending or select a point. A triangle above a point flags unpaid spending by age {targetAge}, regardless of the point colour. Red marks investments below your {money(investmentFloor)} goal at age {targetAge}. {investmentFloor < 1_000_000 && "Amber meets the goal with less than $1 million invested."}</p></div><Badge tone="modelled">{pct(realReturn, 1)} real · age {targetAge}</Badge></div>
      <FrontierCurve rail={rail} selectedSpend={spend} homeValue={homeValue} realReturn={realReturn} targetAge={targetAge} taxYear={taxYear} investmentFloor={investmentFloor} onSelect={setSpend} />
    </section>
    <SpendingTradeoffs rail={rail} spend={spend} realReturn={realReturn} targetAge={targetAge} laterCheckAge={laterCheckAge} simulationSeed={simulationSeed} investmentFloor={investmentFloor} marketPath={commandMarketPath} onApply={setSpend} />
    <VisualExplorerPanel scenario={currentScenario} theme={theme} panel="trade" view="table" onSpend={setSpend} onView={setVisualView}/>
    <CollapsiblePanel title="Detailed return comparison matrix" copy="Fixed comparison rates alongside the active scenario" meta={`Active ${pct(realReturn,1)} real · age ${targetAge}`}>
      <div className="panel-head"><div><h3>Full age-{targetAge} outcome matrix</h3><p>Year 1 uses the active return for age 60–61. Gross draw includes compulsory withdrawals. Paid includes pension and money spent from investments. Any surplus goes to Pool C. The fund calculates legal financial-year payments; current selected rail: {rail.short}.</p></div><Badge tone="modelled">Active {pct(realReturn, 1)} real</Badge></div>
      <div className="table-wrap"><table><thead><tr><th>Net spend</th><th>Per fortnight</th><th>Gross equivalent</th><th>Requested gap above net PSS</th><th>Gross draw · year 1</th><th>Paid · year 1</th><th>Reinvested · year 1</th><th>Unpaid · year 1</th>{RETURNS.map((r) => <th key={r}>Investments · {pct(r, 1)}</th>)}<th>Estate · active {pct(realReturn, 1)}</th></tr></thead><tbody>{rows.map((r) => <tr key={r.spend} className={spend === r.spend ? "selected-row" : ""} onClick={() => setSpend(r.spend)}><td><b>{money(r.spend)}</b></td><td>{fmt1.format(r.spend / 26)}</td><td>{money(r.gross)}</td><td>{money(r.gap)}</td><td>{money(r.first.draw)}</td><td>{money(r.first.fundedSpend)}</td><td>{money(r.first.reinvestment)}</td><td>{cashDollars(r.first.shortfall)}</td>{r.values.map((v, i) => <td key={i}>{money(v)}</td>)}<td><b>{money(r.activeCapital + homeValue)}</b></td></tr>)}</tbody></table></div>
    </CollapsiblePanel>
    <section className="panel two-models"><article><Badge tone="modelled">Fixed comparison</Badge><h3>Investment benchmarks</h3><p>$1.2m / $1.5m / $1.75m age-75 investments at 4% / 5% / 6.5%. Home excluded; these remain fixed framework benchmarks, not active-scenario outputs.</p></article><article><Badge tone="good">Model B</Badge><h3>Spending frontier</h3><p>Your {money(investmentFloor)} investment goal plus the selected {money(homeValue)} home gives {money(investmentFloor + homeValue)} gross estate at the goal.</p></article><div><strong>Active selected position · age {targetAge}</strong><p>{money(spend)} spend · {money(activeCapitalAtTarget)} investments · {money(activeEstateAtTarget)} estate at {pct(realReturn, 1)} real.</p></div></section>
  </>;
}
