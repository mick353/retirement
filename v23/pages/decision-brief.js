/* ========== DECISION BRIEF ========== */
function renderDecisionSummary(rows,profile,source){
  const summary=document.getElementById("v23-decision-summary");
  if(!summary)return;
  const result=checkPlanFunding(rows,STATE.targetAge,profile);
  const essential=STATE.essentialSpending;
  const card=(label,value,note,tone="",traceAge=null)=>`<div class="card ${tone}"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${note}</div>${traceAge===null?"":`<button class="btn" type="button" data-decision-trace-age="${traceAge}">Inspect age ${traceAge}</button>`}</div>`;
  const firstMiss=result.firstBudgetMiss;
  const capitalAt=check=>{
    const {age,capital,floorMargin}=check;
    const reserveGap=rows.find(row=>row.age===age)?.poolCReserveGap??0;
    return capital===null?card(`Investments at ${age}`,"Outside forecast","Check the retirement age."):
      card(`Investments at ${age}`,fmtFull(capital),`${fmtFull(Math.abs(floorMargin))} ${floorMargin>=0?"above":"below"} the ${fmtFull(profile.floor*1000)} floor${reserveGap>=.005?`. Pool C is ${fmtFull(reserveGap)} below its reserve.`:""}`,floorMargin>=0&&reserveGap<.005?"good":"warn",age);
  };
  const budgetBelowEssentials=result.firstEssentialMiss&&essential-result.firstEssentialMiss.planned>=RETIREMENT_ENGINE.FUNDING_TOLERANCE;
  const essentialsCard=essential===null
    ?card("Essentials","Set your minimum","Enter the annual amount you need in today's dollars.")
    :result.years===0?card("Essentials","Opening snapshot","Choose a later age to check spending."):
      card(`Essentials through ${result.age}`,budgetBelowEssentials?"Budget below essentials":result.firstEssentialMiss?"Shortfall":"Covered",
        `${fmtFull(essential)}/yr · ${result.firstEssentialMiss?`first missed in year ending at ${result.firstEssentialMiss.age} (${agePeriodLabel(result.firstEssentialMiss.age)})`:"funded every year"}`,result.firstEssentialMiss?"warn":"good",result.firstEssentialMiss?.age??result.age);
  const budgetCard=check=>{
    const miss=check.firstBudgetMiss;
    return check.years===0?card("Full budget","Opening snapshot","No spending years at this checkpoint."):
      card(`Full budget through ${check.age}`,miss?`${fmtFull(check.planned-check.funded)} unfunded`:"Funded",
        miss?`${fmtFull(check.funded)} paid. First shortfall in year ending at age ${miss.age} (${agePeriodLabel(miss.age)})`:`${fmtFull(check.funded)} funded over ${check.years} years`,miss?"warn":"good",miss?.age??check.age);
  };
  const later=STATE.laterCheckAge===null?null:checkPlanFunding(rows,STATE.laterCheckAge,profile);
  document.getElementById("v23-decision-basis").textContent=`${source} · ${fmtFull(profile.netPension)}/yr net PSS · ${fmtPctClean(STATE.likely,6)} real return · ${modelledPoolCLabel(STATE.poolCPolicy,STATE.poolCReserve)} · ${APP_VERSION}`;
  const openingCard=result.oneOffRequested
    ?card("Retirement one-off",result.openingMiss?`${fmtCents(result.oneOffShortfall)} unpaid`:"Paid",
      `${fmtCents(result.oneOffFunded)} of ${fmtCents(result.oneOffRequested)} paid before annual spending`,result.openingMiss?"warn":"good",profile.retireAge)
    :"";
  document.getElementById("v23-decision-outcomes").innerHTML=openingCard+budgetCard(result)+capitalAt(result)+
    (later?budgetCard(later)+capitalAt(later):"")+essentialsCard;
  const explanation=document.getElementById("v23-funding-explanation");
  if(explanation){
    const budgetMiss=firstMiss||later?.firstBudgetMiss;
    explanation.hidden=!budgetMiss;
    explanation.textContent=!budgetMiss?"":STATE.poolCPolicy==="preserve"
      ?"Unfunded spending is the part of the budget the plan could not pay. Pool C counts toward your investments and stays in reserve. Only your pension and Pools A and B cover routine spending under this rule."
      :`Unfunded spending is the part of the budget the plan could not pay. ${poolCPolicyExplanation()}`;
  }
}

function agePeriodLabel(age){return `age ${age-1} to ${age}`;}
function modelledPoolCLabel(policy,reserve=null){
  if(policy==="above-reserve")return reserve===null?"Reserve amount needed":`Use only above ${fmtFull(reserve)} in Pool C`;
  return policy==="after-abp"?"Use after Pools A and B":"Keep Pool C invested";
}
function poolCPolicyExplanation(state=STATE){
  if(state.poolCPolicy==="after-abp")return "When your pension and Pools A and B cannot pay the budget, Pool C covers the remaining gap up to its balance.";
  if(state.poolCPolicy==="preserve")return "Pool C stays invested. If your pension and Pools A and B cannot pay the budget, the difference is unfunded.";
  if(state.poolCReserve===null)return "Enter the amount you want to keep invested. Pool C stays invested until you set it.";
  return `After Pools A and B, only the amount above ${fmtFull(state.poolCReserve)} can be used. Investment losses can take the balance below this reserve. ${state.useReserveForOneOffs?"The same limit applies to one-offs and modelled health costs.":"One-offs and modelled health costs use Pools A and B only."}`;
}
const V23_PERIOD_CONVENTION="Birthday to birthday · opening balance at retirement";

