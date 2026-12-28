function readPlanHistory(){
  try{
    const entries=JSON.parse(localStorage.getItem(V23_HISTORY_KEY)||"[]");
    return entries.filter(e=>e&&isV23SettingsObject(e.state)&&typeof e.source==="string").slice(0,12);
  }catch{return [];}
}
function archivePlan(state,source,changes=[]){
  try{
    const entries=readPlanHistory();
    entries.unshift({state,source,changes,when:new Date().toISOString()});
    localStorage.setItem(V23_HISTORY_KEY,JSON.stringify(entries.slice(0,12)));
    return true;
  }catch{return false;}
}
function rememberPlan(){
  const next=captureScenarioState(),source=historySource;
  historySource="";
  const ignore=["theme","incomeTableMode","reinvestTableMode","lastFlatSpendTarget","savedAgeBands"];
  const changes=Object.keys(next).filter(key=>!ignore.includes(key)&&JSON.stringify(next[key])!==JSON.stringify(priorPlan[key]));
  if(!changes.length)return;
  const now=Date.now(),field=changes.join(",");
  // One slider gesture should leave one restore point, not evict the history.
  if(source||field!==rememberPlan.field||now-historyActionAt>1200){
    if(!archivePlan(priorPlan,source||"V23 controls",changes)){
      setV23ImportStatus("Plan saved, but the history list could not be updated. Export a backup.");
    }
  }
  rememberPlan.field=source?"":field;historyActionAt=now;priorPlan=next;
}
function wirePlanHistory(){
  const dialog=document.getElementById("v23-history");
  const list=document.getElementById("v23-history-items");
  const clear=document.getElementById("v23-clear-history");
  function render(){
    list.replaceChildren();
    const entries=readPlanHistory();
    clear.disabled=!entries.length;
    if(!entries.length)list.textContent="No earlier plans saved in this browser yet.";
    for(const entry of entries){
      const button=document.createElement("button");button.type="button";button.className="btn";
      button.textContent=new Date(entry.when).toLocaleString("en-AU")+" · Before "+entry.source;
      const note=document.createElement("small");
      const names={pssElection:"pension election",pssProjectionBasis:"provider basis",totalSpendTarget:"annual budget",oneOff:"opening bill",likely:"return",vol:"volatility",targetAge:"age",gapBands:"bands",poolCPolicy:"Pool C",investmentFloor:"goal",essentialSpending:"essentials",customProfileInputs:"profile",wash:"wash",poolCDrag:"drag",gapGrowth:"growth"};
      const changed=(entry.changes||[]).filter(key=>Object.hasOwn(names,key)).map(key=>names[key]);
      if(changed.length)button.textContent+=" · "+changed.join(", ");
      try{
        const {state}=prepareV23ImportState(entry.state,captureScenarioState());
        const profile=profileForScenario(state);
        note.textContent=openingSourceLabel(profile)+" · "+draftBudgetRule(state)+" · "+fmtPct(state.likely)+" real · age "+state.targetAge;
        button.onclick=()=>{
          dialog.close();
          importSettingsJSON({text:async()=>JSON.stringify({state})},null,entry.when);
        };
      }catch{button.disabled=true;note.textContent="Unable to read these earlier settings.";}
      button.append(note);list.append(button);
    }
  }
  document.getElementById("btn-v23-history").onclick=()=>{render();dialog.showModal();};
  clear.onclick=()=>{
    if(confirm("Remove the earlier plans from this browser’s history?")){
      localStorage.removeItem(V23_HISTORY_KEY);render();
    }
  };
}
function restoreSharedV23Plan(){
  const {scenario,planControls}=STATE.sharedImport;
  historySource=STATE.sharedImport.pending?"Applied Surface draft":"Restored Command Centre inputs";
  applySharedV23Scenario(scenario);
  V23_SHARED_PLAN_CONTROLS.forEach(key=>{if(Object.hasOwn(planControls,key))STATE[key]=planControls[key];});
  STATE.sharedImport.pending=false;
  STATE.sharedImport.retained=false;
  applyStateToInputs();updateLabels();renderBandRows();rerenderAll();saveState();
}

