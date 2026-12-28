/* ========== GUARDRAILS ========== */
function renderGuardrails(){
  invalidatePolicyResult();
  const p=getProfile();const tc=getThemeColors();
  const sim=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85,gapBands:STATE.gapBands,gapGrowth:STATE.gapGrowth,spendMode:STATE.spendMode,spendReturnPct:STATE.spendReturnPct});
  const blocked=openingPayment(sim.rows[0]).openingMiss;
  const rows=sim.rows.map(r=>{
    const gr=guardrailForRow(r,p);
    return {...r,gr:blocked&&gr.mult>=1
      ?{zone:"Opening bill unpaid",cls:"warn",mult:1,action:"Review the unpaid one-off before considering a spending increase."}
      :gr};
  });
  const taRow=rows[Math.max(0,Math.min(rows.length-1,tIdx()))];
  const cuts=rows.filter(r=>!r.launchSnapshot&&r.gr.mult<1).length,ups=rows.filter(r=>!r.launchSnapshot&&r.gr.mult>1).length;
  document.getElementById("gr_cards").innerHTML=`
    <div class="card ${taRow.gr.cls}"><div class="label">Spending zone at age ${taRow.age}</div><div class="value">${taRow.gr.zone}</div><div class="sub">${targetStatus(taRow.total,p).detail}. ${taRow.gr.action}</div></div>
    <div class="card"><div class="label">Normal gap @${STATE.targetAge}</div><div class="value">${fmt$(taRow.gap)}</div><div class="sub">Before guardrail multiplier</div></div>
    <div class="card accent"><div class="label">Guardrail gap @${STATE.targetAge}</div><div class="value">${fmt$(taRow.gap*taRow.gr.mult)}</div><div class="sub">${Math.round(taRow.gr.mult*100)}% of base gap</div></div>
    <div class="card"><div class="label">Tighten / expand years</div><div class="value">${cuts} / ${ups}</div><div class="sub">Advisory suggestions on the unchanged path</div></div>
  `;
  makeChart("gr_chart",{type:"line",data:{labels:rows.map(r=>r.age),datasets:[
    {label:"Base gap",data:rows.map(r=>r.gap),borderColor:tc.soft,tension:.2},
    {label:"Guardrail gap",data:rows.map(r=>r.gap*r.gr.mult),borderColor:tc.acc,tension:.2,borderWidth:3}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},scales:{y:{ticks:{callback:moneyTick}}}}});
  makeChart("gr_zone_chart",{type:"line",data:{labels:rows.map(r=>r.age),datasets:[
    {label:"Capital",data:rows.map(r=>r.total),borderColor:tc.acc,tension:.2,borderWidth:3},
    {label:"Minimum investment goal",data:rows.map(()=>p.floor*1000),borderColor:tc.bad,borderDash:[4,4],pointRadius:0},
    {label:capitalReferenceLabel(p,"target"),data:rows.map(()=>p.target*1000),borderColor:tc.acc3,borderDash:[4,4],pointRadius:0},
    {label:capitalReferenceLabel(p,"strong"),data:rows.map(()=>p.strong*1000),borderColor:tc.good,borderDash:[4,4],pointRadius:0}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},scales:{y:{ticks:{callback:moneyTick}}}}});
  renderTable("gr_tbl",rows.filter(r=>[p.retireAge,65,70,75,80,85,90,95].includes(r.age)).map(r=>[r.age,fmt$(r.total),r.gr.zone,Math.round(r.gr.mult*100)+"%",fmt$(r.gap*r.gr.mult),r.gr.action]),["Age","Capital","Zone","Spend factor","Guardrail gap","Instruction"]);
}

