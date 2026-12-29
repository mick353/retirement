/* ========== MONTE CARLO ========== */
function seededRandom(seed: number){let state=(seed>>>0)||0x6d2b79f5;return()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return(state>>>0)/4294967296;};}
function gauss(random=Math.random){let u=0,v=0;while(!u)u=random();while(!v)v=random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}

function spendingYears(rows: LedgerRow[]){
  return rows.map(row=>({age:row.age,capital:row.total,planned:row.targetSpend,funded:row.fundedTotalSpend}));
}
function openingPayment(launch: LedgerRow){
  const {oneOffRequested=0,oneOffFunded=0,oneOffShortfall=0}=launch;
  return {oneOffRequested,oneOffFunded,oneOffShortfall,openingMiss:oneOffShortfall>=RETIREMENT_ENGINE.FUNDING_TOLERANCE};
}
function checkPlanFunding(rows: LedgerRow[],age=STATE.targetAge,profile=getProfile(),essentials=STATE.essentialSpending){
  return {...RETIREMENT_ENGINE.assessSpending(spendingYears(rows),age,profile.floor*1000,essentials),...openingPayment(rows[0])};
}

// Ordered observations. Average the central pair for an even sample median.
// Preserve the existing lower rank for nonmedian percentiles.
function modelPercentile(sorted: number[],q: number){
  if(!sorted.length)return null;
  if(q===.5)return (sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;
  return sorted[Math.floor((sorted.length-1)*q)];
}
// Yield only between complete paths. Both interactive and synchronous consumers
// use the same path order, seed arithmetic, ledger and floating-point operations.
function* samplePaths(opts: ProjectionOptions){
  const p=opts.profile||getProfile();
  const N=opts.runs??STATE.runs;
  const startAge=p.retireAge;const endAge=opts.endAge??95;
  const years=endAge-startAge+1;
  const mean=opts.mean??STATE.likely;const sd=opts.sd??STATE.vol;
  const gapBands=opts.gapBands??STATE.gapBands;
  const gapGrowth=opts.gapGrowth??STATE.gapGrowth;
  const spendMode=opts.spendMode??STATE.spendMode;
  const spendReturnPct=opts.spendReturnPct??STATE.spendReturnPct;
  const oneOff=opts.oneOff??STATE.oneOff;
  const samples=[];for(let y=0;y<years;y++)samples.push(new Float64Array(N));
  const funding=opts.includeFunding?RETIREMENT_ENGINE.fundingPathCounts(years):null;
  for(let r=0;r<N;r++){
    if(r>0&&r%64===0)yield;
    const random=seededRandom(STATE.simulationSeed+r*7919+Math.round(p.lumpSum||0));
    const seq=[];for(let y=0;y<years;y++){const z=gauss(random);const ret=Math.max(-.55,Math.min(.45,mean+sd*z));seq.push({A:ret,B:ret*0.85});}
    const sim=runModel({profile:p,endAge,annualReturns:seq,gapBands,gapGrowth,spendMode,spendReturnPct,oneOff,
      totalSpendTarget:opts.totalSpendTarget,poolCPolicy:opts.poolCPolicy,poolCReserve:opts.poolCReserve,useReserveForOneOffs:opts.useReserveForOneOffs,poolCDrag:opts.poolCDrag});
    for(let y=0;y<years;y++)samples[y][r]=sim.rows[y].total;
    if(funding)RETIREMENT_ENGINE.countFundingPath(funding,spendingYears(sim.rows),p.floor*1000,STATE.essentialSpending);
  }
  const targetIdx=STATE.targetAge-startAge;
  const samplesAtTarget=Array.from(samples[Math.min(targetIdx,years-1)]);
  return {p,N,years,startAge,samples,samplesAtTarget,funding};
}

function runMC(opts: ProjectionOptions){
  const paths=samplePaths(opts);
  let step=paths.next();
  while(!step.done)step=paths.next();
  const {p,N,years,startAge,samples,samplesAtTarget,funding}=step.value;
  const pcts=[10,25,50,75,90];const result: (number|null)[][]=pcts.map(()=>[]);
  for(let y=0;y<years;y++){
    const arr=Array.from(samples[y]).sort((a,b)=>a-b);
    pcts.forEach((p,i)=>result[i].push(modelPercentile(arr,p/100)));
  }
  const targets=[p.floor*1000,p.target*1000,p.strong*1000,2_000_000];
  const probs=targets.map(T=>samplesAtTarget.filter(v=>v>=T).length/N);
  return{years,pcts,percentiles:result,samplesAtTarget,probs,targets,startAge,samples,funding};
}
