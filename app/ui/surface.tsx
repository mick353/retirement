import { useEffect, useMemo, useRef, useState } from "react";
import { calculateFlatRetirementLedger as calculateCanonicalFlatRetirementLedger, POOL_C_MODELLED_DRAG as POOL_C_DRAG } from "../retirement-core";
import type { Rail, Theme } from "../retirement-dashboard";
import { Badge } from "./controls";
import { clamp, compactMoney, money, pct, themeInk } from "./format";

type SurfaceMetric = "total-target" | "poolA-target" | "poolC-target" | "poolA-95" | "exhaustion" | "poolC-95";

const SURFACE_METRICS: { key: SurfaceMetric; label: string; unit: string }[] = [
  { key: "total-target", label: "Modelled investments at target age", unit: "$" },
  { key: "poolA-target", label: "Pool A at target age", unit: "$" },
  { key: "poolC-target", label: "Pool C at target age", unit: "$" },
  { key: "exhaustion", label: "Age Pool A runs out", unit: "age" },
  { key: "poolA-95", label: "Pool A at 95", unit: "$" },
  { key: "poolC-95", label: "Pool C at 95", unit: "$" },
];

const SURFACE_COLUMNS = 116;
const SURFACE_ROWS = 70;
const SURFACE_SPEND_LOW = 76_000;
const SURFACE_SPEND_HIGH = 200_000;
const SURFACE_RETURN_LOW = 0.02;
const SURFACE_RETURN_HIGH = 0.075;

function surfaceProjection(rail: Rail, spend: number, realReturn: number, targetAge: number, drawPoolCForShortfall = true) {
  const rows = calculateCanonicalFlatRetirementLedger({
    poolA: rail.poolA, poolC: rail.poolC, netPension: rail.netPension,
    spend, realReturn, poolCDrag: POOL_C_DRAG, startAge: 60, endAge: 95, drawPoolCForShortfall,
  });
  const target = rows[clamp(Math.round(targetAge) - 60, 0, 35)];
  const final = rows[35];
  const exhaustion = rows.find((row) => row.poolA <= 0.5);
  let firstShortfallAge: number | null = null;
  let poolCDrawn = 0;
  let funded = 0;
  let unfunded = 0;
  for (const row of rows) {
    if (firstShortfallAge === null && row.shortfall >= 0.01) firstShortfallAge = row.age;
    if (row.age > target.age) continue;
    poolCDrawn += row.poolCDraw ?? 0;
    funded += row.fundedSpend;
    unfunded += row.shortfall;
  }
  return {
    poolA: target.poolA, poolC: target.poolC, total: target.ending,
    poolA95: final.poolA, poolC95: final.poolC,
    firstShortfallAge, poolCDrawn, funded, unfunded,
    exhaustionAge: exhaustion?.age ?? null,
  };
}

function SurfaceWithdrawalComparison({ age, spend, withReserveDraw, withoutReserveDraw }: {
  age: number;
  spend: number;
  withReserveDraw: ReturnType<typeof surfaceProjection>;
  withoutReserveDraw: ReturnType<typeof surfaceProjection>;
}) {
  const policies = [
    { title: "Use Pool C to cover gaps", rule: "Chart rule. The pension and Pool A pay first, then Pool C covers any gap it can.", result: withReserveDraw },
    { title: "Keep Pool C in reserve", rule: "Lab rule. Spending comes from the pension and Pool A. Pool C stays invested.", result: withoutReserveDraw },
  ];
  return <div className="surface-policy-comparison" role="group" aria-label={`Withdrawal rules through age ${age}`}>
    <p>Same target of {money(spend)} a year. Spending figures cover age 60 to {age} in today's dollars.</p>
    <div className="surface-policy-grid">
      {policies.map(({ title, rule, result }) => {
        const gapAge = result.firstShortfallAge;
        const hasGap = gapAge !== null && gapAge <= age;
        return <section className="surface-policy" key={title}>
          <h4>{title}</h4>
          <p>{rule}</p>
          <p className={hasGap ? "surface-funding warn" : "surface-funding"}>{hasGap ? `Spending shortfall starts at age ${gapAge}` : `Full spending funded through age ${age}`}</p>
          <dl>
            <div><dt>Spending actually funded</dt><dd>{money(result.funded)}</dd></div>
            <div><dt>Spending left unfunded</dt><dd>{money(result.unfunded)}</dd></div>
            <div><dt>Withdrawn from Pool C</dt><dd>{money(result.poolCDrawn)}</dd></div>
            <div><dt>Investments left at age {age}</dt><dd>{money(result.total)}</dd></div>
          </dl>
          <p>Pool A {money(result.poolA)} + Pool C {money(result.poolC)}</p>
        </section>;
      })}
    </div>
  </div>;
}

