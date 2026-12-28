import { useEffect, useMemo, useRef, useState } from "react";
import { TRANSFER_BALANCE_BUFFER, TRANSFER_BALANCE_CAP } from "../retirement-core";
import type { Rail } from "../retirement-dashboard";
import { Badge } from "./controls";
import { clamp, compactMoney, money, pct } from "./format";
import { MAX_FLAT_SPEND } from "./scenario";
import {
  type PoolPath, poolPath, poolAAtAge, poolACeilingPath, liveSpendBand,
  deadZoneCeiling, solveSpendForPoolA, solveReturnForPoolA, solveSpendAndReturn,
} from "./solver";

type SolveMode = "spend" | "ret" | "head" | "two";

const SOLVE_MODES: { key: SolveMode; label: string; hint: string }[] = [
  { key: "spend", label: "How much can I spend?", hint: "Set the Pool A balance you want at an age. The calculation keeps your current return and estimates annual spending." },
  { key: "ret", label: "What return would I need?", hint: "Set the Pool A balance you want at an age. The calculation keeps your current spending and estimates the return needed." },
  { key: "head", label: "Opening Pool A and pension", hint: "There is a limit on how much can start in your account-based pension. Set a desired opening Pool A at age 60 to compare the available PSS elections." },
  { key: "two", label: "Meet two balance goals", hint: "Keep a first balance and age, then enter a second at a different age. The calculation searches for a spending and return combination to meet both." },
];

