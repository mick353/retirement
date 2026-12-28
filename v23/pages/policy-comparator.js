const POLICY_INPUT_IDS=["pc_basis","pc_essential","pc_election","pc_runs","pc_75_kind","pc_75_amount","pc_85_kind","pc_85_amount"];
let completedPolicyInputs=null;
function clearPolicyResult(){
  completedPolicyInputs=null;
  const output=document.getElementById("pc_output");
  if(output)output.hidden=true;
  for(const id of ["pc_context","pc_opening","pc_results","pc_checks","pc_paired"])document.getElementById(id).innerHTML="";
}
function planCalculationKey(){
  return JSON.stringify([
    getProfile(),STATE.targetAge,STATE.likely,STATE.vol,STATE.simulationSeed,STATE.oneOff,
    STATE.totalSpendTarget,STATE.spendMode,STATE.spendReturnPct,STATE.gapBands,STATE.gapGrowth,
    STATE.poolCPolicy,STATE.poolCReserve,STATE.useReserveForOneOffs,STATE.poolCDrag,
  ]);
}
function policyInputKey(){
  return JSON.stringify([planCalculationKey(),...POLICY_INPUT_IDS.map(id=>document.getElementById(id)?.value)]);
}
function invalidatePolicyResult(){
  if(completedPolicyInputs===null||completedPolicyInputs===policyInputKey())return;
  clearPolicyResult();
  document.getElementById("pc_status").textContent="Inputs changed. Run the comparison again to see current results.";
}
function renderPolicyComparator(){
  const status=document.getElementById("pc_status");
  try{
    status.textContent="Calculating paired paths…";
    const profile=getProfile(),semantics=document.getElementById("pc_basis").value;
    const essentialRaw=document.getElementById("pc_essential").value.trim();
    if(essentialRaw==="")throw Error("Enter essential total spending before comparing adaptive cuts.");
    const essentialTotal=Number(essentialRaw);
    if(!Number.isFinite(essentialTotal)||essentialTotal<0)throw Error("Essential spending must be non-negative.");
    const checks=comparatorChecks();
    const candidates=comparatorCandidates(profile,semantics,document.getElementById("pc_election").value);
    const runs=Number(document.getElementById("pc_runs").value);
    const paths=policyReturnPaths({runs,years:95-profile.retireAge,mean:STATE.likely,sd:STATE.vol,seed:STATE.simulationSeed});
    const results=[];
    for(const c of candidates){
      const baseline=policySummary(runModel({...c.options,policy:{mode:"advisory"}}),c.profile,checks,essentialTotal);
      const adaptivePolicy={mode:"adaptive",essentialTotal};
      const adaptive=policySummary(runModel({...c.options,policy:adaptivePolicy}),c.profile,checks,essentialTotal);
      const paired=paths.map(path=>{
        const a=policySummary(runModel({...c.options,annualReturns:path,policy:{mode:"advisory"}}),c.profile,checks,essentialTotal);
        const b=policySummary(runModel({...c.options,annualReturns:path,policy:adaptivePolicy}),c.profile,checks,essentialTotal);
        return pairedPolicyOutcome(a,b);
      });
      results.push({candidate:c,baseline,adaptive,paired});
    }
    const labels=semantics==="total"?"Hold total lifestyle constant":"Hold additional gap above PSS constant";
    const checkLabels=checks.map(check=>`age ${check.age} ${check.kind}${check.kind==="hard"||check.kind==="preferred"? " "+fmtFull(check.amount):""}`).join(" · ");
    document.getElementById("pc_context").textContent=`Inputs used · ${labels} · ${openingSourceLabel(profile)} · ${spendingRuleLabel(STATE)} · essentials ${fmtFull(essentialTotal)}/yr · ${checkLabels} · real return ${realReturnPercent(STATE.likely)}% · volatility ${(STATE.vol*100).toFixed(1)}% · seed ${STATE.simulationSeed} · ${runs} identical paths · age 95 horizon · ${APP_VERSION}. Advisory remains the active plan. Investment capital excludes the home.`;
    renderTable("pc_opening",results.flatMap(({candidate,baseline,adaptive})=>
      [baseline,adaptive].map((r,i)=>[candidate.label+(i?" · adaptive":" · advisory"),
        fmtCents(r.oneOffRequested),fmtCents(r.oneOffFunded),fmtCents(r.oneOffShortfall),
        r.openingMiss?"<strong>Unpaid expense</strong>":r.oneOffRequested?"Paid":"No request"])),
      ["Election / policy","Requested","Paid","Unpaid","Opening result"]);
    renderTable("pc_results",results.flatMap(({candidate,baseline,adaptive})=>[[candidate.label+" · advisory",fmt$(candidate.profile.netPension),fmt$(baseline.funded60to69),fmt$(baseline.funded60to74),fmt$(baseline.discretionary60to74),fmt$(baseline.fundedLifetime),fmt$(baseline.age75),fmt$(baseline.age85),baseline.cutYears,baseline.shortfallYears,baseline.coreShortfallYears],[candidate.label+" · adaptive",fmt$(candidate.profile.netPension),fmt$(adaptive.funded60to69),fmt$(adaptive.funded60to74),fmt$(adaptive.discretionary60to74),fmt$(adaptive.fundedLifetime),fmt$(adaptive.age75),fmt$(adaptive.age85),adaptive.cutYears,adaptive.shortfallYears,adaptive.coreShortfallYears]]),["Election / policy","PSS p.a.","Funded age 60–69","Funded age 60–74","Discretionary age 60–74","Funded lifetime","Investments @75","Investments @85","Cut years","Unfunded years","Core shortfall years"]);
    renderTable("pc_checks",results.flatMap(({candidate,baseline,adaptive})=>[baseline,adaptive].flatMap((r,i)=>r.constraints.map(c=>[candidate.label+(i?" · adaptive":" · advisory"),c.age,c.kind,c.kind==="inactive"?"—":c.value===null?"Not evaluated":fmt$(c.value),c.kind==="hard"||c.kind==="preferred"?c.value===null?"Not evaluated":`${c.headroom>=0?"Met":"Missed"} (${signedPolicyMoney(c.headroom)})`:"No threshold",r.binding?.age===c.age?"Binding hard check":"—"]))),["Policy","Age","Check","Capital","Result","Binding"]);
    document.getElementById("pc_paired").innerHTML=results.map(({candidate,paired})=>{
      const quantile=(key,p)=>{const sorted=paired.map(x=>x[key]).sort((a,b)=>a-b);return modelPercentile(sorted,p);};
      const pct=key=>Math.round(100*paired.filter(x=>x[key]).length/paired.length)+"%";
      return `<p><b>${candidate.label} paired Monte Carlo:</b> Opening expense shortfall on ${pct("advisoryOpeningMiss")} of advisory and ${pct("adaptiveOpeningMiss")} of adaptive paths. Age-85 investment median advisory ${fmt$(quantile("advisory85",.5))}, adaptive ${fmt$(quantile("adaptive85",.5))}; age-85 investment P10 advisory ${fmt$(quantile("advisory85",.1))}, adaptive ${fmt$(quantile("adaptive85",.1))}. Paired adaptive minus advisory median funded age 60–74 ${signedPolicyMoney(quantile("spend",.5))}; median age-85 investment ${signedPolicyMoney(quantile("capital85",.5))}; P10 age-85 investment delta ${signedPolicyMoney(quantile("capital85",.1))}. Adaptive higher capital @85 on ${pct("better85")} of paths; hard-check breach advisory ${pct("advisoryBreach")}, adaptive ${pct("adaptiveBreach")}; avoids an advisory breach on ${pct("avoidsBreach")}; any core shortfall advisory ${pct("advisoryCore")}, adaptive ${pct("adaptiveCore")}; any annual permitted-spending shortfall advisory ${pct("advisoryShortfall")}, adaptive ${pct("adaptiveShortfall")}; adaptive cuts desired spending by more than 10% in at least one year on ${pct("cut")}.</p>`;
    }).join("");
    completedPolicyInputs=policyInputKey();
    const output=document.getElementById("pc_output");
    if(output)output.hidden=false;
    const unpaidOpening=results.some(({baseline,adaptive})=>baseline.openingMiss||adaptive.openingMiss);
    status.textContent="Comparison complete. Advisory remains your active plan."+(unpaidOpening?" Check the unpaid opening expense below before comparing balances.":"");
  }catch(error){
    clearPolicyResult();
    status.textContent=error.message;
  }
}
