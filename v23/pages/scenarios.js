/* ========== HEALTH ========== */
function renderHealth(){
  const p=getProfile();const tc=getThemeColors();
  const tailAge=105;
  const base=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85,endAge:tailAge});
  const scenarioKeys=["minor","moderate","major","ongoing","combo1","catastrophic","longTerm"];
  const scenarios=scenarioKeys.map(key=>{
    const {label,bumps}=HEALTH_SCENARIOS[key];
    const inside=bumps.filter(event=>event.age>=p.retireAge&&event.age<=tailAge);
    const name=!inside.length?`${label} · before retirement`
      :inside.length<bumps.length?`${label} · only ${inside.map(e=>fmtFull(e.amount)+" at "+e.age).join(", ")} in this forecast`
      :inside.length>2?`${label} · through ${inside.at(-1).age} (${inside.length} years)`:label;
    return {key,name,available:inside.length>0};
  });
  const health=scenarios.filter(s=>s.available).map(s=>({...s,rows:runHealth(s.key,{profile:p,abpReturn:STATE.likely,endAge:tailAge})}));
  if(!health.some(s=>s.key===STATE.health))STATE.health="none";
  const costsThrough=(rows,age)=>rows.filter(row=>row.age<=age).reduce((cost,row)=>({
    funded:cost.funded+row.healthCostFunded,unfunded:cost.unfunded+row.healthCostUnfunded
  }),{funded:0,unfunded:0});
  const ages=base.rows.map(r=>r.age);
  const ta=STATE.targetAge;const idx=tIdx();
  // Scenario highlight pills (uses STATE.health; "none" = show all equally)
  const hr=document.getElementById("health_row");
  if(hr){
    hr.innerHTML=[{key:"none",name:"Show all",available:true},...scenarios].map(({key:k,name:lab,available})=>
      `<button type="button" ${available?"":"disabled"} class="scenario-pill ${STATE.health===k?"active":""}" aria-pressed="${STATE.health===k}" data-health="${k}" onclick="STATE.health='${k}';renderHealth();saveState();document.querySelector('[data-health=${k}]').focus()">${lab}</button>`).join("");
  }
  const sel=STATE.health&&STATE.health!=="none"?health.find(h=>h.key===STATE.health):null;
  // Summary card for the highlighted scenario
  const hs=document.getElementById("health_summary");
  if(hs){
    if(sel){
      const selAt=sel.rows[idx]?.total??0;const baseAt=base.rows[idx].total;
      const cost=costsThrough(sel.rows,tailAge);
      const floorOK=selAt>=p.floor*1000;const tailAt=sel.rows[tailAge-p.retireAge]?.total??0;
      hs.innerHTML=`<div class="cards" style="margin-bottom:10px">
        <div class="card ${cost.unfunded>0?"warn":""}"><div class="label">Care costs through age ${tailAge}</div><div class="value">${fmtFull(cost.funded+cost.unfunded)} requested</div><div class="sub">${fmtFull(cost.funded)} funded · ${fmtFull(cost.unfunded)} unfunded</div></div>
        <div class="card"><div class="label">Capital @${ta}</div><div class="value">${fmt$(selAt)}</div><div class="sub">vs base ${fmt$(baseAt)} (${pctDiff(baseAt,selAt)})</div></div>
        <div class="card ${floorOK?"good":"warn"}"><div class="label">Floor status @${ta}</div><div class="value">${floorOK?"Above floor":"BELOW FLOOR"}</div><div class="sub">${fmtFull(selAt-p.floor*1000)} margin</div></div>
        <div class="card warn"><div class="label">Capital @${tailAge}</div><div class="value">${fmt$(tailAt)}</div><div class="sub">Long-tail health stress</div></div>
      </div>`;
    } else hs.innerHTML=`<div class="note" style="margin-bottom:10px">Select a scenario to see how much care it funds. The model pays care bills from Pool B, then Pool A, then Pool C if your Pool C policy allows. The capital chart reflects amounts the plan can actually pay.</div>`;
  }
  const palette=[tc.warn,tc.bad,tc.acc3,tc.poolC,tc.pension,tc.soft,tc.muted];
  attachMoneyTrail("hl_chart",base.rows,"Base (healthy)",health,sel?.name);
  makeChart("hl_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"Base (healthy)",data:base.rows.map(r=>r.total),borderColor:tc.good,tension:.2,borderWidth:2,pointRadius:0}
  ].concat(health.map((h,i)=>({label:h.name,data:h.rows.map(r=>r.total),borderColor:palette[i%palette.length],tension:.2,pointRadius:0,
    borderWidth:sel&&h.key===sel.key?4:1.5,borderDash:sel&&h.key!==sel.key?[3,3]:undefined})))},
  options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}}});
  renderTable("hlt_tbl",[["No health event",fmt$(base.rows[idx].total),"—","—","—"]].concat(health.map(h=>{
    const capital=h.rows[idx].total;
    const cost=costsThrough(h.rows,ta);
    return [h.name,fmt$(capital),pctDiff(base.rows[idx].total,capital),fmtFull(cost.funded),fmtFull(cost.unfunded)];
  })),["Scenario",`Capital at ${ta}`,"Capital change",`Care funded through ${ta}`,`Care unfunded through ${ta}`]);
}