function detailedPlanReceipt(state=captureScenarioState(),profile=profileForScenario(state)){
  const {retireAge,grossPension,netPension,lumpSum,hostplus,tbc,floor,target,strong,poolA_day1,poolB_day1,poolC_day1}=profile;
  const namedPss=isRailBProfile(profile);
  const pensionChanged=state.profile!=="michael"&&V23_CUSTOM_PSS_FIELDS.some(field=>Object.hasOwn(state.customProfileInputs||{},field));
  return RETIREMENT_ENGINE.planReceipt({
    workspace:"v23",modelRevision:`${APP_VERSION} / ${RETIREMENT_ENGINE.RETIREMENT_ENGINE_VERSION}`,source:openingSourceLabel(profile),
    sourceDate:pensionChanged||!namedPss&&state.profile!=="michael"?null:RETIREMENT_ENGINE.pssEstimateDate(namedPss?"B":"A",profile.pssProjectionBasis,profile.pssElection??null),
    poolCPolicy:state.poolCPolicy,periodConvention:V23_PERIOD_CONVENTION,simulationSeed:state.simulationSeed,
    assumptions:{
      retirementOpening:{retireAge,grossPension,netPension,lumpSum,hostplus,tbc,poolA_day1,poolB_day1,poolC_day1},
      election:profile.pssElection,projectionBasis:profile.pssProjectionBasis,floor,target,strong,
      ...(state.laterCheckAge==null?{}:{laterCheckAge:state.laterCheckAge}),
      ...(state.poolCPolicy==="above-reserve"?{poolCReserve:state.poolCReserve,useReserveForOneOffs:state.useReserveForOneOffs}:{}),
      age:state.targetAge,return:state.likely,volatility:state.vol,runs:state.runs,oneOff:state.oneOff,drag:state.poolCDrag,
      essentialSpending:state.essentialSpending,spendingGrowth:state.gapGrowth,salaryTaxYear:state.salaryTaxYear,liquidityMonths:state.liquidityMonths,
      budget:Number.isFinite(state.totalSpendTarget)?state.totalSpendTarget:state.spendMode==="fixed"
        ?operatingBands(state.gapBands,retireAge).map(({age,amount,unit,startOnBirthday})=>({age,amount,unit,startOnBirthday}))
        :{mode:state.spendMode,rate:state.spendReturnPct},
      wash:state.wash,cpi:[state.cpi,state.cpiDur,state.cpiAge,state.cpiDrag],
    }
  });
}
function receiptFields(receipt,state=captureScenarioState()){
  const floor=profileForScenario(state).floor*1000;
  return [["Plan ID",receipt.planId],["Calculation version",receipt.modelRevision],["Pension source",receipt.source],
    ["Source date",receipt.sourceDate??"Manual figures · date unrecorded"],["Pool C",modelledPoolCLabel(receipt.poolCPolicy,state.poolCReserve)],
    ["Investment goal",`${fmtFull(floor)} at age ${state.targetAge}${state.laterCheckAge===null?"":` and ${state.laterCheckAge}`}`],
    ...(state.poolCPolicy==="above-reserve"?[["Pool C for one-offs",state.useReserveForOneOffs?"Amount above the reserve":"Keep invested"]]:[]),
    ["Year convention",receipt.periodConvention],["Simulation seed",receipt.simulationSeed]];
}
function reportFields(fields){
  const dl=document.createElement("dl");
  for(const [label,value] of fields){
    const entry=document.createElement("div");
    const term=document.createElement("dt"),definition=document.createElement("dd");
    term.textContent=label;definition.textContent=value??"—";
    entry.append(term,definition);dl.appendChild(entry);
  }
  return dl;
}

function cashTrace(rows,index){
  const row=rows[index],previous=rows[index-1];
  const oneOff=row.oneOffFunded??0;
  const health=row.healthCostFunded??0;
  const opening=previous?.total??row.total+oneOff+health;
  const change=previous?previous.poolA*row.rA+previous.poolB*row.rB+previous.poolC*row.rC:0;
  const abUsed=row.realExit+row.extraDraw;
  const cUsed=row.poolCDraw;
  const equation=opening+change+row.pensionSurplus-abUsed-cUsed-oneOff-health;
  return {row,opening,change,abUsed,cUsed,oneOff,health,balanceResidual:row.total-equation};
}
// Reuse the exact chart or comparison ledger, including an alternative or a
// simulated path. Never switch the active plan just to explain a row.
function openMoneyTrail(age=STATE.targetAge,rows=null,planName=""){
  if(currentPage!=="page-decisionbrief")showPage("decisionbrief");
  syncDecisionTrace(rows??activeDecisionTraceRows,planName,age);
  const panel=document.getElementById("decision-cash-trace");
  panel.open=true;
  document.getElementById("decision-trace-age").focus({preventScroll:true});
  panel.scrollIntoView({block:"start"});
}
window.openMoneyTrail=openMoneyTrail;

