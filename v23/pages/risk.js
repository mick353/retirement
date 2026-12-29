/* ========== MONTE CARLO ========== */
function renderMC(){
  const p=getProfile();const tc=getThemeColors();const ta=STATE.targetAge;const idx=tIdx();
  const mc=runMC({profile:p,runs:STATE.runs,mean:STATE.likely,sd:STATE.vol,includeFunding:true});
  const metric=(label,count)=>`<div class="card"><div class="label">${label}</div><div class="value">${fmtPct(count/STATE.runs,1)}</div><div class="sub">${count} of ${STATE.runs} paths</div></div>`;
  document.getElementById("mc_funding_note").textContent=idx>0
    ?`Spending checks cover every year through age ${ta}. Capital is measured at age ${ta} against a ${fmtFull(p.floor*1000)} floor. ${STATE.essentialSpending===null?"Set essential spending in Plan controls to test it separately.":`Essentials are ${fmtFull(STATE.essentialSpending)} per year.`}`
    :"The selected age is the opening snapshot before the first spending year.";
  const opening=runModel({profile:p,endAge:p.retireAge}).rows[0];
  if(opening.oneOffRequested>0)document.getElementById("mc_funding_note").textContent+=
    ` Annual counts exclude the retirement one-off. On every path ${fmtCents(opening.oneOffFunded)} is paid and ${fmtCents(opening.oneOffShortfall)} is unpaid at retirement.`;
  const fundingCards=(age,qualifier)=>{
    const tallies=mc.funding[age-p.retireAge];
    if(!tallies||age<=p.retireAge)return "";
    return [
      metric("Capital floor"+qualifier,tallies.capital),
      metric("Full budget every year"+qualifier,tallies.lifestyle),
      metric((opening.oneOffRequested?"Annual budget and capital floor":"Full budget and capital floor")+qualifier,tallies.lifestyleAndCapital),
      ...(STATE.essentialSpending===null?[]:[
        metric("Essentials every year"+qualifier,tallies.essentials),
        metric("Essentials and capital floor"+qualifier,tallies.essentialsAndCapital),
      ]),
    ].join("");
  };
  const later=STATE.laterCheckAge;
  document.getElementById("mc_funding").innerHTML=fundingCards(ta,later===null?"":` through ${ta}`)+(later===null?"":fundingCards(later,` through ${later}`));
  if(later!==null)document.getElementById("mc_funding_note").textContent+=` The age-${later} check uses these same ${STATE.runs} market histories and the same investment goal.`;
  const ages=[];for(let i=0;i<mc.years;i++)ages.push(p.retireAge+i);
  document.getElementById("mc_cards").innerHTML=`
    <div class="card warn"><div class="label">P10 @${ta}</div><div class="value">${fmt$(mc.percentiles[0][idx])}</div><div class="sub">downside</div></div>
    <div class="card"><div class="label">P25 @${ta}</div><div class="value">${fmt$(mc.percentiles[1][idx])}</div><div class="sub">low quartile</div></div>
    <div class="card good"><div class="label">Median @${ta}</div><div class="value">${fmt$(mc.percentiles[2][idx])}</div><div class="sub">central path</div></div>
    <div class="card"><div class="label">P75 @${ta}</div><div class="value">${fmt$(mc.percentiles[3][idx])}</div><div class="sub">upper quartile</div></div>
    <div class="card accent"><div class="label">P90 @${ta}</div><div class="value">${fmt$(mc.percentiles[4][idx])}</div><div class="sub">upside</div></div>
    <div class="card"><div class="label">Repeatable sample</div><div class="value" style="font-size:15px">Seed ${STATE.simulationSeed}</div><div class="sub">Change it only to inspect a different sample</div></div>
  `;
  makeChart("mc_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"P90",data:mc.percentiles[4],borderColor:tc.acc2,backgroundColor:tc.acc2+"33",fill:"+1",pointRadius:0,tension:.2},
    {label:"P75",data:mc.percentiles[3],borderColor:tc.acc2+"99",backgroundColor:tc.acc+"22",fill:"+1",pointRadius:0,tension:.2},
    {label:"P50 (median)",data:mc.percentiles[2],borderColor:tc.good,backgroundColor:tc.good+"22",fill:"+1",pointRadius:0,tension:.2,borderWidth:3},
    {label:"P25",data:mc.percentiles[1],borderColor:tc.acc3+"99",backgroundColor:tc.acc3+"22",fill:"+1",pointRadius:0,tension:.2},
    {label:"P10",data:mc.percentiles[0],borderColor:tc.warn,fill:false,pointRadius:0,tension:.2},
    {label:"Floor "+fmt$(p.floor*1000),data:ages.map(()=>p.floor*1000),borderColor:tc.bad,borderDash:[4,4],pointRadius:0,fill:false}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}},_milestones:[{age:65,label:"65"},{age:75,label:"75"},{age:80,label:"80"}]});
}

