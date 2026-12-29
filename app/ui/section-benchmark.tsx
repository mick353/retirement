import { Badge, SectionHeading } from "./controls";
import { cashDollars, fmt1, money, pct } from "./format";
import { ASFA_MARCH_2026 } from "../data/benchmarks";
import { RAILS } from "./command-model";
import { type DashboardModel } from "./dashboard-model";

export function renderBenchmark(model: DashboardModel) {
  const {
    railKey, rail, homeValue, liquidityGap, liquidityTarget, liquidityMonths, spend, retirementPf,
    fundedPf, targetAge, realReturn, currentPf,
  } = model;
  return (
    <>
      <SectionHeading eyebrow="Comparative context" title="Retirement position in context" copy="The structure is unusually resilient because lifetime indexed income, flexible capital and a mortgage-free home solve different risks rather than forcing one portfolio to solve all of them." />
      <div className="benchmark-hero"><div><span>Structural assessment</span><strong>Advantaged</strong><p>Lifetime indexed income, flexible capital and owned housing create a strong structure. This site deliberately makes no personal percentile claim: it has no representative peer sample or comparable household methodology.</p></div><div><span>Economic-equivalence frame · Rail {railKey}</span><strong>~{money(1_800_000 * (rail.netPension / RAILS.A.netPension) + rail.capital + homeValue)}</strong><p>[ESTIMATED] Pension replacement value scaled to the selected rail + flexible capital + selected real home value; not liquid wealth or estate value.</p></div></div>
      <section className="risk-grid">
        {[ ["Longevity", "Pension income", "The model includes indexed PSS income for life. Check how much of your planned spending it pays."], ["Sequence risk", "Timing of returns", "Early losses can reduce how much the investments can pay in later years."], ["Inflation", "Today's dollars", "Compare the modelled pension and spending in today's dollars. The investment return setting is after inflation."], ["Depletion", "Spending coverage", "Use Risk to check what the pension and eligible withdrawals pay after investment balances fall."], ["Estate tax", "Illustrated tax", "The wash illustration uses the sourced taxable part of the PSS lump."], ["Liquidity", liquidityGap > 0 ? "Policy gap" : "Policy aligned", `Pool C is invested. Its balance is ${money(rail.poolC)} and the starting-gap comparison is ${money(liquidityTarget)} for ${liquidityMonths} months.`] ].map(([name, state, copy]) => <article key={name}><div><span>{name}</span><Badge tone={state === "Policy gap" ? "warn" : "modelled"}>{state}</Badge></div><p>{copy}</p></article>)}
      </section>
      <section className="panel calibration-panel"><div className="panel-head"><div><h3>Independent spending calibration</h3><p>Context only, not a target, recommendation or substitute for your own tracked spending.</p></div><Badge tone="estimated">ASFA · {ASFA_MARCH_2026.asAt}</Badge></div><div className="calibration-grid"><article><span>Single, comfortable</span><b>{money(ASFA_MARCH_2026.singleComfortable)} p.a.</b><small>Homeowner aged 65–84</small></article><article><span>Couple, comfortable</span><b>{money(ASFA_MARCH_2026.coupleComfortable)} p.a.</b><small>Homeowner aged 65–84</small></article><article><span>Your active flat lens</span><b>{money(spend)} p.a.</b><small>Net, real dollars; use V23 for changing age bands</small></article></div><p className="calibration-footnote">ASFA is a population spending benchmark with its own household assumptions. It does not include the particular pension, capital, health, housing or lifestyle choices in this plan.</p></section>
      <section className="panel"><div className="panel-head"><div><h3>Retirement income versus current working cashflow</h3><p>The 10 September 2026 payslip shows net pay after payroll deductions. Household expenses are unknown. The bars compare this pay with requested retirement budgets per fortnight. You requested {cashDollars(retirementPf)} a fortnight. Average funded spending is {cashDollars(fundedPf)} a fortnight to age {targetAge} at {pct(realReturn, 1)} real return, with Pool C kept invested.</p></div><Badge tone="estimated">Cashflow context</Badge></div><div className="cashflow-bars"><div><span>Net pay after payroll deductions</span><i style={{ width: `${(currentPf / 5_000) * 100}%` }} /><b>{fmt1.format(currentPf)} / pf</b></div>{[90_000, 100_000, 110_000, 120_000, 130_000].map((v) => <div key={v}><span>{money(v)} retirement budget</span><i style={{ width: `${(v / 26 / 5_000) * 100}%` }} /><b>{fmt1.format(v / 26)} / pf</b></div>)}</div></section>
      <div className="note"><b>Interpretation:</b> the pension’s replacement value is not an estate asset. It finances consumption for life. The portfolio and home create the transferable estate separately.</div>
    </>
  );
}
