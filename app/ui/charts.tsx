import { useState } from "react";
import type { monteCarloFan } from "../engine/simulation";
import { clamp, compactMoney, money } from "./format";

export function LineChart({ labels, series, height = 280 }: { labels: (string | number)[]; series: { name: string; values: number[]; color: string }[]; height?: number }) {
  const width = 920;
  const pad = { l: 78, r: 26, t: 28, b: 50 };
  const values = series.flatMap((s) => s.values).filter(Number.isFinite);
  const max = Math.max(...values, 1) * 1.08;
  const min = Math.min(0, ...values);
  const x = (i: number) => pad.l + (i / Math.max(1, labels.length - 1)) * (width - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - min) / Math.max(1, max - min)) * (height - pad.t - pad.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <div className="chart-shell" role="img" aria-label={`${series.map((s) => s.name).join(", ")} chart`}>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        {ticks.map((t) => {
          const yy = pad.t + t * (height - pad.t - pad.b);
          const val = max - t * (max - min);
          return <g key={t}><line x1={pad.l} y1={yy} x2={width - pad.r} y2={yy} className="chart-grid" /><text x={pad.l - 12} y={yy + 4} textAnchor="end" className="chart-label">{compactMoney(val)}</text></g>;
        })}
        {labels.map((label, i) => (i % Math.max(1, Math.ceil(labels.length / 7)) === 0 || i === labels.length - 1) ? <text key={`${label}-${i}`} x={x(i)} y={height - 15} textAnchor="middle" className="chart-label">{label}</text> : null)}
        {series.map((s) => {
          const points = s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
          return <g key={s.name}><polyline points={points} fill="none" stroke={s.color} strokeWidth="4" vectorEffect="non-scaling-stroke" /><g>{s.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="4.5" fill={s.color} vectorEffect="non-scaling-stroke"><title>{`${s.name}, ${labels[i]}: ${money(v)}`}</title></circle>)}</g></g>;
        })}
      </svg>
      <div className="chart-legend">{series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>
    </div>
  );
}


export function FanChart({ fan, targetAge }: { fan: ReturnType<typeof monteCarloFan>; targetAge: number }) {
  const width = 920;
  const height = 330;
  const pad = { l: 78, r: 24, t: 24, b: 46 };
  const max = Math.max(...fan.p90, 1) * 1.08;
  const x = (index: number) => pad.l + (index / Math.max(1, fan.ages.length - 1)) * (width - pad.l - pad.r);
  const y = (value: number) => pad.t + (1 - value / max) * (height - pad.t - pad.b);
  const area = (upper: number[], lower: number[]) => [
    ...upper.map((value, index) => `${x(index)},${y(value)}`),
    ...lower.map((value, index) => `${x(lower.length - 1 - index)},${y(lower[lower.length - 1 - index])}`),
  ].join(" ");
  const median = fan.p50.map((value, index) => `${x(index)},${y(value)}`).join(" ");
  const targetIndex = clamp(targetAge - 60, 0, fan.ages.length - 1);
  const [selectedIndex, setSelectedIndex] = useState(targetIndex);
  const selected = {
    age: fan.ages[selectedIndex],
    p10: fan.p10[selectedIndex],
    p25: fan.p25[selectedIndex],
    p50: fan.p50[selectedIndex],
    p75: fan.p75[selectedIndex],
    p90: fan.p90[selectedIndex],
  };
  const selectIndex = (index: number) => setSelectedIndex(clamp(index, 0, fan.ages.length - 1));
  const selectFromChartPosition = (clientX: number, element: SVGRectElement) => {
    const rect = element.getBoundingClientRect();
    const viewX = (clientX - rect.left) / Math.max(1, rect.width) * width;
    selectIndex(Math.round((viewX - pad.l) / Math.max(1, width - pad.l - pad.r) * (fan.ages.length - 1)));
  };
  return (
    <div className="chart-shell fan-chart">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        {[0, .25, .5, .75, 1].map((tick) => {
          const yy = pad.t + tick * (height - pad.t - pad.b);
          return <g key={tick}><line x1={pad.l} y1={yy} x2={width - pad.r} y2={yy} className="chart-grid" /><text x={pad.l - 12} y={yy + 4} textAnchor="end" className="chart-label">{compactMoney(max * (1 - tick))}</text></g>;
        })}
        <polygon points={area(fan.p90, fan.p10)} className="fan-band fan-outer" />
        <polygon points={area(fan.p75, fan.p25)} className="fan-band fan-inner" />
        <polyline points={median} className="fan-median" />
        <line x1={x(targetIndex)} y1={pad.t} x2={x(targetIndex)} y2={height - pad.b} className="fan-target" />
        <circle cx={x(targetIndex)} cy={y(fan.p50[targetIndex])} r="6" className="fan-target-dot"><title>{`Median at age ${targetAge}: ${money(fan.p50[targetIndex])}`}</title></circle>
        <line x1={x(selectedIndex)} y1={pad.t} x2={x(selectedIndex)} y2={height - pad.b} className="fan-inspector-line" />
        <circle cx={x(selectedIndex)} cy={y(selected.p50)} r="5" className="fan-inspector-dot" />
        {fan.ages.map((age, index) => age % 5 === 0 || age === 95 ? <text key={age} x={x(index)} y={height - 14} textAnchor="middle" className="chart-label">{age}</text> : null)}
        <rect x={pad.l} y={pad.t} width={width - pad.l - pad.r} height={height - pad.t - pad.b} className="fan-hit-area" role="slider" tabIndex={0} aria-label="Capital simulation year inspector" aria-valuemin={fan.ages[0]} aria-valuemax={fan.ages[fan.ages.length - 1]} aria-valuenow={selected.age} aria-valuetext={`Age ${selected.age}: median ${money(selected.p50)}, 10th to 90th percentile ${money(selected.p10)} to ${money(selected.p90)}`} onClick={(event) => selectFromChartPosition(event.clientX, event.currentTarget)} onKeyDown={(event) => { if (event.key === "ArrowLeft" || event.key === "ArrowDown") { event.preventDefault(); selectIndex(selectedIndex - 1); } if (event.key === "ArrowRight" || event.key === "ArrowUp") { event.preventDefault(); selectIndex(selectedIndex + 1); } if (event.key === "Home") { event.preventDefault(); selectIndex(0); } if (event.key === "End") { event.preventDefault(); selectIndex(fan.ages.length - 1); } }}><title>Click or tap a year for exact percentile figures. With keyboard focus, use the arrow keys.</title></rect>
      </svg>
      <div className="chart-legend"><span><i className="legend-outer" />P10–P90</span><span><i className="legend-inner" />P25–P75</span><span><i className="legend-median" />Median</span><span><i className="legend-target" />Age {targetAge}</span></div>
      <div className="fan-inspector" aria-live="polite">
        <div className="fan-inspector-heading"><span>Selected year</span><b>Age {selected.age}</b><small>{selectedIndex === targetIndex ? "Selected target age" : `Year ${selectedIndex} of retirement`}</small></div>
        <div><span>P10</span><b>{money(selected.p10)}</b></div>
        <div><span>P25</span><b>{money(selected.p25)}</b></div>
        <div><span>Median</span><b>{money(selected.p50)}</b></div>
        <div><span>P75</span><b>{money(selected.p75)}</b></div>
        <div><span>P90</span><b>{money(selected.p90)}</b></div>
      </div>
      <p className="fan-inspector-hint">Click or tap the chart to inspect a year. Keyboard: focus the chart, then use the arrow keys.</p>
    </div>
  );
}