/* ========== HISTOGRAM ========== */
function histogramGroups(sorted,p){
  const cuts=new Map();
  for(const [label,amount] of [["Minimum",p.floor],["Profile target",p.target],["Profile strong",p.strong]]){
    const value=amount*1000;
    cuts.set(value,[...(cuts.get(value)||[]),label]);
  }
  const levels=[...cuts].sort(([a],[b])=>a-b);
  const rows=Array.from({length:levels.length+1},(_,i)=>{
    const low=levels[i-1]?.[0]??-Infinity,high=levels[i]?.[0]??Infinity;
    const name=i===0?"Below "+fmtFull(high):fmtFull(low)+(Number.isFinite(high)?" to below "+fmtFull(high):" and above");
    const group=sorted.filter(value=>value>=low&&value<high);
    const count=group.length;
    const median=modelPercentile(group,.5);
    return [name,count,(100*count/sorted.length).toFixed(1)+"%",median===null?"—":fmtFull(median)];
  });
  return {levels,rows};
}
function renderHistogram(){
  const p=getProfile(),tc=getThemeColors(),ta=STATE.targetAge;
  const sorted=runMC({profile:p}).samplesAtTarget.sort((a,b)=>a-b);
  const {levels,rows}=histogramGroups(sorted,p);
  const min=sorted[0],max=sorted.at(-1),bins=max===min?1:25;
  const width=(max-min)/bins;
  const counts=Array(bins).fill(0);
  for(const value of sorted)counts[width?Math.min(bins-1,Math.floor((value-min)/width)):0]++;
  const labels=counts.map((_,i)=>fmt$(min+i*width));
  const floor=p.floor*1000;
  const colors=counts.map((_,i)=>{
    const left=min+i*width,right=i===bins-1?max:min+(i+1)*width;
    if(left>=floor)return tc.good+"cc";
    return (right<floor||(right===floor&&i!==bins-1)?tc.bad:tc.warn)+"cc";
  });
  const pct=q=>modelPercentile(sorted,q);
  document.getElementById("hist_title").textContent=`Outcome distribution at age ${ta} (${STATE.runs} runs)`;
  const stats=[["P10",pct(.10)],["P25",pct(.25)],["Median",pct(.5)],["P75",pct(.75)],["P90",pct(.90)],["Mean",sorted.reduce((s,v)=>s+v,0)/sorted.length]];
  document.getElementById("hist_cards").innerHTML=stats.map(([label,value])=>`<div class="card"><div class="label">${label}</div><div class="value">${fmt$(value)}</div></div>`).join("");
  makeChart("hist_chart",{type:"bar",data:{labels,datasets:[
    {label:`Capital outcomes @${ta}`,data:counts,backgroundColor:colors,borderWidth:0}
  ]},options:{maintainAspectRatio:false,responsive:true,
    plugins:{legend:{display:false},tooltip:{callbacks:{title:c=>width?fmtFull(min+c[0].dataIndex*width)+" – "+fmtFull(min+(c[0].dataIndex+1)*width):fmtFull(min),label:c=>c.parsed.y+" runs ("+((c.parsed.y/STATE.runs)*100).toFixed(1)+"%)"}}},
    scales:{x:{ticks:{maxTicksLimit:8},title:{display:true,text:"Capital at target age (today's $)"}},y:{title:{display:true,text:"Run count"}}}}});
  const below=sorted.filter(value=>value<floor).length;
  document.getElementById("hist_thresholds").textContent=`${below} of ${sorted.length} runs finish below your ${fmtFull(floor)} minimum. `+
    (width?"Amber marks a bar spanning the minimum. ":"Every run has the same closing balance. ")+
    levels.map(([value,names])=>names.join(" / ")+" "+fmtFull(value)).join(" · ")+". Each run appears in one range. Shares are rounded independently.";
  renderTable("hist_tbl",rows,["Investment range","Runs","% of runs","Median in range"]);
}

