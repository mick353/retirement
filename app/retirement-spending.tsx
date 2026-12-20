"use client";

import { useMemo, useState } from "react";
import { commandCentreSpend, compareFlatBudgets, flatBudgetChecks, type BudgetProjection } from "./retirement-core";
import "./retirement-spending.css";

type Opening = Omit<BudgetProjection, "spend" | "realReturn"> & {
  key: string; electionLabel: string; capital: number;
};
type Plan<T extends Opening = Opening> = {
  rail: T; spend: number; realReturn: number; targetAge: number; laterCheckAge: number | null;
};
type Tradeoffs<T extends Opening> = Plan<T> & {
  simulationSeed: number; investmentFloor: number; onApply: (spend: number) => void;
  marketPath: (rail: T, mean: number, volatility: number, seed: number, run: number) => number[];
};

const dollars = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });
const money = (n: number) => Math.abs(n) >= .005 && Math.abs(n) < 1 ? cents.format(n) : dollars.format(n);
const delta = (n: number) => Math.abs(n) < .005 ? "No change" : Math.abs(n) < .5 ? "Under $1 change" : (n > 0 ? "+" : "−") + money(Math.abs(n));
const year = (age: number) => (age - 1) + "–" + age;
const agesFor = ({ targetAge, laterCheckAge }: Plan) => laterCheckAge ? [targetAge, laterCheckAge] : [targetAge];
const inputFor = ({ rail, spend, realReturn }: Plan) => ({
  poolA: rail.poolA, poolC: rail.poolC, netPension: rail.netPension, spend, realReturn,
});

export function SpendingSummary(props: Plan & { onInspect?: (age: number) => void }) {
  const { rail, spend, realReturn, onInspect } = props;
  return <section className="spending-summary" aria-label="Budget and investment check">
    <p className="spending-basis"><b>{money(spend)} a year</b> · {rail.key === "A" ? "Rail A" : rail.electionLabel} · {(realReturn * 100).toFixed(2)}% real · Pool C kept invested</p>
    {flatBudgetChecks(inputFor(props), agesFor(props)).map(({ age, detail, first, funded, planned, unpaid, capital }) =>
      <div className="spending-check" key={age}>
        <strong className={first ? "spending-miss" : "spending-paid"}>{first ? "First shortfall at " + year(first) : "Budget funded through " + age}</strong>
        <dl>{[["Planned by " + age, planned], ["Paid by " + age, funded], ["Unfunded", unpaid], ["Invested at " + age, capital]].map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{money(Number(value))}</dd></div>)}</dl>
        <details className="spending-year-detail">
          <summary>Inspect {year(detail.age)}</summary>
          <p>Net PSS of {cents.format(detail.pension)} and {cents.format(detail.draw)} from Pool A paid {cents.format(detail.fundedSpend)} of {cents.format(detail.spend)}.
            {first ? " The unpaid amount was " + cents.format(detail.shortfall) + "." : ""}
            {detail.reinvestment > 0 && " The " + cents.format(detail.reinvestment) + " left over went to Pool C."}</p>
          <p>At age {detail.age}, Pool A held {cents.format(detail.poolA)} and Pool C held {cents.format(detail.poolC)}. The home is excluded.</p>
          {onInspect && <button type="button" className="secondary" onClick={() => onInspect(detail.age)}>See this year in Risk</button>}
        </details>
      </div>)}
  </section>;
}

export function SpendingTradeoffs<T extends Opening>(props: Tradeoffs<T>) {
  const { rail, realReturn, simulationSeed, spend, targetAge, laterCheckAge, investmentFloor, marketPath, onApply } = props;
  const [selection, setSelection] = useState<{ from: number; to: number } | null>(null);
  const draft = selection?.from === spend ? selection.to : null;
  const comparisons = useMemo(() => {
    if (draft === null) return [];
    const paths = Array.from({ length: 600 }, (_, i) => marketPath(rail, realReturn, .12, simulationSeed, i));
    const plan = { rail, realReturn, spend, targetAge, laterCheckAge };
    return compareFlatBudgets(inputFor(plan), draft, agesFor(plan), investmentFloor, paths);
  }, [rail, spend, realReturn, targetAge, laterCheckAge, investmentFloor, marketPath, simulationSeed, draft]);

  return <section className="panel spending-tradeoffs" aria-labelledby="budget-preview-heading">
    <h3 id="budget-preview-heading">What changes if you spend more or less?</h3>
    <p>Try a change to your {money(spend)} annual budget. Your active plan stays in place until you apply the preview.</p>
    <div className="budget-choices">{[-10000, -5000, 5000, 10000].map(change => {
      const next = spend + change;
      return <button type="button" key={change} className="secondary" data-spending-change={change}
        disabled={commandCentreSpend(next) !== next} aria-pressed={draft === next}
        onClick={() => setSelection({ from: spend, to: next })}>{delta(change)}</button>;
    })}</div>
    {draft !== null && <div data-spending-preview="" aria-live="polite">
      <h4>Preview · {money(draft)} a year</h4>
      <p>Both budgets use {(realReturn * 100).toFixed(2)}% real growth with Pool C kept invested. Totals start at 60. An unpaid request can leave the same balance because the money never came out.</p>
      {comparisons.map(({ current, preview, runs }) => {
        const metrics = [
          ["Requested", current.planned, preview.planned],
          ["Actually paid", current.funded, preview.funded],
          ["Unfunded", current.unpaid, preview.unpaid],
          ["Invested", current.capital, preview.capital],
        ] as const;
        return <article key={current.age}>
          <h4>Through age {current.age} · {current.years} years</h4>
          <div className="budget-results">
            <div><b>Budget</b><b>{money(spend)}</b><b>{money(draft)}</b><b>Change</b></div>
            {metrics.map(([label, before, after]) => <div key={label}><span>{label}</span><span>{money(before)}</span><span>{money(after)}</span><strong>{delta(after - before)}</strong></div>)}
          </div>
          <p>First shortfall · Current {current.first ? year(current.first) : "none"} · Preview {preview.first ? year(preview.first) : "none"}</p>
          <p>Of {runs} matching market histories, <b>{current.fundedPaths} currently and {preview.fundedPaths} in the preview</b> paid every year.
            Of those, {current.jointPaths} and {preview.jointPaths} respectively also met the {money(investmentFloor)} investment goal.</p>
        </article>;
      })}
      <div className="budget-choices">
        <button type="button" className="primary" onClick={() => { setSelection(null); onApply(draft); }}>Apply {money(draft)} budget</button>
        <button type="button" className="secondary" onClick={() => setSelection(null)}>Cancel preview</button>
      </div>
    </div>}
    <details>
      <summary>Why other views can show different figures</summary>
      <p>Frontier, Compare and Risk use the same 600 histories at 12% volatility and seed {simulationSeed}. Both rails face the same market returns. The steady return example above uses the same rate every year. To reproduce earlier results, open the V23.16 investment check in Risk.</p>
      <p>Surface shows both withdrawal rules. Here Pool C stays invested. V23 can spend from Pool C, change the budget by age or include a one-off. Check net pension, starting balances, the first spending year and which birthday ends the comparison before comparing results. Market histories illustrate uncertainty and do not predict your personal odds.</p>
    </details>
  </section>;
}