export function DecisionSurface({ rail, spend, realReturn, targetAge, theme, onAdopt, draftUrl }: {
  rail: Rail;
  spend: number;
  realReturn: number;
  targetAge: number;
  theme: Theme;
  onAdopt: (next: { spend: number; realReturn: number }) => void;
  draftUrl?: (next: { spend: number; realReturn: number }) => string;
}) {
  const [metric, setMetric] = useState<SurfaceMetric>("total-target");
  const [selected, setSelected] = useState<{ spend: number; realReturn: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setSelected(null); }, [spend, realReturn, targetAge, rail.key, rail.electionKey, rail.poolA, rail.poolC, rail.netPension]);

  const spendAt = (column: number) => SURFACE_SPEND_LOW + (SURFACE_SPEND_HIGH - SURFACE_SPEND_LOW) * (column / (SURFACE_COLUMNS - 1));
  const returnAt = (row: number) => SURFACE_RETURN_LOW + (SURFACE_RETURN_HIGH - SURFACE_RETURN_LOW) * (row / (SURFACE_ROWS - 1));

  /* 8,120 live ledgers. One pass produces every metric, so switching metric
     or hovering never recomputes the plane. */
  const grid = useMemo(() => {
    const cells = SURFACE_COLUMNS * SURFACE_ROWS;
    const totalTarget = new Float64Array(cells);
    const poolATarget = new Float64Array(cells);
    const poolCTarget = new Float64Array(cells);
    const poolA95 = new Float64Array(cells);
    const exhaustion = new Float64Array(cells);
    const poolC95 = new Float64Array(cells);
    const firstShortfallAge = new Uint8Array(cells);
    for (let row = 0; row < SURFACE_ROWS; row += 1) {
      const candidateReturn = returnAt(row);
      for (let column = 0; column < SURFACE_COLUMNS; column += 1) {
        const result = surfaceProjection(rail, Math.round(spendAt(column) / 1_000) * 1_000, Number(candidateReturn.toFixed(4)), targetAge);
        const index = row * SURFACE_COLUMNS + column;
        poolATarget[index] = result.poolA;
        poolCTarget[index] = result.poolC;
        totalTarget[index] = result.total;
        poolA95[index] = result.poolA95;
        poolC95[index] = result.poolC95;
        exhaustion[index] = result.exhaustionAge ?? 96;
        firstShortfallAge[index] = result.firstShortfallAge ?? 96;
      }
    }
    return { totalTarget, poolATarget, poolCTarget, poolA95, exhaustion, poolC95, firstShortfallAge };
  }, [rail, targetAge]);

  const series = metric === "total-target" ? grid.totalTarget
    : metric === "poolA-target" ? grid.poolATarget
      : metric === "poolC-target" ? grid.poolCTarget
        : metric === "poolA-95" ? grid.poolA95
          : metric === "exhaustion" ? grid.exhaustion : grid.poolC95;
  const fundingAge = metric.endsWith("-95") ? 95 : targetAge;
  const peak = useMemo(() => {
    let max = 0;
    for (let i = 0; i < series.length; i += 1) {
      if (grid.firstShortfallAge[i] > fundingAge && series[i] > max) max = series[i];
    }
    return max || 1;
  }, [series, grid.firstShortfallAge, fundingAge]);
  const current = useMemo(() => surfaceProjection(rail, spend, realReturn, targetAge), [rail, spend, realReturn, targetAge]);
  const reserveOnly = useMemo(() => surfaceProjection(rail, spend, realReturn, targetAge, false), [rail, spend, realReturn, targetAge]);
  const alternative = useMemo(() => selected ? surfaceProjection(rail, selected.spend, selected.realReturn, targetAge) : null, [rail, selected, targetAge]);
  const alternativeReserveOnly = useMemo(() => selected ? surfaceProjection(rail, selected.spend, selected.realReturn, targetAge, false) : null, [rail, selected, targetAge]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const cssWidth = Math.max(240, wrap.clientWidth);
    const cssHeight = Math.round(clamp(cssWidth * 0.46, 240, 420));
    canvas.width = Math.round(cssWidth * ratio);
    canvas.height = Math.round(cssHeight * ratio);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, cssWidth, cssHeight);

    const padLeft = 64;
    const padBottom = 34;
    const padTop = 14;
    const padRight = 26;
    const plotWidth = cssWidth - padLeft - padRight;
    const plotHeight = cssHeight - padTop - padBottom;
    const ink = themeInk(wrap, "--muted", "#87a0c5");
    const lineInk = themeInk(wrap, "--line", "rgba(92,137,220,.2)");
    const textInk = themeInk(wrap, "--text", "#e3ecff");
    // Annotations sit on top of the ramp, so they need the opposite ink to the page.
    const markInk = theme === "light" ? "rgba(13,22,40,.88)" : "rgba(255,255,255,.9)";
    // A phone-width plane cannot carry the full annotations without clipping.
    const compact = cssWidth < 560;

    const tile = document.createElement("canvas");
    tile.width = SURFACE_COLUMNS;
    tile.height = SURFACE_ROWS;
    const tileContext = tile.getContext("2d");
    if (!tileContext) return;
    const image = tileContext.createImageData(SURFACE_COLUMNS, SURFACE_ROWS);
    for (let row = 0; row < SURFACE_ROWS; row += 1) {
      for (let column = 0; column < SURFACE_COLUMNS; column += 1) {
        const index = row * SURFACE_COLUMNS + column;
        const pixel = ((SURFACE_ROWS - 1 - row) * SURFACE_COLUMNS + column) * 4;
        if (grid.firstShortfallAge[index] <= fundingAge) {
          image.data.set([99, 109, 125, 255], pixel);
          continue;
        }
        const value = series[index];
        // Most of the plane sits near zero, so a square-root ramp is the one
        // that keeps the mid-range legible instead of flooding it with one colour.
        const share = metric === "exhaustion"
          ? clamp((value - 61) / 35, 0, 1)
          : Math.sqrt(clamp(value / peak, 0, 1));
        // Low sits in the danger red, mid in amber, high in the plan green.
        const red = share < 0.5 ? 255 : Math.round(255 - (share - 0.5) * 2 * 184);
        const green = share < 0.5 ? Math.round(114 + share * 2 * 55) : Math.round(169 + (share - 0.5) * 2 * 45);
        const blue = share < 0.5 ? Math.round(140 - share * 2 * 60) : Math.round(80 + (share - 0.5) * 2 * 80);
        // Rows are drawn bottom-up: low return belongs at the bottom of the plot.
        image.data[pixel] = red;
        image.data[pixel + 1] = green;
        image.data[pixel + 2] = blue;
        image.data[pixel + 3] = 235;
      }
    }
    tileContext.putImageData(image, 0, 0);
    context.imageSmoothingEnabled = true;
    context.drawImage(tile, padLeft, padTop, plotWidth, plotHeight);

    const xOf = (value: number) => padLeft + ((value - SURFACE_SPEND_LOW) / (SURFACE_SPEND_HIGH - SURFACE_SPEND_LOW)) * plotWidth;
    const yOf = (value: number) => padTop + (1 - (value - SURFACE_RETURN_LOW) / (SURFACE_RETURN_HIGH - SURFACE_RETURN_LOW)) * plotHeight;

    context.font = "10.5px Arial, Helvetica, sans-serif";
    context.strokeStyle = lineInk;
    context.fillStyle = ink;
    context.textAlign = "right";
    for (let step = 2; step <= 7; step += 1) {
      const y = yOf(step / 100);
      context.beginPath();
      context.moveTo(padLeft, y);
      context.lineTo(padLeft + plotWidth, y);
      context.stroke();
      context.fillText(`${step}%`, padLeft - 8, y + 3.5);
    }
    context.textAlign = "center";
    for (let value = 80_000; value <= SURFACE_SPEND_HIGH; value += compact ? 40_000 : 20_000) {
      context.fillText(compactMoney(value), xOf(value), cssHeight - padBottom + 16);
    }
    context.fillText("Flat net annual spend", padLeft + plotWidth / 2, cssHeight - 6);
    context.textAlign = "left";
    context.fillText("real return", 4, padTop - 2);

    // Iso-lines: where the measure holds a constant value across the plane.
    context.fillStyle = "rgba(10,18,32,.5)";
    [0.2, 0.4, 0.6, 0.8].forEach((level) => {
      const threshold = metric === "exhaustion" ? 61 + level * 35 : peak * level * level;
      for (let row = 0; row < SURFACE_ROWS; row += 1) {
        for (let column = 1; column < SURFACE_COLUMNS; column += 1) {
          if (grid.firstShortfallAge[row * SURFACE_COLUMNS + column] <= fundingAge ||
              grid.firstShortfallAge[row * SURFACE_COLUMNS + column - 1] <= fundingAge) continue;
          const left = series[row * SURFACE_COLUMNS + column - 1];
          const right = series[row * SURFACE_COLUMNS + column];
          if ((left - threshold) * (right - threshold) > 0) continue;
          context.fillRect(xOf(spendAt(column)) - 0.75, yOf(returnAt(row)) - 0.75, 1.5, 1.5);
        }
      }
    });

    // The horizontal line keeps the current plan's assumed return visible.
    context.strokeStyle = markInk;
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(padLeft, yOf(realReturn));
    context.lineTo(padLeft + plotWidth, yOf(realReturn));
    context.stroke();
    context.fillStyle = markInk;
    context.textAlign = "left";
    context.fillText("YOUR CURRENT RETURN", padLeft + 8, yOf(realReturn) - 7);

    // The active plan.
    if (spend >= SURFACE_SPEND_LOW && spend <= SURFACE_SPEND_HIGH) {
      context.strokeStyle = textInk;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(xOf(spend), yOf(realReturn), 7, 0, Math.PI * 2);
      context.stroke();
    }
    if (selected) {
      context.strokeStyle = "#17263b";
      context.fillStyle = "#ffffff";
      context.lineWidth = 2;
      context.beginPath();
      context.arc(xOf(selected.spend), yOf(selected.realReturn), 5, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }
    context.lineWidth = 1;
  }, [series, peak, metric, realReturn, spend, selected, theme, grid.firstShortfallAge, fundingAge]);

  const locate = (event: { clientX: number; clientY: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const padLeft = 64;
    const padBottom = 34;
    const padTop = 14;
    const padRight = 26;
    const plotWidth = rect.width - padLeft - padRight;
    const plotHeight = rect.height - padTop - padBottom;
    const x = event.clientX - rect.left - padLeft;
    const y = event.clientY - rect.top - padTop;
    if (x < 0 || y < 0 || x > plotWidth || y > plotHeight) return null;
    const column = clamp(Math.round((x / plotWidth) * (SURFACE_COLUMNS - 1)), 0, SURFACE_COLUMNS - 1);
    const row = clamp(Math.round((1 - y / plotHeight) * (SURFACE_ROWS - 1)), 0, SURFACE_ROWS - 1);
    return { spend: Math.round(spendAt(column) / 1_000) * 1_000, realReturn: Number(returnAt(row).toFixed(4)) };
  };

  const activeMetric = SURFACE_METRICS.find((item) => item.key === metric)!;
  const metricLabel = (item: (typeof SURFACE_METRICS)[number]) => item.key.endsWith("-target") ? item.label.replace("target age", `age ${targetAge}`) : item.label;
  const alternativeValue = alternative && (metric === "total-target" ? money(alternative.total)
    : metric === "poolA-target" ? money(alternative.poolA)
      : metric === "poolC-target" ? money(alternative.poolC)
        : metric === "poolA-95" ? money(alternative.poolA95)
          : metric === "poolC-95" ? money(alternative.poolC95)
            : alternative.exhaustionAge === null ? "After age 95" : `Age ${alternative.exhaustionAge}`);

  return <section className="panel decision-surface">
    <div className="panel-head">
      <div>
        <h3>Your investments at age {targetAge}</h3>
        <p>Compare how much of your budget is funded and how much is left invested under each withdrawal rule.</p>
      </div>
      <Badge tone="modelled">Modelled in today's dollars</Badge>
    </div>
    <div className="surface-current" role="group" aria-label="Current plan investment balances">
      <p><b>Current plan</b> · {money(spend)} net spending a year · {pct(realReturn, 2)} real return after inflation · target age {targetAge}</p>
      <SurfaceWithdrawalComparison age={targetAge} spend={spend} withReserveDraw={current} withoutReserveDraw={reserveOnly} />
    </div>
    <p className="surface-explanation">Pool A is your account-based pension balance. Pool C is your modelled investment reserve outside super. Investments left are the two balances after withdrawals, with your home shown separately.</p>
    <div className="instrument-bar" role="group" aria-label="Surface metric">
      <span className="instrument-label">Colour the chart by</span>
      {SURFACE_METRICS.slice(0, 4).map((item) => <button key={item.key} type="button" className={metric === item.key ? "active" : ""} aria-pressed={metric === item.key} onClick={() => setMetric(item.key)}>{metricLabel(item)}</button>)}
    </div>
    <details className="surface-other-ages"><summary>Other views at age 95</summary><div className="instrument-bar" role="group" aria-label="Other surface metrics">{SURFACE_METRICS.slice(4).map((item) => <button key={item.key} type="button" className={metric === item.key ? "active" : ""} aria-pressed={metric === item.key} onClick={() => setMetric(item.key)}>{metricLabel(item)}</button>)}</div></details>
    <p className="surface-explanation"><b>The chart uses Pool C to cover spending gaps.</b> Yearly spending increases to the right and assumed return increases upwards. Tap a point to see both withdrawal rules below the chart.</p>
    <div className="surface-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="surface-canvas"
        role="application"
        tabIndex={0}
        aria-label={`Chart of ${metricLabel(activeMetric)} across spending and real return. Tap to select an alternative, or use arrow keys to adjust one. Applying it is a separate button.`}
        onClick={(event) => { const at = locate(event); if (at) setSelected(at); }}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
          event.preventDefault();
          const base = selected ?? { spend: clamp(spend, SURFACE_SPEND_LOW, SURFACE_SPEND_HIGH), realReturn: clamp(realReturn, SURFACE_RETURN_LOW, SURFACE_RETURN_HIGH) };
          const nextSpend = base.spend + (event.key === "ArrowRight" ? 1_000 : event.key === "ArrowLeft" ? -1_000 : 0);
          const nextReturn = base.realReturn + (event.key === "ArrowUp" ? 0.0025 : event.key === "ArrowDown" ? -0.0025 : 0);
          setSelected({ spend: clamp(nextSpend, SURFACE_SPEND_LOW, SURFACE_SPEND_HIGH), realReturn: Number(clamp(nextReturn, SURFACE_RETURN_LOW, SURFACE_RETURN_HIGH).toFixed(4)) });
        }}
      />
    </div>
    <div className="surface-scale"><span>{metric === "exhaustion" ? "Runs out earlier" : "Lower balance"}</span><i aria-hidden="true" /><span>{metric === "exhaustion" ? "Runs out later or after 95" : "Higher balance"}</span></div>
    <p className="surface-explanation"><span className="surface-unfunded-key" aria-hidden="true" /> Grey means a spending shortfall by age {fundingAge}, even after drawing on both pools.</p>
    {(spend < SURFACE_SPEND_LOW || spend > SURFACE_SPEND_HIGH) && <p className="surface-explanation">Your current spending is outside the chart's {money(SURFACE_SPEND_LOW)}–{money(SURFACE_SPEND_HIGH)} range, so its circle is not shown. The current-plan values above still use your actual setting.</p>}
    {selected && alternative && alternativeReserveOnly ? <div className="surface-alternative" aria-live="polite">
      <p><b>Selected alternative</b> · {money(selected.spend)} per year · {pct(selected.realReturn, 2)} real return</p>
      {metric !== "total-target" && <p>Chart result · {metricLabel(activeMetric)} · <b>{alternativeValue}</b>{metric.endsWith("-95") && alternative.firstShortfallAge !== null && ` · Spending shortfall starts at age ${alternative.firstShortfallAge}`}</p>}
      <SurfaceWithdrawalComparison age={targetAge} spend={selected.spend} withReserveDraw={alternative} withoutReserveDraw={alternativeReserveOnly} />
      <p className="surface-explanation"><b>Before applying:</b> Command Centre uses the reserve rule shown above. Open a draft in V23 to try spending from Pool C.</p>
      <div className="surface-actions"><button type="button" className="primary" onClick={() => { onAdopt(selected); setSelected(null); }}>Apply spending and return</button>
        {draftUrl && <a className="secondary" href={draftUrl(selected)} target="_blank" rel="noreferrer">Review a Pool C draw in V23</a>}
        <button type="button" className="secondary" onClick={() => setSelected(null)}>Clear selection</button></div>
    </div> : <p className="surface-explanation">Select a point to see an alternative here. Your current plan is shown above without selecting anything.</p>}
    <div className="note">Both projections assume steady returns, flat annual spending and a {pct(POOL_C_DRAG, 2)} annual drag on Pool C. Applying an alternative updates your shared spending and return settings. Lab uses the reserve rule shown above.</div>
  </section>;
}