function attachMoneyTrail(id,rows,name,otherPaths=[],initial=null){
  const canvas=document.getElementById(id);
  const anchor=canvas?.closest?.(".chart-wrap");
  if(!anchor||!rows?.length)return;
  const paths=[{rows,name},...otherPaths];
  let bar=document.getElementById(id+"-trail");
  const before=bar?.dataset.targetAge===String(STATE.targetAge)?bar.querySelector("[data-trail-age]")?.value:null;
  if(!bar){
    bar=document.createElement("div");bar.id=id+"-trail";bar.className="money-trail-controls";
    anchor.after(bar);
  }
  bar.dataset.targetAge=String(STATE.targetAge);
  const path=document.createElement("select"),period=document.createElement("select"),action=document.createElement("button");
  path.setAttribute("aria-label","Path to inspect");
  period.setAttribute("aria-label","Money trail year");period.dataset.trailAge="";
  paths.forEach((x,i)=>path.add(new Option(x.name,String(i))));
  path.selectedIndex=Math.max(0,paths.findIndex(x=>x.name===initial));
  rows.forEach(row=>period.add(new Option(row.launchSnapshot?`Opening at ${row.age}`:agePeriodLabel(row.age),String(row.age))));
  period.value=rows.some(r=>r.age===Number(before))?before:String(STATE.targetAge);
  if(period.selectedIndex<0)period.selectedIndex=0;
  action.className="btn";action.type="button";action.textContent="Show money trail";
  action.addEventListener("click",()=>{
    const selected=paths[path.selectedIndex];
    openMoneyTrail(period.value,selected.rows,selected.name==="Likely"?"":selected.name);
  });
  bar.replaceChildren(paths.length>1?path:document.createTextNode(name),period,action);
  canvas.onclick=event=>{
    const chart=STATE.charts[id];
    const index=chart.getElementsAtEventForMode(event,"index",{intersect:false,axis:"x"},true)[0]?.index;
    // Income charts omit the opening snapshot.
    if(index!==undefined)period.selectedIndex=index+(rows.length-chart.data.labels.length);
  };
}

function retainedMoneyReason(row){
  const missed=row.spendingShortfall+row.oneOffShortfall+(row.healthCostUnfunded??0);
  if(missed<RETIREMENT_ENGINE.FUNDING_TOLERANCE)return "";
  if(row.poolC>=.005){
    if(row.poolCReserve!=null&&row.poolC<=row.poolCReserve+.005)return "The rule keeps the remaining Pool C balance within your reserve. It is unavailable to cover the shortfall.";
    return "Pool C still holds money. The spending rule keeps that money invested instead of paying this shortfall.";
  }
  return "Your pension and the investments available for this payment could not cover the full amount.";
}

let activeDecisionTraceRows=[],decisionTraceRows=[],decisionTracePlan="",decisionTraceMiss=null;
function renderDecisionTrace(){
  const control=document.getElementById("decision-trace-age");
  const results=document.getElementById("decision-trace-results");
  if(!control||!results||!decisionTraceRows.length)return;
  const index=decisionTraceRows.findIndex(row=>String(row.age)===control.value);
  if(index<0)return;
  const {row,opening,change,abUsed,cUsed,oneOff,health,balanceResidual}=cashTrace(decisionTraceRows,index);
  const money=value=>value<-.005?`−${fmtCents(-value)}`:fmtCents(Math.abs(value)<.005?0:value);
  const title=document.getElementById("decision-trace-label");
  title.textContent=(decisionTracePlan?`${decisionTracePlan} · `:"")+(row.launchSnapshot?`Opening at age ${row.age} · before the first spending year`:
    `${agePeriodLabel(row.age)} · ${decisionTraceMiss?`simulated market path ${decisionTraceMiss.pathIndex+1}`:decisionTracePlan?"selected projection":"likely return path"} · today's dollars`);
  const spending=row.launchSnapshot?
    [["One-off requested",money(row.oneOffRequested)],["One-off paid from Pools A/B",money(row.oneOffDrawn)],["One-off paid from Pool C",money(row.oneOffPoolCDrawn)],["One-off unfunded",money(row.oneOffShortfall)]]:
    [["Annual budget",money(row.targetSpend)],["Net pension spent",money(row.pensionSpent)],["Pools A/B spent",money(abUsed)],["Pool C spent",money(cUsed)],["Spending paid",money(row.fundedTotalSpend)],["Spending unfunded",money(row.spendingShortfall)],["Pension saved in Pool C",money(row.pensionSurplus)],["Unused mandatory draw kept in Pool A",money(row.toABP)],["Unused mandatory draw moved to Pool C",money(row.toPoolC-row.pensionToPoolC)],["Transfer from Pool A above its ceiling to Pool C",money(row.ceilingTransfer??0)]];
  if(!row.launchSnapshot&&row.oneOffRequested>0)spending.push(["One-off paid",money(oneOff)],["One-off unfunded",money(row.oneOffShortfall)]);
  if(row.healthCostRequested>0)spending.push(["Care requested",money(row.healthCostRequested)],["Care paid",money(health)],["Care unpaid",money(row.healthCostUnfunded)]);
  document.getElementById("decision-trace-explanation").textContent=retainedMoneyReason(row);
  const start=decisionTraceRows[index-1]??row.openingPools;
  const capital=[["Opening Pool A",money(start.poolA)],["Opening Pool B",money(start.poolB)],["Opening Pool C",money(start.poolC)],["Opening investments",money(opening)],["Investment growth after drag",money(change)],["Pension saved in Pool C",money(row.pensionSurplus)],
    ["Portfolio spending",money(-(abUsed+cUsed))],["One-off paid",money(-oneOff)],
    ...(health?[["Health cost paid",money(-health)]]:[]),["Closing Pool A",money(row.poolA)],["Closing Pool B",money(row.poolB)],["Closing Pool C",money(row.poolC)],
    ...(row.poolCReserve==null?[]:[["Pool C reserve",money(row.poolCReserve)],["Pool C below reserve by",money(row.poolCReserveGap)]]),
    ["Closing investments",money(row.total)],["Cash flow reconciliation difference",money(balanceResidual)]];
  if(decisionTraceMiss&&!row.launchSnapshot){
    capital.splice(1,0,["Pool A real return this year",fmtPctClean(row.rA,2)]);
    if(decisionTraceMiss.essentials!==null)spending.push(
      ["Essential budget",money(decisionTraceMiss.essentials)],
      ["Essentials unfunded",money(Math.max(0,decisionTraceMiss.essentials-row.fundedTotalSpend))]);
  }
  results.replaceChildren(...[["Spending and saving",spending],["Investment movement",capital]].map(([heading,fields])=>{
    const box=document.createElement("div"),label=document.createElement("h3");
    label.textContent=heading;box.append(label,reportFields(fields));return box;
  }));
}
function syncDecisionTrace(rows,planName="",traceAge=null,miss=null){
  const select=document.getElementById("decision-trace-age");
  if(!select)return;
  const selected=traceAge===null?(select.value||String(STATE.targetAge)):String(traceAge);
  if(!planName)activeDecisionTraceRows=rows;
  decisionTracePlan=planName;
  decisionTraceMiss=miss;
  document.getElementById("decision-trace-active").hidden=!planName;
  decisionTraceRows=rows;
  select.replaceChildren(...rows.map(row=>{
    const option=document.createElement("option");
    option.value=row.age;option.textContent=row.launchSnapshot?`Opening at age ${row.age}`:agePeriodLabel(row.age);
    return option;
  }));
  select.value=rows.some(row=>String(row.age)===selected)?selected:String(rows[0].age);
  renderDecisionTrace();
}