/* ========== SAVE SLOTS ========== */
function spendingRuleLabel(s){
  if(Number.isFinite(s?.totalSpendTarget))return `${fmtFull(s.totalSpendTarget)}/yr total`;
  if((s?.spendMode||"fixed")==="returnPct"){
    return `Override: ${fmtPctClean(s?.spendReturnPct??STATE.spendReturnPct,0)} of positive return`;
  }
  if(s?.spendMode==="drawPct")return `Override: ${fmtPctClean(s.spendReturnPct??STATE.spendReturnPct,0)} of scheduled draw`;
  return bandsToString(s?.gapBands||STATE.gapBands,profileForScenario(s).retireAge);
}

function renderSaveSlots(){
  const live=captureScenarioState();const slots=["A","B","C"];
  // Never calculate or compare a saved plan the editor could not load.
  const reviewed=Object.fromEntries(slots.map(slot=>{
    const entry=getSlot(slot);
    if(!entry)return [slot,null];
    try{return [slot,{...entry,state:prepareV23ImportState(entry.state,live).state}];}
    catch{return [slot,{invalid:true}];}
  }));
  document.getElementById("slot_cards").innerHTML=slots.map(slot=>{
    const s=reviewed[slot];const title=STATE.slotNames?.[slot]||`Scenario ${slot}`;
    const safeTitle=String(title).replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    const row=s?.state?scenarioStateResult(s.state).row:null;
    return `<div class="card ${s?.invalid?"warn":s?"good":""}"><div class="label">Slot ${slot}</div>
      <input type="text" value="${safeTitle}" onchange="renameSlot('${slot}',this.value)" aria-label="Scenario slot ${slot} name" style="width:100%;margin:6px 0 4px;font-weight:700"/>
      <div class="sub">${s?.invalid?"Check saved settings. Load shows the reason and leaves the active plan unchanged.":s?`Saved ${new Date(s.savedAt).toLocaleString()} · @${s.state.targetAge} ${row?fmt$(row.total):"outside forecast"}`:"Empty"}</div>
      <div class="band-actions"><button class="pill" onclick="setSlot('${slot}')">Save current</button><button class="pill" onclick="loadSlot('${slot}')">Load</button><button class="pill" onclick="clearSlot('${slot}')">Clear</button></div></div>`;
  }).join("");
  const comparisonAge=STATE.targetAge;
  const liveRes=scenarioStateResult(live,comparisonAge);
  const rows=slots.map(slot=>{
    const s=reviewed[slot];if(!s?.state)return[`Slot ${slot}`,s?.invalid?"Invalid settings":"Empty","—","—","—","—"];
    const r=scenarioStateResult(s.state,comparisonAge);
    return[`Slot ${slot}`,new Date(s.savedAt).toLocaleDateString(),fmtPctClean(s.state.likely),spendingRuleLabel(s.state),r.row?fmt$(r.row.total):"Outside forecast",r.row&&liveRes.row?fmtFull(r.row.total-liveRes.row.total):"—"];
  });
  renderTable("slot_tbl",rows,["Slot","Saved","Return","Spending rule",`Capital @${STATE.targetAge}`,"vs current"]);
}