/* ========== LONGEVITY ========== */
function renderLongevity(){
  const p=getProfile();const tc=getThemeColors();
  const N=Math.min(STATE.runs,500);const endAge=105;
  const startAge=p.retireAge;const years=endAge-startAge+1;
  // Run longevity paths through the selected age-105 tail horizon.
  const samplesAll=[];for(let y=0;y<years;y++)samplesAll.push([]);
  for(let r=0;r<N;r++){
    const random=seededRandom(STATE.simulationSeed+500000+r*7919+Math.round(p.lumpSum||0));
    const seq=[];for(let y=0;y<years;y++){const z=gauss(random);const ret=Math.max(-.55,Math.min(.45,STATE.likely+STATE.vol*z));seq.push({A:ret,B:ret*0.85});}
    const sim=runModel({profile:p,annualReturns:seq,endAge});
    for(let y=0;y<years;y++)samplesAll[y].push(sim.rows[y]?.total??0);
  }
  const ages=[];for(let y=0;y<years;y++)ages.push(startAge+y);
  const survFloor=samplesAll.map(arr=>arr.filter(v=>v>=p.floor*1000).length/arr.length*100);
  const survTarget=samplesAll.map(arr=>arr.filter(v=>v>=p.target*1000).length/arr.length*100);
  const survPositive=samplesAll.map(arr=>arr.filter(v=>v>0).length/arr.length*100);
  const ta=STATE.targetAge;const idx=Math.min(ta-startAge,years-1);
  const longevityBasis=document.getElementById("lon_basis");
  if(longevityBasis)longevityBasis.textContent=`This age-105 test uses a separate sample of ${N} paths (base seed ${STATE.simulationSeed}). It counts balances at or above your minimum of ${fmtFull(p.floor*1000)} at each birthday. The profile target of ${fmtFull(p.target*1000)} is ${p.target<p.floor?"lower than":p.target===p.floor?"equal to":"higher than"} that minimum. Check paid spending separately.`;
  document.getElementById("lon_cards").innerHTML=`
    <div class="card good"><div class="label">Survival (≥floor) @${ta}</div><div class="value">${survFloor[idx].toFixed(1)}%</div></div>
    <div class="card"><div class="label">Survival (≥floor) @85</div><div class="value">${survFloor[Math.min(85-startAge,years-1)].toFixed(1)}%</div></div>
    <div class="card warn"><div class="label">Survival (≥floor) @95</div><div class="value">${survFloor[Math.min(95-startAge,years-1)].toFixed(1)}%</div></div>
    <div class="card warn"><div class="label">Survival (≥floor) @105</div><div class="value">${survFloor[Math.min(105-startAge,years-1)].toFixed(1)}%</div></div>
    <div class="card"><div class="label">Survival (≥target) @${ta}</div><div class="value">${survTarget[idx].toFixed(1)}%</div></div>
  `;
  makeChart("lon_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"P(capital > 0)",data:survPositive,borderColor:tc.acc,tension:.2,pointRadius:0},
    {label:"P(≥ floor "+fmt$(p.floor*1000)+")",data:survFloor,borderColor:tc.good,tension:.2,pointRadius:0,borderWidth:2},
    {label:"P(≥ target "+fmt$(p.target*1000)+")",data:survTarget,borderColor:tc.acc3,tension:.2,pointRadius:0}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+c.parsed.y.toFixed(1)+"%"}}},
    scales:{y:{min:0,max:100,ticks:{callback:v=>v+"%"}}}},_milestones:[{age:75,label:"75"},{age:85,label:"85"},{age:95,label:"95"},{age:105,label:"105"}]});
  renderTable("lon_tbl",[75,80,85,90,95,100,105].map(age=>{
    const i=Math.min(age-startAge,years-1);
    return[age,survPositive[i].toFixed(1)+"%",survFloor[i].toFixed(1)+"%",survTarget[i].toFixed(1)+"%"];
  }),["Age","P(capital > 0)","P(≥ floor)","P(≥ target)"]);
}

