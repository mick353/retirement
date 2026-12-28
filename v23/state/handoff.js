/* ========== STATE PERSISTENCE ========== */
const LS_KEY="v23_4_state";
const LS_FALLBACK_KEY="v23_3_state";
const LS_OLDER_FALLBACK_KEY="v23_2_state";
const LS_LEGACY_FALLBACK_KEY="v23_state";
const LS_OLDEST_FALLBACK_KEY="v21c1_state";
/* Default V23 operating basis (2026-10-03): Rail B · 70/30 · current CSC source basis · $110k flat total spend.
   Saved states written before defaultsVersion 2 that still sit on the old Rail A default are migrated once;
   any later deliberate selection, including Rail A, is kept. */
const V23_DEFAULTS_VERSION=2;
const V23_LEGACY_DEFAULT_GAP_BANDS=[{age:60,amount:24000,unit:"dollar"}];
function applyV23DefaultRailB({preserveSpendingPlan=false}={}){
  STATE.pssProjectionBasis="source-825";
  return selectPssElection("70-30",preserveSpendingPlan?{spendTarget:STATE.totalSpendTarget,preserveSpendingPlan:true}:{spendTarget:110_000});
}

const V23_SHARED_PLAN_CONTROLS=["vol","runs","poolCPolicy","oneOff","poolCDrag","spendReturnPct","poolCReserve","useReserveForOneOffs","essentialSpending"];
const V23_HISTORY_KEY="v23_plan_history";
let handoffDraft=null,priorPlan=null,historySource="",historyActionAt=0;

function v23ResetUrl(href){
  const url=new URL(href);
  for(const key of ["shared","preview","rail","pss","basis","spend","return","age","home","taxYear","reserveMonths","seed","poolC","floor","checkAge"])url.searchParams.delete(key);
  return url;
}

function sharedV23ScenarioFromQuery(search){
  const params=new URLSearchParams(search);
  if(params.get("shared")!=="1")return null;
  const readNumber=(key,fallback)=>{
    const text=params.get(key);
    return text?.trim()&&Number.isFinite(Number(text))?Number(text):fallback;
  };
  const pssProjectionBasis=normaliseProjectionBasis(params.get("basis"));
  const targetAge=Math.min(95,Math.max(70,Math.round(readNumber("age",75))));
  const investmentFloor=RETIREMENT_ENGINE.optionalNonNegative(params.get("floor"));
  return {
    rail:params.get("rail")==="A"?"A":"B",
    pssElection:normaliseElectionForBasis(pssProjectionBasis,PSS_ELECTIONS[params.get("pss")]?params.get("pss"):"70-30"),
    pssProjectionBasis,
    spend:Math.max(0,readNumber("spend",110000)),
    realReturn:Number(Math.min(.075,Math.max(.02,readNumber("return",.05))).toFixed(8)),
    targetAge,
    ...(investmentFloor===null?{}:{investmentFloor}),
    ...(params.has("checkAge")?{laterCheckAge:RETIREMENT_ENGINE.laterInvestmentCheckAge(params.get("checkAge"),targetAge)}:{}),
    homeValue:Math.max(0,readNumber("home",500000)),
    taxYear:params.get("taxYear")==="2027-28"?"2027-28":"2026-27",
    liquidityMonths:Math.min(24,Math.max(0,Math.round(readNumber("reserveMonths",12)))),
    simulationSeed:Math.min(2147483647,Math.max(1,Math.round(readNumber("seed",20260814)))),
    ...(params.get("poolC")==="after-abp"?{poolCPolicy:"after-abp"}:{})
  };
}

function applySharedV23Scenario(shared,{preserveLocal=false}={}){
  const keepBands=preserveLocal&&STATE.totalSpendTarget===null;
  const currentAgeBands=STATE.totalSpendTarget===null?STATE.gapBands:STATE.savedAgeBands;
  const active=getProfile();
  const sameSource=shared.rail==="A"?STATE.profile==="michael":
    active.pssElection===shared.pssElection&&active.pssProjectionBasis===shared.pssProjectionBasis&&!active.customLumpWithoutComponents;
  const wash=sameSource&&preserveLocal?{...STATE.wash}:null;
  STATE.pssProjectionBasis=shared.pssProjectionBasis;
  if(shared.rail==="B"){
    selectPssElection(shared.pssElection,{spendTarget:shared.spend,preserveSpendingPlan:keepBands,preserveCustomProfile:preserveLocal});
  }else{
    STATE.profile="michael";
    if(!preserveLocal)restoreCustomInputs({});
    STATE.wash.enabled=true;
    STATE.wash.maxWashes=PROFILES.michael.washMax;
    STATE.wash.schedule={};
  }
  if(wash)STATE.wash=wash;
  STATE.likely=shared.realReturn;
  STATE.targetAge=shared.targetAge;
  if(Object.hasOwn(shared,"investmentFloor"))STATE.investmentFloor=shared.investmentFloor;
  STATE.laterCheckAge=RETIREMENT_ENGINE.laterInvestmentCheckAge(Object.hasOwn(shared,"laterCheckAge")?shared.laterCheckAge:STATE.laterCheckAge,STATE.targetAge);
  STATE.liquidityMonths=shared.liquidityMonths;
  STATE.simulationSeed=shared.simulationSeed;
  STATE.salaryTaxYear=shared.taxYear;
  if(!keepBands){
    setV23FlatSpending(shared.spend);
    STATE.savedAgeBands=currentAgeBands;
    STATE.gapGrowth=0;
  }
}

