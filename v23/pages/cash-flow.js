/* ========== TRAJECTORY ========== */
function capitalMovement(rows,targetIndex){
  const opening=rows[0].total+rows[0].oneOffFunded;
  const movement={opening,investmentGrowth:0,pensionSaved:0,portfolioSpent:0,oneOffPaid:rows[0].oneOffFunded,closing:rows[targetIndex].total};
  for(let index=1;index<=targetIndex;index++){
    const previous=rows[index-1];
    const current=rows[index];
    movement.investmentGrowth+=previous.poolA*current.rA+previous.poolB*current.rB+previous.poolC*current.rC;
    movement.pensionSaved+=current.pensionToPoolC;
    movement.portfolioSpent+=current.fundedGap;
    movement.oneOffPaid+=current.oneOffFunded;
  }
  return movement;
}

function fundedSpendingSummary(rows){
  const operating=rows.filter(row=>!row.launchSnapshot);
  const funded=operating.reduce((sum,row)=>sum+row.fundedTotalSpend,0);
  const planned=operating.reduce((sum,row)=>sum+row.targetSpend,0);
  return {operating,years:operating.length,funded,planned,average:operating.length?funded/operating.length:0};
}

function renderTrajectory(){
  const p=getProfile();const tc=getThemeColors();const ta=STATE.targetAge;const idx=tIdx();
  const conserv=runModel({profile:p,abpReturn:SCENARIOS.conservative.abp,accumReturn:SCENARIOS.conservative.accum});
  const base=runModel({profile:p,abpReturn:SCENARIOS.base.abp,accumReturn:SCENARIOS.base.accum});
  const likely=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const ages=likely.rows.map(r=>r.age);
  const fl=ages.map(()=>p.floor*1000),tl=ages.map(()=>p.target*1000),sl=ages.map(()=>p.strong*1000);
  makeChart("tj_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"Conservative",data:conserv.rows.map(r=>r.total),borderColor:tc.warn,tension:.25},
    {label:"Base",data:base.rows.map(r=>r.total),borderColor:tc.acc,tension:.25},
    {label:"Likely",data:likely.rows.map(r=>r.total),borderColor:tc.good,tension:.25},
    {label:"Minimum "+fmt$(p.floor*1000),data:fl,borderColor:tc.bad,borderDash:[4,4],pointRadius:0},
    {label:capitalReferenceLabel(p,"target")+" "+fmt$(p.target*1000),data:tl,borderColor:tc.acc3,borderDash:[4,4],pointRadius:0},
    {label:capitalReferenceLabel(p,"strong")+" "+fmt$(p.strong*1000),data:sl,borderColor:tc.acc2,borderDash:[4,4],pointRadius:0}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}},_milestones:[{age:65,label:"65"},{age:75,label:"75"},{age:80,label:"80"}]});
  attachMoneyTrail("tj_chart",likely.rows,"Likely",[{name:"Conservative",rows:conserv.rows},{name:"Base",rows:base.rows}]);
  document.getElementById("wf-title").textContent=`Opening to closing capital · ages ${p.retireAge}–${ta} (likely path)`;
  const movement=capitalMovement(likely.rows,idx);
  const wfItems=[
    {label:`Opening investments at age ${p.retireAge}`,val:movement.opening,type:"base"},
    {label:"Net investment growth",val:movement.investmentGrowth},
    {label:"PSS pension saved",val:movement.pensionSaved},
    {label:"Spending from investments",val:-movement.portfolioSpent},
    {label:"One-offs paid",val:-movement.oneOffPaid},
    {label:`Closing investments at age ${ta}`,val:movement.closing,type:"total"}
  ];
  const maxAbs=Math.max(1,...wfItems.map(w=>Math.abs(w.val)));
  const container=document.getElementById("wf_container");container.innerHTML="";
  wfItems.forEach(item=>{
    const row=document.createElement("div");row.className="wf-row";
    const pct=(Math.abs(item.val)/maxAbs*80).toFixed(1);
    const color=item.type==="base"?tc.acc:item.type==="total"?tc.acc2:item.val<0?tc.warn:tc.good;
    const sign=item.val<-.005?"−":!item.type&&item.val>=.005?"+":"";
    row.innerHTML=`<div class="wf-label">${item.label}</div>
      <div class="wf-bar-wrap" aria-hidden="true"><div class="wf-bar" style="width:${pct}%;background:${color}"></div></div>
      <div class="wf-val">${sign}${fmtCents(Math.abs(item.val))}</div>`;
    container.appendChild(row);
  });
  makeChart("tj_pools",{type:"line",data:{labels:ages,datasets:[
    {label:"Pool A",data:likely.rows.map(r=>r.abp),borderColor:tc.poolA,fill:false,tension:.2},
    {label:"Pool B",data:likely.rows.map(r=>r.acc),borderColor:tc.poolB,fill:false,tension:.2},
    {label:"Pool C (External)",data:likely.rows.map(r=>r.poolC),borderColor:tc.poolC,fill:false,tension:.2},
    {label:"Total",data:likely.rows.map(r=>r.total),borderColor:tc.total,fill:false,tension:.2,borderWidth:3}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}}});
}

