/* ========== TBC ALLOCATION ENGINE ========== */
function calcTBCAllocation(grossPension: number,lumpSum: number,otherSuper: number,tbc: number){
  const sv=Math.round(grossPension*16);
  const headroom0=Math.max(0,tbc-sv);
  const lumpToABP=Math.min(lumpSum,headroom0);
  const lumpToAccum=Math.max(0,lumpSum-headroom0);
  const headroom1=Math.max(0,headroom0-lumpSum);
  const otherToABP=Math.min(otherSuper,headroom1);
  const otherToAccum=Math.max(0,otherSuper-headroom1);
  const headroomFinal=Math.max(0,headroom1-otherSuper);
  return{sv,headroom0,lumpToABP,lumpToAccum,otherToABP,otherToAccum,
    poolA:lumpToABP+otherToABP,poolB:lumpToAccum+otherToAccum,headroomFinal};
}

function initialHeadroom(p: Profile,tbcAlloc: ReturnType<typeof calcTBCAllocation>){
  const specialValue=p.customInputs?(p.dbSpecialValue??tbcAlloc.sv):tbcAlloc.sv;
  return p.poolA_day1!==undefined
    ? Math.max(0,p.tbc-specialValue-p.poolA_day1-(p.tsbBuffer??0))
    : tbcAlloc.headroomFinal;
}

function withdrawFromPools(amount: number,abp: number,acc: number){
  const fromAcc=Math.min(amount,acc);const remaining=amount-fromAcc;
  const fromAbp=Math.min(remaining,abp);
  return{abp:abp-fromAbp,acc:acc-fromAcc,drawn:fromAcc+fromAbp};
}

function routeSurplus(surplus: number,headroom: number,abp: number,acc: number){
  const toABP=Math.min(surplus,headroom);const toPoolC=surplus-toABP;
  return{toABP,toPoolC,headroomAfter:Math.max(0,headroom-toABP)};
}

function fundOneOff(requested: number,abp: number,acc: number,poolC: number,poolCPolicy: PoolPolicy,poolCReserve: number|null){
  if(requested===0)return {abp,acc,poolC,oneOffRequested:0,oneOffDrawn:0,oneOffPoolCDrawn:0,oneOffFunded:0,oneOffShortfall:0};
  const withdrawal=withdrawFromPools(requested,abp,acc);
  const poolCDrawn=Math.min(Math.max(0,requested-withdrawal.drawn),RETIREMENT_ENGINE.poolCWithdrawalCapacity(poolC,poolCPolicy,poolCReserve));
  const funded=withdrawal.drawn+poolCDrawn;
  return {
    abp:withdrawal.abp,acc:withdrawal.acc,poolC:poolC-poolCDrawn,
    oneOffRequested:requested,oneOffDrawn:withdrawal.drawn,oneOffPoolCDrawn:poolCDrawn,
    oneOffFunded:funded,oneOffShortfall:Math.max(0,requested-funded)
  };
}

function fundHealthEvent(requested: number,abp: number,acc: number,poolC: number,poolCPolicy: PoolPolicy,poolCReserve: number|null){
  const payment=fundOneOff(requested,abp,acc,poolC,poolCPolicy,poolCReserve);
  return {
    abp:payment.abp,acc:payment.acc,poolC:payment.poolC,
    healthCostRequested:payment.oneOffRequested,
    healthCostFunded:payment.oneOffFunded,
    healthCostUnfunded:payment.oneOffShortfall
  };
}

/* ========== SIMULATION ENGINE ========== */
function annualTotalBudget(target: number,growth: number,yearIndex: number){return Math.max(0,Number(target))*Math.pow(1+growth,yearIndex);}
function firstYearPlannedSpend(profile=getProfile()){
  return runModel({profile,endAge:profile.retireAge+1}).rows[1].desiredTotal!;
}
function scheduledTotalBudget(flatTarget: number|null,band: Band|undefined,mode: SpendMode,growth: number,yearIndex: number){
  const target=flatTarget??(mode==="fixed"&&band?.unit==="totalDollar"?band.amount:null);
  return target===null?null:annualTotalBudget(target,growth,yearIndex);
}

