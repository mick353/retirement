import { useMemo, useState } from "react";
import { money } from "./format";
import { monteCarloFan } from "../engine/simulation";
import { type Rail, type TaxYear } from "../engine/types";

export function HistoricalRiskSample({ rail, spend, mean, taxYear, seed, floor, age }: {
  rail: Rail; spend: number; mean: number; taxYear: TaxYear; seed: number; floor: number; age: number;
}) {
  const [open, setOpen] = useState(false);
  const historical = useMemo(() => {
    if (!open) return null;
    const sample = monteCarloFan(rail, spend, mean, taxYear, .12, 600, seed, null, floor, true);
    const balances = sample.paths[age - 60];
    return [360, 600].map(size => balances.slice(0, size).filter(value => value >= floor).length);
  }, [open, rail, spend, mean, taxYear, seed, floor, age]);
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Reproduce a V23.16 investment check</summary>
    <p>Use the original inputs and seed. The earlier method varied the market sample with starting capital. This replay only explains older results. Your current checks stay on the shared sample.</p>
    {historical && <p>Rail {rail.key} · {money(spend)}/yr · seed {seed} · investments of at least {money(floor)} at {age}. Old Compare sample {historical[0]} of 360. Old Risk sample {historical[1]} of 600.</p>}
  </details>;
}