/* ========== CPI ========== */
function renderCPI(){
  const p=getProfile();const tc=getThemeColors();
  const base=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const shock=runCPI({profile:p});
  const affected=shock.filter(r=>r.inShock);
  const interval=document.getElementById("cp_interval");
  const requested=`Requested from age ${STATE.cpiAge-1} to ${STATE.cpiAge+STATE.cpiDur-1}.`;
  interval.textContent=affected.length
    ?`${requested} Applied from age ${affected[0].age-1} to ${affected.at(-1).age} (${affected.length} of ${STATE.cpiDur} years). Only years inside retirement through age 95 count.`
    :`${requested} No overlap with retirement from age ${p.retireAge} to 95. No shock applied. Change the first affected year or duration to test this scenario.`;
  const ages=base.rows.map(r=>r.age);
  makeChart("cp_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"Base",data:base.rows.map(r=>r.total),borderColor:tc.acc,tension:.2,pointRadius:0},
    {label:"CPI shock",data:shock.map(r=>r.total),borderColor:tc.warn,tension:.2,pointRadius:0}
  ]},
    options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
      plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
      scales:{y:{ticks:{callback:moneyTick}}}}});
  const ta=STATE.targetAge;const idx=tIdx();
  const spendingShortfall=rows=>fmtFull(rows.slice(0,idx+1).reduce((sum,row)=>sum+row.spendingShortfall,0));
  document.getElementById("cp_summary").innerHTML=`<div class="cards"><div class="card"><div class="label">Base @${ta}</div><div class="value">${fmt$(base.rows[idx].total)}</div></div><div class="card warn"><div class="label">CPI shock @${ta}</div><div class="value">${fmt$(shock[idx]?.total??0)}</div><div class="sub">${pctDiff(base.rows[idx].total,shock[idx]?.total??0)}</div></div></div>`;
  renderTable("cpi_tbl",[
    ["Base",fmt$(base.rows[idx].total),"—",spendingShortfall(base.rows)],
    ["CPI shock",fmt$(shock[idx].total),pctDiff(base.rows[idx].total,shock[idx].total),spendingShortfall(shock)]
  ],["CPI scenario",`Capital at ${ta}`,"Capital change",`Unfunded spending through ${ta}`]);
}