function runModel(opts: ModelOptions){
  const p=opts.profile||getProfile();
  const tbcAlloc=calcTBCAllocation(p.grossPension,p.lumpSum,p.hostplus,p.tbc);
  const startAge=opts.startAge??p.retireAge;
  const endAge=opts.endAge??95;
  const requestedBands=opts.gapBands?opts.gapBands:(opts.gap!==undefined?makeBandsFromGap(opts.gap,startAge):STATE.gapBands);
  const gapBands=normaliseGapBands(requestedBands).bands;
  const gapGrowth=opts.gapGrowth??STATE.gapGrowth;
  const abpReturn=opts.abpReturn??STATE.likely;
  const accumReturn=opts.accumReturn??abpReturn*0.85;
  const poolCDrag=opts.poolCDrag??STATE.poolCDrag;
  const spendMode=opts.spendMode??STATE.spendMode;
  const spendReturnPct=opts.spendReturnPct??STATE.spendReturnPct;
  const poolCPolicy=opts.poolCPolicy??STATE.poolCPolicy;
  const poolCReserve=validEssentialSpending(opts.poolCReserve===undefined?STATE.poolCReserve:opts.poolCReserve);
  const oneOffPoolCPolicy=poolCPolicy==="above-reserve"&&!(opts.useReserveForOneOffs??STATE.useReserveForOneOffs)?"preserve":poolCPolicy;
  const activeReserve=poolCPolicy==="above-reserve"?poolCReserve:null;
  const reserveStatus: (balance:number)=>Pick<LedgerRow,"poolCReserve"|"poolCReserveGap">=balance=>({
    poolCReserve:activeReserve,
    poolCReserveGap:activeReserve===null?0:Math.max(0,activeReserve-balance),
  });
  const totalSpendTarget=opts.totalSpendTarget!==undefined?opts.totalSpendTarget:STATE.totalSpendTarget;
  const oneOff=opts.oneOff??STATE.oneOff;
  const oneOffAge=opts.oneOffAge??startAge;
  const oneOffSpread=opts.oneOffSpread??1;
  const annualReturns=opts.annualReturns;
  const policy=opts.policy||{mode:"advisory"};
  if(policy.mode==="adaptive"&&(!Number.isFinite(policy.essentialTotal)||policy.essentialTotal<0))throw Error("Adaptive mode needs an explicit non-negative essential total spending budget.");
  let abp=opts.startAbp??(p.poolA_day1??tbcAlloc.poolA);
  let acc=opts.startAcc??(p.poolB_day1??tbcAlloc.poolB);
  let poolC=opts.startPoolC??(p.poolC_day1??0);
  let headroom=opts.startHeadroom??initialHeadroom(p,tbcAlloc);
  const rows: LedgerRow[]=[];
  const openingPools={poolA:abp,poolB:acc,poolC};
  const launch=fundOneOff(oneOff>0&&oneOffAge===startAge?oneOff/oneOffSpread:0,abp,acc,poolC,oneOffPoolCPolicy,poolCReserve);
  ({abp,acc,poolC}=launch);
  const launchHealth=opts.healthCostsByAge&&fundHealthEvent(opts.healthCostsByAge.get(startAge)??0,abp,acc,poolC,oneOffPoolCPolicy,poolCReserve);
  if(launchHealth)({abp,acc,poolC}=launchHealth);
  rows.push({
    age:startAge,openingPools,targetSpend:0,gap:0,fundedGap:0,fundedTotalSpend:0,spendingShortfall:0,investmentReturn:0,mandDraw:0,draw:0,realExit:0,surplus:0,toABP:0,toPoolC:0,pensionToPoolC:0,ceilingTransfer:0,totalToPoolC:0,
    extraDraw:0,poolCDraw:0,...launch,...launchHealth,...reserveStatus(poolC),poolA:abp,poolB:acc,total:abp+acc+poolC,
    pension:0,pensionSpent:0,pensionSurplus:0,headroom,rA:0,rB:0,rC:0,launchSnapshot:true
  });
  for(let age=startAge+1;age<=endAge;age++){
    const t=age-startAge-1;
    const budgetYear=t+(opts.budgetYearOffset??0);
    const rA=annualReturns?annualReturns[t]?.A??abpReturn:abpReturn;
    const rB=annualReturns?annualReturns[t]?.B??accumReturn:accumReturn;
    const rC=Math.max(-1,(annualReturns?annualReturns[t]?.A??abpReturn:abpReturn)-poolCDrag);
    const preAbp=abp,preAcc=acc,prePoolC=poolC;
    const investmentReturn=Math.max(0,preAbp*rA+preAcc*rB+prePoolC*rC);
    const band=bandForOperatingYear(age,gapBands);
    const mr=mandRate(age);const mandDraw=preAbp*mr;
    const totalBudget=scheduledTotalBudget(totalSpendTarget,band,spendMode,gapGrowth,budgetYear);
    const desiredTotal=totalBudget===null
      ? (opts.referencePension??p.netPension)+annualLifestyleGap({band,t:budgetYear,gapGrowth,investmentReturn,mandDraw,spendMode,spendReturnPct})
      : opts.totalBandGapReferencePension===undefined?totalBudget:p.netPension+Math.max(0,totalBudget-opts.totalBandGapReferencePension);
    // The decision sees only opening balances, age and the desired budget. Current returns
    // are used later by the existing ledger. Return-based spending is ex-post and excluded.
    if(policy.mode==="adaptive"&&totalBudget===null&&(spendMode==="returnPct"||(spendMode==="fixed"&&band?.unit==="returnPct")))throw Error("Adaptive mode cannot use current-year percentage-of-return spending.");
    const decision=policy.mode==="adaptive"
      ? adaptivePolicyDecision({age,openingCapital:preAbp+preAcc+prePoolC,desiredTotal,essentialTotal:policy.essentialTotal,p, multipliers:policy.multipliers})
      : {permittedTotal:desiredTotal,multiplier:1,zone:"Advisory"};
    const targetSpend=decision.permittedTotal;
    const pension=opts.annualPension?.[t]??p.netPension;
    const pensionSpent=Math.min(pension,targetSpend);
    const pensionSurplus=Math.max(0,pension-targetSpend);
    const gap=Math.max(0,targetSpend-pension);
    abp=preAbp*(1+rA)-mandDraw;acc*=(1+rB);poolC*=(1+rC);
    const realExit=Math.min(gap,mandDraw);
    let surplus=mandDraw-realExit;let toABP=0,toPoolC=0;
    if(surplus>0){const r=routeSurplus(surplus,headroom,abp,acc);abp+=r.toABP;poolC+=r.toPoolC;headroom=r.headroomAfter;toABP=r.toABP;toPoolC=r.toPoolC;}
    const pensionToPoolC=pensionSurplus;
    if(pensionToPoolC>0){poolC+=pensionToPoolC;toPoolC+=pensionToPoolC;}
    let extraDraw=0,poolCDraw=0;
    if(gap>mandDraw){
      const requestedExtra=gap-mandDraw;
      const w=withdrawFromPools(requestedExtra,abp,acc);abp=w.abp;acc=w.acc;extraDraw=w.drawn;
      const remaining=Math.max(0,requestedExtra-extraDraw);
      poolCDraw=Math.min(remaining,RETIREMENT_ENGINE.poolCWithdrawalCapacity(poolC,poolCPolicy,poolCReserve));
      poolC-=poolCDraw;
    }
    const fundedGap=realExit+extraDraw+poolCDraw;
    const fundedTotalSpend=pensionSpent+fundedGap;
    const spendingShortfall=Math.max(0,targetSpend-fundedTotalSpend);
    const payment=fundOneOff(oneOff>0&&age>=oneOffAge&&age<=oneOffAge+oneOffSpread-1?oneOff/oneOffSpread:0,abp,acc,poolC,oneOffPoolCPolicy,poolCReserve);
    ({abp,acc,poolC}=payment);
    const health=opts.healthCostsByAge&&fundHealthEvent(opts.healthCostsByAge.get(age)??0,abp,acc,poolC,oneOffPoolCPolicy,poolCReserve);
    if(health)({abp,acc,poolC}=health);
    // Historical routing assumption. The capital forecast moves excess above
    // opening Pool A to Pool C at ages 61–74. The tax illustration is separate.
    let ceilingTransfer=0;
    if(p.washAge&&age>=p.washAge&&age<=(p.washCapThrough??p.washAge)){
      const aCap=p.poolA_day1??tbcAlloc.poolA;
      if(abp>aCap){ceilingTransfer=abp-aCap;poolC+=ceilingTransfer;abp=aCap;}
    }
    rows.push({
      age,targetSpend,desiredTotal,policyMultiplier:decision.multiplier,policyZone:decision.zone,policyCut:Math.max(0,desiredTotal-targetSpend),gap,fundedGap,fundedTotalSpend,spendingShortfall,investmentReturn,mandDraw,draw:mandDraw,realExit,surplus,toABP,toPoolC,pensionToPoolC,ceilingTransfer,totalToPoolC:toPoolC+ceilingTransfer,extraDraw,poolCDraw,...payment,
      ...health,...reserveStatus(poolC),abp,poolA:abp,acc,poolB:acc,poolC,total:abp+acc+poolC,pension,pensionSpent,pensionSurplus,headroom,rA,rB,rC
    });
  }
  return{rows,tbcAlloc};
}

function adaptivePolicyDecision({openingCapital,desiredTotal,essentialTotal,p,multipliers}: PolicyDecisionInputs){
  if(essentialTotal>desiredTotal)throw Error("Essential spending exceeds desired total spending.");
  const index=guardrailIndex(openingCapital,p);
  const allowed=multipliers||[.70,.90,1,1.20,1.35];
  if(!Array.isArray(allowed)||allowed.length!==5||allowed.some(v=>!Number.isFinite(v)||v<0))throw Error("Five non-negative adaptive multipliers are required.");
  const multiplier=allowed[index];
  return {permittedTotal:essentialTotal+(desiredTotal-essentialTotal)*multiplier,multiplier,zone:["Protect floor","Caution","Core plan","Upside","Legacy surplus"][index]};
}