// A Compare link can be opened in another tab. Its temporary state must never
// replace either working plan just because a view rendered or refreshed.
function sharedControls(){
  return Object.fromEntries(V23_SHARED_PLAN_CONTROLS.map(key=>[key,STATE[key]]));
}
function importSharedV23Scenario(search){
  const shared=sharedV23ScenarioFromQuery(search);
  if(!shared)return;
  const preview=new URLSearchParams(search).get("preview")==="1";
  if(!preview&&JSON.stringify(shared)===JSON.stringify(STATE.sharedImport?.scenario))return;
  const planControls=sharedControls();
  if(shared.poolCPolicy&&!preview){
    const surfaceControls={...planControls,poolCPolicy:shared.poolCPolicy,oneOff:0,poolCReserve:null,useReserveForOneOffs:false,poolCDrag:.0035,vol:.12};
    STATE.sharedImport={scenario:shared,planControls:surfaceControls,pending:true};
    return;
  }
  const local=captureScenarioState();
  const aligned={...planControls,vol:.12,poolCPolicy:"preserve",oneOff:0,poolCDrag:.0035,
    poolCReserve:null,useReserveForOneOffs:false,essentialSpending:null};
  const conflict=Object.keys(aligned).some(key=>aligned[key]!==planControls[key])||
    Object.keys(local.customProfileInputs).length>0||local.totalSpendTarget===null||local.gapGrowth!==0;
  if(preview||(priorPlan&&conflict)){
    let saved;
    try{saved=localStorage.getItem(LS_KEY);}catch{}
    handoffDraft={local,shared,preview,saved,conflict};
    STATE.sharedImport={scenario:shared,planControls:aligned};
    Object.assign(STATE,aligned);
    applySharedV23Scenario(shared);
    return;
  }
  historySource="Command Centre";
  STATE.sharedImport={scenario:shared,planControls};
  applySharedV23Scenario(shared,{preserveLocal:true});
}
function reviewHandoff(){
  const {local,shared,preview,saved,conflict}=handoffDraft;
  const el=id=>document.getElementById(id),dialog=el("v23-handoff-review");
  const aligned=captureScenarioState();
  const retainOpening=local.profile==="custom"&&shared.rail==="B"&&local.pssElection===shared.pssElection&&local.pssProjectionBasis===shared.pssProjectionBasis;
  const retained={...aligned};
  for(const key of V23_SHARED_PLAN_CONTROLS)retained[key]=local[key];
  retained.customProfileInputs=retainOpening?local.customProfileInputs:planningInputsOnly(local.customProfileInputs);
  if(shared.rail==="A")retained.customProfileInputs={};
  const current=v23ImportFields(local),incoming=v23ImportFields(aligned);
  el("v23-handoff-heading").textContent=preview?"Preview this example in V23":"Choose which settings to use";
  el("v23-handoff-message").textContent=`Nothing saved yet. ${draftBudgetRule(local)} would change to ${fmtFull(shared.spend)}/yr on Rail ${shared.rail}. Apply to V23 uses provider figures, no one-off, no separate essentials target, 12% volatility and 0.35% drag. Pool C stays invested.`;
  renderPlanComparison(el("v23-draft-table"),current,incoming,"Apply to V23");
  const keep=el("v23-keep-local");
  keep.hidden=!conflict;
  const custom=Object.keys(local.customProfileInputs).length;
  el("v23-local-explanation").textContent=conflict?
    "“With my V23 settings” keeps your one-off, Pool C rule and reserve, drag, essentials and volatility. Both choices use the incoming flat budget and return. Your previous schedule stays available in Age bands. "+
    (custom?(retainOpening?"Choose the retained settings to keep your custom opening figures.":"Changing provider or election resets incompatible custom opening figures."):""):
    "Only the workspace you choose will change.";
  if(conflict){
    const rows=el("v23-draft-table").rows;
    const header=document.createElement("th");header.scope="col";header.textContent="With my V23 settings";rows[0].append(header);
    v23ImportFields(retained).forEach(([,value],i)=>{const cell=rows[i+1].insertCell();cell.dataset.column=header.textContent;cell.textContent=value;});
  }
  const command=new URL("./",location.href);
  command.search=location.search;
  for(const key of ["page","preview","poolC"])command.searchParams.delete(key);
  command.searchParams.set("section","scenario");command.searchParams.set("tool","lab");
  el("v23-use-command").href=command.href;
  const clean=v23ResetUrl(location.href);
  const cancel=()=>location.replace(clean.href);
  dialog.addEventListener("cancel",event=>{event.preventDefault();cancel();});
  el("v23-cancel-draft").onclick=cancel;
  const apply=state=>{
    const error=el("v23-handoff-error");
    try{
      if(localStorage.getItem(LS_KEY)!==saved){
        error.textContent="This plan changed in another tab. Reload to review the new figures first.";return;
      }
      if(!archivePlan(local,preview?"Compare example":"Command Centre handoff"))throw Error();
    }catch{
      error.textContent="Could not save the previous plan. Check browser storage and try again.";return;
    }
    // Reload from the saved state so all navigation links lose draft parameters.
    const draft=handoffDraft;
    STATE.sharedImport.retained=state===retained;
    applyScenarioState(state);
    priorPlan=captureScenarioState();
    handoffDraft=null;
    if(!saveState()){
      handoffDraft=draft;
      error.textContent="The new plan could not be saved. Check browser storage.";return;
    }
    cancel();
  };
  el("v23-apply-aligned").onclick=()=>apply(aligned);
  keep.onclick=()=>apply(retained);
  const table=el("v23-draft-table");
  const body=table.tBodies[0];
  for(const row of Array.from(body.rows)){
    const values=Array.from(row.cells).slice(1).map(cell=>cell.textContent);
    if(new Set(values).size===1)body.append(row);
  }
  dialog.showModal();
}
