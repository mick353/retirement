import { Badge, Metric, SectionHeading } from "./controls";
import { fmt1, money, pct } from "./format";
import { HOSTPLUS_BASELINE_RETURN, HOSTPLUS_STARTING_BALANCE, projectHostplusAt60 } from "../retirement-core";
import { contributionWhatIf } from "./projection-helpers";
import { type DashboardModel } from "./dashboard-model";

export function renderPre60(model: DashboardModel) {
  const {
    phase2, phase3, nominalReturn, setPhase2, setPhase3, setNominalReturn,
  } = model;
  const projected = contributionWhatIf(phase2, phase3, nominalReturn);
  return <>
    <SectionHeading eyebrow="Accumulation runway" title="Present → age 60" copy="The pre-retirement plan protects liquidity first, then increases Hostplus contributions after the bank and loan targets are complete." />
    <div className="metrics four">
      <Metric label="Hostplus opening balance" value={money(HOSTPLUS_STARTING_BALANCE)} sub="April 2026 statement balance; refresh when a current Hostplus statement arrives" />
      <Metric label="Workbook-reconciled Hostplus @60" value={money(projectHostplusAt60(650, 1_200, HOSTPLUS_BASELINE_RETURN))} sub="8.0% nominal central case; $317,448 is an upper planning anchor, not the baseline" tone="green" />
      <Metric label="Latest visible net pay" value={fmt1.format(2_908.56)} sub="10 September 2026 · per fortnight after payroll deductions for tax, PSS and child support" tone="violet" />
      <Metric label="PSS contribution rate" value="10%" sub="Maintain until ABM caps near mid-2032" tone="amber" />
    </div>
    <section className="timeline">
      <article><span>1</span><div><Badge tone="modelled">Plan phase</Badge><h3>Liquidity base</h3><p>Bank to $30k; home loan to $10k. The historical plan assumed no new Hostplus contributions during this phase; check actual records.</p></div><strong>To Jul 2026</strong></article>
      <article><span>2</span><div><Badge tone="modelled">Active control</Badge><h3>Salary sacrifice</h3><p>{money(phase2)} per fortnight under the selected Phase 2 contribution setting.</p></div><strong>Jul 2026 → Mar 2028</strong></article>
      <article><span>3</span><div><Badge tone="modelled">Active control</Badge><h3>Contribution acceleration</h3><p>{money(phase3)} total per fortnight under the selected Phase 3 contribution setting.</p></div><strong>Mar 2028 → Dec 2033</strong></article>
    </section>
    <section className="panel">
      <div className="panel-head"><div><h3>Contribution sensitivity</h3><p>The calculator starts at the April 2026 {money(HOSTPLUS_STARTING_BALANCE)} balance, follows the workbook’s fractional contribution timing, nets 15% contributions tax from salary sacrifice, and treats the balance of Phase 3 as direct NCC.</p></div><Badge tone="modelled">Active {pct(nominalReturn, 1)} nominal · separate from real retirement models</Badge></div>
      <div className="sensitivity-layout">
        <div className="control-panel inline">
          <label><span>Phase 2 / fortnight <b>{money(phase2)}</b></span><input type="range" min="400" max="1000" step="50" value={phase2} onChange={(e) => setPhase2(Number(e.target.value))} /></label>
          <label><span>Phase 3 / fortnight <b>{money(phase3)}</b></span><input type="range" min="800" max="1600" step="50" value={phase3} onChange={(e) => setPhase3(Number(e.target.value))} /></label>
          <label><span>Nominal accumulation return <b>{pct(nominalReturn, 1)}</b></span><input type="range" min="0.04" max="0.10" step="0.005" value={nominalReturn} onChange={(e) => setNominalReturn(Number(e.target.value))} /></label>
        </div>
        <div className="whatif-result"><span>Workbook-timed Hostplus at 60</span><strong>{money(projected)}</strong><small>{projected >= 289_620.63 ? "+" : ""}{money(projected - 289_620.63)} versus the workbook-reconciled 8.0% central case · $317,448 remains an upper planning anchor</small></div>
      </div>
      <div className="note warn"><b>Control point:</b> payroll and CSC employment history now show a $138,394 birthday super salary, while the 2026 annual statement remains pending correction/reissue. The September iEstimators use the updated $143,099 current salary prospectively from the next birthday. Nominal and real returns are not mixed in this block.</div>
    </section>
  </>;
}
