/* ========== PAIRED POLICY COMPARATOR ========== */
function policyReturnPaths({runs,years,mean,sd,seed}: ReturnPathSettings&{runs:number}){
  if(!Number.isInteger(runs)||runs<1||runs>1000||!Number.isInteger(years)||years<1||!Number.isFinite(mean)||!Number.isFinite(sd)||sd<0||!Number.isSafeInteger(seed))throw Error("Invalid Monte Carlo settings.");
  return Array.from({length:runs},(_,index)=>policyReturnPath({years,mean,sd,seed},index));
}
function policyReturnPath({years,mean,sd,seed}: ReturnPathSettings,index: number){
  // Zero is remapped because a zero xorshift32 state never advances.
  const base=(seed>>>0)||0x6d2b79f5;
  const random=seededRandom((base+Math.imul(index+1,7919))>>>0||0x6d2b79f5);
  return Array.from({length:years},()=>{
    const ret=sd===0?mean:Math.max(-.55,Math.min(.45,mean+sd*gauss(random)));
    return {A:ret,B:ret*.85};
  });
}
function policySummary(sim: ReturnType<typeof runModel>,profile: Profile,checks: PolicyCheck[],essentialTotal=0){
  const rows=sim.rows.filter(r=>!r.launchSnapshot);
  const through74=rows.filter(r=>r.age>=61&&r.age<=75);
  const at: (age:number)=>LedgerRow|undefined=age=>sim.rows.find(r=>r.age===age);
  const age75=at(75)?.total??null,age85=at(85)?.total??null;
  const result={
    ...openingPayment(sim.rows[0]),
    fundedLifetime:rows.reduce((s,r)=>s+r.fundedTotalSpend,0),
    // Age 60 is an opening snapshot. Rows 61–70 fund ages 60–69; rows 61–75 fund ages 60–74.
    funded60to69:through74.filter(r=>r.age<=70).reduce((s,r)=>s+r.fundedTotalSpend,0),
    funded60to74:through74.reduce((s,r)=>s+r.fundedTotalSpend,0),
    discretionary60to74:through74.reduce((s,r)=>s+Math.max(0,r.fundedTotalSpend-essentialTotal),0),
    age75,age85,cutYears:rows.filter(r=>r.policyCut>0.01).length,
    anyCutOver10:rows.some(r=>r.desiredTotal>0&&r.policyCut/r.desiredTotal>.10),
    shortfallYears:rows.filter(r=>r.spendingShortfall>=RETIREMENT_ENGINE.FUNDING_TOLERANCE).length,
    coreShortfallYears:rows.filter(r=>essentialTotal-r.fundedTotalSpend>=RETIREMENT_ENGINE.FUNDING_TOLERANCE).length,
    terminalInvestment:sim.rows.at(-1)!.total
  } satisfies PolicyTotals as PolicySummary;
  result.constraints=checks.map(c=>{
    const value=c.age===75?age75:age85;
    return{...c,value,headroom:value===null?null:value-c.amount!,breach:c.kind==="hard"&&value!==null&&value<c.amount!};
  });
  result.hardBreach=result.constraints.some(c=>c.breach);
  result.binding=result.constraints.filter(c=>c.kind==="hard"&&c.headroom!==null).sort((a,b)=>a.headroom!-b.headroom!)[0]||null;
  return result;
}
function comparatorChecks(): PolicyCheck[]{
  return[75,85].map(age=>{
    const kind=document.getElementById(`pc_${age}_kind`)!.value;
    const raw=document.getElementById(`pc_${age}_amount`)!.value.trim();
    const amount=raw===""?null:Number(raw);
    if((kind==="hard"||kind==="preferred")&&(!Number.isFinite(amount)||amount!<0))throw Error(`Age ${age} ${kind} check needs an explicit non-negative amount.`);
    return{age,kind,amount};
  });
}
function pairedPolicyOutcome(a: PairedPolicySummary,b: PairedPolicySummary){
  return{advisoryOpeningMiss:a.openingMiss,adaptiveOpeningMiss:b.openingMiss,spend:b.funded60to74-a.funded60to74,capital85:b.age85-a.age85,advisory85:a.age85,adaptive85:b.age85,better85:b.age85>a.age85,advisoryBreach:a.hardBreach,adaptiveBreach:b.hardBreach,avoidsBreach:a.hardBreach&&!b.hardBreach,cut:b.anyCutOver10,advisoryShortfall:a.shortfallYears>0,adaptiveShortfall:b.shortfallYears>0,advisoryCore:a.coreShortfallYears>0,adaptiveCore:b.coreShortfallYears>0};
}
function signedPolicyMoney(amount: number){return `${amount<0?"−":"+"}${fmt$(Math.abs(amount))}`;}
function comparatorCandidates(profile: Profile,semantics: "gap"|"total",otherElection: Election|"same"){
  const candidates=[{id:"current",label:"Current election",profile}];
  if(otherElection!=="same"){
    if(!isRailBProfile(profile))throw Error("Across-election comparison requires Rail B.");
    if(profile.retireAge!==60)throw Error("Across-election comparison uses the CSC estimates for age 60. Choose the current election only for a custom retirement age.");
    if(semantics==="gap"&&STATE.totalSpendTarget===null&&
      (STATE.spendMode!=="fixed"||STATE.gapBands.some(b=>b.unit==="drawPct"||b.unit==="returnPct"))){
      throw Error("To hold the dollar gap equal across elections, use a dollar spending rule. Percentage rules depend on each election’s own balances.");
    }
    const source=profileWithCustomInputs(railBProfileForElection(otherElection,STATE.pssProjectionBasis),planningInputsOnly(profile.customInputs));
    const other=profileWithInvestmentFloor(source,STATE.investmentFloor);
    if(other.pssElection!==profile.pssElection)candidates.push({id:"other",label:`${otherElection} election`,profile:other});
  }
  return candidates.map(candidate=>{
    const common: ModelOptions & Pick<Budget,"gapBands">={profile:candidate.profile,abpReturn:STATE.likely,accumReturn:STATE.likely*.85,gapBands:STATE.gapBands.map(b=>({...b})),gapGrowth:STATE.gapGrowth,spendMode:STATE.spendMode,spendReturnPct:STATE.spendReturnPct,oneOff:STATE.oneOff,poolCPolicy:STATE.poolCPolicy,poolCDrag:STATE.poolCDrag,endAge:95};
    if(semantics==="total"){
      // Carry the reference election's desired total through every candidate and age.
      if(STATE.totalSpendTarget!==null)common.totalSpendTarget=STATE.totalSpendTarget;
      else if(STATE.spendMode==="fixed"&&common.gapBands.every(b=>b.unit==="dollar"||b.unit==="totalDollar"))common.referencePension=profile.netPension;
      else throw Error("Same-total comparison needs fixed-dollar age bands or a total annual budget.");
    }else if(candidate.id!=="current"&&(STATE.totalSpendTarget!==null||
      (STATE.spendMode==="fixed"&&hasTotalSpendingBands(common.gapBands)))){
      common.totalBandGapReferencePension=profile.netPension;
    }
    return{...candidate,options:common};
  });
}
