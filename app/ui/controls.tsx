import { useEffect, useState } from "react";
import { clamp } from "./format";

export function AdjustableControl({ label, value, min, max, step, baseline, scale = 1, format, onChange }: { label: string; value: number; min: number; max: number; step: number; baseline: number; scale?: number; format: (value: number) => string; onChange: (value: number) => void }) {
  const displayValue = Number((value * scale).toFixed(6));
  const set = (next: number) => onChange(clamp(Number((next / scale).toFixed(8)), min, max));
  return (
    <label className="precision-control">
      <span>{label}<b>{format(value)}</b></span>
      <input type="range" aria-label={label} aria-valuetext={format(value)} min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
      <div className="precision-entry">
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => set((value - step) * scale)}>−</button>
        <PlanNumberInput ariaLabel={`${label} precise value`} value={displayValue} min={min * scale} max={max * scale}
          step={scale === 100 ? .000001 : 1} onChange={set} />
        <button type="button" aria-label={`Increase ${label}`} onClick={() => set((value + step) * scale)}>+</button>
        <small className={value === baseline ? "" : value > baseline ? "positive" : "negative"}>{value === baseline ? "Baseline" : `${value > baseline ? "+" : ""}${format(value - baseline)} vs baseline`}</small>
      </div>
    </label>
  );
}

export function Metric({ label, value, sub, tone = "blue" }: { label: string; value: string; sub: string; tone?: "blue" | "green" | "amber" | "violet" }) {
  return <article className={`metric tone-${tone}`}><div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-sub">{sub}</div><details className="metric-info"><summary aria-label={`Explain ${label}`}>Explain</summary><p><b>{label}</b> is shown for the active rail and assumptions. {sub}. Modelled outcomes are decision-support estimates rather than guaranteed results.</p></details></article>;
}

export function Badge({ children, tone = "exact" }: { children: React.ReactNode; tone?: "exact" | "modelled" | "estimated" | "speculative" | "good" | "warn" }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function SectionHeading({ eyebrow, title, copy }: { eyebrow: string; title: string; copy: string }) {
  return <div className="section-heading"><div className="eyebrow">{eyebrow}</div><h2>{title}</h2><p>{copy}</p></div>;
}

export function CollapsiblePanel({ title, copy, meta, badge, children, className = "" }: { title: string; copy: string; meta: string; badge?: React.ReactNode; children: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return <details className={`panel collapsible-panel ${className}`.trim()} open={open}>
    <summary onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpen((value) => !value); } }} onClick={(event) => { event.preventDefault(); setOpen((value) => !value); }}>
      <div className="collapsible-heading"><h3>{title}</h3><p>{copy}</p><small>{meta}</small></div>
      <div className="collapsible-action">{badge}<span aria-hidden="true">⌄</span><b>{open ? "Hide details" : "Show details"}</b></div>
    </summary>
    <div className="collapsible-body">{children}</div>
  </details>;
}

export function PlanNumberInput({value,min,max,step=1,onChange,ariaLabel}: {ariaLabel?:string;value:number;min:number;max:number;step?:number;onChange:(n:number)=>void}) {
  const [draft,setDraft]=useState(String(value));
  useEffect(()=>setDraft(String(value)),[value]);
  const n=Number(draft);
  const valid=draft.trim()!=="" && Number.isFinite(n) && n>=min && n<=max && (step<1 || Number.isInteger(n));
  return <><input type="number" aria-label={ariaLabel} inputMode={step<1 ? "decimal" : "numeric"} min={min} max={max} step={step} value={draft} aria-invalid={!valid}
    onChange={event=>{const text=event.target.value;setDraft(text);const number=Number(text);if(text!=="" && Number.isFinite(number) && number>=min && number<=max && (step<1 || Number.isInteger(number)))onChange(number);}}
    onBlur={()=>{if(!valid)setDraft(String(value));}} />
    {!valid && <small role="status">Enter {min.toLocaleString("en-AU")}–{max.toLocaleString("en-AU")}. The plan keeps its last valid value.</small>}</>;
}
