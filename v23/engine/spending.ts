function lifestylePhaseDefinitions(sim: ReturnType<typeof runModel>,p: Profile){
  const operating=sim.rows.filter(r=>!r.launchSnapshot);
  if(!operating.length)return[];
  const firstOperatingAge=operating[0].age,lastOperatingAge=operating[operating.length-1].age;
  if(STATE.totalSpendTarget!==null&&STATE.totalSpendTarget!==undefined){
    return[{start:firstOperatingAge,end:lastOperatingAge,label:`Total-spend phase (age ${p.retireAge}–${lastOperatingAge})`,input:`${v23TotalSpendLabel()}; V23 derives the portfolio gap or PSS surplus`}];
  }
  if(STATE.spendMode!=="fixed"){
    const rule=STATE.spendMode==="drawPct"?`${fmtPctClean(STATE.spendReturnPct,0)} of mandatory draw`:`${fmtPctClean(STATE.spendReturnPct,0)} of investment earnings`;
    return[{start:firstOperatingAge,end:lastOperatingAge,label:`Spend override (age ${p.retireAge}–${lastOperatingAge})`,input:rule}];
  }
  const bands=normaliseGapBands(STATE.gapBands).bands;
  const phases: LifestylePhase[]=[];
  for(const row of operating){
    const band=bandForOperatingYear(row.age,bands);
    const last=phases.at(-1);
    if(last&&last.band===band){last.end=row.age;continue;}
    phases.push({band,start:row.age,end:row.age,label:`Lifestyle phase ${phases.length+1}`,
      input:band?`From age ${row.age-1}: ${formatBandValue(band,fmtFull)}`:"Pension only"});
  }
  return phases;
}
function cashflowRoutine(row: LedgerRow){
  if((row.spendingShortfall||0)>=RETIREMENT_ENGINE.FUNDING_TOLERANCE)return"shortfall";
  if((row.pensionSurplus||0)>0.005)return"psssurplus";
  if((row.poolCDraw||0)>0.005)return"poolc";
  if((row.extraDraw||0)>0.005)return"extra";
  if((row.surplus||0)>0.005)return"surplus";
  if(row.gap<0.005&&row.mandDraw<0.005)return"pensionOnly";
  return"matched";
}
function cashflowRoutineLabel(routine: ReturnType<typeof cashflowRoutine>){
  if(routine==="pensionOnly")return "Pension only";
  return routine==="shortfall"?"Target spend not fully funded":routine==="psssurplus"?"PSS surplus → Pool C":routine==="poolc"?"Pool C supports target":routine==="extra"?"Extra Pool A draw":routine==="surplus"?"Mandatory surplus → Pool C":"Mandatory draw exactly covers gap";
}
function splitPhaseByCashflow(phase: LifestylePhase,sim: ReturnType<typeof runModel>){
  const sourceRows=sim.rows.filter(row=>!row.launchSnapshot&&row.age>=phase.start&&row.age<=phase.end);
  if(!sourceRows.length)return[];
  const subphases: CashflowPhase[]=[];let start=0;
  const append: (from:number,to:number)=>void=(from,to)=>{
    const first=sourceRows[from],last=sourceRows[to],routine=cashflowRoutine(first);
    const phaseName=phase.label.replace(/\s*\(age .*$/,"");
    subphases.push({...phase,start:first.age,end:last.age,routine,label:`${phaseName} · ${cashflowRoutineLabel(routine)} (age ${first.age-1}–${last.age})`});
  };
  for(let i=1;i<=sourceRows.length;i++){
    if(i===sourceRows.length||cashflowRoutine(sourceRows[i])!==cashflowRoutine(sourceRows[start])){append(start,i-1);start=i;}
  }
  return subphases;
}
function cashflowSubPhases(phases: LifestylePhase[],sim: ReturnType<typeof runModel>){return phases.flatMap(phase=>splitPhaseByCashflow(phase,sim));}
function scaleBands(bands: Band[],f: number){return bands.map(b=>({...b,amount:Math.max(0,b.amount*f)}));}
function makeBandsFromGap(amount: number,retireAge: number): Band[]{return[{age:retireAge,amount,unit:"dollar"}];}
function annualLifestyleGap({band,t,gapGrowth,investmentReturn,mandDraw,spendMode,spendReturnPct}: GapInputs) {
  const fixedGap = (band?.amount||0) * Math.pow(1 + gapGrowth, t);
  const mode = spendMode ?? STATE.spendMode;
  const bandUnit=band?.unit||"dollar";
  const isOverride = (mode === "returnPct" || mode === "drawPct");
  // basis = what the percentage is a percentage OF.
  //   returnPct : % of positive annual investment earnings (CAN exceed the mandatory draw -> voluntary extra Pool A draw)
  //   drawPct   : % of the mandatory ABP minimum draw     (can NEVER exceed it -> no extra draw; remainder -> Pool C)
  const basis = isOverride ? mode : ((bandUnit === "returnPct" || bandUnit === "drawPct") ? bandUnit : "dollar");
  if (basis === "dollar") return fixedGap;
  const pct = isOverride ? (spendReturnPct ?? STATE.spendReturnPct) : ((band?.amount||0)/100);
  if (basis === "drawPct") {
    return mandDraw * Math.max(0,Math.min(1,pct));
  }
  return investmentReturn * pct;
}
function bandBasisAtAge(bandIndex: number){
  const p=getProfile();
  const band=STATE.gapBands[bandIndex];
  if(!band)return null;
  const bands=normaliseGapBands(STATE.gapBands).bands;
  const sim=runModel({profile:p,gapBands:bands,spendMode:"fixed",totalSpendTarget:null});
  return sim.rows.find(r=>!r.launchSnapshot&&bandForOperatingYear(r.age,bands)?.age===band.age)??null;
}
function convertBandUnit(index: number,newUnit: BandUnit){
  const band=STATE.gapBands[index];
  if(!band)return;
  const oldUnit=band.unit||"dollar";
  if(oldUnit===newUnit)return;
  STATE.gapBands=normaliseGapBands(STATE.gapBands).bands;
  const row=bandBasisAtAge(index);
  const p=getProfile();
  const basis=newUnit==="returnPct"?row?.investmentReturn:row?.mandDraw;
  const percent=newUnit==="returnPct"||newUnit==="drawPct";
  const annualGrowth=row?Math.pow(1+STATE.gapGrowth,row.age-p.retireAge-1):1;
  const gap=row?.gap??0;
  const equivalent=percent?(basis!>0?gap/basis!*100:0):(newUnit==="totalDollar"?(row?.targetSpend??p.netPension):gap)/annualGrowth;
  const amount=newUnit==="drawPct"?Math.min(100,equivalent):equivalent;
  const precision=percent?10000:100;
  STATE.gapBands[index].amount=Math.round(amount*precision)/precision;
  STATE.gapBands[index].unit=newUnit;
  onBandChange();
  const status=document.getElementById(`band-conversion-${index}`);
  if(status)status.textContent=!row?"Basis changed. This band has no active years in this projection."
    :newUnit==="drawPct"&&equivalent>100?`Set to 100% of the mandatory draw. First-year extra spending drops from ${fmtFull(gap)} to ${fmtFull(basis!)}.`
    :percent&&!(basis!>0)?`Set to 0%. The first year has no ${newUnit==="drawPct"?"mandatory draw":"positive investment earnings"} to convert against. You can enter a percentage for years when this amount is positive.`
    :newUnit!=="totalDollar"&&row.targetSpend<row.pension-.005?`Set to zero extra. The first-year planned budget now uses the full pension of ${fmtFull(p.netPension)}. Choose Total spending to budget below it.`
    :`Converted using age ${row.age-1}–${row.age}. Later years follow the new basis.`;
}

/* ========== UTILITY ========== */
const fmt$: (value:number)=>string=n=>{const v=Math.round(n);if(Math.abs(v)>=1e6)return"$"+(v/1e6).toFixed(2)+"M";if(Math.abs(v)>=1e3)return"$"+(v/1e3).toFixed(0)+"k";return"$"+v.toLocaleString();};
const fmtFull: (value:number)=>string=n=>"$"+Math.round(n).toLocaleString();
const fmtCents: (value:number)=>string=n=>"$"+n.toLocaleString("en-AU",{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtPF: (value:number)=>string=n=>"$"+Math.round(n).toLocaleString();
const fmtPct=(n: number,d=1)=>(n*100).toFixed(d)+"%";
function realReturnPercent(rate: number){
  const percent=Number((rate*100).toFixed(6));
  return Number.isInteger(percent)?percent.toFixed(1):String(percent);
}
const fmtPctClean=(n: number,d=1)=>Number((n*100).toFixed(d)).toString()+"%";
const fmtInputPctClean=(n: number,d=1)=>Number(n.toFixed(d)).toString()+"%";
const moneyTick: (value:number)=>string=v=>"$"+(Math.abs(v)>=1e6?(v/1e6).toFixed(1)+"M":(v/1e3).toFixed(0)+"k");

function profileWithInvestmentFloor(profile: Profile,floor: number|null){
  return floor==null?profile:{...profile,floor:floor/1000};
}
function getProfile(){return profileWithInvestmentFloor(PROFILES[STATE.profile],STATE.investmentFloor);}
function isRailBProfile(p=getProfile()){return String(p?.name||"").startsWith("Rail B");}
function openingSourceLabel(p=getProfile()){
  const basis=PSS_PROJECTION_BASES[p?.pssProjectionBasis||STATE.pssProjectionBasis];
  const source=isRailBProfile(p)?`Rail B · ${PSS_ELECTIONS[p.pssElection!]?.label||"selected election"} · ${basis?.shortLabel||"source"} basis`:"Rail A · March 2026 iEstimator / V5.0 control";
  return p.customInputs?`${source} + custom V23 inputs`:source;
}
function openingPoolNote(p=getProfile()){
  const pc=fmt$(p.poolC_day1??0);
  if(p.customInputs)return `${openingSourceLabel(p)}: Pool B $0; Pool C ${pc} includes capital above the buffered Pool A limit.`;
  return isRailBProfile(p)
    ? `Rail B ${PSS_ELECTIONS[p.pssElection!]?.label||"selected"} opening from the ${PSS_PROJECTION_BASES[p.pssProjectionBasis||STATE.pssProjectionBasis]?.shortLabel||"source"} basis: Pool B $0; Pool C ${pc}; $5k TBC planning buffer retained where capacity exists.`
    : `Rail A V5.0 opening: Pool B fully commuted; Pool C ${pc}; $5k TBC buffer retained.`;
}