/* ========== SEQUENCE ========== */
function renderSequence(){
  const p=getProfile();const tc=getThemeColors();
  const best=runWithSequence("best",{profile:p,mean:STATE.likely,sd:STATE.vol});
  const worst=runWithSequence("worst",{profile:p,mean:STATE.likely,sd:STATE.vol});
  const smooth=runWithSequence("smooth",{profile:p,mean:STATE.likely,sd:STATE.vol});
  const ages=smooth.rows.map(r=>r.age);
  const i=STATE.targetAge-p.retireAge;
  document.getElementById("sq_note").textContent=i<1
    ?"The selected birthday is the retirement date. Choose a later target to compare the order of returns."
    :`Through age ${STATE.targetAge}, both orders use the same ${i} annual returns. Stronger years first leaves ${fmtFull(best.rows[i].total)} and weaker years first leaves ${fmtFull(worst.rows[i].total)}. When you are saving, later gains may help more. The steady line uses one return every year.${STATE.targetAge<95?" All three use the same steady rate after the selected birthday.":""}`;
  makeChart("sq_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"Stronger years first",data:best.rows.map(r=>r.total),borderColor:tc.acc2,tension:.2},
    {label:"Smooth (likely)",data:smooth.rows.map(r=>r.total),borderColor:tc.acc,tension:.2,borderWidth:3},
    {label:"Weaker years first",data:worst.rows.map(r=>r.total),borderColor:tc.acc3,tension:.2},
    {label:"Floor",data:ages.map(()=>p.floor*1000),borderColor:tc.bad,borderDash:[4,4],pointRadius:0}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}}});
}

/* ========== SENSITIVITY ========== */
function renderSensitivity(){
  const p=getProfile();const tc=getThemeColors();const ta=STATE.targetAge;const idx=tIdx();
  const flat=a=>[{age:p.retireAge,amount:a,unit:"dollar"}];
  const cases=[
    {name:"Low gap ($18k), base return",bands:flat(18000),ret:SCENARIOS.base.abp,mode:"fixed"},
    {name:"Default gap ($24k), conservative",bands:flat(24000),ret:SCENARIOS.conservative.abp,mode:"fixed"},
    {name:"Default gap ($24k), likely",bands:flat(24000),ret:STATE.likely,mode:"fixed"},
    {name:"Higher lifestyle ($36k), likely",bands:flat(36000),ret:STATE.likely,mode:"fixed"},
    {name:"Your current spend rule, likely",bands:STATE.gapBands,ret:STATE.likely,mode:STATE.spendMode,current:true}
  ];
  const results=cases.map(c=>runModel({profile:p,abpReturn:c.ret,accumReturn:c.ret*0.85,gapBands:c.bands,spendMode:c.mode,spendReturnPct:STATE.spendReturnPct,
    totalSpendTarget:c.current?STATE.totalSpendTarget:null,gapGrowth:c.current?STATE.gapGrowth:0}));
  const headers=["Scenario","Avg gap pa","@65","@70",`@${ta}`,"@80"];
  const rows=cases.map((c,i)=>{const sim=results[i];return[c.name,fmt$(avgSimGap(sim.rows,p.retireAge,95)),
    p.retireAge<=65?fmt$(sim.rows[65-p.retireAge].total):"—",fmt$(sim.rows[70-p.retireAge].total),
    fmt$(sim.rows[idx].total),fmt$(sim.rows[Math.min(80-p.retireAge,sim.rows.length-1)].total)];});
  renderTable("ss_tbl",rows,headers);
  const ages=results[0].rows.map(r=>r.age);const palette=[tc.warn,tc.acc3,tc.good,tc.acc,tc.poolA];
  makeChart("ss_chart",{type:"line",data:{labels:ages,datasets:cases.map((c,i)=>({label:c.name,data:results[i].rows.map(r=>r.total),borderColor:palette[i],tension:.2})).concat([
    {label:"Floor",data:ages.map(()=>p.floor*1000),borderColor:tc.bad,borderDash:[4,4],pointRadius:0},
    {label:"Target",data:ages.map(()=>p.target*1000),borderColor:tc.acc3,borderDash:[4,4],pointRadius:0}
  ])},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}}});
}

