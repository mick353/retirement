/* ========== EXECUTIVE SUMMARY ========== */
function renderExecutive(){
  const p=getProfile();const tbcAlloc=calcTBCAllocation(p.grossPension,p.lumpSum,p.hostplus,p.tbc);
  const conservative=runModel({profile:p,abpReturn:SCENARIOS.conservative.abp,accumReturn:SCENARIOS.conservative.accum});
  const base=runModel({profile:p,abpReturn:SCENARIOS.base.abp,accumReturn:SCENARIOS.base.accum});
  const likely=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const ta=STATE.targetAge,idx=tIdx();
  document.getElementById("exec_chart_title").textContent=`Investments at age ${ta} against your minimum goal`;
  const rows=[
    {name:"Conservative 4.0%",sim:conservative,r:SCENARIOS.conservative.abp},
    {name:"Base 5.0%",sim:base,r:SCENARIOS.base.abp},
    {name:`Likely ${fmtPct(STATE.likely)}`,sim:likely,r:STATE.likely}
  ];
  const conserv_cap=conservative.rows[idx].total;
  const base_cap=base.rows[idx].total;
  const likely_cap=likely.rows[idx].total;
  const tsb=tbcAlloc.sv+(p.poolA_day1??tbcAlloc.poolA)+(p.poolB_day1??tbcAlloc.poolB);
  const operatingRows=likely.rows.filter(r=>!r.launchSnapshot);
  let cumP=0,cumD=0;operatingRows.forEach(r=>{cumP+=r.pensionSpent??r.pension;cumD+=r.realExit+r.extraDraw+(r.poolCDraw||0);});
  const avgIncome=(cumP+cumD)/Math.max(1,operatingRows.length);
  const floorStatus=targetStatus(conserv_cap,p);const baseStatus=targetStatus(base_cap,p);const likelyStatus=targetStatus(likely_cap,p);
  const ncStatus=Number(p.washSourceGross??p.lumpSum??0)<=0
    ? {cls:"warn",label:"No PSS wash",detail:"100% pension has no PSS lump source"}
    : p.locked?{cls:"good",label:"Wash strategy",detail:`TSB ${Math.round((p.tbc-tsb)/1000)}k below TBC — source limit ${p.washMax??5} cycles`}
    :(tsb>p.tbc?{cls:"warn",label:"NCC eligibility review",detail:"DB special value is above the TBC planning anchor"}:{cls:"good",label:"PSS wash modelled",detail:`source limit ${p.washMax??0} cycles; verify annual eligibility`});
  document.getElementById("exec_badges").innerHTML=[
    pillHtml(likelyStatus,`Active ${fmtPct(STATE.likely)}: `),pillHtml(floorStatus,"Reference 4%: "),pillHtml(baseStatus,"Reference 5%: "),pillHtml(ncStatus),
    `<span class="status-pill good">Today dollars<span class="muted"> · No nominal drift</span></span>`,
    `<span class="status-pill good">Target age ${ta}<span class="muted"> · Adjust via slider</span></span>`
  ].join("");
  document.getElementById("exec_cards").innerHTML=`
    <div class="card accent"><div class="label">Presentation answer</div><div class="value">${isRailBProfile(p)?(PSS_ELECTIONS[p.pssElection]?.label||"Rail B selected"):"Rail A control"}</div><div class="sub">Active source set; compare pension, capital, TBC, spending surplus/gap, wash and estate outcomes together.</div></div>
    <div class="card"><div class="label">TBC planning anchor</div><div class="value">${fmt$(p.tbc)}</div><div class="sub">TBC headroom $${tbcAlloc.poolA.toLocaleString()}; Day 1 Pool A $${(p.poolA_day1??tbcAlloc.poolA).toLocaleString()} after $5k XD.</div></div>
    <div class="card ${likelyStatus.cls}"><div class="label">Active capital @${ta}</div><div class="value">${fmtFull(likely_cap)}</div><div class="sub">${fmtPct(STATE.likely)} real · ${likelyStatus.detail}.</div></div>
    <div class="card"><div class="label">Fixed comparison range @${ta}</div><div class="value">${fmt$(conserv_cap)} – ${fmt$(base_cap)}</div><div class="sub">4.0% conservative and 5.0% base references.</div></div>
    <div class="card"><div class="label">Pool A / B / C start</div><div class="value">${fmt$(p.poolA_day1??tbcAlloc.poolA)} / ${fmt$(p.poolB_day1??tbcAlloc.poolB)} / ${fmt$(p.poolC_day1??0)}</div><div class="sub">${openingPoolNote(p)}</div></div>
    <div class="card"><div class="label">Average usable income</div><div class="value">${fmt$(avgIncome)}/yr</div><div class="sub">PSS plus funded investment-pool spending, likely path to 95.</div></div>
  `;
  const c=getThemeColors();
  makeChart("exec_chart",{
    type:"bar",
    data:{labels:rows.map(r=>r.name),datasets:[
      {label:`Capital @${ta}`,data:rows.map(r=>r.sim.rows[idx].total),backgroundColor:c.acc,borderColor:c.acc,borderWidth:1},
      {type:"line",label:"Minimum investment goal",data:rows.map(()=>p.floor*1000),borderColor:c.warn,borderDash:[5,5],pointRadius:0,borderWidth:2},
      {type:"line",label:capitalReferenceLabel(p,"target"),data:rows.map(()=>p.target*1000),borderColor:c.acc2,borderDash:[4,4],pointRadius:0,borderWidth:2},
      {type:"line",label:capitalReferenceLabel(p,"strong"),data:rows.map(()=>p.strong*1000),borderColor:c.acc3,borderDash:[3,4],pointRadius:0,borderWidth:2}
    ]},
    options:{responsive:true,maintainAspectRatio:false,interaction:{mode:"index",intersect:false},
      plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},scales:{y:{ticks:{callback:moneyTick}}}}
  });
  renderTable("exec_tbl",rows.map(r=>{
    const cap=r.sim.rows[idx].total;const st=targetStatus(cap,p);
    const margin=threshold=>cap<threshold?`−${fmtFull(threshold-cap)}`:fmtFull(cap-threshold);
    return[r.name,fmtFull(cap),margin(p.floor*1000),margin(p.target*1000),margin(p.strong*1000),`<span class="audit-${st.cls==="good"?"ok":"lock"}">${st.label}</span>`];
  }),["Scenario",`Capital @${ta}`,`Minimum margin (${fmtFull(p.floor*1000)})`,`${capitalReferenceLabel(p,"target")} margin (${fmtFull(p.target*1000)})`,`${capitalReferenceLabel(p,"strong")} margin (${fmtFull(p.strong*1000)})`,"Minimum goal"]);
  document.getElementById("exec_policy").innerHTML=[
    ["PSS election",isRailBProfile(p)?(PSS_PROJECTION_BASES[STATE.pssProjectionBasis].elections[p.pssElection]?.label||"Selected"):"Rail A control","Compare every source-backed election available in the selected provider basis; Pool C routing, TBC use and the pension-versus-capital trade-off update together."],
    ["TBC mechanics","Use $2.1M anchor","Today's-dollar modelling means future indexation is not double-counted; update only if real policy changes."],
    ["Pool C spending policy",modelledPoolCLabel(STATE.poolCPolicy,STATE.poolCReserve),poolCPolicyExplanation()],
    ["Spend rule",STATE.spendMode==="returnPct"?`${fmtPctClean(STATE.spendReturnPct,0)} of positive annual investment earnings`:(STATE.spendMode==="drawPct"?`${fmtPctClean(STATE.spendReturnPct,0)} of the mandatory ABP drawdown`:"Age bands ($ / % return / % draw)"),"Controls the annual lifestyle gap above the PSS pension."],
    ["Annual review","Update source inputs","Refresh PSS indexation, TBC, concessional caps, Hostplus balance, and actual spending bands."]
  ].map(([k,v,s])=>`<div class="decision-card"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join("");
}

/* ========== OVERVIEW ========== */
function renderOverview(){
  const p=getProfile();const tbcAlloc=calcTBCAllocation(p.grossPension,p.lumpSum,p.hostplus,p.tbc);
  const openingA=p.poolA_day1??tbcAlloc.poolA;
  const pssInPoolA=Math.min(p.lumpSum,openingA);
  const hostplusInPoolA=Math.max(0,openingA-pssInPoolA);
  const conserv=runModel({profile:p,abpReturn:SCENARIOS.conservative.abp,accumReturn:SCENARIOS.conservative.accum});
  const base=runModel({profile:p,abpReturn:SCENARIOS.base.abp,accumReturn:SCENARIOS.base.accum});
  const likely=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const ta=STATE.targetAge;const idx=tIdx();
  document.getElementById("targetBanner").innerHTML=`
    <div class="tier"><div class="lbl">Minimum investment goal</div><div class="v">${fmtFull(p.floor*1000)} @${ta}</div></div>
    <div class="tier"><div class="lbl">${capitalReferenceLabel(p,"target")}</div><div class="v">${fmtFull(p.target*1000)} @${ta}</div></div>
    <div class="tier"><div class="lbl">${capitalReferenceLabel(p,"strong")}</div><div class="v">${fmtFull(p.strong*1000)} @${ta}</div></div>
    <div class="tier"><div class="lbl">Aspirational</div><div class="v">${fmt$(2000000)} @${ta}</div></div>
  `;
  const spending=fundedSpendingSummary(likely.rows);
  document.getElementById("ovCards").innerHTML=`
    <div class="card accent"><div class="label">Combined capital @${p.retireAge}</div><div class="value">${fmt$(openingA+(p.poolB_day1??tbcAlloc.poolB)+(p.poolC_day1??0))}</div><div class="sub">Pool A ${fmt$(openingA)} · Pool B ${fmt$(p.poolB_day1??tbcAlloc.poolB)} · Pool C ${fmt$(p.poolC_day1??0)}</div></div>
    <div class="card"><div class="label">Net PSS pension</div><div class="value">${fmt$(p.netPension)}/yr</div><div class="sub">${fmtPF(p.netPension/26)}/fortnight · CPI-indexed floor</div></div>
    <div class="card good"><div class="label">Average annual spending funded</div><div class="value">${fmtFull(spending.average)}/yr</div><div class="sub">${fmtPF(spending.average/26)}/fortnight · ${spending.years} spending years to age ${likely.rows.at(-1).age}</div></div>
    <div class="card"><div class="label">Likely capital @${ta}</div><div class="value">${fmt$(likely.rows[idx].total)}</div><div class="sub">${fmtPct(STATE.likely)} real</div></div>
    <div class="card"><div class="label">Base capital @${ta}</div><div class="value">${fmt$(base.rows[idx].total)}</div><div class="sub">5.0% real</div></div>
    <div class="card warn"><div class="label">Conservative @${ta}</div><div class="value">${fmt$(conserv.rows[idx].total)}</div><div class="sub">4.0% real</div></div>
  `;
  document.getElementById("tbcGrid").innerHTML=`
    <div class="tbc-cell"><div class="lbl">Gross PSS pension</div><div class="v">${fmt$(p.grossPension)}</div><div class="sv">pa, used for SV</div></div>
    <div class="tbc-cell"><div class="lbl">Pension special value</div><div class="v">${fmt$(tbcAlloc.sv)}</div><div class="sv">gross × 16</div></div>
    <div class="tbc-cell"><div class="lbl">TBC at retirement</div><div class="v">${fmt$(p.tbc)}</div><div class="sv">today's-dollar anchor</div></div>
    <div class="tbc-cell"><div class="lbl">Initial TBC headroom</div><div class="v">${fmt$(tbcAlloc.headroom0)}</div><div class="sv">TBC − SV</div></div>
    <div class="tbc-cell"><div class="lbl">PSS lump → Pool A</div><div class="v">${fmt$(pssInPoolA)}</div><div class="sv">Uses the buffered Pool A limit first</div></div>
    <div class="tbc-cell"><div class="lbl">Hostplus → Pool A</div><div class="v">${fmt$(hostplusInPoolA)}</div><div class="sv">Fills remaining room in Pool A</div></div>
    <div class="tbc-cell"><div class="lbl">Hostplus → Pool C</div><div class="v">${fmt$(p.hostplus-hostplusInPoolA)}</div><div class="sv">Opening investment outside super</div></div>
    <div class="tbc-cell"><div class="lbl">Day-1 headroom remaining</div><div class="v">${fmt$(p.poolA_day1!==undefined?Math.max(0,p.tbc-tbcAlloc.sv-p.poolA_day1):tbcAlloc.headroomFinal)}</div><div class="sv">${p.poolA_day1!==undefined?openingSourceLabel(p)+" · deliberate buffer":tbcAlloc.headroomFinal===0?"fully saturated":"spare cap"}</div></div>
  `;
  const ages=likely.rows.map(r=>r.age);const tc=getThemeColors();
  makeChart("ov_scen",{type:"line",data:{labels:ages,datasets:[
    {label:"Conservative (4%)",data:conserv.rows.map(r=>r.total),borderColor:tc.warn,tension:.25,fill:false},
    {label:"Base (5%)",data:base.rows.map(r=>r.total),borderColor:tc.acc,tension:.25,fill:false},
    {label:`Likely (${realReturnPercent(STATE.likely)}%)`,data:likely.rows.map(r=>r.total),borderColor:tc.good,tension:.25,fill:false}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}},_milestones:[{age:65,label:"65"},{age:75,label:"75"},{age:80,label:"80"}]});
  renderTable("ov_scen_tbl",[p.retireAge,65,70,ta,80,85,90,95].filter((a,i,ar)=>ar.indexOf(a)===i&&a>=p.retireAge&&a<=95).map(age=>{
    const i2=age-p.retireAge;return[age,fmt$(conserv.rows[i2].total),fmt$(base.rows[i2].total),fmt$(likely.rows[i2].total)];
  }),["Age","Conservative","Base","Likely"]);
  const mandRows=likely.rows.filter(r=>[60,62,65,67,70,72,75,77,80,82,85,90].includes(r.age)).map(r=>[r.age,fmtPct(mandRate(r.age),1),fmt$(r.abp),fmt$(r.mandDraw),fmt$(r.realExit),fmt$(r.surplus),fmt$(r.poolC)]);
  renderTable("ov_mand_tbl",mandRows,["Age","Min rate","Pool A balance","Mandatory $","Used for gap","Surplus→C","Pool C balance"]);
}

/* ========== PRE-60 TRACKER ========== */
// Calendar anchors: Michael born 21 Dec 1973; retires 21 Dec 2033 at exactly 60.
// Phase 2 starts Jul 2026 = age 52.58; Phase 3 starts Mar 2028 = age 54.25.
const PRE60_PHASE2_AGE=52.583; // July 2026
const PRE60_PHASE3_AGE=54.25;  // March 2028
const PRE60_SALARY_SACRIFICE=650;
const PRE60_DIRECT_CONTRIBUTION=550;
const PRE60_CONTRIBUTIONS_TAX=0.15;
function projectPre60(startAge,currentBalance,realReturn){
  let age=startAge,balance=currentBalance;
  const rows=[{age,balance}];
  while(age<60-1e-9){
    const annualContribution=age<PRE60_PHASE2_AGE?0:26*(PRE60_SALARY_SACRIFICE*(1-PRE60_CONTRIBUTIONS_TAX)+(age<PRE60_PHASE3_AGE?0:PRE60_DIRECT_CONTRIBUTION));
    const nextPhase=age<PRE60_PHASE2_AGE?PRE60_PHASE2_AGE:age<PRE60_PHASE3_AGE?PRE60_PHASE3_AGE:60;
    const nextAge=Math.min(age+0.25,nextPhase,60);
    const elapsed=nextAge-age;
    balance=balance*Math.pow(1+realReturn,elapsed)+annualContribution*elapsed;
    age=nextAge;
    rows.push({age,balance});
  }
  return rows;
}

function renderPre60(){
  const tc=getThemeColors();
  const input=(id,fallback)=> {
    const value=document.getElementById(id).valueAsNumber;
    return Number.isFinite(value)?value:fallback;
  };
  const startAge=Math.min(60,Math.max(50,input("pre60_cpage",52.5)));
  const currentBal=Math.max(0,input("pre60_current",24522));
  const phase2Start=PRE60_PHASE2_AGE, phase3Start=PRE60_PHASE3_AGE;
  const ss_pf=PRE60_SALARY_SACRIFICE,direct_pf=PRE60_DIRECT_CONTRIBUTION;
  const ss_yr=ss_pf*26*(1-PRE60_CONTRIBUTIONS_TAX),direct_yr=direct_pf*26;
  const ret=Math.min(15,Math.max(0,input("pre60_ret",6.5)))/100;
  const years=projectPre60(startAge,currentBal,ret);
  const finalBal=years.at(-1).balance;
  document.getElementById("pre60_cards").innerHTML=`
    <div class="card accent"><div class="label">Projected Hostplus @60</div><div class="value">${fmt$(finalBal)}</div><div class="sub">Starting ${fmt$(currentBal)} @${startAge} · ${fmtPct(ret)} real</div></div>
    <div class="card"><div class="label">Phase 1 (to Jul 2026): growth only</div><div class="value">$0/yr</div><div class="sub">Liquidity phase — no new super contributions</div></div>
    <div class="card"><div class="label">Phase 2 (from July 2026)</div><div class="value">${fmtFull(ss_yr)}/yr credited</div><div class="sub">${fmtFull(ss_pf)} gross salary sacrifice per fortnight, less 15% contributions tax</div></div>
    <div class="card good"><div class="label">Phase 3 (from March 2028)</div><div class="value">${fmtFull(ss_yr+direct_yr)}/yr credited</div><div class="sub">Adds ${fmtFull(direct_pf)} per fortnight in after-tax contributions</div></div>
  `;
  makeChart("pre60_chart",{type:"line",data:{
    labels:years.map(y=>y.age.toFixed(2)),
    datasets:[{label:"Hostplus balance",data:years.map(y=>y.balance),borderColor:tc.good,backgroundColor:tc.good+"22",fill:true,tension:.3,pointRadius:0}]
  },options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>"Balance: "+fmtFull(c.parsed.y)}}},
    scales:{x:{ticks:{maxTicksLimit:8}},y:{ticks:{callback:moneyTick}}}}});
  // Balance at each phase boundary taken from the simulated path (not approximations)
  const phases=[
    [startAge,phase2Start,"Phase 1 — liquidity",0,"Growth only through June 2026"],
    [Math.max(startAge,phase2Start),phase3Start,"Phase 2 — salary sacrifice",ss_yr,"$650 gross per fortnight less 15% contributions tax"],
    [Math.max(startAge,phase3Start),60,"Phase 3 — salary sacrifice and direct",ss_yr+direct_yr,"Adds $550 per fortnight from March 2028"]
  ];
  renderTable("pre60_tbl",phases.filter(([from,to])=>from<to).map(([from,to,label,contribution,note])=>[
    `${from.toFixed(1)}–${to.toFixed(1)}`,label,fmt$(contribution),
    fmt$(years.find(row=>row.age>=to)?.balance??finalBal),note
  ]),["Age range","Phase","Annual contributions credited","Balance at phase end","Notes"]);
  const canonical=317448;
  const delta=finalBal-canonical;
  document.getElementById("pre60_recal_result").innerHTML=`
    <div class="cards" style="margin-top:8px">
      <div class="card"><div class="label">Projected @60 (from actuals)</div><div class="value">${fmt$(finalBal)}</div><div class="sub">Starting ${fmt$(currentBal)} @${startAge}</div></div>
      <div class="card ${delta>=0?"good":"warn"}"><div class="label">vs canonical $317,448</div><div class="value">${delta>=0?"+":""}${fmt$(delta)}</div><div class="sub">${delta>=0?"Tracking ahead":"Tracking behind"} · ${fmtPct(ret)} return</div></div>
    </div>
  `;
}

/* ========== THREE-POOL ========== */
function poolChartAges(retireAge,targetAge){
  return [...new Set([65,targetAge,80,90])].filter(a=>a>=retireAge&&a<=95).sort((a,b)=>a-b);
}
function renderTwoPool(){
  const p=getProfile();const sim=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const tbcAlloc=sim.tbcAlloc;const tc=getThemeColors();const ta=STATE.targetAge;const idx=tIdx();
  document.getElementById("tpCards").innerHTML=`
    <div class="card"><div class="label">Pool A @${p.retireAge} · opening</div><div class="value">${fmt$(p.poolA_day1??tbcAlloc.poolA)}</div><div class="sub">Before any one-off · ${openingSourceLabel(p)}</div></div>
    <div class="card"><div class="label">Pool B @${p.retireAge} · opening</div><div class="value">${fmt$(p.poolB_day1??tbcAlloc.poolB)}</div><div class="sub">Before any one-off · accumulation</div></div>
    <div class="card"><div class="label">Pool C @${p.retireAge} · opening</div><div class="value">${fmt$(p.poolC_day1??0)}</div><div class="sub">Before any one-off · external investments</div></div>
    <div class="card"><div class="label">Pool A @${ta}</div><div class="value">${fmt$(sim.rows[idx].abp)}</div><div class="sub">After withdrawals and transfers</div></div>
    <div class="card"><div class="label">Pool B @${ta}</div><div class="value">${fmt$(sim.rows[idx].acc)}</div><div class="sub">Closing accumulation balance</div></div>
    <div class="card good"><div class="label">Pool C @${ta}</div><div class="value">${fmt$(sim.rows[idx].poolC)}</div><div class="sub">Closing external balance</div></div>
  `;
  // Donuts at key ages
  const keyAges=poolChartAges(p.retireAge,ta);
  for(const name of Object.keys(STATE.charts)){
    if(name.startsWith("donut_")){
      STATE.charts[name].destroy();
      delete STATE.charts[name];
    }
  }
  const donutRow=document.getElementById("donut_row");donutRow.innerHTML="";
  keyAges.forEach(age=>{
    const wrap=document.createElement("div");wrap.style.cssText="text-align:center;";
    const r=sim.rows[age-p.retireAge];
    const label=document.createElement("div");label.textContent=`Age ${age} · ${fmt$(r.total)}`;
    label.style.cssText="font-size:.875rem;color:var(--muted);margin-bottom:4px";
    const canvas=document.createElement("canvas");canvas.id=`donut_${age}`;canvas.style.cssText="width:120px;height:120px;max-width:120px;max-height:120px";
    wrap.appendChild(label);donutRow.appendChild(wrap);
    if(r.total<RETIREMENT_ENGINE.FUNDING_TOLERANCE){
      const message=document.createElement("p");message.textContent="No investments left";
      wrap.appendChild(message);return;
    }
    canvas.setAttribute("role","img");
    canvas.setAttribute("aria-label",`Age ${age}. Pool A ${fmtFull(r.poolA)}, Pool B ${fmtFull(r.poolB)}, Pool C ${fmtFull(r.poolC)}`);
    wrap.appendChild(canvas);
    setTimeout(()=>{
      if(!canvas.isConnected)return;
      const id=canvas.id;
      STATE.charts[id]=new Chart(canvas,{type:"doughnut",data:{labels:["Pool A","Pool B","Pool C"],datasets:[{data:[Math.max(0,r.abp),Math.max(0,r.acc),Math.max(0,r.poolC)],backgroundColor:[tc.poolA,tc.poolB,tc.poolC],borderWidth:0}]},options:{maintainAspectRatio:true,responsive:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>`${c.label}: ${fmt$(c.raw)} (${(c.raw/(r.total||1)*100).toFixed(0)}%)`}}}}});
    },0);
  });
  makeChart("tp_chart",{type:"line",data:{labels:sim.rows.map(r=>r.age),datasets:[
    {label:"Pool A (ABP)",data:sim.rows.map(r=>r.abp),borderColor:tc.poolA,backgroundColor:tc.poolA+"33",fill:true,tension:.2},
    {label:"Pool B (Accum)",data:sim.rows.map(r=>r.acc),borderColor:tc.poolB,backgroundColor:tc.poolB+"33",fill:true,tension:.2},
    {label:"Pool C (External ETF)",data:sim.rows.map(r=>r.poolC),borderColor:tc.poolC,backgroundColor:tc.poolC+"33",fill:true,tension:.2}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}}});
  renderTable("tp_tbl",[p.retireAge,65,70,ta,80,85,90,95].filter((a,i,ar)=>ar.indexOf(a)===i&&a>=p.retireAge&&a<=95).sort((a,b)=>a-b).map(age=>{
    const r=sim.rows[age-p.retireAge];const tot=r.total||1;
    return[age,fmt$(r.abp),fmt$(r.acc),fmt$(r.poolC),fmt$(r.total),
      ((r.abp/tot)*100).toFixed(0)+"% / "+((r.acc/tot)*100).toFixed(0)+"% / "+((r.poolC/tot)*100).toFixed(0)+"%"];
  }),["Age","Pool A","Pool B","Pool C","Total","A / B / C mix"]);
}