function v23TotalSpendLabel(){
  const amount=fmtFull(STATE.totalSpendTarget);
  return STATE.gapGrowth
    ? `${amount} starting total spending · grows ${fmtPctClean(STATE.gapGrowth)} per year after inflation`
    : `${amount} flat total spending per year`;
}

function syncSharedV23Banner(){
  const banner=document.getElementById("v23-shared-banner");
  if(!banner)return;
  const imported=STATE.sharedImport;
  banner.hidden=!imported;
  if(!imported)return;
  const {scenario:shared,planControls,pending}=imported;
  const p=getProfile();
  const rail=isRailBProfile(p)?"B":"A";
  const overridden=Boolean(pending)||Boolean(p.customInputs)||rail!==shared.rail||
    (rail==="B"&&(p.pssElection!==shared.pssElection||p.pssProjectionBasis!==shared.pssProjectionBasis))||
    STATE.totalSpendTarget!==shared.spend||STATE.gapGrowth!==0||
    STATE.likely!==shared.realReturn||STATE.targetAge!==shared.targetAge||
    STATE.liquidityMonths!==shared.liquidityMonths||STATE.simulationSeed!==shared.simulationSeed||STATE.salaryTaxYear!==shared.taxYear||
    (Object.hasOwn(shared,"investmentFloor")&&STATE.investmentFloor!==shared.investmentFloor)||
    (Object.hasOwn(shared,"laterCheckAge")&&STATE.laterCheckAge!==shared.laterCheckAge)||
    V23_SHARED_PLAN_CONTROLS.some(key=>Object.hasOwn(planControls,key)&&STATE[key]!==planControls[key]);
  const spend=STATE.totalSpendTarget!==null?v23TotalSpendLabel():STATE.spendMode==="fixed"
    ?"V23 age-band spending":`${fmtPctClean(STATE.spendReturnPct,0)} of ${STATE.spendMode==="returnPct"?"investment earnings":"the mandatory draw"}`;
  const source=shared.rail==="B"
    ? `Rail B · ${PSS_ELECTIONS[shared.pssElection].label} · ${PSS_PROJECTION_BASES[shared.pssProjectionBasis].shortLabel} basis`
    : "Rail A · March control";
  banner.classList.toggle("is-overridden",overridden);
  document.getElementById("v23-shared-title").textContent=pending?"Surface draft ready to review":imported.retained&&STATE.totalSpendTarget===shared.spend&&rail===shared.rail&&STATE.likely===shared.realReturn&&STATE.targetAge===shared.targetAge?"Command Centre budget with retained V23 settings":overridden?"V23 profile and plan controls take precedence":"Imported Command Centre plan active in V23";
  document.getElementById("v23-shared-active").textContent=`${openingSourceLabel(p)} · ${fmtFull(p.netPension)} net PSS per year · ${spend} · ${fmtPct(STATE.likely)} real return · target age ${STATE.targetAge} · ${fmtFull(p.floor*1000)} goal${STATE.laterCheckAge===null?"":` · later check at ${STATE.laterCheckAge}`}`;
  document.getElementById("v23-shared-original").textContent=`${source} · ${fmtFull(shared.spend)} flat total spending per year · ${fmtPct(shared.realReturn)} real return · target age ${shared.targetAge}${shared.poolCPolicy?" · use Pool C after A/B":""}${shared.investmentFloor===undefined?"":` · ${fmtFull(shared.investmentFloor)} investment goal`}${shared.laterCheckAge==null?"":` · later check at ${shared.laterCheckAge}`}`;
  if(pending)document.getElementById("v23-shared-active").textContent+=" · The draft replaces your custom opening figures with provider figures, sets the one-off to $0, allows Pool C after A/B with no reserve, uses 0.35% drag and 12% volatility, and keeps your V23 essentials.";
  else if(overridden||imported.retained)document.getElementById("v23-shared-active").textContent+=" · One-off "+fmtFull(STATE.oneOff)+" · "+modelledPoolCLabel(STATE.poolCPolicy,STATE.poolCReserve)+" · "+fmtPctClean(STATE.poolCDrag,2)+" drag";
  const apply=document.getElementById("v23-restore-shared");
  apply.textContent=pending?"Apply draft with Pool C draw":"Restore imported plan";
  apply.hidden=!overridden&&!imported.retained;
}

