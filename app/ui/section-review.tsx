import { Badge, SectionHeading } from "./controls";
import { money, pct } from "./format";
import { ledgerEndingAtAge } from "../engine/simulation";
import { EMPTY_CHECKPOINT, forecastForReview, normaliseProjectionBasis, railFor } from "./command-model";
import { type DashboardModel } from "./dashboard-model";

export function renderReview(model: DashboardModel) {
  const {
    reviewChecks, reviewSnapshot, targetAge, spend, realReturn, endCapital, estate, ledger,
    actualReviewAge, actualCheckpoints, captureReview, exportSettings, setActualReviewAge,
    updateActualCheckpoint, updateActualCheckpointNote, setReviewChecks, toggleReviewCheck, railKey,
    homeValue, v23SpendPlanUrl,
  } = model;
  const checklist = [
    ["pss", "Refresh formal PSS estimate", "Confirm pension, lump sum, component split and transfer-balance credit."],
    ["balances", "Update Hostplus and cash balances", "Use actual statement balances before changing contribution settings."],
    ["spending", "Reconcile twelve-month spending", "Replace aspirational bands with observed lifestyle costs."],
    ["tax", "Confirm tax, TBC and NCC rules", "Review thresholds and caps before any transaction."],
    ["estate", "Review beneficiaries and estate documents", "Confirm nominations, will, powers of attorney and intended split."],
    ["risk", "Run downside and sequence tests", "Check floor margin before one-offs or permanent spending increases."],
    ["backup", "Export the new baseline", "Keep the dated JSON with the source statements used for the review."],
  ];
  const completed = checklist.filter(([key]) => reviewChecks[key]).length;
  const priorComparableCapital = reviewSnapshot
    ? ledgerEndingAtAge(railFor(reviewSnapshot.rail, reviewSnapshot.pssElection ?? "60-40", normaliseProjectionBasis(reviewSnapshot.pssProjectionBasis)), reviewSnapshot.spend, reviewSnapshot.realReturn, targetAge, reviewSnapshot.taxYear ?? "2026-27")
    : 0;
  const priorComparableEstate = reviewSnapshot ? priorComparableCapital + reviewSnapshot.homeValue : 0;
  const deltas = reviewSnapshot ? [
    { label: "Annual spending", value: spend - reviewSnapshot.spend, format: money },
    { label: "Real return assumption", value: realReturn - reviewSnapshot.realReturn, format: (value: number) => pct(value, 1) },
    { label: "Target age", value: targetAge - reviewSnapshot.targetAge, format: (value: number) => `${Math.round(value)} years` },
    { label: `Capital @${targetAge} · like-for-like horizon`, value: endCapital - priorComparableCapital, format: money },
    { label: `Gross estate @${targetAge} · incl. home`, value: estate - priorComparableEstate, format: money },
  ] : [];
  const actualReviewRow = ledger.find((row) => row.age === actualReviewAge && !row.isOpening) ?? ledger[1];
  const actualCheckpoint = actualCheckpoints[actualReviewAge] ?? EMPTY_CHECKPOINT;
  const original = actualCheckpoint.baseline;
  const revised = forecastForReview(actualReviewRow);
  const actualComparisons = [
    ["capital", "Investment capital"],
    ["pension", "PSSDB pension received"],
    ["spending", "Lifestyle spending"],
  ] as const;
  return <>
    <SectionHeading eyebrow="Governed update cycle" title="Annual retirement review" copy="Turn a complex model into a repeatable professional process: refresh evidence, compare changes, decide actions and preserve a dated baseline." />
    <section className="review-hero panel">
      <div><Badge tone={completed === checklist.length ? "good" : "warn"}>{completed === checklist.length ? "Review complete" : `${completed} of ${checklist.length} complete`}</Badge><h3>2026–27 baseline review</h3><p>Source baseline: September 2026 PSS election release. Local review data stays on this device and is included in the JSON export.</p></div>
      <div className="review-progress" role="progressbar" aria-valuemin={0} aria-valuemax={checklist.length} aria-valuenow={completed} aria-label={`${completed} of ${checklist.length} review tasks complete`}><i style={{ width: `${completed / checklist.length * 100}%` }} /><span>{Math.round(completed / checklist.length * 100)}%</span></div>
      <div className="review-actions"><button className="primary" onClick={captureReview}>{reviewSnapshot ? "Replace review snapshot" : "Capture current snapshot"}</button><button className="secondary" onClick={exportSettings}>Export settings</button></div>
    </section>
    <section className="panel">
      <div className="panel-head"><div><h3>What changed?</h3><p>{reviewSnapshot ? `Compared with the local snapshot captured ${new Date(reviewSnapshot.capturedAt).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" })}.` : "Capture a snapshot now; future reviews will display the exact changes here."}</p></div><Badge tone="modelled">Device-local comparison</Badge></div>
      {reviewSnapshot ? <div className="delta-grid">{deltas.map((delta) => <article key={delta.label} className={delta.value === 0 ? "neutral" : delta.value > 0 ? "up" : "down"}><span>{delta.label}</span><strong>{delta.value > 0 ? "+" : ""}{delta.format(delta.value)}</strong><small>{delta.value === 0 ? "No change" : "Since captured baseline"}</small></article>)}</div> : <div className="empty-state"><b>No earlier snapshot on this device</b><p>The site will not invent a comparison. Capture the governed current settings when you are ready to start the review cycle.</p></div>}
    </section>
    <section className="panel actual-plan-review">
      <div className="panel-head"><div><h3>Actual versus plan checkpoint</h3><p>Record the confirmed outcome after each planning year. The first entry keeps a copy of the saved forecast, or the forecast at entry when no dated snapshot is available.</p></div><label className="age-select">Planning year<select value={actualReviewAge} onChange={(event) => setActualReviewAge(Number(event.target.value))}>{ledger.filter((row) => !row.isOpening).map((row) => <option key={row.age} value={row.age}>{row.year} · age {row.ageLabel}</option>)}</select></label></div>
      <div className="actual-plan-layout">
        <div className="actual-plan-inputs">
          <label><span>Actual investment capital at year end</span><input inputMode="decimal" type="number" min="0" placeholder={String(Math.round(actualReviewRow.ending))} value={actualCheckpoint.capital ?? ""} onChange={(event) => updateActualCheckpoint("capital", event.target.value)} /><small>Combined Pool A and Pool C; enter a confirmed statement value.</small></label>
          <label><span>Actual PSSDB pension received</span><input inputMode="decimal" type="number" min="0" placeholder={String(Math.round(actualReviewRow.pension))} value={actualCheckpoint.pension ?? ""} onChange={(event) => updateActualCheckpoint("pension", event.target.value)} /><small>Total net amount actually received for that planning year.</small></label>
          <label><span>Actual lifestyle spending</span><input inputMode="decimal" type="number" min="0" placeholder={String(Math.round(actualReviewRow.spend))} value={actualCheckpoint.spending ?? ""} onChange={(event) => updateActualCheckpoint("spending", event.target.value)} /><small>Observed annual spend, not the future spending control.</small></label>
          <label className="actual-plan-note"><span>Review note</span><textarea placeholder="Source, timing or explanation for any variance" value={actualCheckpoint.note} onChange={(event) => updateActualCheckpointNote(event.target.value)} /></label>
        </div>
        <div className="actual-plan-results" aria-live="polite">{actualComparisons.map(([field,label]) => {
          const actual = actualCheckpoint[field];
          const baseline = original?.[field];
          const variance = actual === null || baseline === undefined ? null : actual - baseline;
          return <article key={field} data-review-field={field}>
            <h4>{label}</h4>
            <dl>
              <div><dt>Saved forecast</dt><dd>{baseline===undefined?"Unavailable":money(baseline)}</dd></div>
              <div><dt>Recorded actual</dt><dd>{actual===null?"Not entered":money(actual)}</dd></div>
              <div><dt>Current forecast</dt><dd>{money(revised[field])}</dd></div>
            </dl>
            {variance!==null && <small>{variance>0?"+":""}{money(variance)} vs saved forecast</small>}
          </article>;
        })}</div>
      </div>
      <p className="actual-plan-footnote">{original
        ?`Forecast saved ${new Date(original.capturedAt).toLocaleDateString("en-AU")} ${original.origin==="snapshot"?"in the plan snapshot":"when the first actual was entered"}.`
        :"Earlier actuals can have no saved forecast. Capture a dated plan snapshot before recording future years."} Records are device-local and included in the review export.</p>
    </section>
    <section className="review-grid">
      <div className="panel checklist-panel"><div className="panel-head"><div><h3>Review checklist</h3><p>Complete in order; each task preserves an auditable decision trail.</p></div><button className="text-button" onClick={() => { setReviewChecks({}); localStorage.removeItem("robinson-retirement-review-checks"); }}>Reset</button></div>{checklist.map(([key, label, detail], index) => <label className={reviewChecks[key] ? "done" : ""} key={key}><input type="checkbox" checked={Boolean(reviewChecks[key])} onChange={() => toggleReviewCheck(key)} /><span>{index + 1}</span><div><b>{label}</b><small>{detail}</small></div></label>)}</div>
      <div className="review-side">
        <section className="panel"><div className="panel-head"><div><h3>Command Centre comparison lens</h3><p>Flat assumptions shown here; the detailed V23 spending plan stays independently managed.</p></div><Badge tone={railKey === "A" ? "modelled" : "exact"}>Rail {railKey}</Badge></div><dl className="review-baseline"><div><dt>Flat spending lens</dt><dd>{money(spend)}</dd></div><div><dt>Return</dt><dd>{pct(realReturn, 1)}</dd></div><div><dt>Target</dt><dd>Age {targetAge}</dd></div><div><dt>Home</dt><dd>{money(homeValue)}</dd></div></dl><a className="primary wide-link" href={v23SpendPlanUrl} target="_blank" rel="noreferrer">Review age bands in V23 ↗</a></section>
        <section className="panel source-freshness"><div className="panel-head"><div><h3>Source freshness</h3><p>Inputs that require annual confirmation.</p></div></div>{[["PSS current-basis elections", "1 Sep 2026 · 8.2 / 5 / 2.5 · four options", "Current"], ["PSS prudent-basis elections", "1 & 9 Sep 2026 · 6 / 5 / 3 · four options", "Current"], ["Payroll / CSC salary record", "$138,394 birthday salary", "Current"], ["PSS annual statement", "2026 statement", "Pending reissue"], ["Tax and super caps", "2026–27", "Confirm annually"]].map(([name, date, status]) => <div key={name}><span><b>{name}</b><small>{date}</small></span><Badge tone={status === "Current" ? "good" : "warn"}>{status}</Badge></div>)}</section>
      </div>
    </section>
  </>;
}
