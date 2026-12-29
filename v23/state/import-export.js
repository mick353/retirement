function settingsExportPayload(planOnly,exportedAt=new Date().toISOString()){
  const state=captureScenarioState();
  const base={version:APP_VERSION,exportedAt,state,plan:detailedPlanReceipt(state)};
  if(!planOnly)return {...base,exportScope:"backup",slotNames:STATE.slotNames,notes:STATE.notes,slots:{A:getSlot("A"),B:getSlot("B"),C:getSlot("C")},checklist:readChecklist()};
  const {theme,incomeTableMode,reinvestTableMode,lastFlatSpendTarget,savedAgeBands,...inputs}=state;
  return {...base,exportScope:"plan-only",state:{
    ...inputs,
    customProfileInputs:inputs.profile==="custom"?inputs.customProfileInputs:{},
    poolCReserve:inputs.poolCPolicy==="above-reserve"?inputs.poolCReserve:null,
    useReserveForOneOffs:inputs.poolCPolicy==="above-reserve"&&inputs.useReserveForOneOffs,
  }};
}
function wireSettingsExport(){
  const dialog=document.getElementById("v23-settings-dialog");
  if(!dialog)return;
  let files=null;
  document.getElementById("btn-export-settings")?.addEventListener("click",()=>{
    const planOnly=settingsExportPayload(true);
    files={"plan-only":planOnly,backup:settingsExportPayload(false,planOnly.exportedAt)};
    document.getElementById("v23-settings-json").textContent=JSON.stringify(planOnly,null,2);
    dialog.querySelector("details").open=false;
    dialog.returnValue="cancel";dialog.showModal();
  });
  dialog.addEventListener("close",()=>{
    const file=files?.[dialog.returnValue];files=null;
    if(!file)return;
    const blob=new Blob([JSON.stringify(file,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;a.download=`robinson_retirement_${file.plan.planId}_${file.exportScope}.json`;a.click();
    URL.revokeObjectURL(url);
  });
}
const isV23SettingsObject=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
let pendingV23Import=null,v23ImportUndo=null,v23ImportRequest=0;

// Limits are expressed in the same units as the visible controls. Stored rates are fractions.
const V23_CONTROL_LIMITS={
  likely:["sl_likely","Real return",2,7.5,.000001,100],
  vol:["sl_vol","Volatility",4,20,1,100],
  runs:["sl_runs","Monte Carlo runs",100,2000,100],
  targetAge:["sl_targetage","Target age",70,95,1],
  gapGrowth:["sl_gapgrowth","Spending growth",0,3,.5,100],
  spendReturnPct:["sl_spendreturn","Spending percentage",0,100,5,100],
  oneOff:["sl_oo","One-off",0,400000,1],
  poolCDrag:["sl_poolcdrag","Pool C drag",0,1.5,.05,100],
  cpi:["sl_cpi","Inflation",0,15,.5],
  cpiDur:["sl_cpidur","Inflation duration",1,8,1],
  cpiAge:["sl_cpiage","Inflation year ending age",55,95,1],
  cpiDrag:["sl_cpidrag","Inflation drag",0,5,.5]
};
function validV23Bands(bands){
  return Array.isArray(bands)&&bands.every(band=>isV23SettingsObject(band)&&Number.isInteger(band.age)
    &&band.age>=BAND_MIN_AGE&&band.age<=BAND_MAX_AGE&&Number.isFinite(band.amount)&&band.amount>=0
    &&(band.unit!=="drawPct"||band.amount<=100)&&[undefined,"dollar","totalDollar","returnPct","drawPct"].includes(band.unit)
    &&(band.startOnBirthday===undefined||typeof band.startOnBirthday==="boolean"));
}
function v23ControlProblems(source){
  const problems={};
  for(const [key,[,label,min,max,step,scale=1]] of Object.entries(V23_CONTROL_LIMITS)){
    if(!Object.hasOwn(source,key))continue;
    const x=source[key]*scale,n=(x-min)/step;
    if(!Number.isFinite(source[key])||x<min-1e-10||x>max+1e-10||Math.abs(n-Math.round(n))>1e-7)
      problems[key]=`${label} must be from ${min} to ${max}${scale===100?"%":""} in steps of ${step}.`;
  }
  for(const key of ["essentialSpending","investmentFloor","poolCReserve","totalSpendTarget","lastFlatSpendTarget"]){
    if(source[key]!=null&&validEssentialSpending(source[key])===null)problems[key]=`Check ${key}. Enter a non-negative amount.`;
  }
  if(source.profile!=null&&!["custom","michael"].includes(source.profile))problems.profile="Check the pension profile.";
  if(source.pssElection!=null&&!Object.hasOwn(PSS_ELECTIONS,source.pssElection))problems.pssElection="Check the PSS election.";
  if(source.pssProjectionBasis!=null&&!Object.hasOwn(PSS_PROJECTION_BASES,source.pssProjectionBasis))problems.pssProjectionBasis="Check the PSS source basis.";
  if(source.gapBands!=null&&(!validV23Bands(source.gapBands)||!source.gapBands.length))problems.gapBands="Check the spending bands.";
  if(source.savedAgeBands!=null&&!validV23Bands(source.savedAgeBands))problems.savedAgeBands="Check the saved spending bands.";
  if(source.simulationSeed!=null&&(!Number.isSafeInteger(source.simulationSeed)||source.simulationSeed<=0))problems.simulationSeed="Check the simulation seed.";
  if(source.liquidityMonths!=null&&(!Number.isInteger(source.liquidityMonths)||source.liquidityMonths<0||source.liquidityMonths>24))problems.liquidityMonths="Check the reserve months.";
  if(source.laterCheckAge!=null&&(!Number.isInteger(source.laterCheckAge)||source.laterCheckAge>95||source.laterCheckAge<=(source.targetAge??70)))problems.laterCheckAge="Use a later check after the target age and by 95.";
  if(source.poolCPolicy!=null&&normaliseV23PoolCPolicy(source.poolCPolicy)!==source.poolCPolicy)problems.poolCPolicy="Check the Pool C spending rule.";
  if(source.spendMode!=null&&!["fixed","returnPct","drawPct"].includes(source.spendMode))problems.spendMode="Check the spending rule.";
  if(source.customProfileInputs!=null){
    const clean=validateCustomProfileInputs(source.customProfileInputs);
    if(!isV23SettingsObject(source.customProfileInputs)||Object.keys(source.customProfileInputs).some(k=>!Object.hasOwn(clean,k)))
      problems.customProfileInputs="Check the custom opening figures and retirement age.";
  }
  return problems;
}
function prepareV23ImportState(source,local,planOnly=false){
  if(!isV23SettingsObject(source)||!Object.keys(local).some(key=>Object.hasOwn(source,key)))throw Error("Choose a V23 settings file.");
  const errors=Object.values(v23ControlProblems(source));
  if(errors.length)throw Error(errors.join(" "));
  const next={...local};
  for(const key of Object.keys(local))if(Object.hasOwn(source,key))next[key]=source[key];
  next.pssProjectionBasis=normaliseProjectionBasis(source.pssProjectionBasis);
  next.pssElection=Object.hasOwn(PSS_ELECTIONS,source.pssElection)?normaliseElectionForBasis(next.pssProjectionBasis,source.pssElection):null;
  next.profile=source.profile??(next.pssElection?"custom":local.profile);
  if(next.profile!=="michael"&&next.profile!=="custom")throw Error("The file contains an unknown pension profile.");
  if(next.pssElection){
    const opening=railBProfileForElection(next.pssElection,next.pssProjectionBasis);
    if(source.totalSpendTarget===undefined)next.totalSpendTarget=local.totalSpendTarget??110000;
    if(source.spendMode===undefined)next.spendMode="fixed";
    if(!source.gapBands?.length)next.gapBands=[{age:60,amount:Math.max(0,(next.totalSpendTarget??110000)-opening.netPension),unit:"dollar"}];
    next.wash={...local.wash,enabled:opening.washSourceGross>0,maxWashes:opening.washMax,schedule:{}};
  }
  next.customProfileInputs=validateCustomProfileInputs(planOnly&&next.profile==="michael"?local.customProfileInputs:source.customProfileInputs);
  if(isV23SettingsObject(source.wash))next.wash={...next.wash,...source.wash,schedule:{...source.wash.schedule}};
  if(!Number.isSafeInteger(next.simulationSeed)||next.simulationSeed<=0)next.simulationSeed=local.simulationSeed;
  if(!Number.isInteger(next.liquidityMonths)||next.liquidityMonths<0||next.liquidityMonths>24)next.liquidityMonths=local.liquidityMonths;
  next.essentialSpending=validEssentialSpending(next.essentialSpending);
  next.salaryTaxYear=next.salaryTaxYear==="2027-28"?"2027-28":"2026-27";
  next.investmentFloor=validEssentialSpending(source.investmentFloor);
  next.laterCheckAge=RETIREMENT_ENGINE.laterInvestmentCheckAge(source.laterCheckAge,next.targetAge);
  next.poolCPolicy=normaliseV23PoolCPolicy(source.poolCPolicy);
  next.poolCReserve=validEssentialSpending(source.poolCReserve);
  next.useReserveForOneOffs=source.useReserveForOneOffs===true;
  next.theme=planOnly?local.theme:normaliseRetirementTheme(next.theme)??local.theme;
  next.incomeTableMode=planOnly?local.incomeTableMode:(source.incomeTableMode==="full"?"full":"essential");
  next.reinvestTableMode=planOnly?local.reinvestTableMode:(source.reinvestTableMode==="all"?"all":"key");
  next.lastFlatSpendTarget=planOnly?local.lastFlatSpendTarget:(validEssentialSpending(source.lastFlatSpendTarget));
  const savedBands=planOnly?(local.totalSpendTarget===null&&next.totalSpendTarget!==null?local.gapBands:local.savedAgeBands):source.savedAgeBands;
  if(!validV23Bands(next.gapBands)||!next.gapBands.length||savedBands!=null&&!validV23Bands(savedBands))throw Error("Check the spending bands in the file.");
  const clean=normaliseGapBands(next.gapBands);
  next.gapBands=clean.bands;
  next.savedAgeBands=savedBands?.length?normaliseGapBands(savedBands).bands:null;
  const profile=profileForScenario(next);
  const finite=["likely","vol","runs","gapGrowth","spendReturnPct","oneOff","poolCDrag","cpi","cpiDur","cpiAge","cpiDrag"];
  if(!finite.every(key=>Number.isFinite(next[key]))||!Number.isInteger(next.targetAge)||next.targetAge<profile.retireAge||next.targetAge>95||
    !["fixed","returnPct","drawPct"].includes(next.spendMode)||!Number.isInteger(next.runs)||next.runs<1||next.runs>5000||next.vol<0||
    (next.totalSpendTarget!==null&&validEssentialSpending(next.totalSpendTarget)===null)){
    throw Error("Check the spending, age and return settings in the file.");
  }
  if(next.totalSpendTarget!==null){
    next.totalSpendTarget=Number(next.totalSpendTarget);
    next.gapBands=makeBandsFromGap(Math.max(0,next.totalSpendTarget-profile.netPension),profile.retireAge);
    next.spendMode="fixed";
  }
  return {state:next,duplicateAges:clean.duplicateAges};
}
function v23ImportFields(state){
  const {profile,sim}=scenarioStateResult(state);
  const checkpoint=age=>{
    const check=checkPlanFunding(sim.rows,age,profile,state.essentialSpending);
    const balance=check.capital===null?"Unavailable":fmtFull(check.capital);
    return `Age ${age} · ${fmtFull(check.funded)} funded · ${fmtFull(Math.max(0,check.planned-check.funded))} unfunded · ${balance} invested`;
  };
  return [
    ["Pension and source",`${fmtCents(profile.netPension)}/yr net · ${openingSourceLabel(profile)}`],
    ["Opening investments",fmtCents(sim.rows[0].total)],
    ["Retirement / opening inputs","Age "+profile.retireAge+" · "+(Object.keys(state.customProfileInputs||{}).length?"Custom V23 inputs":"Provider figures")+" · other super "+fmtCents(profile.hostplus??0)],
    ["Spending rule",draftBudgetRule(state)],
    ["First year planned / funded",`${fmtCents(sim.rows[1].targetSpend)} / ${fmtCents(sim.rows[1].fundedTotalSpend)}`],
    ["Essentials",state.essentialSpending===null?"Unset":`${fmtFull(state.essentialSpending)}/yr`],
    ["Real return / volatility / Pool C drag",`${fmtPctClean(state.likely,6)} / ${fmtPctClean(state.vol)} / ${fmtPctClean(state.poolCDrag,2)}`],
    ["One-off at retirement",`${fmtFull(state.oneOff)} requested · ${fmtFull(sim.rows[0].oneOffShortfall)} unfunded`],
    ["Pool C",modelledPoolCLabel(state.poolCPolicy,state.poolCReserve)+(state.poolCPolicy==="above-reserve"?(state.useReserveForOneOffs?" · can use above reserve for one-offs":" · preserve for one-offs"):"")],
    ["Minimum investment goal",fmtFull(profile.floor*1000)],
    ["Target check",checkpoint(state.targetAge)],
    ["Later check",state.laterCheckAge===null?"Off":checkpoint(state.laterCheckAge)],
    ["Risk sample",`${state.runs} runs · seed ${state.simulationSeed}`],
    ["Inflation test",`${state.cpi}% for ${state.cpiDur} years from the year ending at ${state.cpiAge} · ${state.cpiDrag}% drag`],
    ["Tax year / cash reserve",`${state.salaryTaxYear} · ${state.liquidityMonths} months`]
  ];
}
function setV23ImportStatus(message){
  const visible=document.getElementById("v23-import-result");
  if(visible){visible.textContent=message;visible.hidden=!message;}
}
function v23LocalRecords(){
  return {
    notes:STATE.notes,slotNames:STATE.slotNames,checklist:readChecklist(),
    slots:Object.fromEntries(["A","B","C"].map(slot=>[slot,localStorage.getItem(slotKey(slot))]))
  };
}
const V23_RECOVERY_KEY="v23_previous_change";
function saveV23Recovery(action,records={}){
  // Save only the record types this operation replaces. A reset never touches them.
  try{
    const now=v23LocalRecords(),before={},after={};
    for(const key of Object.keys(records)){
      before[key]=now[key];
      after[key]=key==="slots"?{...now.slots,...records.slots}:records[key];
    }
    const copy={action,when:new Date().toISOString(),state:captureScenarioState(),before,after};
    localStorage.setItem(V23_RECOVERY_KEY,JSON.stringify(copy));
    document.getElementById("btn-recover-v23").hidden=false;
    return true;
  }catch{
    setV23ImportStatus("No changes made. This browser could not save a recovery copy. Export a full backup and check available storage.");
    return false;
  }
}
function slotImportOptions(payload,state){
  const box=document.getElementById("v23-slot-options");
  box.replaceChildren();box.hidden=true;
  const choices=[];
  if(payload.exportScope==="plan-only"||!isV23SettingsObject(payload.slots))return choices;
  const title=document.createElement("legend");title.textContent="Saved scenarios · merge or replace";
  box.append(title);
  for(const slot of ["A","B","C"]){
    if(!Object.hasOwn(payload.slots,slot))continue;
    const item=payload.slots[slot];
    if(item!==null&&!isV23SettingsObject(item?.state))throw Error("Check saved scenario "+slot+" in this backup.");
    const next=item===null?null:prepareV23ImportState(item.state,state).state;
    const current=getSlot(slot),name=typeof payload.slotNames?.[slot]==="string"?payload.slotNames[slot]:"Scenario "+slot;
    const label=document.createElement("label");
    const desc=(plan,title)=>plan?title+" · "+draftBudgetRule(plan):title+" · empty";
    let local="Unreadable";
    try{local=desc(current?.state,STATE.slotNames[slot]);}catch{}
    label.textContent="Slot "+slot+" · Here: "+local+" · File: "+desc(next,name);
    const select=document.createElement("select");select.setAttribute("aria-label","Import scenario "+slot);
    select.add(new Option("Merge · keep this browser’s scenario and name","keep"));
    select.add(new Option(next?"Replace with file’s scenario and name":"Replace with empty slot and file’s name","replace"));
    select.value=current||!next?"keep":"replace";
    label.append(select);box.append(label);box.hidden=false;
    choices.push({slot,name,select,value:item===null?"null":JSON.stringify({...item,state:next}),before:localStorage.getItem(slotKey(slot))});
  }
  return choices;
}
function recoverV23Records(copy){
  const current=v23LocalRecords();
  const restored=Object.fromEntries(Object.keys(current).filter(key=>isV23SettingsObject(copy.before[key])&&isV23SettingsObject(copy.after[key]))
    .map(key=>[key,RETIREMENT_ENGINE.undoImportedEntries(current[key],copy.before[key],copy.after[key])]));
  // Treat name and data as a unit. A later edit to either protects both.
  if(restored.slots&&restored.slotNames)for(const slot of ["A","B","C"]){
    if(current.slots[slot]!==copy.after.slots[slot]||current.slotNames[slot]!==copy.after.slotNames[slot]){
      restored.slots[slot]=current.slots[slot];restored.slotNames[slot]=current.slotNames[slot];
    }
  }
  return restored;
}
function renderPlanComparison(table,active,incoming,heading){
    table.replaceChildren();
    const head=table.createTHead().insertRow();
    for(const text of ["Input or result","Current plan",heading]){
      const cell=document.createElement("th");cell.scope="col";cell.textContent=text;head.append(cell);
    }
    const body=table.createTBody();
    active.forEach(([label,value],index)=>{
      const row=body.insertRow();
      row.classList.toggle("settings-change",value!==incoming[index][1]);
      const key=document.createElement("th");key.scope="row";key.textContent=label;row.append(key);
      const left=row.insertCell(),right=row.insertCell();
      left.dataset.column="Current plan";left.textContent=value;
      right.dataset.column=heading;right.textContent=incoming[index][1];
    });
}
async function importSettingsJSON(file,recovery=null,fromHistory=null){
  if(!file)return;
  const request=++v23ImportRequest;
  try{
    const payload=JSON.parse(await file.text());
    if(request!==v23ImportRequest)return;
    if(!isV23SettingsObject(payload))throw Error("Choose a V23 settings file.");
    if(payload.plan?.workspace==="command-centre"||payload.current&&!payload.state)throw Error("Open this Command Centre review file in Command Centre.");
    const local=captureScenarioState(),planOnly=payload.exportScope==="plan-only";
    const hasLegacyRecords=!planOnly&&["notes","slotNames","slots","checklist"].some(key=>isV23SettingsObject(payload[key]));
    const {state,duplicateAges}=payload.state===undefined&&hasLegacyRecords?
      {state:local,duplicateAges:[]}:prepareV23ImportState(payload.state,local,planOnly);
    const active=v23ImportFields(local),incoming=v23ImportFields(state);
    renderPlanComparison(document.getElementById("v23-import-preview"),active,incoming,"Incoming plan");
    const records=planOnly?{}:{
      ...(isV23SettingsObject(payload.notes)?{notes:Object.fromEntries(Object.entries(payload.notes).filter(([,value])=>typeof value==="string"))}:{}),
      ...(isV23SettingsObject(payload.checklist)?{checklist:normaliseChecklist(payload.checklist)}:{}),
    };
    const choices=slotImportOptions(payload,state);
    if(recovery)Object.assign(records,recoverV23Records(recovery));
    pendingV23Import={state,records,choices,receipt:payload.plan,recovery,fromHistory};
    document.getElementById("v23-import-scope").textContent=(fromHistory?"Plan history · "+new Date(fromHistory).toLocaleString("en-AU")+". Review the differences. Apply import restores the earlier inputs and keeps all current notes, scenarios and checks.":recovery
      ?`Local copy saved before ${recovery.action} on ${new Date(recovery.when).toLocaleString("en-AU")}. Apply import restores that plan. ${Object.keys(records).length?"Records changed by the import will be restored unless edited since.":"Existing notes, scenarios and checklist stay in place."}`
      :Object.keys(records).length||choices.length
      ?"Full backup. Applying restores the included notes and checklist. Review each saved scenario below. Missing slots stay unchanged."
      :"This file applies plan settings. Your browser’s saved notes, scenarios and checklist stay in place.")
      +(duplicateAges.length?` Duplicate age bands at ${duplicateAges.join(", ")} keep the later entry.`:"");
    const dialog=document.getElementById("v23-import-dialog");
    dialog.returnValue="cancel";dialog.showModal();
  }catch(error){
    if(request===v23ImportRequest)setV23ImportStatus(error instanceof SyntaxError?"Could not read this settings JSON.":error.message);
  }
}
function wireV23ImportReview(){
  const undo=document.getElementById("btn-undo-import");
  const recover=document.getElementById("btn-recover-v23");
  try{recover.hidden=!localStorage.getItem(V23_RECOVERY_KEY);}catch{}
  recover.addEventListener("click",()=>{
    try{
      const copy=JSON.parse(localStorage.getItem(V23_RECOVERY_KEY));
      if(!copy?.state)throw Error();
      importSettingsJSON({text:async()=>JSON.stringify({state:copy.state})},copy);
    }catch{setV23ImportStatus("This local recovery copy is unavailable. Choose a full backup to review instead.");}
  });
  const applyRecords=records=>{
    if(records.notes)STATE.notes=records.notes;
    if(records.slotNames)STATE.slotNames=records.slotNames;
    if(records.checklist)localStorage.setItem(CHECKLIST_KEY,JSON.stringify(records.checklist));
    Object.entries(records.slots??{}).forEach(([slot,value])=>{
      if(value===null)localStorage.removeItem(slotKey(slot));
      else localStorage.setItem(slotKey(slot),value);
    });
    applyNotesToTextareas();
  };
  const dialog=document.getElementById("v23-import-dialog");
  dialog.addEventListener("close",()=>{if(!dialog.open)pendingV23Import=null;});
  dialog.querySelector("form").addEventListener("submit",event=>{
    event.preventDefault();
    const pending=pendingV23Import;pendingV23Import=null;
    dialog.close();
    if(!pending||event.submitter?.value!=="apply")return;
    const {state,records,receipt,recovery}=pending;
    for(const {slot,name,select,value,before} of pending.choices){
      if(select.value!=="replace")continue;
      if(localStorage.getItem(slotKey(slot))!==before){
        setV23ImportStatus("Scenario "+slot+" changed during review. Reopen the backup to compare it again.");return;
      }
      (records.slots??={})[slot]=value;
      (records.slotNames??={...STATE.slotNames})[slot]=name;
    }
    if(recovery)Object.assign(records,recoverV23Records(recovery));
    if(!saveV23Recovery(recovery?"recovery":"import",records))return;
    const previous=captureScenarioState(),before=v23LocalRecords();
    try{
      historySource=pending.fromHistory?"History restore":recovery?"Recovery":"Settings import";
      applyRecords(records);
      if(applyScenarioState(state)===false)throw Error("Plan write failed");
      v23ImportUndo={state:previous,before,after:v23LocalRecords(),keys:Object.keys(records)};
      undo.hidden=false;
      const active=detailedPlanReceipt();
      setV23ImportStatus(recovery?`Recovered plan ${active.planId}. Later edits to saved records were kept.`:!receipt?.planId?`Older settings loaded. Current plan ID ${active.planId}.`
        :receipt.planId!==active.planId?`Settings loaded. The recalculated plan ID ${active.planId} differs from the saved ID. Review the source and inputs before comparing results.`
        :receipt.modelRevision!==active.modelRevision?`Plan ${active.planId} restored using calculation version ${active.modelRevision}. The file was saved using ${receipt.modelRevision}.`
        :`Plan ${active.planId} restored with matching inputs and calculation version.`);
    }catch(error){
      let restored=false;
      try{
        applyRecords(before);
        restored=applyScenarioState(previous)===true;
      }catch{ /* The recovery copy was saved before any changes. */ }
      setV23ImportStatus(restored?"Could not apply the import. The previous plan has been restored.":
        "Import interrupted. Storage could not confirm recovery. Check your local recovery copy before making further changes.");
    }
  });
  undo.addEventListener("click",()=>{
    if(!v23ImportUndo)return;
    const {state,before,after,keys}=v23ImportUndo;
    const restored=recoverV23Records({before,after});
    const current=captureScenarioState(),currentRecords=v23LocalRecords();
    try{
      applyRecords(Object.fromEntries(keys.map(key=>[key,restored[key]])));
      historySource="Undid import";
      if(applyScenarioState(state)===false)throw Error("Undo write failed");
    }catch{
      try{applyRecords(currentRecords);applyScenarioState(current);}catch{ /* Keep undo available. */ }
      setV23ImportStatus("Undo interrupted. Check local storage and your recovery copy before continuing.");
      return;
    }
    v23ImportUndo=null;undo.hidden=true;
    document.getElementById("btn-import-settings").focus();
    setV23ImportStatus(`Import undone. Restored plan ${detailedPlanReceipt().planId}. Later edits to saved records were kept.`);
  });
}