/* ========== SCENARIO COMPARISON ========== */
function renderScenComp(){
  const p=getProfile();const tc=getThemeColors();const ta=STATE.targetAge;const idx=tIdx();
  const rightRet=(parseFloat(document.getElementById("sc_sl_ret")?.value)||4)/100;
  const gapValue=parseFloat(document.getElementById("sc_sl_gap")?.value);
  const rightGap=Number.isFinite(gapValue)?gapValue:30000;
  const rightVol=(parseFloat(document.getElementById("sc_sl_vol")?.value)||15)/100;
  const retLbl=document.getElementById("sc_lbl_ret");if(retLbl)retLbl.textContent=(rightRet*100).toFixed(1)+"%";
  const gapLbl=document.getElementById("sc_lbl_gap");if(gapLbl)gapLbl.textContent=fmt$(rightGap);
  const volLbl=document.getElementById("sc_lbl_vol");if(volLbl)volLbl.textContent=(rightVol*100).toFixed(0)+"%";
  const scA={name:"Current likely",abpReturn:STATE.likely,gapBands:STATE.gapBands};
  const alternative={profile:p,gapBands:makeBandsFromGap(rightGap,p.retireAge),spendMode:"fixed",totalSpendTarget:null,gapGrowth:0};
  const simA=runModel({profile:p,abpReturn:scA.abpReturn,accumReturn:scA.abpReturn*0.85,gapBands:scA.gapBands,spendMode:STATE.spendMode,spendReturnPct:STATE.spendReturnPct});
  const simB=runModel({...alternative,abpReturn:rightRet,accumReturn:rightRet*0.85});
  const mcA=runMC({profile:p,runs:STATE.runs,mean:scA.abpReturn,sd:STATE.vol,gapBands:scA.gapBands,spendMode:STATE.spendMode,spendReturnPct:STATE.spendReturnPct});
  const mcB=runMC({...alternative,runs:STATE.runs,mean:rightRet,sd:rightVol});
  const prob=(mc,threshold)=>mc.samplesAtTarget.filter(v=>v>=threshold).length/mc.samplesAtTarget.length*100;
  const aFloor=prob(mcA,p.floor*1000),bFloor=prob(mcB,p.floor*1000);
  const aTarget=prob(mcA,p.target*1000),bTarget=prob(mcB,p.target*1000);
  const ages=simA.rows.map(r=>r.age);
  const metrics=["total","poolA","poolB","poolC","draw","gap"];
  const mLabels={total:"Total capital",poolA:"Pool A",poolB:"Pool B",poolC:"Pool C",draw:"Mandatory draw",gap:"Lifestyle gap"};
  const at=n=>simA.rows[idx]?.[n]??0;const bt=n=>simB.rows[idx]?.[n]??0;
  document.getElementById("sc_left_title").textContent="Scenario A - Current likely";
  document.getElementById("sc_right_title").textContent=`Scenario B - ${fmtPct(rightRet)} return / ${fmt$(rightGap)} flat $ gap${STATE.spendMode!=="fixed"?" (A uses your override rule)":""}`;
  document.getElementById("sc_left_cards").innerHTML=metrics.slice(0,4).map(m=>`<div class="card"><div class="label">${mLabels[m]} @${ta}</div><div class="value">${fmt$(at(m))}</div></div>`).join("")+
    `<div class="card good"><div class="label">MC P(>= floor)</div><div class="value">${Math.round(aFloor)}%</div><div class="sub">vol ${(STATE.vol*100).toFixed(0)}%</div></div>
     <div class="card"><div class="label">MC P(>= target)</div><div class="value">${Math.round(aTarget)}%</div></div>`;
  document.getElementById("sc_right_cards").innerHTML=metrics.slice(0,4).map(m=>`<div class="card"><div class="label">${mLabels[m]} @${ta}</div><div class="value">${fmt$(bt(m))}</div></div>`).join("")+
    `<div class="card good"><div class="label">MC P(>= floor)</div><div class="value">${Math.round(bFloor)}%</div><div class="sub">vol ${(rightVol*100).toFixed(0)}%</div></div>
     <div class="card"><div class="label">MC P(>= target)</div><div class="value">${Math.round(bTarget)}%</div></div>`;
  document.getElementById("sc_delta_cards").innerHTML=metrics.map(m=>`<div class="card ${bt(m)-at(m)>=0?"good":"warn"}"><div class="label">${mLabels[m]} delta</div><div class="value">${fmtFull(bt(m)-at(m))}</div><div class="sub">B minus A</div></div>`).join("")+
    `<div class="card ${bFloor-aFloor>=0?"good":"warn"}"><div class="label">Floor probability delta</div><div class="value">${Math.round(bFloor-aFloor)} pts</div><div class="sub">B minus A</div></div>
     <div class="card ${bTarget-aTarget>=0?"good":"warn"}"><div class="label">Target probability delta</div><div class="value">${Math.round(bTarget-aTarget)} pts</div><div class="sub">B minus A</div></div>`;
  const chartOptions={maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}};
  attachMoneyTrail("sc_left_chart",simA.rows,"Current likely");
  attachMoneyTrail("sc_right_chart",simB.rows,"Alternative");
  makeChart("sc_left_chart",{type:"line",data:{labels:ages,datasets:[
    {label:scA.name,data:simA.rows.map(r=>r.total),borderColor:tc.acc,tension:.2,borderWidth:2},
    {label:"Floor",data:ages.map(()=>p.floor*1000),borderColor:tc.bad,borderDash:[4,4],pointRadius:0}
  ]},options:chartOptions});
  makeChart("sc_right_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"Alternative",data:simB.rows.map(r=>r.total),borderColor:tc.acc3,tension:.2,borderWidth:2},
    {label:"Floor",data:ages.map(()=>p.floor*1000),borderColor:tc.bad,borderDash:[4,4],pointRadius:0}
  ]},options:chartOptions});
}

