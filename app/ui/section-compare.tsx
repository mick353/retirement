import { Badge, SectionHeading } from "./controls";
import { clamp, fmt1, money, pct } from "./format";
import { sharedPageUrl } from "./scenario";
import { monteCarloFan, ledgerEndingAtAge } from "../engine/simulation";
import { SpendingSummary } from "../retirement-spending";
import { railFor } from "./command-model";
import { COMPARISON_PLANS } from "./navigation";
import { type DashboardModel } from "./dashboard-model";

export function renderCompare(model: DashboardModel) {
  const {
    targetAge, pssElection, pssProjectionBasis, realReturn, taxYear, laterCheckAge, simulationSeed,
    investmentFloor, homeValue, activePssElections, effectivePssElection, projectionBasis,
    applyComparisonPlan, go, currentScenario, theme, carryGoalsToV23,
  } = model;
  const comparisonTargetIndex = clamp(targetAge - 60, 0, 35);
  const scenarios = Object.entries(COMPARISON_PLANS).map(([key, plan]) => {
    const scenario = plan;
    const scenarioRail = railFor(scenario.rail, pssElection, pssProjectionBasis);
    const capitalAtTarget = ledgerEndingAtAge(scenarioRail, scenario.spend, realReturn, targetAge, taxYear);
    const laterCapital = laterCheckAge === null ? 0 : ledgerEndingAtAge(scenarioRail, scenario.spend, realReturn, laterCheckAge, taxYear);
    const scenarioFan = monteCarloFan(scenarioRail, scenario.spend, realReturn, taxYear, .12, 600, simulationSeed, null, investmentFloor);
    const counts = scenarioFan.funding[comparisonTargetIndex];
    const laterCounts = laterCheckAge === null ? null : scenarioFan.funding[laterCheckAge - 60];
    const runs = scenarioFan.paths[comparisonTargetIndex].length;
    return { key, ...scenario, scenarioRail, capitalAtTarget, laterCapital, estateAtTarget: capitalAtTarget + homeValue, counts, laterCounts, runs };
  });
  const baseline = scenarios[0];
  return <>
    <SectionHeading eyebrow="Decision workspace" title="Compare flat spending examples" copy={`Each card keeps its labelled annual spend and rail fixed, so the trade-offs are comparable. Your active Adjust assumptions rerun every capital, estate and simulation result below: ${pct(realReturn, 1)} real return p.a. after inflation, target age ${targetAge} and a ${money(homeValue)} real home. Using a card changes only its spend and rail; it does not reset those assumptions. For age-banded spending and drawdown periods, continue in V23.`} />
    <section className="compare-cards">{scenarios.map((scenario, index) => <article key={scenario.key} className={scenario.key === "baseline" ? "recommended" : ""}>
      <div className="compare-head"><div><Badge tone={scenario.key === "baseline" ? "good" : scenario.key === "lifestyle" ? "estimated" : "modelled"}>{scenario.key === "baseline" ? "Reference" : `Option ${index + 1}`}</Badge><h3>{scenario.label}</h3><p>{scenario.intent}</p></div><span>Rail {scenario.rail}{scenario.rail === "B" ? ` · ${activePssElections[effectivePssElection]!.label} · ${projectionBasis.shortLabel}% basis` : ""}</span></div>
      <div className="compare-spend"><span>Flat net annual spend</span><strong>{money(scenario.spend)}</strong><small>{fmt1.format(scenario.spend / 26)} per fortnight · held constant in real dollars each retirement year</small><small className="compare-assumption">Active assumptions: <b>{pct(realReturn, 1)} real return p.a.</b> after inflation · target age {targetAge} · {money(homeValue)} real home</small></div>
      <SpendingSummary rail={scenario.scenarioRail} spend={scenario.spend} realReturn={realReturn} targetAge={targetAge} laterCheckAge={laterCheckAge} />
      <dl className="compare-outcomes"><div><dt>Capital @{targetAge}</dt><dd>{money(scenario.capitalAtTarget)}</dd></div>{laterCheckAge !== null && <div><dt>Capital @{laterCheckAge}</dt><dd>{money(scenario.laterCapital)}</dd></div>}<div><dt>Gross estate @{targetAge} · incl. home</dt><dd>{money(scenario.estateAtTarget)}</dd></div><div><dt>Investment goal {money(investmentFloor)} at {targetAge}</dt><dd>{scenario.counts.capital} of {scenario.runs} · {pct(scenario.counts.capital / scenario.runs, 1)}</dd></div>
        <div><dt>Budget paid every year through {targetAge}</dt><dd>{scenario.counts.lifestyle} of {scenario.runs}</dd></div>
        <div><dt>Budget and goal both met at {targetAge}</dt><dd>{scenario.counts.lifestyleAndCapital} of {scenario.runs} · {pct(scenario.counts.lifestyleAndCapital / scenario.runs, 1)}</dd></div>
        {scenario.laterCounts && <>
          <div><dt>Investment goal at {laterCheckAge}</dt><dd>{scenario.laterCounts.capital} of {scenario.runs}</dd></div>
          <div><dt>Budget paid every year through {laterCheckAge}</dt><dd>{scenario.laterCounts.lifestyle} of {scenario.runs}</dd></div>
          <div><dt>Budget and goal both met at {laterCheckAge}</dt><dd>{scenario.laterCounts.lifestyleAndCapital} of {scenario.runs}</dd></div>
        </>}
      </dl>
      <div className="compare-delta"><span>Versus baseline</span><b>{scenario.key === "baseline" ? "Reference plan" : `${scenario.capitalAtTarget >= baseline.capitalAtTarget ? "+" : ""}${money(scenario.capitalAtTarget - baseline.capitalAtTarget)} capital @${targetAge}`}</b></div>
      <div className="compare-actions"><button className="secondary" onClick={() => { applyComparisonPlan(scenario); go("scenario"); }}>Use spend & rail</button><a className="text-button" href={sharedPageUrl("deep-model.html?page=income", { ...currentScenario, rail: scenario.rail, spend: scenario.spend }, theme, carryGoalsToV23) + "&preview=1"} target="_blank" rel="noreferrer">Preview this example in V23</a></div>
    </article>)}</section>
    <section className="panel comparison-matrix">
      <div className="panel-head"><div><h3>Trade-off matrix</h3><p>Active assumptions: {pct(realReturn, 1)} real return p.a. after inflation · target age {targetAge} · {money(homeValue)} real home. A longer bar means a larger figure. The spending bar shows the budget requested. Check how much was actually paid on each card.</p></div><Badge tone="modelled">Active assumptions</Badge></div>
      {[{ label: "Requested spending", field: "spend" as const }, { label: `Age-${targetAge} investments`, field: "capitalAtTarget" as const }, ...(laterCheckAge === null ? [] : [{ label: `Age-${laterCheckAge} investments`, field: "laterCapital" as const }]), { label: `Age-${targetAge} gross estate · incl. home`, field: "estateAtTarget" as const }].map((metric) => {
        const maximum = Math.max(...scenarios.map((scenario) => scenario[metric.field]));
        return <div className="matrix-row" key={metric.label}><b>{metric.label}</b>{scenarios.map((scenario) => <div key={scenario.key}><span>{scenario.label}</span><i><em style={{ width: `${scenario[metric.field] / Math.max(1, maximum) * 100}%` }} /></i><strong>{money(scenario[metric.field])}</strong></div>)}</div>;
      })}
    </section>
    <div className="note"><b>How to interpret:</b> compare each example's funded spending, age-{targetAge} investments and gross estate under the active {pct(realReturn, 1)} real-return assumption. Check the first unpaid year before treating a larger budget as affordable. Each card tests the same 600 market histories as Risk at 12% volatility with seed {simulationSeed}. Both rails see the same returns. The joint count shows how often the full budget was paid every year and the investment goal was reached. A V23 preview is read-only until you apply it.</div>
  </>;
}
