/* ========== HELPER fns for renderers ========== */
function signedPct(v){return(v>=0?"+":"")+((v*100).toFixed(1))+"%";}
function pctDiff(base,val){if(!base)return"—";return signedPct((val-base)/Math.abs(base));}
function captureScenarioState(){
  return {
    profile:STATE.profile,pssElection:STATE.pssElection,pssProjectionBasis:STATE.pssProjectionBasis,totalSpendTarget:STATE.totalSpendTarget,targetAge:STATE.targetAge,likely:STATE.likely,vol:STATE.vol,runs:STATE.runs,
    customProfileInputs:{...STATE.customProfileInputs},investmentFloor:STATE.investmentFloor,laterCheckAge:STATE.laterCheckAge,
    gapBands:operatingBands(STATE.gapBands,getProfile().retireAge),gapGrowth:STATE.gapGrowth,
    lastFlatSpendTarget:STATE.lastFlatSpendTarget,savedAgeBands:STATE.savedAgeBands?.map(b=>({...b}))??null,
    spendMode:STATE.spendMode,spendReturnPct:STATE.spendReturnPct,poolCPolicy:STATE.poolCPolicy,incomeTableMode:STATE.incomeTableMode,reinvestTableMode:STATE.reinvestTableMode,
    oneOff:STATE.oneOff,poolCDrag:STATE.poolCDrag,poolCReserve:STATE.poolCReserve,useReserveForOneOffs:STATE.useReserveForOneOffs,
    cpi:STATE.cpi,cpiDur:STATE.cpiDur,cpiAge:STATE.cpiAge,cpiDrag:STATE.cpiDrag,theme:STATE.theme,
    simulationSeed:STATE.simulationSeed,liquidityMonths:STATE.liquidityMonths,essentialSpending:STATE.essentialSpending,salaryTaxYear:STATE.salaryTaxYear,
    wash:{...STATE.wash,schedule:{...STATE.wash.schedule}}
  };
}
function normaliseV23PoolCPolicy(policy){
  return policy==="after-abp"||policy==="above-reserve"?policy:"preserve";
}
function restoreCheckpointAndReserveSettings(s){
  STATE.investmentFloor=validEssentialSpending(s.investmentFloor);
  STATE.laterCheckAge=RETIREMENT_ENGINE.laterInvestmentCheckAge(s.laterCheckAge,STATE.targetAge);
  STATE.poolCPolicy=normaliseV23PoolCPolicy(s.poolCPolicy);
  STATE.poolCReserve=validEssentialSpending(s.poolCReserve);
  STATE.useReserveForOneOffs=s.useReserveForOneOffs===true;
}
function applyScenarioState(s){
  if(!s)return;
  STATE.pssProjectionBasis=normaliseProjectionBasis(s.pssProjectionBasis);
  if(s.pssElection&&PSS_ELECTIONS[s.pssElection])selectPssElection(normaliseElectionForBasis(STATE.pssProjectionBasis,s.pssElection),{spendTarget:s.totalSpendTarget});
  else{customProfileBase=V23_DEFAULT_CUSTOM_PROFILE;STATE.pssElection=null;}
  restoreCustomInputs(s.customProfileInputs);
  ["profile","totalSpendTarget","targetAge","likely","vol","runs","gapGrowth","spendMode","spendReturnPct","poolCPolicy","incomeTableMode","reinvestTableMode","oneOff","poolCDrag","cpi","cpiDur","cpiAge","cpiDrag","theme"].forEach(k=>{if(s[k]!==undefined)STATE[k]=s[k];});
  if(Number.isSafeInteger(s.simulationSeed)&&s.simulationSeed>0)STATE.simulationSeed=s.simulationSeed;
  if(Number.isInteger(s.liquidityMonths)&&s.liquidityMonths>=0&&s.liquidityMonths<=24)STATE.liquidityMonths=s.liquidityMonths;
  if(Object.hasOwn(s,"essentialSpending"))STATE.essentialSpending=validEssentialSpending(s.essentialSpending);
  if(Object.hasOwn(s,"salaryTaxYear"))STATE.salaryTaxYear=s.salaryTaxYear==="2027-28"?"2027-28":"2026-27";
  if(s.wash&&typeof s.wash==="object")STATE.wash={...STATE.wash,...s.wash,schedule:{...s.wash.schedule}};
  restoreCheckpointAndReserveSettings(s);
  STATE.incomeTableMode=STATE.incomeTableMode==="full"?"full":"essential";
  STATE.reinvestTableMode=STATE.reinvestTableMode==="all"?"all":"key";
  if(Array.isArray(s.gapBands)&&s.gapBands.length){
    const clean=normaliseGapBands(s.gapBands);STATE.gapBands=clean.bands;
    if(clean.duplicateAges.length)alert(`Duplicate start age${clean.duplicateAges.length>1?"s":""} ${clean.duplicateAges.join(", ")} removed from the imported plan; the later value was kept.`);
  }
  restoreSpendingDrafts(s);
  syncFlatSpendBand();
  applyStateToInputs();updateLabels();renderBandRows();rerenderAll();return saveState();
}
function slotKey(slot){return `v23_slot_${slot}`;}
function legacySlotKey(slot){return `v21c1_slot_${slot}`;}
function getSlot(slot){try{return JSON.parse(localStorage.getItem(slotKey(slot))||localStorage.getItem(legacySlotKey(slot))||"null");}catch(e){return null;}}
function setSlot(slot){
  const state=captureScenarioState();
  localStorage.setItem(slotKey(slot),JSON.stringify({savedAt:new Date().toISOString(),state,plan:detailedPlanReceipt(state)}));
  renderSaveSlots();
}
function loadSlot(slot){
  const entry=getSlot(slot);
  if(!entry)return;
  try{const next=prepareV23ImportState(entry.state,captureScenarioState()).state;historySource="Scenario "+slot;applyScenarioState(next);}
  catch(error){setV23ImportStatus("Saved scenario not applied. "+error.message);}
}
function clearSlot(slot){
  // An explicit empty slot must win over legacy storage on every read, including export.
  localStorage.setItem(slotKey(slot),"null");
  renderSaveSlots();
}
function renameSlot(slot,name){
  STATE.slotNames={...STATE.slotNames,[slot]:(name||`Scenario ${slot}`).trim()||`Scenario ${slot}`};
  saveState();renderSaveSlots();
}
function profileForScenario(s){
  if(!s)return getProfile();
  const profile=s.profile==="michael"?PROFILES.michael:
    profileWithCustomInputs(customSourceProfile(s.pssElection,s.pssProjectionBasis||STATE.pssProjectionBasis),s.customProfileInputs);
  return profileWithInvestmentFloor(profile,s.investmentFloor);
}
function scenarioStateResult(s,targetAge=s?.targetAge??STATE.targetAge,annualReturns,endAge=95,p=profileForScenario(s)){
  const sim=runModel({profile:p,abpReturn:s?.likely??STATE.likely,accumReturn:(s?.likely??STATE.likely)*0.85,gapBands:s?.gapBands??STATE.gapBands,gapGrowth:s?.gapGrowth??STATE.gapGrowth,spendMode:s?.spendMode??STATE.spendMode,spendReturnPct:s?.spendReturnPct??STATE.spendReturnPct,
    poolCPolicy:s?.poolCPolicy??STATE.poolCPolicy,poolCReserve:s?s.poolCReserve??null:STATE.poolCReserve,useReserveForOneOffs:s?s.useReserveForOneOffs===true:STATE.useReserveForOneOffs,
    totalSpendTarget:s?.totalSpendTarget??null,oneOff:s?.oneOff??STATE.oneOff,poolCDrag:s?.poolCDrag??STATE.poolCDrag,annualReturns,endAge});
  return {profile:p,sim,row:sim.rows.find(row=>row.age===targetAge)??null};
}
function flatHandoffComparison(scenario,state=captureScenarioState()){
  const age=Math.min(95,Math.max(70,Math.round(scenario.targetAge)));
  const realReturn=Math.min(.075,Math.max(.02,Number(scenario.realReturn.toFixed(4))));
  const budget=RETIREMENT_ENGINE.commandCentreSpend(scenario.spend);
  const {profile,sim}=scenarioStateResult(state,age);
  const floor=profile.floor*1000;
  const flatFloor=RETIREMENT_ENGINE.optionalNonNegative(scenario.investmentFloor)??RETIREMENT_ENGINE.COMMAND_CENTRE_DEFAULT_FLOOR;
  const detailed=checkPlanFunding(sim.rows,age,profile,null);
  const opening=scenario.rail==="B"?RETIREMENT_ENGINE.railBOpeningPosition(scenario.pssElection,scenario.pssProjectionBasis):RETIREMENT_ENGINE.RAIL_A_SOURCE;
  const flatRows=RETIREMENT_ENGINE.calculateFlatRetirementLedger({poolA:opening.poolA,poolC:opening.poolC,netPension:opening.netPension,spend:budget,realReturn,endAge:age});
  const flat=RETIREMENT_ENGINE.assessSpending(flatRows.map(row=>({age:row.age,capital:row.ending,planned:row.spend,funded:row.fundedSpend})),age,flatFloor,null);
  const passes=check=>!check.openingMiss&&check.years>0&&check.floorMargin!==null&&check.floorMargin>=0&&!check.firstBudgetMiss;
  return {age,realReturn,budget,floor,flatFloor,detailed,flat,detailedPass:passes(detailed),flatPass:passes(flat)};
}
function guardrailForRow(row,p){
  return [
    {zone:"Protect floor",cls:"bad",mult:.70,action:"Consider cutting discretionary spending by 30% and deferring one-offs."},
    {zone:"Caution",cls:"warn",mult:.90,action:"Consider trimming discretionary spending by 10%."},
    {zone:"Core plan",cls:"good",mult:1.00,action:"Maintain current spending bands and review annually."},
    {zone:"Upside",cls:"good",mult:1.20,action:"Allow a 20% higher discretionary gap or planned gifting and travel."},
    {zone:"Legacy surplus",cls:"good",mult:1.35,action:"Consider legacy gifts, extra travel or lower investment risk."}
  ][guardrailIndex(row.total,p)];
}
function activePresetBands(bands,retireAge){
  // Presets are ordered steps. Start with the last step already reached at retirement.
  const current=bandForOperatingYear(retireAge+1,bands);
  return normaliseGapBands([{...current,age:retireAge},...bands.filter(b=>firstBandClosingAge(b)>retireAge+1)]).bands;
}
function explainPreset(bands){
  const note=document.getElementById("band-preset-note");
  if(!note)return;
  const start=getProfile().retireAge;
  note.textContent=`At retirement (age ${start}), this preset starts with ${formatBandValue(STATE.gapBands[0],fmtFull)}. `
    +(bands.length>STATE.gapBands.length?"Earlier steps were skipped. When two steps apply, the later one wins. ":"")
    +"Check the first spending year shown for each band.";
  note.hidden=false;
}
function applyScenarioPreset(id){
  const ra=getProfile().retireAge;
  const presets={
    base:{gapBands:[{age:ra,amount:24000,unit:"dollar"}],spendMode:"fixed",spendReturnPct:.50,oneOff:0,likely:.065,vol:.12,targetAge:75},
    travel:{gapBands:[{age:ra,amount:52000,unit:"dollar"},{age:68,amount:36000,unit:"dollar"},{age:75,amount:24000,unit:"dollar"},{age:82,amount:18000,unit:"dollar"}],spendMode:"fixed",oneOff:60000,likely:.065,vol:.13,targetAge:75},
    floor:{gapBands:[{age:ra,amount:18000,unit:"dollar"},{age:70,amount:15000,unit:"dollar"}],spendMode:"fixed",oneOff:0,likely:.05,vol:.10,targetAge:80},
    legacy:{gapBands:[{age:ra,amount:35,unit:"returnPct"},{age:75,amount:25,unit:"returnPct"}],spendMode:"fixed",oneOff:0,likely:.07,vol:.12,targetAge:85},
    shock:{gapBands:[{age:ra,amount:12000,unit:"dollar"},{age:66,amount:20000,unit:"dollar"},{age:72,amount:24000,unit:"dollar"}],spendMode:"fixed",oneOff:0,likely:.045,vol:.16,targetAge:80},
    drawcap:{gapBands:[{age:ra,amount:100,unit:"drawPct"}],spendMode:"drawPct",spendReturnPct:1.00,oneOff:0,likely:.065,vol:.12,targetAge:75}
  };
  const p=presets[id];if(!p)return;
  Object.assign(STATE,p,{gapBands:activePresetBands(p.gapBands,ra),totalSpendTarget:null});
  STATE.laterCheckAge=RETIREMENT_ENGINE.laterInvestmentCheckAge(STATE.laterCheckAge,STATE.targetAge);
  applyStateToInputs();updateLabels();renderBandRows();rerenderAll();saveState();
  explainPreset(p.gapBands);
}
function wireNotes(){
  document.querySelectorAll("textarea[data-note-key]").forEach(el=>{
    const key=el.dataset.noteKey;
    el.value=STATE.notes?.[key]||"";
    el.addEventListener("input",()=>{STATE.notes={...STATE.notes,[key]:el.value};saveState();});
  });
}
function applyNotesToTextareas(){
  document.querySelectorAll("textarea[data-note-key]").forEach(el=>{el.value=STATE.notes?.[el.dataset.noteKey]||"";});
}
function navBadgeFor(page,ctx){
  const {p,row,floorProb,jointProb,assessment,active}=ctx;
  if(assessment?.openingMiss&&["decisionbrief","executive","guardrails","montecarlo"].includes(page))return "bad";
  if(page==="decisionbrief"||page==="executive"){
    const minimum=targetStatus(row.total,p);
    if(minimum.cls==="bad"||assessment.firstEssentialMiss)return "bad";
    if(assessment.firstBudgetMiss)return "warn";
    return minimum.cls;
  }
  if(page==="guardrails")return guardrailForRow(row,p).cls;
  if(page==="triggers")return active?"warn":"good";
  if(page==="probability"||page==="montecarlo"){
    const probability=page==="montecarlo"?jointProb:floorProb;
    return probability<.75?"bad":probability<.9?"warn":"good";
  }
  if(page==="saveslots")return ["A","B","C"].some(getSlot)?"good":"warn";
  return null;
}