/* ========== POOL C ETF ========== */
function renderPoolCETF(){
  const p=getProfile();const tc=getThemeColors();
  const vgs=(parseFloat(document.getElementById("petf_sl_vgs")?.value)||6.5)/100;
  const ndq=(parseFloat(document.getElementById("petf_sl_ndq")?.value)||9)/100;
  const taxRate=(parseFloat(document.getElementById("petf_sl_tax")?.value)||32)/100;
  const yieldShare=(parseFloat(document.getElementById("petf_sl_yield")?.value)||20)/100;
  const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
  set("petf_lbl_vgs",(vgs*100).toFixed(2)+"%");
  set("petf_lbl_ndq",(ndq*100).toFixed(2)+"%");
  set("petf_lbl_tax",(taxRate*100).toFixed(0)+"%");
  set("petf_lbl_yield",(yieldShare*100).toFixed(0)+"%");
  const cgDisc=0.50;const effectiveCGT=taxRate*cgDisc;
  const blend=vgs*0.65+ndq*0.35;
  const afterTaxReturn=gross=>{
    const dist=gross*yieldShare;
    const growth=gross-dist;
    return growth+dist*(1-taxRate);
  };
  const growthA=afterTaxReturn(blend);
  const growthN=afterTaxReturn(ndq);
  const growthV=afterTaxReturn(vgs);
  const modelPoolC=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85,gapBands:STATE.gapBands});
  const seedRow=modelPoolC.rows[Math.max(0,Math.min(tIdx(),modelPoolC.rows.length-1))];
  const seedAge=seedRow.age;
  const years=95-seedAge;
  const poolC0=seedRow.poolC;
  const compound=(g,n)=>{let v=poolC0;const arr=[v];for(let i=0;i<n;i++){v=v*(1+g);arr.push(v);}return arr;};
  const seriesA=compound(growthA,years);
  const seriesN=compound(growthN,years);
  const seriesV=compound(growthV,years);
  const ages=[];for(let i=0;i<=years;i++)ages.push(seedAge+i);
  makeChart("petf_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"Broad (e.g. VGS/BGBL)",data:seriesV,borderColor:tc.good,tension:.2},
    {label:"Blend (default)",data:seriesA,borderColor:tc.acc,tension:.2,borderWidth:3},
    {label:"Growth tilt (NDQ drag adj)",data:seriesN,borderColor:tc.warn,tension:.2}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}}});
  const ti=seriesA.length-1;
  document.getElementById("petf_cards").innerHTML=`
    <div class="card"><div class="label">Tax rate (marginal)</div><div class="value">${(taxRate*100).toFixed(0)}%</div></div>
    <div class="card"><div class="label">CGT rate illustration (not applied below)</div><div class="value">${(effectiveCGT*100).toFixed(1)}%</div></div>
    <div class="card accent"><div class="label">Model Pool C @${seedAge}</div><div class="value">${fmt$(poolC0)}</div><div class="sub">Seeded from likely-path surplus routing</div></div>
    <div class="card good"><div class="label">VGS/BGBL @95</div><div class="value">${fmt$(seriesV[ti])}</div></div>
    <div class="card"><div class="label">Blend @95</div><div class="value">${fmt$(seriesA[ti])}</div></div>
    <div class="card warn"><div class="label">NDQ-adj @95</div><div class="value">${fmt$(seriesN[ti])}</div></div>
  `;
  renderTable("petf_tbl",[
    ["VGS/BGBL",fmtPct(vgs),fmtPct(growthV),fmt$(seriesV[ti])],
    ["Blend",fmtPct(blend),fmtPct(growthA),fmt$(seriesA[ti])],
    ["NDQ tilt",fmtPct(ndq),fmtPct(growthN),fmt$(seriesN[ti])]
  ],["Strategy","Gross real","After distribution tax","Capital @95 from model Pool C"]);
}