/* ========== BREAKEVEN ========== */
function renderBreakeven(){
  const p=getProfile();const ta=STATE.targetAge;
  const curve=breakevenCurve({profile:p,targetAge:ta});
  const asRate=rate=>(rate*100).toFixed(2)+"%";
  const result=goal=>{
    const intervals=breakevenRanges(goal,curve);
    if(!intervals.length)return "Unreached at 18% and all lower sampled rates";
    return intervals.map(({start,end})=>asRate(start)===asRate(end)
      ?`Near ${asRate(start)}`:`${asRate(start)} to ${asRate(end)}`).join(" or ");
  };
  document.getElementById("be_cards").innerHTML=[["Floor",p.floor],["Target",p.target],["Strong",p.strong]].map(([label,k])=>
    `<div class="card"><div class="label">${label} @${ta} · ${fmtFull(k*1000)}</div><div class="value" style="font-size:1.12rem;letter-spacing:normal;line-height:1.35;white-space:normal">${result(k*1000)}</div><div class="sub">Estimated real returns meeting this capital goal</div></div>`
  ).join("");
  const rates=curve.points.map(point=>point.rate*100);
  const vals=curve.points.map(point=>point.capital);
  const tc=getThemeColors();
  makeChart("be_chart",{type:"line",data:{labels:rates.map(r=>r.toFixed(2)+"%"),datasets:[
    {label:`Capital @${ta}`,data:vals,borderColor:tc.acc,tension:0,pointRadius:0},
    {label:"Target "+fmt$(p.target*1000),data:rates.map(()=>p.target*1000),borderColor:tc.acc3,borderDash:[5,5],pointRadius:0},
    {label:"Floor "+fmt$(p.floor*1000),data:rates.map(()=>p.floor*1000),borderColor:tc.bad,borderDash:[5,5],pointRadius:0},
    {label:"Strong "+fmt$(p.strong*1000),data:rates.map(()=>p.strong*1000),borderColor:tc.good,borderDash:[5,5],pointRadius:0}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}},x:{ticks:{maxTicksLimit:10}}}}});
}

/* ========== STRESS ========== */
function renderStress(){
  const p=getProfile();const tc=getThemeColors();
  const base=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const stress=runStress({profile:p,mean:STATE.likely,sd:STATE.vol});
  const ages=base.rows.map(r=>r.age);
  const datasets=[
    {label:"Base case",data:base.rows.map(r=>r.total),borderColor:tc.acc,tension:.2,borderWidth:2,pointRadius:0},
    {label:"Adverse sequence",data:stress.rows.map(r=>r.total),borderColor:tc.bad,tension:.2,borderWidth:2,pointRadius:0}
  ];
  makeChart("st_chart",{type:"line",data:{labels:ages,datasets},options:{maintainAspectRatio:false,responsive:true,
    interaction:{mode:"index",intersect:false},plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},
    scales:{y:{ticks:{callback:moneyTick}}}}});
  const ta=STATE.targetAge;const idx=tIdx();
  renderTable("st_tbl",[
    ["Base case",fmt$(base.rows[idx].total),"—"],
    ["Adverse sequence",fmt$(stress.rows[idx]?.total??0),pctDiff(base.rows[idx].total,stress.rows[idx]?.total??0)]
  ],["Scenario",`Capital @${ta}`,"vs base"]);
}

