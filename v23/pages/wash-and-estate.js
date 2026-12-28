/* ========== NCC WASH PAGE ========== */
function renderWash(){
  const p=getProfile(); const tc=getThemeColors(); const W=STATE.wash;
  const componentsMissing=Boolean(p.customLumpWithoutComponents);
  document.getElementById("wash-tax-panel").hidden=componentsMissing;
  document.getElementById("wash-schedule-panel").hidden=componentsMissing;
  if(componentsMissing){
    document.getElementById("wash_cards").innerHTML=`<div class="card warn"><div class="label">Wash estimate unavailable</div><div class="sub">${p.washEvidence}</div></div>`;
    return;
  }
  const sim=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const path=computeWashPath(p,sim.rows);
  const ages=path.map(r=>r.age);
  const last=path[path.length-1];
  const washYears=path.filter(r=>r.wash>0);
  const totalWashed=washYears.reduce((s,r)=>s+r.wash,0);
  const idx=tIdx();
  const atTarget=path[idx]||last;
  const withoutWash=computeWashPath(p,sim.rows,{...W,enabled:false})[idx].dbt;
  const saved=withoutWash-atTarget.dbt;
  const cleared=path.find(r=>r.dbt<=W.targetDBT);
  const sourceGross=Math.max(0,Number(p.washSourceGross??p.lumpSum??0));
  document.getElementById("wash_cards").innerHTML=`
    <div class="card"><div class="label">Washes run</div><div class="value">${washYears.length}</div><div class="sub">${washYears.length?`ages ${washYears[0].age}\u2013${washYears[washYears.length-1].age}`:"none"} \u00b7 ${fmtFull(totalWashed)} recycled</div></div>
    <div class="card good"><div class="label">Residual PSS taxable share @${STATE.targetAge}</div><div class="value">${(atTarget.share*100).toFixed(1)}%</div><div class="sub">source split ${(Number(p.washTaxableShare??0)*100).toFixed(2)}% · source-limited wash schedule</div></div>
    <div class="card ${atTarget.dbt<=W.targetDBT?"good":"warn"}"><div class="label">Illustrative PSS-source tax @${STATE.targetAge}</div><div class="value">${fmtFull(atTarget.dbt)}</div><div class="sub">At the same age with Wash off ${fmtFull(withoutWash)} · estimated reduction ${fmtFull(saved)}</div></div>
    <div class="card"><div class="label">DBT target reached</div><div class="value">${cleared?("age "+cleared.age):"not reached"}</div><div class="sub">target \u2264 ${fmtFull(W.targetDBT)} \u00b7 method: ${W.method==="merged"?"merged warning comparator":"separate interests"}</div></div>
    <div class="card"><div class="label">Original PSS wash source</div><div class="value">${fmtFull(sourceGross)}</div><div class="sub">${sourceGross>0?`${p.washMax??0} maximum source-limited cycle${(p.washMax??0)===1?"":"s"}`:"100% pension: no PSS lump to wash"}</div></div>
    <div class="card"><div class="label">Annual NCC capacity (planning)</div><div class="value">${fmtFull(path[0].capacity)}</div><div class="sub">birthday-model proxy only — verify actual prior-30-June TSB and provider eligibility before every contribution</div></div>`;
  makeChart("wash_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"Taxable component ($)",data:path.map(r=>r.taxable),borderColor:tc.warn,backgroundColor:(tc.warn||"#ffb454")+"22",fill:"origin",tension:.2,borderWidth:2,yAxisID:"y"},
    {label:"Death-benefits tax ($)",data:path.map(r=>r.dbt),borderColor:tc.bad,tension:.2,borderWidth:3,yAxisID:"y"},
    {label:"DBT target",data:ages.map(()=>W.targetDBT),borderColor:tc.good,borderDash:[5,4],pointRadius:0,fill:false,borderWidth:2,yAxisID:"y"},
    {label:"Taxable share (%)",data:path.map(r=>r.share*100),borderColor:tc.acc,borderDash:[3,3],tension:.2,borderWidth:2,yAxisID:"y1"}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.yAxisID==="y1"?c.dataset.label+": "+c.parsed.y.toFixed(1)+"%":c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}},y1:{position:"right",min:0,max:80,grid:{drawOnChartArea:false},ticks:{callback:v=>v+"%"}}}}});
  const rows=path.filter(r=>r.age<=Math.max(80,W.cutoffAge)).map(r=>{
    const ov=(W.schedule||{})[r.age];
    const inp=`<input type="number" class="wash-sched" data-age="${r.age}" min="0" step="5000" placeholder="${fmtFull(W.annual)}" value="${ov!==undefined&&ov!==null?ov:""}" style="width:110px" ${sourceGross<=0?"disabled":""}>`;
    const status=r.wash>0?`<span style="color:var(--good,#2fd492)">washed ${fmtFull(r.wash)}</span>`:`<span class="muted">${r.blocked||"\u2014"}</span>`;
    return[r.age,fmtFull(r.superBal),(r.share*100).toFixed(1)+"%",fmtFull(r.taxable),fmtFull(r.dbt),fmtFull(r.capacity),inp,status];
  });
  renderTable("wash_tbl",rows,["Age","Super (A+B)","Taxable share","Taxable component","DBT if death","NCC capacity","Wash amount","Status"]);
  const washTable=document.getElementById("wash_tbl");
  if(washTable){
    let note=document.getElementById("wash-source-note");
    if(!note){note=document.createElement("div");note.id="wash-source-note";note.className="note";washTable.parentNode.insertBefore(note,washTable);}
    note.innerHTML=`<b>Component provenance:</b> ${p.washEvidence||"No source-backed component split is attached to this custom profile."}`;
  }
  document.querySelectorAll("#wash_tbl .wash-sched").forEach(el=>{
    el.addEventListener("change",()=>{
      const a=Number(el.dataset.age); const v=el.value.trim();
      STATE.wash.schedule=STATE.wash.schedule||{};
      if(v==="")delete STATE.wash.schedule[a]; else STATE.wash.schedule[a]=Math.max(0,Number(v)||0);
      saveState(); rerenderAll();
    });
  });
  const clr=document.getElementById("wash_clear_sched");
  if(clr&&!clr.dataset.bound){clr.dataset.bound="1";clr.addEventListener("click",()=>{STATE.wash.schedule={};saveState();rerenderAll();});}
}