/* ========== AUDIT ========== */
function renderAudit(){
  const p=getProfile();const ta=STATE.targetAge;
  const activeBasis=PSS_PROJECTION_BASES[STATE.pssProjectionBasis];
  const tbcAlloc=calcTBCAllocation(p.grossPension,p.lumpSum,p.hostplus,p.tbc);
  document.getElementById("audit_cards").innerHTML=`
    <div class="card good"><div class="label">Model version</div><div class="value">${APP_VERSION}</div><div class="sub">Model run ${new Date().toLocaleDateString("en-AU",{day:"2-digit",month:"short",year:"numeric"})}</div></div>
    <div class="card"><div class="label">Target age</div><div class="value">${ta}</div><div class="sub">Dynamic across outputs</div></div>
    <div class="card"><div class="label">Pool A / B / C (Day 1)</div><div class="value">${fmt$(p.poolA_day1??tbcAlloc.poolA)} / ${fmt$(p.poolB_day1??tbcAlloc.poolB)} / ${fmt$(p.poolC_day1??0)}</div><div class="sub">${openingSourceLabel(p)} · $5k TBC buffer</div></div>
    <div class="card warn"><div class="label">TBC assumption</div><div class="value">$2.1M</div><div class="sub">2026-27 indexed planning anchor</div></div>
  `;
  const rows=[
    ["Model version",APP_VERSION,"—"],
    ["Profile",p.name,"—"],
    ["PSS election",isRailBProfile(p)?(activeBasis.elections[p.pssElection]?.label||"selected"):"Rail A historical control",isRailBProfile(p)?activeBasis.elections[p.pssElection]?.source:"March 2026 iEstimator"],
    ["PSS provider basis",PSS_PROJECTION_BASES[STATE.pssProjectionBasis].label,`${PSS_PROJECTION_BASES[STATE.pssProjectionBasis].shortLabel}% = fund earnings / salary growth / CPI before retirement; ${fmtPct(PSS_PROJECTION_BASES[STATE.pssProjectionBasis].realFundEarnings,2)} real fund equivalent`],
    ["Post-retirement return",fmtPctClean(STATE.likely,6),"Separate V23 real-return control; begins from the provider-sourced retirement-day opening"],
    ["Annual total spending",STATE.totalSpendTarget===null?"Use active spending gap rule":v23TotalSpendLabel(),"V23 derives the portfolio gap or PSS surplus"],
    ["Retire age",p.retireAge,"locked"],
    ["Target age",ta,"adjustable via slider"],
    ["Gross pension pa","$"+p.grossPension.toLocaleString(),"locked — PSS DB formula"],
    ["Net pension pa","$"+p.netPension.toLocaleString(),"~$2,340 tax pa"],
    ["Lump sum","$"+p.lumpSum.toLocaleString(),"locked"],
    ["Hostplus balance","$"+p.hostplus.toLocaleString(),"at retirement"],
    ["TBC (1 Jul 2026)","$"+p.tbc.toLocaleString(),"legislated"],
    ["Pool A (ABP)","$"+Math.round(p.poolA_day1??tbcAlloc.poolA).toLocaleString(),openingSourceLabel(p)+" — $5k TBC buffer retained"],
    ["Pool B (Acc)","$"+Math.round(p.poolB_day1??tbcAlloc.poolB).toLocaleString(),openingSourceLabel(p)+" — Day 1 accumulation balance"],
    ["Pool C (ETF)","$"+Math.round(p.poolC_day1??0).toLocaleString(),openingSourceLabel(p)+" — external flexible-capital opening"],
    ["PSS special value","$"+(p.grossPension*16).toLocaleString(),"= pension × 16 for TBC"],
    ["TBC headroom (Day 1)","$"+(p.poolA_day1!==undefined?Math.max(0,p.tbc-tbcAlloc.sv-p.poolA_day1):Math.round(tbcAlloc.headroomFinal)).toLocaleString(),openingSourceLabel(p)+" — deliberate planning buffer"],
    ["ABP return (likely)",fmtPctClean(STATE.likely,6),"adjustable slider"],
    ["ABP return (cons)",fmtPctClean(SCENARIOS.conservative.abp),"scenario"],
    ["Return vol (sd)",fmtPctClean(STATE.vol,0),"adjustable slider"],
    ["MC runs",STATE.runs,"adjustable slider"],
    ["Spend mode",STATE.totalSpendTarget!==null?"Total annual spending":STATE.spendMode==="returnPct"?"% of positive investment earnings":STATE.spendMode==="drawPct"?"% of mandatory ABP drawdown":"Spending by age","Active rule for retirement spending"],
    ["Spend %",fmtPctClean(STATE.spendReturnPct,0),STATE.spendMode==="drawPct"?"of the mandatory draw — cannot exceed it":(STATE.spendMode==="returnPct"?"of positive investment earnings — can exceed the mandatory draw":"inactive (age-band mode)")],
    ["Death benefits tax","17%","non-dependant taxable component"],
    ["Effective CGT (Pool C)","23.5%","47% × 50% CGT discount"],
    ["Mandatory draw rates","4%/5%/6%/7%/9%/11%/14%","legislated age bands"],
    ["Floor capital",fmtFull(p.floor*1000),"minimum acceptable"],
    ["Target capital",fmtFull(p.target*1000),"planning target"],
    ["Strong capital",fmtFull(p.strong*1000),"stretch target"],
    ["Spending by age",STATE.totalSpendTarget===null?bandsToString(STATE.gapBands):"Total annual spending active","Each amount indicates total spending or extra spending"]
  ];
  renderTable("audit_tbl",rows,["Parameter","Value","Notes"]);
  renderTable("audit_source_tbl",[
    ["00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026_60-40.pdf","Current Rail B source","60/40 gross/net pension, lump sum and exact components"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026_65-35.pdf","Current Rail B option","65/35 gross/net pension, lump sum and exact components"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026_70-30.pdf","Current Rail B option","70/30 gross/net pension, lump sum and exact components"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026_100percent.pdf","Current Rail B option","100% pension; no PSS lump or PSS wash source"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026-diffCPIandReturns-60-40.pdf","Prudent Rail B source","6/5/3 assumptions; 60/40 gross/net pension, $162,380.20 FAS, lump and exact components"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026-diffCPIandReturns-65-35.pdf","Prudent Rail B source","6/5/3 assumptions; 65/35 gross/net pension, lump and exact components"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026-diffCPIandReturns-70-30.pdf","Prudent Rail B source","6/5/3 assumptions; 70/30 gross/net pension, lump and exact components"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator 2026Aug29_100--6-5-3.pdf","Prudent Rail B source","9 September 6/5/3 estimate; 100% pension, $162,485.36 FAS and no lump sum"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/Statement 2026.pdf","Current but provisional","Issued statement uses the disputed $131,437 salary; retain as evidence pending CSC correction and reissue"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/Paystub_2026_09_09.pdf","Latest payroll evidence","Pay date 10 September: $143,099 salary, $138,394 employee superannuation salary and $2,908.56 net after payroll deductions"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/Paystub_2026_08_26.pdf","Prior payroll/backpay evidence","Earlier evidence for the corrected current salary and birthday super salary"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/PSS_iEstimator_60-40_2026-03-23.pdf","Rail A source","Historical March 60/40 pension, lump sum and exact components"],
    ["Robinson_Retirement_ModelV5.0_Baseline_2026-07-18.xlsx","Rail A mechanics reference","Historical V5.0 Integrated Optimiser; not current Rail B numerical authority"],
    ["PSS_Defined_Benefit_Calculator_V8_Baseline_2026-07-18.xlsx","Rail A mechanics reference","Historical net-pension and breakeven calculator; not current Rail B or DBT authority"],
    ["00_READ_FIRST_RETIREMENT_BASELINE_2026-09-09.md","Current authority map","Current evidence order, rail boundaries and scenario-status rules"],
    ["Robinson_Retirement_Master_2026-09-09.md","Current governed master","Latest release notes control over clearly labelled historical sections"],
    ["00_SUPPLEMENTARY/PSS_Source_Docs/README_CURRENT_SOURCE_STATUS_2026-09-09.md","Current source-status guide","Provider bases, salary lineage and evidence boundaries"],
    ["00_SUPPLEMENTARY/Research_Reports/Robinson_Source_Folder_Recheck_2026-09-09.md","Current mismatch audit","File classifications, engine checks and outstanding evidence limits"],
    ["public/deep-model.html","Current V23 implementation","Live V23 source in the GitHub and ChatGPT Sites publication repositories"]
  ],["File","Role","Use"]);
}