/* ========== INCOME ========== */
function safePercent(numerator,denominator,{cap=false}={}){
  const n=Number(numerator),d=Number(denominator);
  if(!Number.isFinite(n)||!Number.isFinite(d)||d<=0)return null;
  const pct=Math.max(0,n/d*100);
  return cap?Math.min(100,pct):pct;
}
function paidShareLabel(pct,missed){
  return missed&&pct>=99.95?"Over 99.9%":pct.toFixed(1)+"%";
}
function phaseMetricCell(pct,type,missed=false){
  if(pct===null)return`<span class="metric-result muted">N/A<small>Nothing to compare</small></span>`;
  if(type==="funding"){
    const cls=!missed?"good":pct>0?"warn":"bad";
    const note=!missed?"Fully funded":pct>0?"Partly funded":"Not funded";
    return `<span class="metric-result ${cls}">${paidShareLabel(pct,missed)}<small>${note}</small></span>`;
  }
  if(type==="mandatory"){
    const cls=pct>=99.95?"warn":pct>0?"good":"muted";
    const note=pct>=99.95?"All used":pct>0?"Partly used":"None used";
    return`<span class="metric-result ${cls}">${pct.toFixed(1)}%<small>${note}</small></span>`;
  }
  const cls=pct>100.05?"bad":pct>0?"good":"muted";
  const note=pct>100.05?"Capital also used":pct>0?"Within earnings":"No funded gap";
  return`<span class="metric-result ${cls}">${pct.toFixed(1)}%<small>${note}</small></span>`;
}
function renderIncome(){
  const p=getProfile();const sim=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const tc=getThemeColors();
  const spending=fundedSpendingSummary(sim.rows);
  const operatingRows=spending.operating;
  const operatingAges=operatingRows.map(r=>`${r.age-1}→${r.age}`);
  let cumP=0,cumPSurplus=0,cumD=0,cumX=0,cumC=0;operatingRows.forEach(r=>{cumP+=r.pensionSpent??r.pension;cumPSurplus+=r.pensionSurplus||0;cumD+=r.realExit;cumX+=r.extraDraw;cumC+=r.poolCDraw||0;});
  const lifetimeTotal=spending.funded;const yearCount=Math.max(1,spending.years);const avgAnnualTotal=spending.average;
  const firstYear=operatingRows[0];const firstYearIncome=firstYear?.fundedTotalSpend??0;
  const throughAge=sim.rows.at(-1).age;
  const averageShortfall=Math.max(0,spending.planned-lifetimeTotal)/yearCount;
  document.getElementById("in_cards").innerHTML=`
    <div class="card accent"><div class="label">Average annual spending funded</div><div class="value">${fmtFull(avgAnnualTotal)}/yr</div><div class="sub">${fmtFull(cumP/yearCount)} from net PSS + ${fmtFull((cumD+cumX+cumC)/yearCount)} from investments · average over ${spending.years} spending years to age ${throughAge}. Planned average ${fmtFull(spending.planned/yearCount)}/yr${averageShortfall>=.5?` · ${fmtFull(averageShortfall)}/yr average unfunded`:""}.</div></div>
    <div class="card"><div class="label">Net PSS pension (after tax)</div><div class="value">${fmtCents(p.netPension)}/yr</div><div class="sub">${fmtPF(p.netPension/26)}/fortnight${cumPSurplus>0?` · ${fmtFull(cumPSurplus/yearCount)}/yr average surplus to Pool C`:``}</div></div>
    <div class="card good"><div class="label">Total spending funded to age ${throughAge}</div><div class="value">${fmtFull(lifetimeTotal)}</div><div class="sub">PSS spent ${fmt$(cumP)} · mandatory draw spent ${fmt$(cumD)}${cumX>0?` · Pool A/B extra ${fmt$(cumX)}`:``}${cumC>0?` · Pool C ${fmt$(cumC)}`:``}</div></div>
    <div class="card"><div class="label">Year 1 spending funded (age ${p.retireAge}→${firstYear?.age??p.retireAge+1})</div><div class="value">${fmtFull(firstYearIncome)}/yr</div><div class="sub">Planned ${fmtFull(firstYear?.targetSpend??0)} · ${fmtPF(firstYearIncome/26)}/fortnight</div></div>
  `;
  makeChart("in_chart",{type:"bar",data:{labels:operatingAges,datasets:[
    {label:"PSS pension consumed",data:operatingRows.map(r=>r.pensionSpent??r.pension),backgroundColor:tc.pension,stack:"s"},
    {label:"Pool A draw consumed",data:operatingRows.map(r=>r.realExit),backgroundColor:tc.poolA,stack:"s"},
    {label:"Pool B then A (extra above mandatory)",data:operatingRows.map(r=>r.extraDraw),backgroundColor:tc.poolB,stack:"s"},
    {label:"Pool C withdrawal (after A/B)",data:operatingRows.map(r=>r.poolCDraw||0),backgroundColor:tc.poolC,stack:"s"},
    {label:"Max without extra draw (PSS + mandatory draw)",data:operatingRows.map(r=>r.pension+r.mandDraw),type:"line",borderColor:tc.warn,borderDash:[7,3],borderWidth:2,pointRadius:0,fill:false,stack:"_c"},
    {label:"Planned total spending",data:operatingRows.map(r=>r.targetSpend),type:"line",borderColor:tc.acc3,borderWidth:2,borderDash:[4,4],pointRadius:0,fill:false,stack:"_planned"}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},scales:{y:{stacked:true,ticks:{callback:moneyTick}},x:{stacked:true}}}});
  const isMiss=r=>r.spendingShortfall>=RETIREMENT_ENGINE.FUNDING_TOLERANCE;
  attachMoneyTrail("in_chart",sim.rows,"Likely");
  const firstShortfall=operatingRows.find(isMiss);
  const phases=lifestylePhaseDefinitions(sim,p);
  const cashflowPhases=cashflowSubPhases(phases,sim);
  let cumSpend=0;
  const sgn=v=>v<0?`<span style="color:var(--bad,#ff6b6b)">−${fmtFull(Math.abs(v))}</span>`:fmtFull(v);
  const T={earn:0,mand:0,drawn:0,extra:0,poolCdraw:0,surp:0,pssSurp:0,ret:0,targetGap:0,spend:0,shortfall:0};
  operatingRows.forEach(r=>{const sp=r.fundedGap??(r.realExit+r.extraDraw+(r.poolCDraw||0));T.earn+=r.investmentReturn;T.mand+=r.mandDraw;T.drawn+=r.realExit;T.extra+=r.extraDraw;T.poolCdraw+=r.poolCDraw||0;T.surp+=r.surplus;T.pssSurp+=r.pensionSurplus||0;T.targetGap+=r.gap;T.spend+=sp;T.shortfall+=r.spendingShortfall||0;T.ret+=(r.investmentReturn-sp+(r.pensionSurplus||0));});
  const rows=cashflowPhases.map(phase=>{
    const segs=sim.rows.filter(r=>!r.launchSnapshot&&r.age>=phase.start&&r.age<=phase.end);
    const n=segs.length||1;
    const avgDrawn=segs.reduce((s,r)=>s+r.realExit,0)/n;
    const avgExtra=segs.reduce((s,r)=>s+r.extraDraw,0)/n;
    const avgPoolCDraw=segs.reduce((s,r)=>s+(r.poolCDraw||0),0)/n;
    const avgMand=segs.reduce((s,r)=>s+r.mandDraw,0)/n;
    const avgSurplus=segs.reduce((s,r)=>s+r.surplus,0)/n;
    const avgPssSurplus=segs.reduce((s,r)=>s+(r.pensionSurplus||0),0)/n;
    const avgEarn=segs.reduce((s,r)=>s+r.investmentReturn,0)/n;
    const avgTargetGap=segs.reduce((s,r)=>s+r.gap,0)/n;
    const avgSpend=avgDrawn+avgExtra+avgPoolCDraw;
    const avgShortfall=segs.reduce((s,r)=>s+(r.spendingShortfall||0),0)/n;
    const avgRetained=avgEarn-avgSpend+avgPssSurplus;
    const retainedPhase=segs.reduce((s,r)=>s+(r.investmentReturn-(r.fundedGap??(r.realExit+r.extraDraw+(r.poolCDraw||0)))+(r.pensionSurplus||0)),0);
    const targetFundedPct=safePercent(avgSpend,avgTargetGap,{cap:true});
    const mandatoryUsedPct=safePercent(avgDrawn,avgMand,{cap:true});
    const gapVsEarningsPct=safePercent(avgSpend,avgEarn);
    const totalAnnual=segs.reduce((sum,row)=>sum+row.fundedTotalSpend,0)/n;
    const grossEquivalent=grossSalaryEquivalent(totalAnnual);
    cumSpend+=totalAnnual*segs.length;
    const unit=STATE.spendMode==="fixed"?phase.band?.unit:STATE.spendMode;
    const basis=unit==="drawPct"?`Average mandatory draw ${fmtFull(avgMand)}/yr`:unit==="returnPct"?`Average positive earnings ${fmtFull(segs.reduce((sum,row)=>sum+Math.max(0,row.investmentReturn),0)/n)}/yr`:"";
    const rule=phase.input+(basis?`<br><small>${basis}</small>`:"");
    return[phase.label,rule,fmtFull(avgTargetGap),fmtFull(avgSpend),phaseMetricCell(targetFundedPct,"funding",segs.some(isMiss)),segs.some(isMiss)?`<span style="color:var(--bad,#ff6b6b)">${fmtFull(avgShortfall)}</span>`:"—",phaseMetricCell(mandatoryUsedPct,"mandatory"),phaseMetricCell(gapVsEarningsPct,"earnings"),fmtFull(avgEarn),fmtFull(avgMand),fmtFull(avgDrawn),fmtFull(avgExtra),fmtFull(avgPoolCDraw),fmtFull(avgSurplus),fmtFull(avgPssSurplus),sgn(avgRetained),sgn(retainedPhase),fmtFull(totalAnnual),fmtFull(grossEquivalent),fmtPF(totalAnnual/26),fmtFull(cumSpend)];
  });
  const lifetimeAnnualIncome=spending.average;
  const lifetimeTargetFunded=safePercent(T.spend,T.targetGap,{cap:true});
  const lifetimeMandatoryUsed=safePercent(T.drawn,T.mand,{cap:true});
  const lifetimeGapVsEarnings=safePercent(T.spend,T.earn);
  rows.push([`<b>AGES ${p.retireAge}–${throughAge}</b>`,"<b>All active bands</b>",`<b>${fmtFull(T.targetGap/yearCount)}</b>`,`<b>${fmtFull(T.spend/yearCount)}</b>`,`<b>${phaseMetricCell(lifetimeTargetFunded,"funding",Boolean(firstShortfall))}</b>`,firstShortfall?`<b>${fmtFull(T.shortfall/yearCount)}</b>`:"—",`<b>${phaseMetricCell(lifetimeMandatoryUsed,"mandatory")}</b>`,`<b>${phaseMetricCell(lifetimeGapVsEarnings,"earnings")}</b>`,
    ...[T.earn,T.mand,T.drawn,T.extra,T.poolCdraw,T.surp,T.pssSurp].map(total=>`<b>${fmtFull(total/yearCount)}</b>`),
    `<b>${sgn(T.ret/yearCount)}</b>`,`<b>${sgn(T.ret)}</b>`,`<b>${fmtFull(lifetimeAnnualIncome)}</b>`,`<b>${fmtFull(grossSalaryEquivalent(lifetimeAnnualIncome))}</b>`,`<b>${fmtPF(lifetimeAnnualIncome/26)}</b>`,`<b>${fmtFull(spending.funded)}</b>`]);
  makeChart("in_chart2",{type:"line",data:{labels:operatingAges,datasets:[
    {label:"Investment earnings (Pool A + Pool C)",data:operatingRows.map(r=>r.investmentReturn),borderColor:tc.good,backgroundColor:(tc.good||"#2fd492")+"22",fill:"origin",tension:.2,borderWidth:2},
    {label:"Funded lifestyle gap",data:operatingRows.map(r=>r.fundedGap??(r.realExit+r.extraDraw+(r.poolCDraw||0))),borderColor:tc.warn,fill:false,tension:.2,borderWidth:3},
    {label:"Target lifestyle gap",data:operatingRows.map(r=>r.gap),borderColor:tc.acc3,borderDash:[4,4],fill:false,tension:.2,borderWidth:2},
    {label:"Retained cashflow (earnings + PSS surplus − portfolio spend)",data:operatingRows.map(r=>r.investmentReturn+(r.pensionSurplus||0)-(r.fundedGap??(r.realExit+r.extraDraw+(r.poolCDraw||0)))),borderColor:tc.acc,borderDash:[5,3],fill:false,tension:.2,borderWidth:2},
    {label:"Zero line",data:operatingAges.map(()=>0),borderColor:tc.soft,borderDash:[2,3],pointRadius:0,fill:false,borderWidth:1,order:99}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}}});
  const basis=isRailBProfile(p)?PSS_PROJECTION_BASES[normaliseProjectionBasis(STATE.pssProjectionBasis)]:null;
  const election=basis?.elections?.[STATE.pssElection];

  const phaseContext=document.getElementById("in_phase_context");
  if(phaseContext)phaseContext.innerHTML=[
    `<span class="status-pill">${isRailBProfile(p)?`${election?.label||STATE.pssElection} PSS pension / lump option`:"Rail A historical benchmark"}</span>`,
    basis?`<span class="status-pill">CSC basis ${basis.shortLabel}</span>`:"",
    `<span class="status-pill">${fmtPctClean(STATE.likely,6)} real return after retirement</span>`,
    `<span class="status-pill">${modelledPoolCLabel(STATE.poolCPolicy,STATE.poolCReserve)}</span>`,
    `<span class="status-pill ${firstShortfall?"bad":"good"}">${firstShortfall?`${T.shortfall<1?fmtCents(T.shortfall):fmtFull(T.shortfall)} lifetime gap shortfall`:"Every planned gap funded"}</span>`
  ].join("");
  const phaseGuide=document.getElementById("in_phase_guide");
  if(phaseGuide){
    const fundingText=lifetimeTargetFunded===null
      ? "This selection does not require an investment-funded gap."
      : firstShortfall
        ? `<b>Plain-English result:</b> ${paidShareLabel(lifetimeTargetFunded,true)} of your planned investment gap is paid. ${fmtCents(T.shortfall)} remains unpaid across retirement. The first shortfall is in the year ending at age ${firstShortfall?.age??operatingRows[0]?.age}. Your PSS pension continues and the table shows the unfunded amount separately.`
        : `<b>Plain-English result:</b> the investments fund 100% of every planned gap in this schedule.${T.poolCdraw>0?` Pool C supplies ${fmtFull(T.poolCdraw)} only after Pools A and B are exhausted.`:""}`;
    phaseGuide.innerHTML=`${fundingText}<br>“Target funded” shows how much of your planned gap was actually delivered. “Mandatory used” is the share of the required payment you spend.<br>For percentage bands, the Band input column shows what the percentage applies to. Different percentages can fund the same amount if that dollar basis changes or the mandatory draw is zero.`;
  }
  const allHeaders=["Cashflow sub-phase","Band input","Avg planned gap","Avg funded gap","Target funded","Avg shortfall","Mandatory used","Gap ÷ portfolio earnings","Avg portfolio earnings","Avg compulsory ABP payment","Spent from compulsory payment","Extra Pool A/B withdrawal","Pool C withdrawal","Unspent compulsory payment → C","PSS excess → C","Retained /yr","Retained (phase)","Avg funded spending /yr","Gross salary equiv. /yr","Avg funded spending /pf","Cumulative"];
  const essentialColumns=[0,1,2,3,4,5,6,11,12,17,18,19];
  const activeColumns=STATE.incomeTableMode==="full"?allHeaders.map((_,index)=>index):essentialColumns;
  document.querySelectorAll("[data-income-table-mode]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.incomeTableMode===STATE.incomeTableMode)));
  const tableViewNote=document.getElementById("income-table-view-note");
  if(tableViewNote)tableViewNote.textContent=STATE.incomeTableMode==="full"?"Full accounting view: all source, recycling, retained-cashflow and cumulative columns are shown.":"Essential view: the spending decision, funding result, Pool A/B and Pool C sources, and net/gross equivalents are shown. Choose Full detail for the complete reconciliation.";
  renderTable("in_tbl",rows.map(row=>activeColumns.map(index=>row[index])),activeColumns.map(index=>allHeaders[index]));
  const inTblNote=document.getElementById("in_tbl");
  if(inTblNote){let nz=document.getElementById("in_tbl_note");if(!nz){nz=document.createElement("div");nz.id="in_tbl_note";nz.className="muted smaller";nz.style.marginTop="8px";inTblNote.parentNode.insertBefore(nz,inTblNote.nextSibling);}
    const policyCopy=poolCPolicyExplanation();
    nz.innerHTML=`“Planned gap” is the amount above net PSS your budget requests. “Funded gap” is what the selected funding policy supplies. ${policyCopy} “Gross salary equivalent” uses ${salaryYearLabel()} resident rates and 2% Medicare to express the same annual net income as an illustrative salary. The opening snapshot is at age ${p.retireAge}. The final row averages ${yearCount} spending years, with totals in Retained (phase) and Cumulative. Your fund calculates the pension minimum by financial year.`;}
}

/* ========== REINVEST ========== */
function renderReinvest(){
  const p=getProfile();const sim=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const tc=getThemeColors();const ages=sim.rows.map(r=>r.age);
  const totalRecycled=sim.rows.reduce((sum,r)=>sum+Math.max(0,r.toABP||0)+Math.max(0,r.totalToPoolC),0);
  const totalPoolCUsed=sim.rows.reduce((sum,r)=>sum+(r.poolCDraw||0)+(r.oneOffPoolCDrawn||0),0);
  const empty=document.getElementById("ri-empty");
  if(empty){
    empty.hidden=totalRecycled>=.005||totalPoolCUsed>=.005;
    empty.innerHTML=empty.hidden?"":`<b>No Pool C recycling or withdrawal occurs in this scenario.</b> The chart is intentionally zero: the active spending rule uses every compulsory Pool A payment, no PSS pension sits above the spending target, and the selected policy does not need Pool C. Pool C can still grow from investment returns; see the reconciliation table below.`;
  }
  attachMoneyTrail("ri_chart",sim.rows,"Likely");
  makeChart("ri_chart",{type:"bar",data:{labels:ages,datasets:[
    {label:"Surplus → Pool A (TBC headroom)",data:sim.rows.map(r=>r.toABP),backgroundColor:tc.poolA,stack:"s"},
    {label:"Mandatory-draw surplus → Pool C",data:sim.rows.map(r=>Math.max(0,r.toPoolC-(r.pensionToPoolC||0))),backgroundColor:tc.poolC,stack:"s"},
    {label:"PSS pension surplus → Pool C",data:sim.rows.map(r=>r.pensionToPoolC||0),backgroundColor:tc.good,stack:"s"},
    {label:"Pool A ceiling transfer to Pool C",data:sim.rows.map(r=>r.ceilingTransfer),backgroundColor:tc.acc3,stack:"s"},
    {label:"Pool C used for spending",data:sim.rows.map(r=>-((r.poolCDraw||0)+(r.oneOffPoolCDrawn||0))),backgroundColor:tc.warn,stack:"s"}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},scales:{y:{stacked:true,ticks:{callback:moneyTick}},x:{stacked:true}}}});
  // Pool C balance[yr] = prior balance + return + deposits - explicit withdrawals.
  const allDisplay=sim.rows;
  const keyAges=new Set([p.retireAge,p.retireAge+1,65,70,75,80,85,90,95,STATE.targetAge]);
  const display=STATE.reinvestTableMode==="all"?allDisplay:allDisplay.filter(r=>keyAges.has(r.age)||r.totalToPoolC>=.005||(r.toABP||0)>=.005||(r.poolCDraw||0)>=.005||(r.oneOffPoolCDrawn||0)>=.005);
  document.querySelectorAll("[data-reinvest-table-mode]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.reinvestTableMode===STATE.reinvestTableMode)));
  const reinvestViewNote=document.getElementById("reinvest-table-view-note");
  if(reinvestViewNote)reinvestViewNote.textContent=STATE.reinvestTableMode==="all"?"Every year from retirement through age 95 is shown.":"Key view includes the main age checkpoints and every year with a Pool C deposit or withdrawal; no activity is hidden.";
  const rows=display.map(r=>{
    const simIndex=sim.rows.findIndex(candidate=>candidate===r);
    const prevPoolC=simIndex===0?(p.poolC_day1??0):sim.rows[simIndex-1].poolC;
    const poolCReturn=prevPoolC*r.rC;
    const poolCUsed=(r.poolCDraw||0)+(r.oneOffPoolCDrawn||0);
    return [r.age,...[prevPoolC,r.mandDraw,r.realExit,r.surplus,r.toPoolC-r.pensionToPoolC,
      r.pensionToPoolC,r.ceilingTransfer,r.totalToPoolC,poolCUsed,poolCReturn,r.poolC].map(fmtCents)];
  });
  renderTable("ri_tbl",rows,["Age","Opening C","Mandatory draw","Spent from mand. draw","Mandatory surplus","Mandatory surplus to C","PSS surplus to C","Pool A ceiling transfer","Total → Pool C","Pool C withdrawal","Pool C return","Pool C balance"]);
  const tbl=document.getElementById("ri_tbl");
  if(tbl&&!document.getElementById("ri_note")){
    const note=document.createElement("p");
    note.id="ri_note";note.className="muted smaller";note.style.marginTop="8px";
    tbl.parentNode.insertBefore(note,tbl.nextSibling);
  }
  const note=document.getElementById("ri_note");
  if(note)note.textContent=`Pool C balance = prior balance + Pool C return + deposits − explicit Pool C withdrawals. Deposits include any surplus sent to C and the transfer of money above the Pool A ceiling. This transfer moves existing investments between pools. Amounts round independently to cents. ${poolCPolicyExplanation()} Pool C return = prior balance × (likely return − drag). ${openingPoolNote(p)} The Pool A ceiling through age 74 is a fixed routing assumption.`;
}

/* ========== ONE-OFF ========== */
function renderOneOff(){
  const p=getProfile();const tc=getThemeColors();const ta=STATE.targetAge;
  const editLimit=Number(document.getElementById("sl_oo").max);
  document.getElementById("oo_chart_title").textContent=`Maximum one-off without breaching the ${fmtFull(p.floor*1000)} floor at age ${ta}`;
  const maxC=findMaxOneOff({profile:p,abpReturn:SCENARIOS.conservative.abp});
  const maxB=findMaxOneOff({profile:p,abpReturn:SCENARIOS.base.abp});
  const maxL=findMaxOneOff({profile:p,abpReturn:STATE.likely});
  const maxS=findMaxOneOff({profile:p,abpReturn:0.07});
  const capacityCard=(label,amount,style="")=>`<div class="card ${amount===null?"warn":style}"><div class="label">${label}</div><div class="value">${amount===null?"Floor already missed":fmtFull(amount)}</div><div class="sub">${amount===null?`The plan falls below the floor at age ${ta} even with a $0 one-off.`:`Funds the one-off and meets the investment floor. ${amount>editLimit?`Plan control limit ${fmtFull(editLimit)}.`:"Check ongoing spending below."}`}</div></div>`;
  const current=runModel({profile:p,endAge:ta});
  const request=current.rows[0];
  const outcome=checkPlanFunding(current.rows,ta,p);
  const maxEssential=STATE.essentialSpending===null||!outcome.years?null:findMaxOneOff({profile:p,essentials:STATE.essentialSpending,limit:editLimit});
  document.getElementById("oo_cards").innerHTML=`
    ${capacityCard("Max @ Conservative (4%)",maxC,"warn")}
    ${capacityCard("Max @ Base (5%)",maxB)}
    ${capacityCard(`Max @ Likely (${fmtPct(STATE.likely)})`,maxL,"good")}
    ${capacityCard("Max @ Strong (7%)",maxS,"accent")}
    <div class="card ${request.oneOffShortfall>0?"warn":""}"><div class="label">One-off funding at retirement</div><div class="value">${fmtFull(request.oneOffFunded)} funded</div><div class="sub">${fmtFull(request.oneOffRequested)} requested · ${fmtFull(request.oneOffShortfall)} unfunded · ${fmtFull(request.oneOffPoolCDrawn)} paid from Pool C</div></div>
  `;
  const essentialsNote=STATE.essentialSpending===null
    ?"Set essential spending in Plan controls to see the one-off limit that also preserves essentials."
    :!outcome.years?"Choose a checkpoint after retirement to test ongoing spending."
    :maxEssential===null?`With a $0 one-off, the likely plan already misses the investment floor or the ${fmtFull(STATE.essentialSpending)}/yr essentials budget by age ${ta}.`
    :`On the likely path, up to ${fmtFull(maxEssential)} within the editable range also funds ${fmtFull(STATE.essentialSpending)}/yr of essentials through ${ta}.`;
  const ongoing=outcome.firstBudgetMiss
    ?`With the current request, ${fmtFull(outcome.planned-outcome.funded)} of the annual budgets is unfunded through age ${ta}. First shortfall in the year ending at age ${outcome.firstBudgetMiss.age}.`
    :outcome.years?`With the current request, the likely path funds the full annual budget through age ${ta}.`:"The selected checkpoint is the opening snapshot.";
  document.getElementById("oo_funding").textContent=`Editable range $0 to ${fmtFull(editLimit)}. ${essentialsNote} ${ongoing}`;
  const idx=tIdx();
  const sizes=[];for(let oo=0;oo<=400000;oo+=20000)sizes.push(oo);
  const series=r=>sizes.map(oo=>{const {rows}=runModel({profile:p,abpReturn:r,accumReturn:r*0.85,endAge:ta,oneOff:oo});return rows[0].oneOffShortfall<0.005?rows[idx].total:null;});
  makeChart("oo_chart",{type:"line",data:{labels:sizes.map(s=>fmt$(s)),datasets:[
    {label:"Conservative (4%)",data:series(SCENARIOS.conservative.abp),borderColor:tc.warn,tension:.2},
    {label:"Base (5%)",data:series(SCENARIOS.base.abp),borderColor:tc.acc,tension:.2},
    {label:`Likely (${fmtPct(STATE.likely)})`,data:series(STATE.likely),borderColor:tc.good,tension:.2},
    {label:"Floor "+fmt$(p.floor*1000),data:sizes.map(()=>p.floor*1000),borderColor:tc.bad,borderDash:[4,4],pointRadius:0}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{title:c=>"One-off "+c[0].label,label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{x:{title:{display:true,text:"One-off withdrawal at retirement"}},y:{ticks:{callback:moneyTick},title:{display:true,text:`Capital at age ${ta}`}}}}});
}

/* ========== BEQUEST ========== */
function renderBequest(){
  const p=getProfile();const tc=getThemeColors();
  const conserv=runModel({profile:p,abpReturn:SCENARIOS.conservative.abp,accumReturn:SCENARIOS.conservative.accum});
  const base=runModel({profile:p,abpReturn:SCENARIOS.base.abp,accumReturn:SCENARIOS.base.accum});
  const likely=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const ages=likely.rows.map(r=>r.age);
  makeChart("bq_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"Conservative — Total",data:conserv.rows.map(r=>r.total),borderColor:tc.warn,tension:.2},
    {label:"Base — Total",data:base.rows.map(r=>r.total),borderColor:tc.acc,tension:.2},
    {label:"Likely — Pool A",data:likely.rows.map(r=>r.abp),borderColor:tc.poolA,borderDash:[3,3],tension:.2},
    {label:"Likely — Pool B",data:likely.rows.map(r=>r.acc),borderColor:tc.poolB,borderDash:[3,3],tension:.2},
    {label:"Likely — Pool C (Ext)",data:likely.rows.map(r=>r.poolC),borderColor:tc.poolC,borderDash:[3,3],tension:.2},
    {label:"Likely — Total",data:likely.rows.map(r=>r.total),borderColor:tc.good,tension:.2,borderWidth:3}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}}});
  renderTable("bq_tbl",[75,80,85,90,95].map(age=>{const i=age-p.retireAge;return[age,fmt$(conserv.rows[i].total),fmt$(base.rows[i].total),fmt$(likely.rows[i].total)];}),["Age","Conservative","Base","Likely"]);
}
