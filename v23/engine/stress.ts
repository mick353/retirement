/* ========== SEQUENCE ENGINE ========== */
function inverseNormal(p: number){
  const a=[-3.969683028665376e+01,2.209460984245205e+02,-2.759285104469687e+02,1.383577518672690e+02,-3.066479806614716e+01,2.506628277459239e+00];
  const b=[-5.447609879822406e+01,1.615858368580409e+02,-1.556989798598866e+02,6.680131188771972e+01,-1.328068155288572e+01];
  const c=[-7.784894002430293e-03,-3.223964580411365e-01,-2.400758277161838e+00,-2.549732539343734e+00,4.374664141464968e+00,2.938163982698783e+00];
  const d=[7.784695709041462e-03,3.224671290700398e-01,2.445134137142996e+00,3.754408661907416e+00];
  const plow=0.02425,phigh=1-plow;let q,r;
  if(p<plow){q=Math.sqrt(-2*Math.log(p));return(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);}
  if(p<=phigh){q=p-0.5;r=q*q;return(((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);}
  q=Math.sqrt(-2*Math.log(1-p));return-(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
}
function runWithSequence(order: "best"|"worst"|"smooth",opts: ProjectionOptions){
  const p=opts.profile||getProfile();
  const startAge=opts.startAge??p.retireAge,endAge=opts.endAge??95;
  const years=endAge-startAge;const mean=opts.mean??STATE.likely;const sd=opts.sd??STATE.vol;
  if(order==="smooth")return runModel({...opts,profile:p,abpReturn:mean,accumReturn:mean*0.85});
  // Permute a complete set only through the selected birthday. Otherwise two
  // prefixes of a longer sorted series would have different average returns.
  const count=Math.max(0,Math.min(years,(opts.targetAge??STATE.targetAge)-startAge));
  const arr=Array.from({length:count},(_,i)=>mean+sd*inverseNormal((i+.5)/count));
  if(order==="best")arr.reverse();
  while(arr.length<years)arr.push(mean);
  return runModel({...opts,profile:p,annualReturns:arr.map(r=>({A:r,B:r*0.85}))});
}

/* ========== BINARY SEARCHES ========== */
const BREAKEVEN_MAX_RETURN=0.18;
// Budget rules can move with investment returns. A single binary search
// across both endpoints misses attainable capital in the middle.
function breakevenCurve(opts: ProjectionOptions={},evaluate: ((rate:number)=>number)|null=null){
  const profile=opts.profile||getProfile();
  const endAge=opts.targetAge??STATE.targetAge;
  const capitalAt=evaluate??(rate=>runModel({...opts,profile,endAge,abpReturn:rate,accumReturn:rate*.85}).rows.at(-1)!.total);
  const points=Array.from({length:Math.round(BREAKEVEN_MAX_RETURN*400)+1},(_,i)=>{
    const rate=i/400;
    return {rate,capital:capitalAt(rate)};
  });
  return {capitalAt,points};
}
function breakevenRanges(goal: number,{capitalAt,points}: ReturnType<typeof breakevenCurve>){
  const ranges=[];
  let start=points[0].capital>=goal?points[0].rate:null;
  for(let i=1;i<points.length;i++){
    const previous=points[i-1],current=points[i];
    const wasAbove=previous.capital>=goal;
    if(wasAbove===(current.capital>=goal))continue;
    let low=previous.rate,high=current.rate;
    for(let n=0;n<28;n++){
      const mid=(low+high)/2;
      if((capitalAt(mid)>=goal)===wasAbove)low=mid;
      else high=mid;
    }
    if(wasAbove){ranges.push({start,end:low});start=null;}
    else start=high;
  }
  if(start!==null)ranges.push({start,end:points.at(-1)!.rate});
  return ranges;
}
function findBreakevenReturn(targetCapAtAge: number,opts: ProjectionOptions={}){
  return breakevenRanges(targetCapAtAge,breakevenCurve(opts))[0]?.start??null;
}
function findMaxOneOff(opts: OneOffOptions={}){
  const p=opts.profile||getProfile();
  const floor=(opts.floor??p.floor)*1000;
  const ageIdx=STATE.targetAge-p.retireAge;
  const abpR=opts.abpReturn??STATE.likely;
  const poolCPolicy=opts.poolCPolicy??STATE.poolCPolicy;
  const poolCReserve=opts.poolCReserve===undefined?STATE.poolCReserve:opts.poolCReserve;
  const useReserveForOneOffs=opts.useReserveForOneOffs??STATE.useReserveForOneOffs;
  const project: (amount:number)=>LedgerRow[]=amount=>runModel({profile:p,abpReturn:abpR,accumReturn:abpR*0.85,poolCPolicy,poolCReserve,useReserveForOneOffs,endAge:STATE.targetAge,oneOff:amount}).rows;
  const meetsRequirements: (rows:LedgerRow[])=>boolean=rows=>rows[0].oneOffShortfall<RETIREMENT_ENGINE.FUNDING_TOLERANCE
    &&rows[ageIdx].total>=floor
    &&(opts.essentials==null||rows.slice(1).every(row=>opts.essentials!-row.fundedTotalSpend<RETIREMENT_ENGINE.FUNDING_TOLERANCE));
  const baseline=project(0);
  if(!meetsRequirements(baseline))return null;
  const opening=baseline[0];
  const available=opening.poolA+opening.poolB+RETIREMENT_ENGINE.poolCWithdrawalCapacity(opening.poolC,
    poolCPolicy==="above-reserve"&&!useReserveForOneOffs?"preserve":poolCPolicy,poolCReserve);
  let lo=0,hi=Math.min(opts.limit??Number.MAX_SAFE_INTEGER,Math.floor(available));
  while(lo<hi){
    const mid=lo+Math.ceil((hi-lo)/2);
    const rows=project(mid);
    if(meetsRequirements(rows))lo=mid;
    else hi=mid-1;
  }
  return lo;
}

/* ========== HEALTH SCENARIOS ========== */
const HEALTH_SCENARIOS={
  none:{label:"No event",bumps:[]},
  minor:{label:"Minor surgery / dental ($25k @63)",bumps:[{age:63,amount:25000}]},
  moderate:{label:"Moderate event ($75k @67)",bumps:[{age:67,amount:75000}]},
  major:{label:"Major surgery + recovery ($150k @70)",bumps:[{age:70,amount:150000}]},
  ongoing:{label:"Ongoing care ($30k pa from 75)",bumps:Array.from({length:31},(_,i)=>({age:75+i,amount:30000}))},
  combo1:{label:"Two moderate events (60k @65, 90k @72)",bumps:[{age:65,amount:60000},{age:72,amount:90000}]},
  catastrophic:{label:"Catastrophic ($300k @72)",bumps:[{age:72,amount:300000}]},
  longTerm:{label:"Long-term ($50k pa from 80)",bumps:Array.from({length:26},(_,i)=>({age:80+i,amount:50000}))}
};

function runHealth(scenarioKey: keyof typeof HEALTH_SCENARIOS,opts: ModelOptions={}){
  const scenario=HEALTH_SCENARIOS[scenarioKey]||HEALTH_SCENARIOS.none;
  const healthCostsByAge=new Map(scenario.bumps.map(({age,amount})=>[age,amount]));
  return runModel({...opts,healthCostsByAge}).rows;
}

function runCPI(opts: ModelOptions={}){
  const p=opts.profile||getProfile();
  const startAge=opts.startAge??p.retireAge,endAge=opts.endAge??95;
  const baseReturn=opts.abpReturn??STATE.likely;
  const baseAccumReturn=opts.accumReturn??baseReturn*0.85;
  const drag=STATE.cpiDrag/100;
  const shockStart=STATE.cpiAge;
  const shockEnd=shockStart+STATE.cpiDur-1;
  const inShock: (age:number)=>boolean=age=>age>startAge&&age>=shockStart&&age<=shockEnd;
  const annualReturns=[],annualPension=[];
  for(let age=startAge+1;age<=endAge;age++){
    const shocked=inShock(age);
    annualReturns.push({
      A:baseReturn-(shocked?drag:0),
      B:baseAccumReturn-(shocked?drag*0.85:0)
    });
    annualPension.push(p.netPension*(shocked?1-STATE.cpi/100:1));
  }
  return runModel({...opts,profile:p,annualReturns,annualPension}).rows.map(row=>({
    ...row,pensionReal:row.launchSnapshot?p.netPension:row.pension,inShock:inShock(row.age)
  }));
}

function runStress(opts: ModelOptions={}){
  const p=opts.profile||getProfile();const startAge=p.retireAge,endAge=95;const baseR=STATE.likely;
  const seq=[];for(let y=0;y<endAge-startAge+1;y++){let r;if(y===0)r=-0.30;else if(y<=5)r=baseR/2;else r=baseR;seq.push({A:r,B:r*0.85});}
  return runModel({profile:p,annualReturns:seq});
}