/* ========== PROBABILITY ========== */
// This view needs raw balances, never sorted annual percentiles. Retain the
// likely-return sample and only one sensitivity sample at a time.
function* probabilityResults(){
  const p=getProfile();
  const mc=yield* samplePaths({profile:p});
  const returnRates=[];const byReturn=[];
  for(let r=0.03;r<=0.09+1e-9;r+=0.01){
    returnRates.push(r);
    const {samplesAtTarget:s}=yield* samplePaths({profile:p,mean:r});
    byReturn.push({
      floor:s.filter(v=>v>=p.floor*1000).length/s.length*100,
      target:s.filter(v=>v>=p.target*1000).length/s.length*100,
      strong:s.filter(v=>v>=p.strong*1000).length/s.length*100
    });
  }
  return {p,mc,returnRates,byReturn};
}

// Only one continuation can be queued. A changed plan or navigation drops it
// before any further paths are sampled. Print snapshots must finish inline.
let probabilityTimer=null;
function cancelProbability(){
  if(probabilityTimer!==null)clearTimeout(probabilityTimer);
  probabilityTimer=null;
}
function renderProbability(immediate=false){
  cancelProbability();
  const status=document.getElementById("pr_status");
  const results=document.getElementById("pr_results");
  results.style.visibility="hidden";
  document.getElementById("pr_tbl").replaceChildren();
  status.hidden=false;
  status.textContent="Calculating simulation results…";
  const job=probabilityResults();
  function advance(){
    // Queue first so the browser timer delay overlaps this slice of work.
    if(!immediate)probabilityTimer=setTimeout(advance,0);
    try{
      const deadline=immediate?Infinity:performance.now()+10;
      do{
        const step=job.next();
        if(step.done){
          cancelProbability();
          displayProbability(step.value);
          results.style.visibility="";
          status.hidden=true;
          status.textContent="";
          return;
        }
      }while(immediate||performance.now()<deadline);
    }catch(error){
      cancelProbability();
      status.textContent="Simulation failed. Check your settings and retry.";
      throw error;
    }
  }
  if(immediate)advance();
  else probabilityTimer=setTimeout(advance,0);
}
function displayProbability({p,mc,returnRates,byReturn}){
  const tc=getThemeColors();const ta=STATE.targetAge;
  const samples=mc.samplesAtTarget;
  const outcomes=[v=>v>0,v=>v>=p.floor*1000,v=>v>=p.target*1000,v=>v>=p.strong*1000,v=>v>=2_000_000];
  const frequency=(balances,meets)=>balances.filter(meets).length/balances.length*100;
  const pcts=outcomes.map(meets=>Math.round(frequency(samples,meets)));
  const labels=["Any capital","≥ floor","≥ target","≥ strong","≥ "+fmt$(2_000_000)];
  makeChart("pr_byreturn",{type:"line",data:{labels:returnRates.map(r=>(r*100).toFixed(0)+"%"),datasets:[
    {label:"Sample ≥ floor",data:byReturn.map(r=>r.floor),borderColor:tc.good,tension:.2,pointRadius:3},
    {label:"Sample ≥ target",data:byReturn.map(r=>r.target),borderColor:tc.acc3,tension:.2,pointRadius:3},
    {label:"Sample ≥ strong",data:byReturn.map(r=>r.strong),borderColor:tc.acc2,tension:.2,pointRadius:3}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+Math.round(c.parsed.y)+"%"}}},
    scales:{y:{min:0,max:100,ticks:{callback:v=>v+"%"}},x:{title:{display:true,text:"Mean real return assumption"}}}}});
  const ages=Array.from({length:mc.years},(_,i)=>mc.startAge+i);
  const probByAge=meets=>mc.samples.map(balances=>frequency(balances,meets));
  makeChart("pr_byage",{type:"line",data:{labels:ages,datasets:[
    {label:"Sample capital > 0",data:probByAge(outcomes[0]),borderColor:tc.acc,tension:.2,pointRadius:0},
    {label:"Sample ≥ floor",data:probByAge(outcomes[1]),borderColor:tc.good,tension:.2,pointRadius:0},
    {label:"Sample ≥ target",data:probByAge(outcomes[2]),borderColor:tc.acc3,tension:.2,pointRadius:0}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+c.parsed.y.toFixed(1)+"%"}}},scales:{y:{min:0,max:100,ticks:{callback:v=>v+"%"}}}}});
  renderTable("pr_tbl",labels.map((l,i)=>[l,pcts[i]+"%",`${STATE.runs} MC runs`,ta]),["Outcome","Sample frequency","Sample","Age"]);
}

