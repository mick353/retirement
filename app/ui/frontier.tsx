import { FUNDING_TOLERANCE } from "../retirement-core";
import { operationalLedger } from "../engine/simulation";
import type { Rail, TaxYear } from "../retirement-dashboard";
import { cashDollars, compactMoney, money, pct } from "./format";
import { MAX_FLAT_SPEND } from "./scenario";

export function capitalTone(balance: number, floor: number) {
  return balance < floor ? "risk" : balance < 1_000_000 ? "watch" : "safe";
}

export function FrontierCurve({ rail, selectedSpend, homeValue, realReturn, targetAge, taxYear, investmentFloor, onSelect }: { rail: Rail; selectedSpend: number; homeValue: number; realReturn: number; targetAge: number; taxYear: TaxYear; investmentFloor: number; onSelect: (value: number) => void }) {
  const spendValues = [...new Set([selectedSpend, ...Array.from({ length: 13 }, (_, index) => 80_000 + index * 5_000)])].sort((a, b) => a - b);
  const points = spendValues.map((candidateSpend) => {
    const projection = operationalLedger(rail, candidateSpend, realReturn, taxYear).slice(1, targetAge - 60 + 1);
    const capital = projection[projection.length - 1].ending;
    const firstMiss = projection.find(row => row.shortfall >= FUNDING_TOLERANCE);
    const unpaid = projection.reduce((sum, row) => sum + row.shortfall, 0);
    return { spend: candidateSpend, capital, estate: capital + homeValue, firstMiss, unpaid };
  });
  const width = 920;
  const height = 300;
  const pad = { l: 78, r: 28, t: 22, b: 52 };
  const minEstate = Math.min(...points.map((point) => point.estate)) * .92;
  const maxEstate = Math.max(...points.map((point) => point.estate)) * 1.03;
  const minSpend = Math.min(...spendValues);
  const maxSpend = Math.max(...spendValues);
  const x = (candidateSpend: number) => pad.l + ((candidateSpend - minSpend) / Math.max(1, maxSpend - minSpend)) * (width - pad.l - pad.r);
  const y = (candidateEstate: number) => pad.t + (1 - (candidateEstate - minEstate) / Math.max(1, maxEstate - minEstate)) * (height - pad.t - pad.b);
  const line = points.map((point) => `${x(point.spend)},${y(point.estate)}`).join(" ");
  const nearest = points.reduce((best, point) => Math.abs(point.spend - selectedSpend) < Math.abs(best.spend - selectedSpend) ? point : best, points[0]);
  return (
    <div className="frontier-curve">
      <div className="chart-shell" role="group" aria-label={`Interactive spending and age-${targetAge} estate frontier at ${pct(realReturn, 1)} real return`}>
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
          {[0, .5, 1].map((tick) => { const yy = pad.t + tick * (height - pad.t - pad.b); return <g key={tick}><line x1={pad.l} y1={yy} x2={width - pad.r} y2={yy} className="chart-grid" /><text x={pad.l - 12} y={yy + 4} textAnchor="end" className="chart-label">{compactMoney(maxEstate - tick * (maxEstate - minEstate))}</text></g>; })}
          <polyline points={line} className="frontier-line" />
          {points.map((point) => {
            const active = point.spend === nearest.spend;
            const tone = capitalTone(point.capital, investmentFloor);
            const label = `${money(point.spend)} annual budget, ${money(point.estate)} estate, ${point.firstMiss ? `first shortfall at ${point.firstMiss.age - 1}–${point.firstMiss.age}` : `funded through ${targetAge}`}`;
            return <g key={point.spend} transform={`translate(${x(point.spend)},${y(point.estate)})`}>
              {point.firstMiss && <path className="frontier-shortfall" d="M0 -22 L7 -11 H-7Z" aria-hidden="true" />}
              <circle r={active ? 8 : 5} className={`frontier-point ${tone} ${active ? "active" : ""} ${point.firstMiss ? "has-shortfall" : ""}`} role="button" tabIndex={0} aria-label={label} aria-pressed={active} onClick={() => onSelect(point.spend)} onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(point.spend); }
              }}><title>{label}</title></circle>
            </g>;
          })}
          {[...new Set([minSpend, 90_000, 100_000, 110_000, 120_000, 130_000, 140_000, maxSpend])].filter((value) => value >= minSpend && value <= maxSpend).sort((a, b) => a - b).map((candidateSpend) => <text key={candidateSpend} x={x(candidateSpend)} y={height - 16} textAnchor="middle" className="chart-label">${candidateSpend / 1000}k</text>)}
        </svg>
      </div>
      <label className="frontier-drag"><span>Drag annual spending <b>{money(selectedSpend)}</b></span><input type="range" min="76000" max={MAX_FLAT_SPEND} step="1000" value={selectedSpend} onChange={(event) => onSelect(Number(event.target.value))} /></label>
      <div className="frontier-readout"><span>Selected age-{targetAge} investments · {pct(realReturn, 1)} real <b>{money(nearest.capital)}</b></span><span>Property-inclusive estate <b>{money(nearest.estate)}</b></span>
        <span>Pool C kept invested <b>{nearest.firstMiss ? `${cashDollars(nearest.unpaid)} unpaid, first gap at ${nearest.firstMiss.age - 1}–${nearest.firstMiss.age}` : `Funded through age ${targetAge}`}</b></span>
      </div>
    </div>
  );
}