function draftBudgetRule(state){
  const rule=spendingRuleLabel(state);
  return state.gapGrowth&&state.spendMode==="fixed"?`${rule} · ${fmtPctClean(state.gapGrowth)} real annual growth on the dollar amount`:rule;
}
function decisionDraftPlans(state,{budget=null,election="auto",semantics="rule"}={}){
  const activeProfile=profileForScenario(state);
  const firstYear=scenarioStateResult(state,state.targetAge,undefined,activeProfile.retireAge+1).sim.rows[1].targetSpend;
  const suggested=state.essentialSpending!==null&&state.essentialSpending<firstYear?state.essentialSpending:Math.floor(firstYear*.9/1000)*1000;
  const lower=budget??suggested;
  if(!Number.isFinite(lower)||lower<0)throw Error("The alternative budget must be a non-negative dollar amount.");
  const proposal=(id,title,changes,note="")=>({id,title,state:{...state,...changes},changes,note});
  const flatChanges=amount=>({totalSpendTarget:amount,lastFlatSpendTarget:amount,spendMode:"fixed",gapGrowth:0,
    savedAgeBands:state.totalSpendTarget===null?state.gapBands:state.savedAgeBands});
  const plans=[
    proposal("current","Current V23 plan",{}),
    proposal("budget",lower<firstYear?"Lower flat budget":"Alternative flat budget",flatChanges(lower),"Uses this total after-tax budget every year. The first-year amount is shown for the current plan; later bands can differ."),
  ];
  const selected=election==="auto"?(activeProfile.pssElection==="100"?"70-30":"100"):election;
  const alternate=()=>{
    const title=`PSS ${PSS_ELECTIONS[selected]?.label??"alternate"}`;
    if(!isRailBProfile(activeProfile)||activeProfile.retireAge!==60)return {id:"election",title,note:"Select a Rail B age-60 CSC estimate to compare another election."};
    if(selected===activeProfile.pssElection)return {id:"election",title,note:"Choose an election different from the active one."};
    const changes={pssElection:selected,customProfileInputs:planningInputsOnly(state.customProfileInputs)};
    const other=profileForScenario({...state,...changes});
    changes.wash={...state.wash,enabled:state.wash.enabled&&other.washSourceGross>0,maxWashes:Math.min(state.wash.maxWashes,other.washMax),schedule:{}};
    const flat=state.totalSpendTarget!==null;
    const dollarBands=state.spendMode==="fixed"&&state.gapBands.every(b=>["dollar","totalDollar"].includes(b.unit));
    if(semantics==="total"&&!flat&&(!dollarBands||(state.gapGrowth!==0&&state.gapBands.some(b=>b.unit==="dollar")))){
      return {id:"election",title,note:"Holding the full budget each year needs a flat target, total-dollar bands, or dollar bands with zero real growth. Choose Keep the spending rule for percentage bands or a growing top-up."};
    }
    if(semantics==="total"&&!flat){
      changes.gapBands=normaliseGapBands(state.gapBands).bands.map(b=>b.unit==="dollar"
        ?{...b,unit:"totalDollar",amount:activeProfile.netPension+b.amount}:b);
    }
    if(semantics==="gap"){
      if((!flat&&!dollarBands)||(state.gapGrowth!==0&&(flat||hasTotalSpendingBands(state.gapBands)))){
        return {id:"election",title,note:"Holding the dollar top-up requires dollar amounts and zero real growth on any total-dollar budget. Choose Keep the spending rule for percentage bands."};
      }
      const bands=flat?[{age:activeProfile.retireAge,amount:state.totalSpendTarget,unit:"totalDollar",startOnBirthday:true}]:normaliseGapBands(state.gapBands).bands;
      Object.assign(changes,{totalSpendTarget:null,spendMode:"fixed",gapBands:bands.map(b=>b.unit==="totalDollar"
        ?{...b,unit:"dollar",amount:Math.max(0,b.amount-activeProfile.netPension)}:b)});
    }
    const rule=semantics==="total"?"Same total after-tax budget each year.":semantics==="gap"
      ?"Same non-negative dollar top-up. Your new net pension changes the total budget."
      :"Same spending rule. A top-up follows the new pension and percentage bands use that election's balances.";
    return proposal("election",title,changes,`${rule} Uses the other CSC estimate with your carried planning inputs.`);
  };
  plans.push(alternate());
  if(state.poolCPolicy!=="after-abp")plans.push(proposal("reserve","Use Pool C after A/B",{poolCPolicy:"after-abp"}));
  if(state.poolCPolicy!=="preserve")plans.push(proposal(state.poolCPolicy==="after-abp"?"reserve":"keep-reserve","Preserve Pool C",{poolCPolicy:"preserve"}));
  return plans;
}
function compareDecisionDrafts(state,options,runs=200){
  const plans=decisionDraftPlans(state,options);
  const age=state.targetAge;
  const start=profileForScenario(state).retireAge;
  const laterAge=RETIREMENT_ENGINE.laterInvestmentCheckAge(state.laterCheckAge,age);
  const years=Math.max(1,(laterAge??age)-start);
  const pathSettings={years,mean:state.likely,sd:state.vol,seed:state.simulationSeed};
  const paths=policyReturnPaths({runs,...pathSettings});
  return plans.map(plan=>{
    if(!plan.state)return plan;
    const {profile,sim}=scenarioStateResult(plan.state,age);
    const floor=profile.floor*1000;
    const annualRows=spendingYears(sim.rows);
    const assess=checkpoint=>RETIREMENT_ENGINE.assessSpending(annualRows,checkpoint,floor,state.essentialSpending);
    const funding=RETIREMENT_ENGINE.fundingPathCounts(years+1);
    const misses=paths.map(market=>{
      const {sim:path}=scenarioStateResult(plan.state,age,market,start+years,profile);
      return RETIREMENT_ENGINE.countFundingPath(funding,spendingYears(path.rows),floor,state.essentialSpending);
    });
    return {...plan,profile,check:assess(age),runs,firstYearBudget:sim.rows[1].targetSpend,launch:sim.rows[0],funding:age>start?funding[age-start]:null,
      laterCheck:laterAge===null?null:assess(laterAge),laterFunding:laterAge===null?null:funding[laterAge-start],
      pathSettings,misses:{
        budget:RETIREMENT_ENGINE.fundingMissTimeline(misses,"budget"),
        essentials:RETIREMENT_ENGINE.fundingMissTimeline(misses,"essentials"),
      },
      rows:sim.rows};
  });
}
const DECISION_DRAFT_CONTROLS=["decision-draft-budget","decision-draft-election","decision-draft-semantics"];
let decisionComparison=null,draftInPreview=null;
function activeDraftKey(){
  return JSON.stringify([detailedPlanReceipt().planId,...DECISION_DRAFT_CONTROLS.map(id=>document.getElementById(id)?.value)]);
}
function invalidateDecisionDrafts(){
  if(!decisionComparison||activeDraftKey()===decisionComparison.key)return;
  decisionComparison=null;
  const results=document.getElementById("decision-draft-results");
  results.hidden=true;results.replaceChildren();
  document.getElementById("decision-first-misses").hidden=true;
  if(decisionTracePlan&&activeDecisionTraceRows.length)syncDecisionTrace(activeDecisionTraceRows);
  document.getElementById("decision-draft-status").textContent="Settings changed. Run the comparison again to see current results.";
}
function draftOutcomeFields(plan){
  const {check,state,funding,runs}=plan;
  const frequency=count=>`${count} of ${runs} (${fmtPctClean(count/runs)})`;
  const capital=amount=>amount===null?"Outside forecast":fmtFull(amount);
  const fieldsAt=(result,tallies)=>{
    const firstMiss=row=>!result.years?"Opening only":row?agePeriodLabel(row.age):"Funded every year";
    return [
      [`First full-budget shortfall through ${result.age}`,firstMiss(result.firstBudgetMiss)],
      [`Budget funded through ${result.age}`,fmtFull(result.funded)],
      [`Budget unfunded through ${result.age}`,fmtFull(Math.max(0,result.planned-result.funded))],
      [`Investments at ${result.age}`,capital(result.capital)],
      ...(state.poolCPolicy==="above-reserve"&&state.poolCReserve!==null?[[`Pool C below reserve at ${result.age} by`,capital(plan.rows.find(row=>row.age===result.age)?.poolCReserveGap??null)]]:[]),
      [`${plan.launch.oneOffShortfall>=RETIREMENT_ENGINE.FUNDING_TOLERANCE?"Annual budget + floor (excludes opening bill)":"Full budget + floor"} through ${result.age}`,tallies?frequency(tallies.lifestyleAndCapital):"Opening only"],
      ...(state.essentialSpending===null?[]:[
        [`First essential shortfall through ${result.age}`,firstMiss(result.firstEssentialMiss)],
        [`Essentials + floor through ${result.age}`,tallies?frequency(tallies.essentialsAndCapital):"Opening only"],
      ]),
    ];
  };
  return [["Net PSS per year",fmtCents(plan.profile.netPension)],["First-year budget",fmtCents(plan.firstYearBudget)],
    ...(plan.launch.oneOffRequested>0?[["Retirement one-off",`${fmtCents(plan.launch.oneOffRequested)} requested · ${fmtCents(plan.launch.oneOffFunded)} paid · ${fmtCents(plan.launch.oneOffShortfall)} unpaid`]]:[]),
    ...fieldsAt(check,funding),...(plan.laterCheck?fieldsAt(plan.laterCheck,plan.laterFunding):[])];
}
function renderDecisionMissTimeline(){
  const plan=decisionComparison?.plans.find(item=>item.id===document.getElementById("decision-miss-plan").value);
  const kind=document.getElementById("decision-miss-kind").value;
  const region=document.getElementById("decision-miss-region");
  if(!plan?.misses)return;
  const ages=[plan.check.age,...(plan.laterCheck?[plan.laterCheck.age]:[])];
  const groups=plan.misses[kind].filter(group=>group.age<=ages.at(-1));
  const summary=document.getElementById("decision-miss-checkpoints");
  summary.textContent=ages.map(age=>{
    const count=groups.findLast(group=>group.age<=age)?.cumulative??0;
    return `${count} of ${plan.runs} histories first fall short by age ${age}`;
  }).join(" · ");
  region.hidden=!groups.length;
  renderTable("decision-miss-table",groups.map(group=>[
    `${agePeriodLabel(group.age)}<button class="btn" type="button" data-miss-age="${group.age}" aria-label="Inspect one path for age ${group.age}">Inspect one path</button>`,
    group.count,group.cumulative,fmtCents(group.median),
  ]),["Spending year","First miss","Missed by then","Typical first-year gap"]);
}
function renderPlanDrafts(event){
  event.preventDefault();
  const status=document.getElementById("decision-draft-status"),results=document.getElementById("decision-draft-results");
  const [budget,election,semantics]=DECISION_DRAFT_CONTROLS.map(id=>document.getElementById(id).value);
  const state=captureScenarioState();
  try{
    const plans=compareDecisionDrafts(state,{budget:budget===""?null:Number(budget),election,semantics});
    decisionComparison={key:activeDraftKey(),plans};
    results.replaceChildren(...plans.map(plan=>{
      const article=document.createElement("article"),heading=document.createElement("h3"),note=document.createElement("p");
      article.className="decision-alternative";article.dataset.draftId=plan.id;heading.textContent=plan.title;
      note.textContent=plan.state?`${draftBudgetRule(plan.state)} · ${modelledPoolCLabel(plan.state.poolCPolicy,plan.state.poolCReserve)}`:plan.note;
      article.append(heading,note);
      if(!plan.state)return article;
      article.append(reportFields(draftOutcomeFields(plan)));
      const trail=document.createElement("button");
      trail.className="btn";trail.type="button";trail.dataset.decisionTraceAge=plan.check.age;trail.dataset.traceDraft=plan.id;
      trail.textContent=`Show money trail at ${plan.check.age}`;article.appendChild(trail);
      const firstMiss=plan.check.firstBudgetMiss??plan.laterCheck?.firstBudgetMiss;
      if(firstMiss){
        const trace=document.createElement("button");
        trace.className="btn";trace.type="button";trace.dataset.decisionTraceAge=firstMiss.age;trace.dataset.traceDraft=plan.id;
        trace.textContent=`Trace first shortfall: ${agePeriodLabel(firstMiss.age)}`;article.appendChild(trace);
      }
      if(plan.id!=="current"){
        const preview=document.createElement("button");
        preview.className="btn";preview.type="button";preview.dataset.previewDraft=plan.id;
        preview.textContent="Preview draft";preview.setAttribute("aria-label",`Preview ${plan.title}`);article.appendChild(preview);
      }
      return article;
    }));
    results.hidden=false;
    const select=document.getElementById("decision-miss-plan");
    select.replaceChildren(...plans.filter(plan=>plan.misses).map(plan=>new Option(plan.title,plan.id)));
    const kind=document.getElementById("decision-miss-kind");
    kind.options[1].disabled=state.essentialSpending===null;
    kind.value="budget";
    document.getElementById("decision-first-misses").hidden=false;
    renderDecisionMissTimeline();
    status.textContent=`200 identical market paths · age ${state.targetAge}${state.laterCheckAge===null?"":` and ${state.laterCheckAge}`} · ${fmtFull(profileForScenario(state).floor*1000)} investment floor · ${state.essentialSpending===null?"essentials budget unset":fmtFull(state.essentialSpending)+"/yr essentials"} · advisory rules.`;
  }catch(error){
    decisionComparison=null;results.hidden=true;results.replaceChildren();
    document.getElementById("decision-first-misses").hidden=true;
    status.textContent=error.message;
  }
}
function previewDecisionDraft(id){
  invalidateDecisionDrafts();
  const plan=decisionComparison?.plans.find(item=>item.id===id);
  if(!plan?.state)return;
  draftInPreview=plan;
  const dialog=document.getElementById("decision-draft-preview"),body=document.getElementById("decision-draft-confirmation");
  const note=document.createElement("p");note.textContent=plan.note;
  body.replaceChildren(reportFields([["Pension source",openingSourceLabel(plan.profile)],["Net PSS per year",fmtCents(plan.profile.netPension)],
    ["Budget rule",draftBudgetRule(plan.state)],["Pool C rule",modelledPoolCLabel(plan.state.poolCPolicy,plan.state.poolCReserve)],
    ["Investment goal",fmtFull(plan.profile.floor*1000)],
    ["Target age",plan.state.targetAge],...(plan.laterCheck?[["Later check age",plan.laterCheck.age]]:[]),
    ...[plan.check,plan.laterCheck].filter(Boolean).map(check=>[`Likely path to ${check.age}`,
      `${fmtFull(check.funded)} paid · ${fmtFull(Math.max(0,check.planned-check.funded))} unpaid · ${fmtFull(check.capital)} invested`]),
    ["Real return",fmtPctClean(plan.state.likely,6)],["One-off at retirement",fmtFull(plan.state.oneOff)],
    ["Draft plan ID",detailedPlanReceipt(plan.state,plan.profile).planId]]),note);
  dialog.returnValue="";dialog.showModal();
}
function wireDecisionTools(){
  document.getElementById("decision-draft-form")?.addEventListener("submit",renderPlanDrafts);
  document.getElementById("decision-draft-form")?.addEventListener("input",invalidateDecisionDrafts);
  document.getElementById("decision-trace-age")?.addEventListener("change",renderDecisionTrace);
  document.getElementById("decision-miss-plan")?.addEventListener("change",renderDecisionMissTimeline);
  document.getElementById("decision-miss-kind")?.addEventListener("change",renderDecisionMissTimeline);
  document.getElementById("decision-trace-active")?.addEventListener("click",()=>{
    syncDecisionTrace(activeDecisionTraceRows);
    document.getElementById("decision-trace-age").focus();
  });
  document.getElementById("decision-draft-preview")?.addEventListener("close",event=>{
    const plan=draftInPreview;draftInPreview=null;
    invalidateDecisionDrafts();
    if(event.currentTarget.returnValue!=="apply"||!plan||!decisionComparison)return;
    applyScenarioState({...captureScenarioState(),...plan.changes});
    document.getElementById("decision-draft-status").textContent=`${plan.title} applied in V23. Run the comparison again to check this plan.`;
  });
  document.addEventListener("click",event=>{
    if(event.target.closest?.("#v23-preview-essentials")&&STATE.essentialSpending!==null){
      if(currentPage!=="page-decisionbrief")showPage("decisionbrief");
      document.getElementById("decision-draft-budget").value=STATE.essentialSpending;
      document.getElementById("decision-draft-form").requestSubmit();
      if(decisionComparison)previewDecisionDraft("budget");
      return;
    }
    const button=event.target.closest?.("button[data-decision-destination],button[data-decision-trace-age],button[data-preview-draft],button[data-miss-age]");
    if(!button)return;
    if(button.dataset.previewDraft){previewDecisionDraft(button.dataset.previewDraft);return;}
    if(button.dataset.missAge){
      const plan=decisionComparison?.plans.find(item=>item.id===document.getElementById("decision-miss-plan").value);
      const kind=document.getElementById("decision-miss-kind").value;
      const example=plan?.misses?.[kind].find(group=>group.age===Number(button.dataset.missAge))?.example;
      if(!example)return;
      const market=policyReturnPath(plan.pathSettings,example.pathIndex);
      const {sim}=scenarioStateResult(plan.state,plan.check.age,market,plan.profile.retireAge+plan.pathSettings.years,plan.profile);
      syncDecisionTrace(sim.rows,plan.title,button.dataset.missAge,{pathIndex:example.pathIndex,essentials:plan.state.essentialSpending});
    }
    if(button.dataset.decisionTraceAge){
      if(currentPage!=="page-decisionbrief")showPage("decisionbrief");
      const draft=decisionComparison?.plans.find(plan=>plan.id===button.dataset.traceDraft);
      syncDecisionTrace(draft?.rows??activeDecisionTraceRows,draft?.title??"",button.dataset.decisionTraceAge);
    }
    const panel=document.getElementById(button.dataset.decisionDestination||"decision-cash-trace");
    panel.open=true;
    panel.querySelector("summary").focus();
    panel.scrollIntoView({block:"start"});
  });
}