function saveState(){
  if(handoffDraft)return;
  try{localStorage.setItem(LS_KEY,JSON.stringify({
    defaultsVersion:V23_DEFAULTS_VERSION,profile:STATE.profile,pssElection:STATE.pssElection,pssProjectionBasis:STATE.pssProjectionBasis,totalSpendTarget:STATE.totalSpendTarget,targetAge:STATE.targetAge,
    customProfileInputs:STATE.customProfileInputs,sharedImport:STATE.sharedImport,investmentFloor:STATE.investmentFloor,laterCheckAge:STATE.laterCheckAge,
    likely:STATE.likely,vol:STATE.vol,runs:STATE.runs,simulationSeed:STATE.simulationSeed,liquidityMonths:STATE.liquidityMonths,essentialSpending:STATE.essentialSpending,salaryTaxYear:STATE.salaryTaxYear,
    gapBands:STATE.gapBands,gapGrowth:STATE.gapGrowth,
    lastFlatSpendTarget:STATE.lastFlatSpendTarget,savedAgeBands:STATE.savedAgeBands,
    spendMode:STATE.spendMode,spendReturnPct:STATE.spendReturnPct,poolCPolicy:STATE.poolCPolicy,incomeTableMode:STATE.incomeTableMode,reinvestTableMode:STATE.reinvestTableMode,
    oneOff:STATE.oneOff,poolCDrag:STATE.poolCDrag,poolCReserve:STATE.poolCReserve,useReserveForOneOffs:STATE.useReserveForOneOffs,
    cpi:STATE.cpi,cpiDur:STATE.cpiDur,cpiAge:STATE.cpiAge,cpiDrag:STATE.cpiDrag,
    theme:STATE.theme,slotNames:STATE.slotNames,notes:STATE.notes,wash:STATE.wash
  }));
    if(priorPlan)rememberPlan();
    return true;
  }catch(e){return false;}
}
function loadState(){
  try{
    const s=JSON.parse(localStorage.getItem(LS_KEY)||localStorage.getItem(LS_FALLBACK_KEY)||localStorage.getItem(LS_OLDER_FALLBACK_KEY)||localStorage.getItem(LS_LEGACY_FALLBACK_KEY)||localStorage.getItem(LS_OLDEST_FALLBACK_KEY)||"null");
    if(s?.resetPlan===true){
      if(isV23SettingsObject(s.notes))STATE.notes=s.notes;
      if(isV23SettingsObject(s.slotNames))STATE.slotNames=s.slotNames;
      applyV23DefaultRailB();return;
    }
    if(!s){applyV23DefaultRailB();return;}
    STATE.sharedImport=s.sharedImport?.scenario&&s.sharedImport?.planControls
      &&!Object.keys(v23ControlProblems(s.sharedImport.planControls)).length?s.sharedImport:null;
    // Earlier handoffs recorded local controls as if they had been imported.
    // Preserve the plan and make Restore point at the aligned comparison.
    if(STATE.sharedImport&&!Object.hasOwn(STATE.sharedImport.planControls,"poolCReserve")){
      const imported=STATE.sharedImport;
      imported.planControls={...imported.planControls,oneOff:0,poolCDrag:.0035,vol:.12,poolCPolicy:imported.scenario.poolCPolicy||"preserve",poolCReserve:null,useReserveForOneOffs:false,essentialSpending:null};
    }
    STATE.essentialSpending=validEssentialSpending(s.essentialSpending);
    STATE.salaryTaxYear=(s.salaryTaxYear??STATE.sharedImport?.scenario.taxYear)==="2027-28"?"2027-28":"2026-27";
    const notices=[];
    if(Number(s.defaultsVersion||0)<V23_DEFAULTS_VERSION){
      for(const [key,threshold] of [["gapGrowth",.2],["poolCDrag",.05]]){
        if(typeof s[key]==="number"&&s[key]>threshold){
          notices.push(`Older ${V23_CONTROL_LIMITS[key][1]} value ${s[key]} read as ${s[key]}%.`);
          s[key]/=100;
        }
      }
    }
    for(const [key,reason] of Object.entries(v23ControlProblems(s))){
      notices.push(`Ignored invalid saved value. ${reason}`);delete s[key];
    }
    if(notices.length)setV23ImportStatus(notices.join(" "));
    const ap=(k,v)=>{if(v!==undefined&&v!==null)STATE[k]=v;};
    STATE.pssProjectionBasis=normaliseProjectionBasis(s.pssProjectionBasis);
    if(s.pssElection&&PSS_ELECTIONS[s.pssElection])selectPssElection(normaliseElectionForBasis(STATE.pssProjectionBasis,s.pssElection),{spendTarget:s.totalSpendTarget});
    else{customProfileBase=V23_DEFAULT_CUSTOM_PROFILE;STATE.pssElection=null;}
    restoreCustomInputs(s.customProfileInputs);
    ap("profile",s.profile);ap("totalSpendTarget",s.totalSpendTarget);ap("targetAge",s.targetAge);
    ap("likely",s.likely);ap("vol",s.vol);ap("runs",s.runs);ap("simulationSeed",s.simulationSeed);ap("liquidityMonths",s.liquidityMonths);
    if(Array.isArray(s.gapBands)&&s.gapBands.length){
      const clean=normaliseGapBands(s.gapBands);
      s.gapBands=clean.bands;
      if(clean.duplicateAges.length)console.warn(`V23 duplicate band starts removed: ${clean.duplicateAges.join(", ")}. Later values were retained.`);
    }
    ap("gapBands",Array.isArray(s.gapBands)&&s.gapBands.length?s.gapBands:undefined);
    restoreSpendingDrafts(s);
    if(STATE.totalSpendTarget!==null)syncFlatSpendBand();
    ap("gapGrowth",s.gapGrowth);ap("oneOff",s.oneOff);ap("poolCDrag",s.poolCDrag);
    ap("spendMode",s.spendMode);ap("spendReturnPct",s.spendReturnPct);
    restoreCheckpointAndReserveSettings(s);ap("incomeTableMode",s.incomeTableMode==="full"?"full":"essential");ap("reinvestTableMode",s.reinvestTableMode==="all"?"all":"key");
    ap("cpi",s.cpi);ap("cpiDur",s.cpiDur);ap("cpiAge",s.cpiAge);ap("cpiDrag",s.cpiDrag);
    ap("theme",s.theme);if(s.wash)STATE.wash={...STATE.wash,...s.wash,schedule:{...(s.wash.schedule||{})}};if(s.slotNames)STATE.slotNames=s.slotNames;if(s.notes)STATE.notes=s.notes;
    if(Number(s.defaultsVersion||0)<V23_DEFAULTS_VERSION&&STATE.profile!=="custom"){
    const legacyDefaultPlan=STATE.totalSpendTarget==null&&JSON.stringify(normaliseGapBands(STATE.gapBands).bands)===JSON.stringify(normaliseGapBands(V23_LEGACY_DEFAULT_GAP_BANDS).bands);
      applyV23DefaultRailB({preserveSpendingPlan:!legacyDefaultPlan});
    }
  }catch(e){}
}