/* ========== ESTATE & DBT ========== */
function renderEstate(){
  const p=getProfile();const tc=getThemeColors();const ta=STATE.targetAge;const idx=tIdx();
  const componentsMissing=Boolean(p.customLumpWithoutComponents);
  const likely=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const DBT=0.17;                 // 15% + 2% Medicare on taxable super component to a non-dependant
  const CGT_DISC=0.235;           // Higher-tax sensitivity applies this rate to all of Pool C
  const POOLC_GAIN_SHARE=0.50;    // assume ~half of Pool C balance is unrealised gain (rest is cost base, untaxed)
  const CGT_MID=0.30*0.50;        // ~30% marginal x 50% discount = 15% effective on the gain only
  const ages=likely.rows.map(r=>r.age);
  const washPath=computeWashPath(p,likely.rows);
  const aftertax=likely.rows.map((r,wi)=>{
    const superGross=r.abp+r.acc, poolCGross=r.poolC;
    const taxableNow=washPath[wi].taxable;
    const superNet=superGross*(1-DBT);
    const poolCNet=poolCGross*(1-CGT_DISC);
    const superNetMid=superGross-taxableNow*DBT;
    const poolCNetMid=poolCGross-(poolCGross*POOLC_GAIN_SHARE*CGT_MID);
    return{age:r.age,poolCGross,dbtNow:taxableNow*DBT,
      superNet,poolCNet,totalNet:superNet+poolCNet,
      superNetMid,poolCNetMid,totalNetMid:superNetMid+poolCNetMid,
      totalGross:r.total};
  });
  const atTarget=aftertax[idx];
  document.getElementById("estate_cards").innerHTML=`
    <div class="card"><div class="label">Gross investments @${ta}</div><div class="value">${fmt$(atTarget.totalGross)}</div><div class="sub">Modelled Pool A + B + C before tax</div></div>
    <div class="card accent"><div class="label">PSS-source tax @${ta}</div><div class="value">${componentsMissing?"Unavailable":fmtFull(atTarget.dbtNow)}</div><div class="sub">${componentsMissing?"The custom opening has no verified PSS lump components.":"Matches the Wash page. Other super tax remains unresolved."}</div></div>
    <div class="card warn"><div class="label">After higher-tax scenario @${ta}</div><div class="value">${fmt$(atTarget.totalNet)}</div><div class="sub">Illustrates 17% on super and 23.5% on all of Pool C</div></div>
    <div class="card"><div class="label">Super after illustrative tax @${ta}</div><div class="value">${fmt$(atTarget.superNet)}</div><div class="sub">Applies 17% to the full modelled super balance</div></div>
    <div class="card"><div class="label">Pool C after illustrative sale tax @${ta}</div><div class="value">${fmt$(atTarget.poolCNet)}</div><div class="sub">Applies 23.5% to the full Pool C balance for this scenario. Actual CGT uses the gain.</div></div>
  `;
  makeChart("estate_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"Gross investments",data:aftertax.map(r=>r.totalGross),borderColor:tc.muted,borderDash:[3,3],tension:.2,pointRadius:0},
    ...(componentsMissing?[]:[{label:"After PSS-source tax and assumed ETF sale",data:aftertax.map(r=>r.totalNetMid),borderColor:tc.good,borderWidth:3,tension:.2,pointRadius:0}]),
    {label:"After higher-tax scenario",data:aftertax.map(r=>r.totalNet),borderColor:tc.warn,borderDash:[5,4],tension:.2,pointRadius:0}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}}});
  // The donut uses the higher-tax scenario.
  if(STATE.charts["estate_donut"])STATE.charts["estate_donut"].destroy();
  STATE.charts["estate_donut"]=new Chart(document.getElementById("estate_donut"),{type:"doughnut",data:{
    labels:["Super after illustrative tax","Pool C after illustrative sale tax","Illustrative taxes"],
    datasets:[{data:[atTarget.superNet,atTarget.poolCNet,atTarget.totalGross-atTarget.totalNet],backgroundColor:[tc.poolA,tc.poolC,tc.warn],borderWidth:0}]
  },options:{maintainAspectRatio:true,responsive:false,plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.label+": "+fmt$(c.raw)}}}}});
  wireChartFocus("estate_donut",document.getElementById("estate_donut"));
  renderTable("estate_tbl",[75,80,85,90,95].filter(a=>a<=95).map(age=>{
    const r=aftertax[age-p.retireAge];
    return[age,fmt$(r.totalGross),componentsMissing?"—":fmt$(r.totalNetMid),fmt$(r.totalNet),componentsMissing?"—":fmt$(r.totalGross-r.totalNetMid),fmt$(r.totalGross-r.totalNet)];
  }),["Age","Gross investments","After PSS-source tax and ETF sale","After higher-tax scenario","PSS tax and ETF sale tax","Higher-tax scenario"]);
}
