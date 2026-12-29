import { FanChart } from "./charts";
import { Badge, Metric, SectionHeading } from "./controls";
import { cashDollars, clamp, compactMoney, money, pct } from "./format";
import { capitalTone } from "./frontier";
import { ProbabilityVolume } from "./volume";
import { commandMarketPath, operationalLedger } from "../engine/simulation";
import {
  abpMinimumRateForEndingAge as drawRate, assessSpending, commandCentreSpend, FUNDING_TOLERANCE,
  type FundingMissKind,
} from "../retirement-core";
import { SpendingSummary } from "../retirement-spending";
import { endingWithShock } from "./projection-helpers";
import { HistoricalRiskSample } from "./historical-risk";
import { type DashboardModel } from "./dashboard-model";

export function renderRisk(model: DashboardModel) {
  const {
    riskExample, fan, rail, realReturn, simulationSeed, spend, taxYear, ledger, cashflowAge, targetIndex,
    targetAge, laterCheckAge, riskEssentials, riskMissKind, setRiskExample, setCashflowAge, riskTraceRef,
    investmentFloor, applyRiskEssentials, setSpend, editInvestmentGoals, setRiskMissKind,
    setSimulationSeed, theme, endCapital,
  } = model;
  const example = riskExample?.fan === fan ? riskExample : null;
  const returns = example && commandMarketPath(rail, realReturn, .12, simulationSeed, example.pathIndex);
  const trace = returns ? operationalLedger(rail, spend, realReturn, taxYear, returns) : ledger;
  const row = trace.find((item) => item.age === cashflowAge && !item.isOpening) ?? trace[1];
  const rowIndex = trace.findIndex((item) => item.age === row.age && !item.isOpening);
  const priorRow = trace[rowIndex - 1];
  const openingPoolC = priorRow.poolC;
  const openingPoolA = Math.max(0, row.opening - openingPoolC);
  const p10 = fan.p10[targetIndex];
  const p50 = fan.p50[targetIndex];
  const p90 = fan.p90[targetIndex];
  const shockAges = [61, 63, 65, 67, 70];
  const shocks = [-.10, -.20, -.30, -.40];
  const paths = fan.paths[targetIndex].length;
  const frequency = (value: number) => `${value} of ${paths} paths`;
  const annual = ledger.map(item => ({ age: item.age, capital: item.ending, planned: item.spend, funded: item.fundedSpend }));
  const checkpoints = [targetAge, ...(laterCheckAge === null ? [] : [laterCheckAge])];
  const missKind = riskEssentials === null ? "budget" : riskMissKind;
  const shortfalls = fan.misses[missKind].filter(group => group.age <= (laterCheckAge ?? targetAge));
  const inspectYear = (age: number, pathIndex?: number) => {
    setRiskExample(pathIndex === undefined ? null : { fan, pathIndex });
    setCashflowAge(age);
    riskTraceRef.current?.focus({ preventScroll: true });
    riskTraceRef.current?.scrollIntoView({ block: "start" });
  };
  return <>
    <SectionHeading eyebrow="Uncertainty made visible" title="Risk studio" copy="See how often the pension and permitted withdrawals fund the budget, and how often your investments clear the floor." />
    <section className="panel risk-funding" aria-labelledby="risk-funding-heading">
      <div className="panel-head">
        <div><h3 id="risk-funding-heading">Spending and investment goals</h3><p>Each check looks at spending from retirement up to that birthday and investments on the birthday. {laterCheckAge === null ? `The check uses ${paths} market histories.` : `Both ages use the same ${paths} market histories.`} Pool C stays invested. Both rails and the Compare cards use the same 600 histories at 12% volatility for this seed.</p><HistoricalRiskSample rail={rail} spend={spend} mean={realReturn} taxYear={taxYear} seed={simulationSeed} floor={investmentFloor} age={targetAge} /></div>
        <label htmlFor="cc-risk-essentials">Essential spending ($/yr)
          <input key={riskEssentials ?? "unset"} id="cc-risk-essentials" type="number" defaultValue={riskEssentials ?? ""} min={0} step="any" inputMode="decimal" placeholder="Optional"
            onBlur={event => {
              const input = event.currentTarget;
              if (!input.checkValidity()) { input.value = String(riskEssentials ?? ""); return; }
              const value = input.valueAsNumber;
              applyRiskEssentials(Number.isFinite(value) ? value : null);
            }}
            onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        </label>
      </div>
      {riskEssentials !== null && riskEssentials - spend >= FUNDING_TOLERANCE && <div className="note warn essentials-warning">
        <b>Your budget is {cashDollars(riskEssentials - spend)} below essentials every year from 60–61 to 94–95.</b>
        <p>You asked to spend {cashDollars(spend)} a year. Even if that is paid in full, it cannot meet {cashDollars(riskEssentials)} of essentials. {rail.netPension >= riskEssentials ? "Your net pension alone could cover essentials. The current plan saves the excess instead." : "The full budget check below shows any additional gap caused by insufficient funds."}</p>
        <details><summary>Preview spending {cashDollars(riskEssentials)} a year on essentials</summary>
          <SpendingSummary rail={rail} spend={riskEssentials} realReturn={realReturn} targetAge={targetAge} laterCheckAge={laterCheckAge} />
          {commandCentreSpend(riskEssentials) === riskEssentials
            ? <button type="button" className="primary" onClick={() => setSpend(riskEssentials)}>Apply essentials as my annual budget</button>
            : <p>This amount exceeds the $300,000 annual spending control. The active budget is unchanged.</p>}
        </details>
      </div>}
      <p className="note">Investment goal {money(investmentFloor)} across your investments, excluding your home. <button className="text-button" type="button" onClick={editInvestmentGoals}>Edit investment goal and ages</button></p>
      {checkpoints.map((age, index) => {
        const steady = assessSpending(annual, age, investmentFloor, riskEssentials);
        const counts = fan.funding[age - 60];
        const miss = steady.firstBudgetMiss;
        return <section className="risk-checkpoint" key={age} aria-labelledby={`cc-risk-age-${age}`}>
          <h4 id={`cc-risk-age-${age}`}>{index === 0 ? "Target" : "Later check"} at age {age}</h4>
          <p>At {pct(realReturn, 1)} real return, {money(steady.funded)} of planned spending is paid through age {age}, {money(Math.max(0, steady.planned - steady.funded))} is unfunded, and {money(steady.capital ?? 0)} remains invested.</p>
          {miss && <button className="secondary" type="button" onClick={() => inspectYear(miss.age)}>Inspect first shortfall at age {miss.age - 1}–{miss.age}</button>}
          <div className="metrics four">
            <Metric label="Investment floor reached" value={pct(counts.capital / paths, 1)} sub={`${frequency(counts.capital)} reached ${money(investmentFloor)}`} />
            <Metric label="Full budget every year" value={pct(counts.lifestyle / paths, 1)} sub={frequency(counts.lifestyle)} />
            <Metric label="Full budget and investment floor" value={pct(counts.lifestyleAndCapital / paths, 1)} sub={frequency(counts.lifestyleAndCapital)} />
            {riskEssentials !== null && <Metric label="Essentials and investment floor" value={pct(counts.essentialsAndCapital / paths, 1)} sub={`${frequency(counts.essentialsAndCapital)} also funded ${money(riskEssentials)}/yr`} />}
          </div>
          {riskEssentials !== null && <p className="note">{frequency(counts.essentials)} funded the essential budget each year.</p>}
        </section>;
      })}
    </section>
    <section className="panel risk-shortfalls" aria-labelledby="cc-first-miss-heading">
      <div className="panel-head">
        <div><h3 id="cc-first-miss-heading">When spending first falls short</h3><p>Each history is counted once per spending check. The typical gap is the median unpaid amount in the first missed year. The investment check is shown above.</p></div>
        <label>Spending to check<select value={missKind} onChange={event => setRiskMissKind(event.target.value as FundingMissKind)}><option value="budget">Full budget</option><option value="essentials" disabled={riskEssentials === null}>Essentials</option></select></label>
      </div>
      <p role="status">{checkpoints.map(age => `${shortfalls.findLast(group => group.age <= age)?.cumulative ?? 0} of ${paths} histories first fall short by age ${age}`).join(" · ")}</p>
      {shortfalls.length > 0 && <div className="table-wrap" role="region" aria-label="First spending shortfalls by year" tabIndex={0}>
        <table><thead><tr><th scope="col">Spending year</th><th scope="col">First miss</th><th scope="col">Missed by then</th><th scope="col">Typical first-year gap</th><th scope="col">Example</th></tr></thead>
          <tbody>{shortfalls.map(group => <tr key={group.age}>
            <th scope="row">{group.age - 1}–{group.age}</th><td>{group.count}</td><td>{group.cumulative}</td><td>{cashDollars(group.median)}</td>
            <td><button type="button" className="secondary" aria-label={`Inspect one path for age ${group.age}`} onClick={() => inspectYear(group.age, group.example.pathIndex)}>Inspect one path</button></td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
    <div className="metrics three">
      <Metric label={`P10 capital @${targetAge}`} value={money(p10)} sub="Nine in ten paths finish above this level" tone="amber" />
      <Metric label={`Median capital @${targetAge}`} value={money(p50)} sub="Middle stochastic outcome" />
      <Metric label={`P90 capital @${targetAge}`} value={money(p90)} sub="Strong-path reference, not a forecast" tone="green" />
    </div>
    <section className="panel">
      <div className="panel-head"><div><h3>Capital simulation fan</h3><p>Each path runs the same PSS income, Pool A draw and Pool C reinvestment ledger as the Scenario lab. The vertical marker follows the selected target age.</p></div><div className="panel-actions"><Badge tone="modelled">{pct(realReturn, 1)} real mean · 12% volatility</Badge><button className="secondary" onClick={() => setSimulationSeed((value) => value >= 2_147_000_000 ? 20260814 : value + 1)}>New repeatable sample</button></div></div>
      <FanChart key={`fan-${targetAge}`} fan={fan} targetAge={targetAge} />
      <div className="note warn"><b>Read the band, not just the median:</b> 600 seeded paths use a constant real mean, 12% annual volatility and a capped normal distribution. They preserve the three-pool ledger but do not forecast regimes, fees, legislation, provider financial-year payment timing or personal spending shocks. Sample seed: {simulationSeed}.</div>
    </section>

    <ProbabilityVolume rail={rail} spend={spend} realReturn={realReturn} simulationSeed={simulationSeed} theme={theme} />
    <section className="panel">
      <div className="panel-head"><div><h3>Sequence-risk heatmap</h3><p>Investments at age {targetAge} after a single early market drop. The other years use your selected real return. Red marks a balance below your {money(investmentFloor)} goal.</p></div><Badge tone="modelled">Timing sensitivity</Badge></div>
      <div className="heatmap" tabIndex={0} role="table" aria-label="Sequence risk heatmap">
        <div role="row"><div role="columnheader" className="heatmap-corner">Shock</div>{shockAges.map((age) => <div role="columnheader" className="heatmap-head" key={age}>Age {age}</div>)}</div>
        {shocks.map((shock) => <div role="row" key={shock}><div className="heatmap-head row" role="rowheader">{pct(shock, 0)}</div>{shockAges.map((age) => {
          const outcome = endingWithShock(rail, spend, realReturn, targetAge, age, shock, taxYear);
          const severity = clamp(1 - outcome / Math.max(1, endCapital), 0, 1);
          return <div role="cell" key={`${shock}-${age}`} className={`heat-cell ${capitalTone(outcome, investmentFloor)}`} style={{ opacity: .94 + severity * .06 }}><b>{compactMoney(outcome)}</b><small>{money(outcome - endCapital)} vs smooth</small></div>;
          })}</div>)}
      </div>
    </section>
    <section className="panel" ref={riskTraceRef} tabIndex={-1} aria-labelledby="cc-risk-trace">
      <div className="panel-head"><div><h3 id="cc-risk-trace">Selected-year three-pool money flow</h3><p>{example ? `Simulated market path ${example.pathIndex + 1}` : "Steady return path"} · age {row.ageLabel}.</p>
        {example && <button className="secondary" type="button" onClick={() => setRiskExample(null)}>Return to steady path</button>}
      </div><label className="age-select">Year<select value={cashflowAge} onChange={(event) => setCashflowAge(Number(event.target.value))}>{ledger.filter((item) => !item.isOpening).map((item) => <option key={item.age} value={item.age}>{item.year} · age {item.ageLabel}</option>)}</select></label></div>
      {example && <p className="note">Annual budget {cashDollars(row.spend)} · budget unpaid {cashDollars(row.shortfall)}{riskEssentials !== null && ` · essentials gap ${cashDollars(Math.max(0, riskEssentials - row.fundedSpend))} including ${cashDollars(Math.max(0, riskEssentials - row.spend))} above your spending instruction`}. Pool C stays invested.</p>}
      <div className="cashflow-map">
        <div className="flow-source pension"><span>Indexed PSS pension</span><strong>{money(row.pension)}</strong><small>Lifetime income floor</small></div>
        <div className="flow-source draw"><span>Planning portfolio draw</span><strong>{money(row.draw)}</strong><small>{pct(drawRate(row.age), 0)} current-law rate band · provider calculates FY minimum</small></div>
        <div className="flow-total"><span>Cash received</span><strong>{money(row.netIncome)}</strong><small>Before any recycled surplus</small></div>
        <div className="flow-use spend"><span>Funded lifestyle spending</span><strong>{money(row.fundedSpend)}</strong><small>{row.shortfall > 0 ? `${money(row.shortfall)} target remains unfunded` : "Selected real-dollar plan fully funded"}</small></div>
        <div className="flow-use recycle"><span>Reinvested to Pool C</span><strong>{money(row.reinvestment)}</strong><small>Unspent draw remains invested</small></div>
        <div className="flow-use drag"><span>Pool C tax drag</span><strong>{money(row.tax)}</strong><small>0.35% modelled distribution drag</small></div>
      </div>
      <div className="cashflow-capital-grid" role="group" aria-label={`Capital movement in ${row.year}`}>
        <article><span>Opening Pool A</span><b>{money(openingPoolA)}</b><small>Hostplus pension capital before the year&apos;s draw</small></article>
        <article><span>Opening Pool C</span><b>{money(openingPoolC)}</b><small>External ETF reserve before growth and drag</small></article>
        <article><span>Net investment growth</span><b>{money(row.investmentGrowth)}</b><small>{pct(returns?.[rowIndex - 1] ?? realReturn, 1)} real return less Pool C drag</small></article>
        <article><span>Ending investment capital</span><b>{money(row.ending)}</b><small>Pool A {money(row.abp)} + Pool C {money(row.poolC)}</small></article>
      </div>
    </section>
    <section className="retirement-runway" aria-label="Retirement runway">
      {[{ age: 57, title: "Optional VR window", detail: "Request formal CSC estimates" }, { age: 60, title: "Retirement transition", detail: `${rail.electionLabel} · Pool A/B/C launch` }, { age: 61, title: "NCC wash cycle", detail: rail.lumpSum > 0 ? "Source-limited separate-interest execution" : "No PSS lump wash under 100% election" }, ...checkpoints.map((age, index) => ({ age, title: index === 0 ? "Primary decision target" : "Later investment check", detail: `${money(annual[age - 60].capital)} investments at ${pct(realReturn, 1)} real` })), ...(checkpoints.includes(95) ? [] : [{ age: 95, title: "End of model", detail: "PSS pension continues for life" }])].map((milestone) => <article key={milestone.age}><span>{milestone.age}</span><div><b>{milestone.title}</b><small>{milestone.detail}</small></div></article>)}
    </section>
  </>;
}
