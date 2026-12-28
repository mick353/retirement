function essentialBudgetWarning(rows){
  const minimum=STATE.essentialSpending;
  if(minimum===null)return "";
  const affected=rows.filter(row=>!row.launchSnapshot&&minimum-row.targetSpend>=RETIREMENT_ENGINE.FUNDING_TOLERANCE);
  if(!affected.length)return "";
  const periods=[];
  for(const {age} of affected){
    if(periods.at(-1)?.end===age-1)periods.at(-1).end=age;
    else periods.push({start:age-1,end:age});
  }
  const first=affected[0],below=minimum-first.targetSpend;
  const extra=first.spendingShortfall>=RETIREMENT_ENGINE.FUNDING_TOLERANCE
    ?` A further ${fmtCents(first.spendingShortfall)} of that budget cannot be paid.`
    :" The requested budget is fully paid in that year.";
  return `<div id="v23-essential-warning"><b>Budget below essentials</b> · ${affected.length} spending year${affected.length===1?"":"s"} on the likely path (ages ${periods.map(p=>p.start+"–"+p.end).join(", ")}).
    In ${agePeriodLabel(first.age)}, the budget asks for ${fmtCents(first.targetSpend)}, which is ${fmtCents(below)} below your ${fmtCents(minimum)} minimum. That difference comes from the spending rule.${extra}
    ${first.pension>=minimum?"Net PSS alone could cover essentials that year. ":""}A preview uses the same essentials budget every year, replacing any age bands only if you apply it.
    <button type="button" class="btn" id="v23-preview-essentials">Preview ${fmtFull(minimum)}/yr for essentials</button></div>`;
}
function renderV23SpendingVerdict(rows,p,assessment){
  const region=document.getElementById("v23-spending-verdict");
  if(!region)return;
  const expanded=region.querySelector?.("details")?.open;
  const checkAt=check=>{
    const miss=check.firstBudgetMiss;
    const auditAge=miss?.age??check.age;
    const unpaid=Math.max(0,check.planned-check.funded);
    const cash=value=>value>0&&value<1?fmtCents(value):fmtFull(value);
    const label=miss?`First missed year ${miss.age-1}–${miss.age}`:check.years?`${check.openingMiss?"Annual budgets paid, opening bill unpaid":"Fully paid"} through ${check.age}`:"Opening balance only";
    return `<div class="spending-check"><dl>
      <div><dt>Requested to ${check.age}</dt><dd>${cash(check.planned)}</dd></div>
      <div><dt>Paid to ${check.age}</dt><dd>${cash(check.funded)}</dd></div>
      <div class="${miss?"unpaid":""}"><dt>Unpaid to ${check.age}</dt><dd>${cash(unpaid)}</dd></div>
      <div><dt>Invested at ${check.age}</dt><dd>${check.capital===null?"—":cash(check.capital)}</dd></div></dl>
      <button type="button" class="btn" data-decision-trace-age="${auditAge}">${label} · See the figures →</button></div>`;
  };
  const later=STATE.laterCheckAge===null?"":checkAt(checkPlanFunding(rows,STATE.laterCheckAge,p));
  const opening=isRailBProfile(p)?RETIREMENT_ENGINE.railBOpeningPosition(p.pssElection,p.pssProjectionBasis):RETIREMENT_ENGINE.RAIL_A_SOURCE;
  const flat=RETIREMENT_ENGINE.commandCentreSpend(Math.round(rows[1].targetSpend));
  const launch=rows[0];
  region.innerHTML=`<b>Spending from age ${p.retireAge} · likely path at ${fmtPctClean(STATE.likely,6)} real return</b>
    <div class="verdict-source">${openingSourceLabel(p)} · ${draftBudgetRule(STATE)} · Pool C · ${modelledPoolCLabel(STATE.poolCPolicy,STATE.poolCReserve)}</div>
    ${checkAt(assessment)}${later}
    ${launch.oneOffRequested>0?`<div class="${assessment.openingMiss?"unpaid":""}">Separate retirement one-off · ${fmtCents(launch.oneOffRequested)} requested · ${fmtCents(launch.oneOffFunded)} paid · ${fmtCents(launch.oneOffShortfall)} unpaid</div>`:""}
    ${essentialBudgetWarning(rows)}
    <details ${expanded?"open":""}><summary>Why can these figures differ from Command Centre?</summary>
    <p>V23 starts with ${fmtFull(launch.total)} invested at ${p.retireAge} after any retirement one-off. It follows your spending schedule and uses ${fmtPctClean(STATE.poolCDrag,2)} Pool C drag. ${poolCPolicyExplanation()}</p>
    <p>Sending this plan to Command Centre uses the selected source figures at 60 (${fmtFull(opening.poolA+opening.poolC)} invested), a flat ${fmtFull(flat)}/yr based on your first year and 0.35% Pool C drag. The standard comparison keeps Pool C invested. Check that rule when comparing alternatives. Neither investment total includes your home.</p>
    <p>These figures use one steady return. V23 Monte Carlo uses ${STATE.runs} paths at ${fmtPctClean(STATE.vol)} volatility. Decision Brief compares drafts on 200 matching paths. Command Centre Risk uses 600 paths. A shared seed (${STATE.simulationSeed}) makes each run repeatable, but the samples differ across views.</p></details>`;
}

let navRiskCache=null;
function updateNavBadges(){
  const p=getProfile();
  const sim=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85,gapBands:STATE.gapBands,gapGrowth:STATE.gapGrowth,spendMode:STATE.spendMode,spendReturnPct:STATE.spendReturnPct});
  const row=sim.rows[Math.max(0,Math.min(sim.rows.length-1,tIdx()))];
  const assessment=checkPlanFunding(sim.rows,row.age,p);
  renderV23SpendingVerdict(sim.rows,p,assessment);
  const active=triggerStatusRows(p,row,assessment,row.age).filter(entry=>entry[2]==="Active").length;
  const runs=Math.min(STATE.runs,250);
  const riskKey=`${planCalculationKey()}|${runs}`;
  if(navRiskCache?.key!==riskKey){
    const mc=runMC({profile:p,runs,includeFunding:true});
    const floorProb=mc.probs[0];
    const jointProb=tIdx()>0?mc.funding[tIdx()].lifestyleAndCapital/runs:floorProb;
    navRiskCache={key:riskKey,floorProb,jointProb};
  }
  const ctx={p,row,assessment,active,...navRiskCache};
  document.querySelectorAll("nav.side a[data-page]").forEach(a=>{
    a.querySelectorAll(".nav-badge").forEach(b=>b.remove());
    const cls=navBadgeFor(a.dataset.page,ctx);
    if(!cls)return;
    const b=document.createElement("span");
    b.className=`nav-badge ${cls}`;
    b.textContent=a.dataset.page==="triggers"&&active?String(active):cls==="good"?"OK":cls==="warn"?"!":"!!";
    if(a.dataset.page==="triggers")b.setAttribute("aria-label",active?`${active} active triggers`:"No active triggers");
    if(["executive","decisionbrief","guardrails"].includes(a.dataset.page)){
      const minimum=targetStatus(row.total,p);
      b.title=`Age ${row.age} · ${minimum.detail}`;
    }
    a.appendChild(b);
  });
}