export function InverseSolveLab({ rail, spend, realReturn, targetAge, electionOptions, onAdopt }: {
  rail: Rail;
  spend: number;
  realReturn: number;
  targetAge: number;
  electionOptions: { key: string; label: string; grossPension: number; poolA: number }[];
  onAdopt: (next: { spend?: number; realReturn?: number }) => void;
}) {
  const [mode, setMode] = useState<SolveMode>("spend");
  const [age, setAge] = useState(targetAge);
  const [target, setTarget] = useState<number | null>(null);
  const [pin, setPin] = useState<{ age: number; value: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [ageInput, setAgeInput] = useState(String(targetAge));
  const [balanceInput, setBalanceInput] = useState("");
  const [inputError, setInputError] = useState("");
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (mode !== "head") {
      setAge(targetAge);
      setAgeInput(String(targetAge));
      setBalanceInput("");
      setTarget(null);
      setPin(null);
    }
  }, [targetAge]);

  const width = 920;
  const height = 332;
  const pad = { l: 94, r: 30, t: 24, b: 48 };
  const ceiling = useMemo(() => poolACeilingPath(rail, realReturn), [rail, realReturn]);
  const planPath = useMemo(() => poolPath(rail, spend, realReturn), [rail, spend, realReturn]);
  const band = useMemo(() => liveSpendBand(rail, age, realReturn), [rail, age, realReturn]);
  const deadZone = deadZoneCeiling(rail);
  const scale = Math.max(1, ...ceiling.map((row) => row.poolA)) * 1.08;

  const xAge = (value: number) => pad.l + ((clamp(value, 60, 95) - 60) / 35) * (width - pad.l - pad.r);
  const yValue = (value: number) => pad.t + (1 - clamp(value, 0, scale) / scale) * (height - pad.t - pad.b);
  const ageAt = (x: number) => Math.round(clamp(60 + ((x - pad.l) / (width - pad.l - pad.r)) * 35, 61, 95));
  const valueAt = (y: number) => clamp((1 - (y - pad.t) / (height - pad.t - pad.b)) * scale, 0, scale);
  const pathLine = (rows: PoolPath[]) => rows.map((row) => `${xAge(row.age).toFixed(1)},${yValue(row.poolA).toFixed(1)}`).join(" ");
  const ceilingAt = (atAge: number) => ceiling[clamp(atAge - 60, 0, 35)]?.poolA ?? 0;

  const solved = useMemo(() => {
    if (target === null) return null;
    const headroomFactor = rail.grossPension > 0 ? rail.dbSpecialValue / rail.grossPension : 16;
    if (mode === "head") {
      const requiredGross = (TRANSFER_BALANCE_CAP - TRANSFER_BALANCE_BUFFER - target) / headroomFactor;
      const clearing = electionOptions.filter((option) => option.poolA + 0.5 >= target);
      return {
        kind: "head" as const,
        requiredGross,
        clearing,
      };
    }
    const reachable = ceilingAt(age);
    if (target > reachable + 1 && mode === "spend") {
      return {
        kind: "unreachable" as const,
        reachable,
        message: `At your current ${pct(realReturn, 2)} real return, Pool A reaches at most ${money(reachable)} at age ${age} when only the minimum pension withdrawal is taken. Try a lower Pool A goal or explore a different return.`,
      };
    }
    if (mode === "spend") {
      if (target <= 0.5) return { kind: "empty" as const };
      if (target >= reachable - 1) return { kind: "ceiling" as const, reachable };
      const solvedSpend = solveSpendForPoolA(rail, age, target, realReturn);
      return { kind: "spend" as const, spend: solvedSpend, path: poolPath(rail, solvedSpend, realReturn) };
    }
    if (mode === "ret") {
      if (target <= 0.5) return { kind: "empty" as const };
      const solvedReturn = solveReturnForPoolA(rail, age, target, spend);
      const pinnedToEdge = solvedReturn <= -0.0795 || solvedReturn >= 0.2495;
      return { kind: "ret" as const, realReturn: solvedReturn, pinnedToEdge, path: poolPath(rail, spend, solvedReturn) };
    }
    if (!pin) return { kind: "needpin" as const };
    if (age === pin.age) return { kind: "sameage" as const };
    if (target <= 0.5 || pin.value <= 0.5) return { kind: "joint-empty" as const };
    const joint = solveSpendAndReturn(rail, pin, { age, value: target });
    if (!joint.ok) return { kind: "joint-fail" as const, ...joint };
    return { kind: "two" as const, ...joint, path: poolPath(rail, joint.spend, joint.realReturn) };
  }, [mode, target, age, pin, rail, realReturn, spend, electionOptions, ceiling]);

  const exchange = useMemo(() => {
    if (spend <= deadZone) return null;
    const here = poolAAtAge(rail, spend, realReturn, age);
    if (here <= 0.5) return null;
    const richer = solveSpendForPoolA(rail, age, here, realReturn + 0.0025);
    return richer - spend;
  }, [rail, spend, realReturn, age, deadZone]);

  const point = (event: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: ((event.clientX - rect.left) / rect.width) * width,
      y: ((event.clientY - rect.top) / rect.height) * height,
    };
  };

  const applyAt = (x: number, y: number) => {
    const nextAge = mode === "head" ? 60 : ageAt(x);
    const nextTarget = Math.round(valueAt(y));
    setAge(nextAge);
    setAgeInput(String(nextAge));
    setTarget(nextTarget);
    setBalanceInput(String(nextTarget));
    setInputError("");
  };

  const setGoal = (useCurrentPlan = false, keepFirst = false) => {
    const nextAge = mode === "head" ? 60 : Number(ageInput);
    if (mode !== "head" && (!ageInput.trim() || !Number.isInteger(nextAge) || nextAge < 61 || nextAge > 95)) {
      setInputError("Enter a whole age from 61 to 95.");
      return;
    }
    const nextTarget = useCurrentPlan
      ? Math.round(planPath[nextAge - 60]?.poolA ?? 0)
      : Number(balanceInput);
    if ((!useCurrentPlan && !balanceInput.trim()) || !Number.isFinite(nextTarget) || nextTarget < 0 || nextTarget > 10_000_000) {
      setInputError("Enter a Pool A balance from $0 to $10,000,000.");
      return;
    }
    setAge(nextAge);
    setAgeInput(String(nextAge));
    if (keepFirst) {
      setPin({ age: nextAge, value: nextTarget });
      setTarget(null);
      setBalanceInput("");
    } else {
      setTarget(nextTarget);
      setBalanceInput(String(nextTarget));
    }
    setInputError("");
  };

  const handleDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const at = point(event);
    if (!at) return;
    setDragging(true);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer already released */ }
    applyAt(at.x, at.y);
  };

  const handleMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const at = point(event);
    if (at) applyAt(at.x, at.y);
  };

  const endDrag = () => setDragging(false);

  const nudge = (event: React.KeyboardEvent<SVGSVGElement>) => {
    if (target === null) return;
    const step = event.shiftKey ? scale / 20 : scale / 120;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const nextTarget = Math.round(clamp(target + (event.key === "ArrowUp" ? step : -step), 0, scale));
      setTarget(nextTarget);
      setBalanceInput(String(nextTarget));
      event.preventDefault();
    }
    if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && mode !== "head") {
      const nextAge = clamp(age + (event.key === "ArrowRight" ? 1 : -1), 61, 95);
      setAge(nextAge);
      setAgeInput(String(nextAge));
      event.preventDefault();
    }
  };

  const adoptSpend = (value: number) => {
    if (value < 76_000 || value > MAX_FLAT_SPEND) return;
    onAdopt({ spend: Math.round(value) });
  };
  const adoptReturn = (value: number) => {
    if (value < 0.02 || value > 0.075) return;
    onAdopt({ realReturn: Number(value.toFixed(4)) });
  };

  const solvedPath = solved && "path" in solved ? solved.path : null;
  const activeMode = SOLVE_MODES.find((item) => item.key === mode)!;
  const draftAge = mode === "head" ? 60 : Number(ageInput);
  const currentAtDraftAge = Number.isInteger(draftAge) && draftAge >= 60 && draftAge <= 95 ? planPath[draftAge - 60]?.poolA : undefined;

  return <section className="panel solve-lab">
    <div className="panel-head">
      <div>
        <h3>Solve and spend</h3>
        <p>Start with an amount you would like left in Pool A, then explore what your plan would need to reach it. Pool A is your account-based pension investment pool.</p>
      </div>
      <Badge tone="modelled">Explore a goal</Badge>
    </div>
    <div className="instrument-bar" role="group" aria-label="Choose a question">
      <span className="instrument-label">Choose a question</span>
      {SOLVE_MODES.map((item) => <button
        key={item.key}
        type="button"
        className={mode === item.key ? "active" : ""}
        aria-pressed={mode === item.key}
        onClick={() => { if (mode === item.key) return; const nextAge = item.key === "head" ? 60 : targetAge; setMode(item.key); setAge(nextAge); setAgeInput(String(nextAge)); setBalanceInput(""); setTarget(null); setPin(null); setInputError(""); }}
      >{item.label}</button>)}
    </div>
    <p className="solve-question">{activeMode.hint}</p>
    <p className="solve-context">Current plan: {money(spend)} net spending a year · {pct(realReturn, 2)} real return after inflation · Command Centre target age {targetAge} · {rail.electionLabel}. {currentAtDraftAge !== undefined && `Pool A at age ${draftAge}: ${money(currentAtDraftAge)}.`}</p>
    {mode === "two" && <div className="solve-step">
      {pin ? <><b>Step 2 of 2. First goal kept: {money(pin.value)} at age {pin.age}.</b> Enter a second goal at a different age and calculate. <button type="button" className="text-button" onClick={() => { setPin(null); setTarget(null); setBalanceInput(""); }}>Start again</button></>
        : <><b>Step 1 of 2.</b> Enter the first balance and age, then select “Keep first goal”.</>}
    </div>}
    <form className="solve-inputs" onSubmit={(event) => { event.preventDefault(); setGoal(false, mode === "two" && !pin); }}>
      {mode !== "head" && <label>Age for this goal<input type="number" min={61} max={95} step={1} value={ageInput} onChange={(event) => { setAgeInput(event.target.value); setTarget(null); setInputError(""); }} /></label>}
      <label>Desired Pool A balance ($)<input type="number" min={0} max={10_000_000} step={1} inputMode="numeric" value={balanceInput} placeholder={currentAtDraftAge === undefined ? "Enter an amount" : String(Math.round(currentAtDraftAge))} onChange={(event) => { setBalanceInput(event.target.value); setTarget(null); setInputError(""); }} /></label>
      <div className="solve-actions"><button type="submit" className="primary">{mode === "two" && !pin ? "Keep first goal" : "Calculate"}</button><button type="button" className="secondary" onClick={() => setGoal(true)}>Use current plan balance</button></div>
    </form>
    {inputError && <p className="solve-error" role="alert">{inputError}</p>}
    <p className="solve-chart-help">You can also click or drag on the chart to set the age and balance. The grey line shows your current plan; the green line shows a calculated plan. The dashed line shows Pool A with minimum withdrawals at your current return.</p>
    <div className="chart-shell">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="solve-canvas"
        role="application"
        tabIndex={0}
        aria-label={`Pool A trajectory from age 60 to 95. Drag to set a target balance; arrow keys nudge it. Currently solving ${activeMode.label}.`}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={nudge}
      >
        <defs>
          <linearGradient id="solve-reachable" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--blue)" stopOpacity=".18" />
            <stop offset="100%" stopColor="var(--blue)" stopOpacity=".02" />
          </linearGradient>
        </defs>
        {[0, .25, .5, .75, 1].map((fraction) => <g key={fraction}>
          <line x1={pad.l} x2={width - pad.r} y1={yValue(scale * fraction)} y2={yValue(scale * fraction)} stroke="var(--line)" />
          <text x={pad.l - 10} y={yValue(scale * fraction) + 4} textAnchor="end" fontSize="10.5" fill="var(--muted)">{compactMoney(scale * fraction)}</text>
        </g>)}
        {[60, 65, 70, 75, 80, 85, 90, 95].map((tick) => <text key={tick} x={xAge(tick)} y={height - pad.b + 20} textAnchor="middle" fontSize="10.5" fill="var(--muted)">{tick}</text>)}
        <polygon points={`${xAge(60)},${yValue(0)} ${pathLine(ceiling)} ${xAge(95)},${yValue(0)}`} fill="url(#solve-reachable)" />
        <polyline points={pathLine(ceiling)} fill="none" stroke="var(--blue)" strokeWidth="1.5" strokeDasharray="5 4" />
        <polyline points={pathLine(planPath)} fill="none" stroke="var(--muted)" strokeWidth="2" />
        {solvedPath && <polyline points={pathLine(solvedPath)} fill="none" stroke="var(--green)" strokeWidth="2.6" />}
        {band && mode !== "head" && <line x1={xAge(age)} x2={xAge(age)} y1={pad.t} y2={height - pad.b} stroke="var(--muted)" strokeDasharray="3 4" opacity=".6" />}
        {pin && <g>
          <circle cx={xAge(pin.age)} cy={yValue(pin.value)} r="6" fill="none" stroke="var(--violet)" strokeWidth="2" />
          <text x={xAge(pin.age)} y={yValue(pin.value) - 12} textAnchor="middle" fontSize="10.5" fill="var(--violet)">pinned {compactMoney(pin.value)}</text>
        </g>}
        {target !== null && <g>
          <circle cx={xAge(age)} cy={yValue(target)} r="7" fill="var(--green)" stroke="var(--panel)" strokeWidth="2" />
          <text x={xAge(age) + (age > 88 ? -12 : 12)} y={yValue(target) - 10} textAnchor={age > 88 ? "end" : "start"} fontSize="11.5" fill="var(--text)">{money(target)} at {age}</text>
        </g>}
        <text x={pad.l} y={pad.t - 8} fontSize="10.5" fill="var(--blue)">minimum draw at current return</text>
        <g fontSize="10.5">
          <line x1={width - pad.r - 232} x2={width - pad.r - 216} y1={pad.t - 11} y2={pad.t - 11} stroke="var(--muted)" strokeWidth="2" />
          <text x={width - pad.r - 211} y={pad.t - 8} fill="var(--muted)">active plan</text>
          <line x1={width - pad.r - 128} x2={width - pad.r - 112} y1={pad.t - 11} y2={pad.t - 11} stroke="var(--green)" strokeWidth="2.6" />
          <text x={width - pad.r - 107} y={pad.t - 8} fill="var(--green)">solved plan</text>
        </g>
      </svg>
    </div>
    <div className="solve-readout" aria-live="polite">
      {target === null && <p className="solve-prompt">Enter a goal above or choose a point on the chart. Your active plan changes only when you apply a result.</p>}
      {target !== null && target > scale && <p className="solve-prompt">Your entered balance is above the chart's displayed range, so its marker is shown at the top. The calculation uses the amount you entered.</p>}
      {solved?.kind === "unreachable" && <div className="note warn"><b>Unreachable by spending.</b> {solved.message}</div>}
      {solved?.kind === "ceiling" && <div className="note"><b>Several spending amounts lead to this balance.</b> Pool A reaches approximately {money(solved.reachable)} at age {age} when the minimum withdrawal already covers the spending gap. {band ? `At this return, annual spending up to about ${money(band.lo)} produces the same Pool A balance.` : "Changing spending does not identify one answer here."} Any surplus withdrawal goes to Pool C.</div>}
      {solved?.kind === "empty" && <div className="note warn"><b>A zero balance does not identify one answer.</b> Pool A may reach zero before age {age} under many assumptions. Try a positive balance to compare a specific goal.</div>}
      {solved?.kind === "spend" && <div className="solve-kv">
        <div><span>Estimated net spending per year</span><b>{money(solved.spend)}</b><small>{`${solved.spend > spend ? "+" : ""}${money(solved.spend - spend)} compared with your current plan, holding the return at ${pct(realReturn, 2)} real`}</small></div>
        <div><span>Goal at age {age}</span><b>{money(target ?? 0)}</b><small>Pool A balance in today's dollars</small></div>
        <button type="button" className="secondary" disabled={solved.spend < 76_000 || solved.spend > MAX_FLAT_SPEND} onClick={() => adoptSpend(solved.spend)}>
          {solved.spend < 76_000 || solved.spend > MAX_FLAT_SPEND ? `Outside plan range ${money(76_000)}–${money(MAX_FLAT_SPEND)}` : "Apply this spending to my plan"}
        </button>
      </div>}
      {solved?.kind === "ret" && <div className="solve-kv">
        <div><span>Real return required</span><b>{solved.pinnedToEdge ? "No solution" : pct(solved.realReturn, 2)}</b><small>{solved.pinnedToEdge ? "Not reachable inside −8% to 25% real" : `holding ${money(spend)} a year`}</small></div>
        <div><span>Against your plan</span><b>{solved.pinnedToEdge ? "—" : `${solved.realReturn > realReturn ? "+" : ""}${((solved.realReturn - realReturn) * 100).toFixed(2)} pts`}</b><small>active assumption {pct(realReturn, 1)} real</small></div>
        <button type="button" className="secondary" disabled={solved.pinnedToEdge || solved.realReturn < 0.02 || solved.realReturn > 0.075} onClick={() => adoptReturn(solved.realReturn)}>
          {!solved.pinnedToEdge && solved.realReturn >= 0.02 && solved.realReturn <= 0.075 ? "Apply this return to my plan" : "Plan return range is 2%–7.5% real"}
        </button>
      </div>}
      {solved?.kind === "head" && <>
        <div className="solve-kv">
          <div><span>Desired opening Pool A</span><b>{money(target ?? 0)}</b><small>at age 60</small></div>
          <div><span>Indicative gross pension limit</span><b>{target === 0 ? "Not needed for a $0 goal" : solved.requiredGross >= 0 ? money(solved.requiredGross) : "Above the modelled cap"}</b><small>For a positive balance, this is the headroom test using the model's cap and buffer. Your current gross pension is {money(rail.grossPension)}.</small></div>
        </div>
        <div className={solved.clearing.length ? "note" : "note warn"}>
          <b>{solved.clearing.length ? `${solved.clearing.length} modelled election${solved.clearing.length > 1 ? "s meet" : " meets"} this opening goal.` : "None of the modelled elections meets this opening goal."}</b>{" "}
          These comparisons use each election's own pension and available capital. Changing an election can change both your pension and your lump sum. {rail.key === "A" && "The options below use the selected Rail B provider basis; your current Rail A is a historical comparison."}
          <div className="solve-elections">{electionOptions.map((option) => <div key={option.key}><b>{option.label}</b><span>Opening Pool A {money(option.poolA)} · gross pension {money(option.grossPension)} / year {option.poolA + 0.5 >= (target ?? 0) ? "· meets goal" : "· below goal"}</span></div>)}</div>
          Review the full pension, lump sum and Pool C together in PSS &amp; three pools before choosing an election.
        </div>
      </>}
      {solved?.kind === "needpin" && <p className="solve-prompt">Keep this first goal above, then choose your second balance and age.</p>}
      {solved?.kind === "sameage" && <div className="note warn">Choose a different age for the second goal. Two goals at the same age cannot identify a spending and return combination.</div>}
      {solved?.kind === "joint-empty" && <div className="note warn">Choose positive balances for both goals. A zero balance can mean Pool A ran out earlier, so it does not identify a unique combination.</div>}
      {solved?.kind === "joint-fail" && <div className="note warn">
        <b>No combination found in the search.</b> The first goal is {money(pin?.value ?? 0)} at age {pin?.age}; the second is {money(target ?? 0)} at age {age}. {solved.sampled > 0 ? `For ${solved.sampled} sampled spending levels that met the first goal, the second balance ranged from ${money(solved.min)} to ${money(solved.max)}.` : "The search found no sampled spending level that met the first goal within its return range."} Try changing one goal. The search samples combinations and can miss a narrow solution.
      </div>}
      {solved?.kind === "two" && <div className="solve-kv">
        <div><span>Estimated net spending per year</span><b>{money(solved.spend)}</b><small>for both balance goals</small></div>
        <div><span>Real return needed</span><b>{pct(solved.realReturn, 2)}</b><small>after inflation, held constant</small></div>
        <button type="button" className="secondary" disabled={solved.spend < 76_000 || solved.spend > MAX_FLAT_SPEND || solved.realReturn < 0.02 || solved.realReturn > 0.075} onClick={() => onAdopt({ spend: Math.round(solved.spend), realReturn: Number(solved.realReturn.toFixed(4)) })}>{solved.spend < 76_000 || solved.spend > MAX_FLAT_SPEND || solved.realReturn < 0.02 || solved.realReturn > 0.075 ? "Outside the plan control ranges" : "Apply both to my plan"}</button>
      </div>}
      {mode !== "head" && <details className="solve-details"><summary>More about the spending range and minimum withdrawals</summary><div className="solve-facts">
        <div><span>Spending range affecting Pool A at {age}</span><b>{band && band.hi - band.lo > 1 ? `${money(band.lo)} – ${money(band.hi)}` : "No range found"}</b><small>{band && band.hi - band.lo > 1 ? "At the current return, Pool A changes across this estimated annual spending range." : "There is no distinct positive Pool A range at this age under these assumptions."}</small></div>
        <div><span>Starting minimum-draw threshold</span><b>{money(deadZone)}</b><small>At the start, spending below this amount is covered by pension and the minimum Pool A withdrawal. A lower spend can leave more to reinvest in Pool C.</small></div>
        <div><span>Effect of a higher return</span><b>{exchange === null ? "Not available here" : `${money(exchange)}/yr`}</b><small>Estimated extra annual spend with a return 0.25 percentage points higher, while retaining the current Pool A balance at age {age}.</small></div>
      </div></details>}
    </div>
    <div className="note"><b>How to interpret this:</b> Results use the same annual model as the Lab, with flat net spending in today's dollars and a constant return after inflation. Pool A is one part of your investments; check Pool C and any spending shortfall in the Lab too. The return is an assumption, not a forecast. Applying a result updates the shared Command Centre plan, while your V23 age-band plan stays separate.</div>
  </section>;
}