/* ========== TORNADO ========== */
function renderTornado(){
  const p=getProfile();const ta=STATE.targetAge;const idx=tIdx();
  const base=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85}).rows[idx]?.total??0;
  const factors=[
    {name:"ABP return (−3 / +3 points)",lo:{abpReturn:STATE.likely-0.03,accumReturn:(STATE.likely-0.03)*0.85},hi:{abpReturn:STATE.likely+0.03,accumReturn:(STATE.likely+0.03)*0.85}},
    STATE.totalSpendTarget!==null
      ? {name:"Annual spending budget (+$10k / −$10k)",lo:{totalSpendTarget:STATE.totalSpendTarget+10000},hi:{totalSpendTarget:Math.max(0,STATE.totalSpendTarget-10000)}}
      : {name:STATE.spendMode==="fixed"?"Extra above PSS ($40k / $18k)":"Override (+25 / −25 points)",lo:(STATE.spendMode==="fixed"?{gapBands:makeBandsFromGap(40000,p.retireAge),spendMode:"fixed"}:{spendReturnPct:Math.min(1,STATE.spendReturnPct+0.25)}),hi:(STATE.spendMode==="fixed"?{gapBands:makeBandsFromGap(18000,p.retireAge),spendMode:"fixed"}:{spendReturnPct:Math.max(0,STATE.spendReturnPct-0.25)})},
    {name:"Pool C drag (+0.5 / −0.5 points)",lo:{poolCDrag:Math.min(0.02,STATE.poolCDrag+0.005)},hi:{poolCDrag:Math.max(0,STATE.poolCDrag-0.005)}},
    {name:"Return order (weak first / strong first)",loRun:()=>runWithSequence("worst",{profile:p,mean:STATE.likely,sd:STATE.vol}).rows[idx]?.total??0,hiRun:()=>runWithSequence("best",{profile:p,mean:STATE.likely,sd:STATE.vol}).rows[idx]?.total??0}
  ];
  const tc=getThemeColors();
  const rows=factors.map(f=>{
    const lo=f.loRun?f.loRun():runModel({profile:p,...f.lo}).rows[idx]?.total??0;
    const hi=f.hiRun?f.hiRun():runModel({profile:p,...f.hi}).rows[idx]?.total??0;
    return{name:f.name,lo,hi,loD:lo-base,hiD:hi-base};
  }).sort((a,b)=>Math.abs(b.hiD-b.loD)-Math.abs(a.hiD-a.loD));
  makeChart("to_chart",{type:"bar",data:{labels:rows.map(r=>r.name.split(" (")[0]),datasets:[
    {label:"Case A",data:rows.map(r=>r.loD),backgroundColor:tc.acc2+"cc"},
    {label:"Case B",data:rows.map(r=>r.hiD),backgroundColor:tc.acc3+"cc"}
  ]},options:{indexAxis:"y",maintainAspectRatio:false,responsive:true,
    plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.x)}}},
    scales:{x:{ticks:{callback:moneyTick},stacked:false}}}});
  renderTable("tor_tbl",rows.map(r=>[r.name,fmt$(r.lo),fmt$(base),fmt$(r.hi),pctDiff(base,r.lo),pctDiff(base,r.hi)]),
    ["Factor (A / B)","Case A",`Base @${ta}`,"Case B","A change","B change"]);
}