/* ========== REVIEW DELTA ========== */
function renderReviewDelta(){
  const p=getProfile();const tc=getThemeColors();
  const ageInput=document.getElementById("rv_age");
  const age=ageInput.valueAsNumber;
  ageInput.min=p.retireAge;
  const inputs=["rv_poolA","rv_poolB","rv_poolC","rv_gap"].map(id=>document.getElementById(id).valueAsNumber);
  const error=document.getElementById("rv_error");
  const problem=!Number.isInteger(age)||!ageInput.validity.valid
    ?`Enter a whole age from ${p.retireAge} through 95.`
    :inputs.some(value=>!Number.isFinite(value)||value<0)?"Enter all three pool balances and your spending gap. Use zero for empty balances or no gap.":"";
  error.textContent=problem;
  error.hidden=!problem;
  document.getElementById("rv_results").hidden=!!problem;
  if(problem)return;
  const [actualA,actualB,actualC,actualGap]=inputs;
  const rows=runModel({profile:p}).rows;
  const model=rows[age-p.retireAge];
  const next=rows[age-p.retireAge+1];
  const actualTotal=actualA+actualB+actualC,delta=actualTotal-model.total;
  const verdict=delta>=100000?["Ahead","good","Consider spending/gifting/risk-reduction guardrails."]:delta<-100000?["Behind","warn","Hold one-offs and tighten gap until next review."]:["On track","good","No structural change; maintain annual review."];
  document.getElementById("rv_cards").innerHTML=`
    <div class="card ${verdict[1]}"><div class="label">Status</div><div class="value">${verdict[0]}</div><div class="sub">${verdict[2]}</div></div>
    <div class="card"><div class="label">Actual vs model</div><div class="value">${fmtFull(delta)}</div><div class="sub">At age ${age}</div></div>
    <div class="card"><div class="label">Balance difference</div><div class="value">${pctDiff(model.total,actualTotal)}</div><div class="sub">${model.total>0?`Compared with ${fmtFull(model.total)} modelled at age ${age}. The difference can reflect cash flows as well as returns.`:"A percentage difference needs a non-zero model balance."}</div></div>
    <div class="card"><div class="label">Actual annual spending above net PSS</div><div class="value">${fmt$(actualGap)}</div><div class="sub">${next?`Next year’s modelled gap ${fmtFull(next.gap)}`:"This age is the final year of the projection."}</div></div>
  `;
  makeChart("rv_chart",{type:"bar",data:{labels:["Model Pool A","Actual Pool A","Model Pool B","Actual Pool B","Model Pool C","Actual Pool C"],datasets:[{label:"Balance",data:[model.abp,actualA,model.acc,actualB,model.poolC,actualC],backgroundColor:[tc.poolA+"99",tc.poolA,tc.poolB+"99",tc.poolB,tc.poolC+"99",tc.poolC]}]},options:{maintainAspectRatio:false,responsive:true,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>fmtFull(c.parsed.y)}}},scales:{y:{ticks:{callback:moneyTick}}}}});
  document.getElementById("rv_reco").innerHTML=[
    ["Decision",verdict[2]],
    ["Spend setting",delta<0?"Use floor-protection preset if the gap persists.":"Keep current bands unless lifestyle changed."],
    ["Next check",Math.abs(delta)>100000?"Repeat after next statement cycle.":"Annual cycle is sufficient."],
    ["Governance","Record material changes in decision log/save slot."]
  ].map(([k,v])=>`<div class="decision-card"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");
  renderTable("rv_tbl",[
    ["Pool A",fmt$(model.abp),fmt$(actualA),fmtFull(actualA-model.abp)],
    ["Pool B",fmt$(model.acc),fmt$(actualB),fmtFull(actualB-model.acc)],
    ["Pool C",fmt$(model.poolC),fmt$(actualC),fmtFull(actualC-model.poolC)],
    ["Total",fmt$(model.total),fmt$(actualTotal),fmtFull(delta)]
  ],["Component","Model","Actual","Delta"]);
}

/* ========== ACTION TRIGGERS ========== */
function triggerStatusRows(profile,target,assessment,age){
  const {minimum:floor,strong}=investmentLevels(profile);
  const release=strong===null?null:strong+250000;
  const canRelease=!assessment.openingMiss&&release!==null&&target.total>release&&assessment.years>0&&!assessment.firstBudgetMiss&&!assessment.firstEssentialMiss;
  return [
    ["Retirement one-off",`${fmtCents(assessment.oneOffRequested??0)} requested at retirement`,
      assessment.openingMiss?"Active":"Clear",
      `${fmtCents(assessment.oneOffFunded??0)} paid · ${fmtCents(assessment.oneOffShortfall??0)} unpaid.${assessment.openingMiss?" Review this expense before increasing spending.":""}`],
    ["Essential spending",STATE.essentialSpending===null?"Enter an essentials budget":`Annual essentials ${fmtFull(STATE.essentialSpending)} through age ${age}`,
      assessment.firstEssentialMiss?"Active":STATE.essentialSpending===null||!assessment.years?"Manual":"Clear",
      assessment.firstEssentialMiss?`First missed in the year ending at age ${assessment.firstEssentialMiss.age}. Review essentials and funding sources.`:
        STATE.essentialSpending===null?"Set essential spending in Plan controls.":!assessment.years?"Choose a checkpoint after the first spending year.":"Essentials funded in each assessed year."],
    ["Full annual budget",`Funded each year through age ${age}`,assessment.firstBudgetMiss?"Active":assessment.years?"Clear":"Manual",
      assessment.firstBudgetMiss?`${fmtFull(assessment.planned-assessment.funded)} unfunded. First shortfall in the year ending at age ${assessment.firstBudgetMiss.age}.`:
        assessment.years?"Budget funded in each assessed year.":"The selected age is the opening snapshot."],
    ["Floor defence",`Capital @${age} < ${fmt$(floor+100000)}`,target.total<floor+100000?"Active":"Clear",target.total<floor+100000?"Review discretionary spending and one-offs.":"Capital clears the early-warning level."],
    ["Lifestyle release",release===null?"Set a higher strong reference":`Capital @${age} > ${fmt$(release)} and spending funded`,
      release===null?"Manual":canRelease?"Active":"Watch",release===null?"The strong reference must exceed both the minimum and profile target.":
      assessment.openingMiss?"Resolve the unpaid retirement expense before reviewing any increase.":canRelease?"Review additional spending or portfolio risk.":"Keep normal bands and check funding first."],
    ["Return sensitivity","Likely real return < 5%",STATE.likely<.05?"Active":"Clear",STATE.likely<.05?"Compare the plan with the lower-return references.":"The return assumption is at least 5%."],
    ["TBC/legal review","TBC or PSS rules change","Manual","Update dated assumptions and rerun the Decision Brief."],
    ["Estate review",`Pool C @${age} > ${fmt$(250000)}`,target.poolC>250000?"Active":"Watch",target.poolC>250000?"Review CGT, DBT and beneficiary strategy.":"Monitor annually."]
  ];
}
function renderTriggers(){
  const p=getProfile();const tc=getThemeColors();const ta=STATE.targetAge;const idx=tIdx();
  const sim=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85,gapBands:STATE.gapBands});
  const target=sim.rows[idx],{minimum:floor,strong}=investmentLevels(p);
  const floorMargin=target.total-floor;
  const rows=triggerStatusRows(p,target,checkPlanFunding(sim.rows,ta,p),ta);
  const active=rows.filter(r=>r[2]==="Active").length;
  document.getElementById("trigger_cards").innerHTML=`
    <div class="card ${active?"warn":"good"}"><div class="label">Active triggers</div><div class="value">${active}</div><div class="sub">${active?"Action review required":"No immediate action"}</div></div>
    <div class="card"><div class="label">Floor margin @${ta}</div><div class="value">${fmtFull(floorMargin)}</div><div class="sub">Primary risk trigger</div></div>
    <div class="card"><div class="label">Pool C @${ta}</div><div class="value">${fmt$(target.poolC)}</div><div class="sub">Estate/tax trigger</div></div>
  `;
  renderTable("trigger_tbl",rows,["Trigger","Rule","Status","Instruction"]);
  makeChart("trigger_chart",{type:"line",data:{labels:sim.rows.map(r=>r.age),datasets:[
    {label:"Capital",data:sim.rows.map(r=>r.total),borderColor:tc.acc,tension:.2,borderWidth:3},
    {label:"Floor defence trigger",data:sim.rows.map(()=>floor+100000),borderColor:tc.warn,borderDash:[4,4],pointRadius:0},
    ...(strong===null||openingPayment(sim.rows[0]).openingMiss?[]:[{label:"Lifestyle release trigger",data:sim.rows.map(()=>strong+250000),borderColor:tc.good,borderDash:[4,4],pointRadius:0}])
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},scales:{y:{ticks:{callback:moneyTick}}}}});
}