function renderDecisionBrief(){
  const p=getProfile();const ta=STATE.targetAge;const idx=tIdx();const tc=getThemeColors();
  const cons=runModel({profile:p,abpReturn:SCENARIOS.conservative.abp,accumReturn:SCENARIOS.conservative.accum});
  const base=runModel({profile:p,abpReturn:SCENARIOS.base.abp,accumReturn:SCENARIOS.base.accum});
  const likely=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85});
  const c=cons.rows[idx],b=base.rows[idx],l=likely.rows[idx];
  const election=isRailBProfile(p)?PSS_ELECTIONS[p.pssElection].label:p.locked?"Rail A benchmark":"Custom opening";
  const source=openingSourceLabel(p);
  const floor=p.floor*1000;
  renderDecisionSummary(likely.rows,p,source);
  syncDecisionTrace(likely.rows);
  document.getElementById("decision-plan-record")?.replaceChildren(reportFields(receiptFields(detailedPlanReceipt())));
  const spending=fundedSpendingSummary(likely.rows.slice(0,idx+1));
  const outcome=checkPlanFunding(likely.rows,ta,p);
  const unfunded=spending.operating.reduce((sum,row)=>sum+row.spendingShortfall,0);
  const firstShortfall=spending.operating.find(row=>row.spendingShortfall>=.005);
  const floorDetail=(row,rate)=>`${fmtPctClean(rate)} real · ${fmtFull(Math.abs(row.total-floor))} ${row.total>=floor?"above":"below"} the floor`;
  const capitalCard=(label,row,rate)=>`<div class="card ${row.total>=floor?"good":"warn"}"><div class="label">${label} @${ta}</div><div class="value">${fmtFull(row.total)}</div><div class="sub">${floorDetail(row,rate)}</div></div>`;
  document.getElementById("brief_cards").innerHTML=`
    <div class="card accent"><div class="label">Active PSS election</div><div class="value">${election}</div><div class="sub">${source}</div></div>
    ${capitalCard("Likely",l,STATE.likely)}
    ${capitalCard("Base reference",b,SCENARIOS.base.abp)}
    ${capitalCard("Conservative reference",c,SCENARIOS.conservative.abp)}
  `;
  document.getElementById("brief_reco").innerHTML=[
    ["Spending rule",spendingRuleLabel(STATE)],
    ...(outcome.oneOffRequested?[["Retirement one-off",`${fmtCents(outcome.oneOffRequested)} requested · ${fmtCents(outcome.oneOffFunded)} paid · ${fmtCents(outcome.oneOffShortfall)} unpaid`]]:[]),
    [`Spending through age ${ta}`,firstShortfall
      ?`${fmtFull(spending.funded)} funded and ${fmtFull(unfunded)} unfunded on the likely path. First shortfall in the year ending at age ${firstShortfall.age} (${agePeriodLabel(firstShortfall.age)}).`
      :spending.years?`The likely path funds the full ${fmtFull(spending.planned)} planned over ${spending.years} spending years.`:"This checkpoint is the opening balance at retirement, before the first spending year."],
    ["Essential spending",STATE.essentialSpending===null?"Set an annual essentials budget to test it separately."
      :!outcome.years?"The checkpoint is the opening balance before the first spending year."
      :outcome.firstEssentialMiss?`${fmtFull(STATE.essentialSpending)}/yr · first missed in the year ending at age ${outcome.firstEssentialMiss.age}.`
      :`${fmtFull(STATE.essentialSpending)}/yr funded every year through age ${ta}.`],
    [`Capital floor at age ${ta}`,`${fmtFull(floor)} across Pools A, B and C. Likely path at ${floorDetail(l,STATE.likely)}.`],
    ["Pool C",poolCPolicyExplanation()]
  ].map(([k,v])=>`<div class="decision-card"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");
  makeChart("brief_chart",{type:"bar",data:{labels:[`Conservative ${fmtPctClean(SCENARIOS.conservative.abp)}`,`Base ${fmtPctClean(SCENARIOS.base.abp)}`,`Likely ${fmtPctClean(STATE.likely,6)}`],datasets:[
    {label:`Capital @${ta}`,data:[c.total,b.total,l.total],backgroundColor:[tc.warn+"cc",tc.acc+"cc",tc.good+"cc"]},
    {label:"Floor",data:[p.floor*1000,p.floor*1000,p.floor*1000],type:"line",borderColor:tc.bad,borderDash:[4,4],pointRadius:0}
  ]},options:{maintainAspectRatio:false,responsive:true,plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:x=>x.dataset.label+": "+fmtFull(x.parsed.y)}}},scales:{y:{ticks:{callback:moneyTick}}}}});
  renderTable("brief_assumptions",[
    ["PSS pension",`${fmtCents(p.netPension)}/yr net · ${fmtCents(p.grossPension)}/yr gross`,source],
    ["PSS lump sum",fmtCents(p.lumpSum),source],
    ["Opening investments",fmtCents(likely.rows[0].total),likely.rows[0].oneOffRequested>0?`After ${fmtFull(likely.rows[0].oneOffFunded)} of funded one-off spending · ${fmtFull(likely.rows[0].oneOffShortfall)} of the one-off unfunded`:"At retirement"],
    ["Spending rule",spendingRuleLabel(STATE),`First year planned ${fmtFull(likely.rows[1].targetSpend)} · funded ${fmtFull(likely.rows[1].fundedTotalSpend)}`],
    ...(STATE.gapGrowth>0&&STATE.spendMode==="fixed"?[["Real spending growth",fmtPctClean(STATE.gapGrowth),"Applies to the dollar spending inputs."]]:[]),
    ["Investment return",fmtPctClean(STATE.likely,6),"Likely path, after inflation"],
    ["Pool C tax drag",fmtPctClean(STATE.poolCDrag,2),"Modelled drag on investment returns"],
    ["Transfer balance cap",fmtFull(p.tbc),"Active planning input"],
    ["Capital goals",`Minimum ${fmtFull(floor)} · ${capitalReferenceLabel(p,"target")} ${fmtFull(p.target*1000)} · ${capitalReferenceLabel(p,"strong")} ${fmtFull(p.strong*1000)}`,`Checked at age ${ta}`]
  ],["Assumption","Current value","Basis"]);
  renderTable("brief_actions",[
    ["Now","Save the current plan in a scenario slot","Keep a reference for later comparisons."],
    ["Annual","Run What Changed and Recalibration pages","Separates market variance from plan drift."],
    ["If floor margin tightens","Use Guardrails page","Reduce discretionary gap before structural changes."],
    outcome.openingMiss
      ?["Opening expense unpaid","Review the retirement expense first","Invested money can be unavailable under the selected Pool C rule."]
      :["If strong surplus persists","Check the Lifestyle release trigger","Review spending only after checking the annual budget and capital together."]
  ],["Timing","Action","Purpose"]);
}
