function selectPssElection(key,{spendTarget=STATE.totalSpendTarget??110_000,preserveSpendingPlan=false,preserveCustomProfile=false}={}){
  const existingPlan=preserveSpendingPlan?{
    totalSpendTarget:STATE.totalSpendTarget,
    gapBands:STATE.gapBands.map(b=>({...b})),
    spendMode:STATE.spendMode,
    spendReturnPct:STATE.spendReturnPct
  }:null;
  STATE.pssProjectionBasis=normaliseProjectionBasis(STATE.pssProjectionBasis);
  const basis=PSS_PROJECTION_BASES[STATE.pssProjectionBasis];
  const e=basis.elections[normaliseElectionForBasis(basis.key,key)]||basis.elections["60-40"];
  const sameSource=PROFILES.custom.pssElection===e.key&&PROFILES.custom.pssProjectionBasis===basis.key;
  const customInputs=preserveCustomProfile?(sameSource?STATE.customProfileInputs:planningInputsOnly(STATE.customProfileInputs)):{};
  PROFILES.custom=railBProfileForElection(e.key,STATE.pssProjectionBasis);
  STATE.profile="custom";
  STATE.pssElection=e.key;
  STATE.totalSpendTarget=spendTarget===null?null:(Number.isFinite(Number(spendTarget))?Math.max(0,Number(spendTarget)):null);
  const gap=Math.max(0,(STATE.totalSpendTarget??110_000)-PROFILES.custom.netPension);
  PROFILES.custom.defaultGap=gap;
  PROFILES.custom.defaultGapBands=[{age:60,amount:gap,unit:"dollar"}];
  customProfileBase=PROFILES.custom;
  restoreCustomInputs(customInputs);
  STATE.gapBands=[{age:60,amount:gap,unit:"dollar"}];
  STATE.spendMode="fixed";
  if(existingPlan){
    STATE.totalSpendTarget=existingPlan.totalSpendTarget;
    STATE.gapBands=existingPlan.gapBands;
    STATE.spendMode=existingPlan.spendMode;
    STATE.spendReturnPct=existingPlan.spendReturnPct;
  }
  if(STATE.totalSpendTarget!==null)syncFlatSpendBand();
  STATE.wash.enabled=PROFILES.custom.washSourceGross>0;
  STATE.wash.maxWashes=PROFILES.custom.washMax;
  STATE.wash.schedule={};
  return PROFILES.custom;
}
function syncFlatSpendBand(){
  if(STATE.totalSpendTarget===null)return;
  const p=getProfile();
  STATE.gapBands=makeBandsFromGap(Math.max(0,STATE.totalSpendTarget-p.netPension),p.retireAge);
}
function setV23FlatSpending(amount){
  if(STATE.totalSpendTarget===null)STATE.savedAgeBands=STATE.gapBands;
  STATE.totalSpendTarget=amount;
  STATE.lastFlatSpendTarget=amount;
  STATE.spendMode="fixed";
  syncFlatSpendBand();
}

function setV23SpendingRule(rule){
  if(rule==="flatTotal"){
    const amount=STATE.lastFlatSpendTarget??runModel({endAge:getProfile().retireAge+1}).rows[1].targetSpend;
    setV23FlatSpending(amount);
  }else{
    if(STATE.totalSpendTarget!==null){
      STATE.lastFlatSpendTarget=STATE.totalSpendTarget;
      if(STATE.savedAgeBands)STATE.gapBands=STATE.savedAgeBands;
      STATE.savedAgeBands=null;
      STATE.totalSpendTarget=null;
    }
    STATE.spendMode=rule;
  }
  updateLabels();renderBandRows();rerenderAll();saveState();
}

function restoreSpendingDrafts(saved){
  STATE.lastFlatSpendTarget=Number.isFinite(saved.lastFlatSpendTarget)&&saved.lastFlatSpendTarget>=0?saved.lastFlatSpendTarget:null;
  STATE.savedAgeBands=Array.isArray(saved.savedAgeBands)&&saved.savedAgeBands.length?normaliseGapBands(saved.savedAgeBands).bands:null;
}
function tIdx(){return STATE.targetAge-getProfile().retireAge;}
