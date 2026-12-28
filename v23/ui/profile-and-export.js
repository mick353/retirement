/* ========== PROFILE ========== */
function wireProfile(){
  const resetCustom=document.getElementById("reset-custom-profile");
  if(resetCustom)resetCustom.addEventListener("click",()=>{
    if(!getProfile().customInputs)return;
    restoreCustomInputs({});
    syncFlatSpendBand();
    applyStateToInputs();updateLabels();saveState();renderBandRows();rerenderAll();
  });
  const selectProjectionBasis=basisKey=>{
    STATE.pssProjectionBasis=normaliseProjectionBasis(basisKey);
    const current=getProfile();
    const currentSpend=firstYearPlannedSpend(current);
    selectPssElection(normaliseElectionForBasis(STATE.pssProjectionBasis,STATE.pssElection||"60-40"),{spendTarget:currentSpend,preserveSpendingPlan:true,preserveCustomProfile:true});
    applyStateToInputs();updateLabels();renderBandRows();rerenderAll();saveState();
  };
  const basisCurrent=document.getElementById("pss-basis-current");
  if(basisCurrent)basisCurrent.addEventListener("click",()=>selectProjectionBasis("source-825"));
  const basisPrudent=document.getElementById("pss-basis-prudent");
  if(basisPrudent)basisPrudent.addEventListener("click",()=>selectProjectionBasis("prudent-630"));
  document.querySelectorAll("[data-pss-election]").forEach(btn=>{
    btn.addEventListener("click",()=>{
      const current=getProfile();
      const currentSpend=firstYearPlannedSpend(current);
      selectPssElection(btn.dataset.pssElection,{spendTarget:currentSpend,preserveSpendingPlan:true,preserveCustomProfile:true});
      applyStateToInputs();updateLabels();renderBandRows();rerenderAll();saveState();
    });
  });
  document.querySelectorAll("[data-profile]").forEach(btn=>{
    btn.addEventListener("click",()=>{
      STATE.profile=btn.dataset.profile;
      const selectedProfile=getProfile();
      STATE.wash.maxWashes=selectedProfile.washMax??STATE.wash.maxWashes;
      STATE.wash.enabled=Number(selectedProfile.washSourceGross??selectedProfile.lumpSum??0)>0;
      document.querySelectorAll("[data-profile]").forEach(b=>b.classList.remove("active"));
      btn.classList.add("active");
      const cf=document.getElementById("customForm");
      if(cf)cf.classList.toggle("show",STATE.profile==="custom");
      if(STATE.profile==="custom")setProfileControlsExpanded(true);
      syncFlatSpendBand();updateLabels();renderBandRows();rerenderAll();saveState();
    });
  });
  Object.entries(V23_CUSTOM_FIELDS).forEach(([id,prop])=>{
    const el=document.getElementById(id);if(!el)return;
    el.addEventListener("change",()=>{
      if(STATE.profile!=="custom")return;
      const value=el.value.trim()===""?NaN:Number(el.value);
      if(!Object.hasOwn(validateCustomProfileInputs({[prop]:value}),prop)){
        el.value=String(STATE.customProfileInputs[prop]??PROFILES[STATE.profile][prop]);
        const status=document.getElementById("custom-profile-status");
        if(status)status.textContent=prop==="retireAge"?"Enter a whole retirement age from 55 to 70. The previous value was kept.":"Enter a non-negative amount. The previous value was kept.";
        return;
      }
      const overrides={...STATE.customProfileInputs,[prop]:value};
      if(value===customProfileBase[prop]&&(prop==="retireAge"||!(overrides.retireAge&&overrides.retireAge!==customProfileBase.retireAge)))delete overrides[prop];
      restoreCustomInputs(overrides);
      syncFlatSpendBand();
      if(prop==="lumpSum"&&!getProfile().customLumpWithoutComponents&&STATE.wash.maxWashes===0){
        STATE.wash.maxWashes=getProfile().washMax;
      }
      updateLabels();saveState();renderBandRows();rerenderAll();
    });
  });
}

/* ========== THEME / PRINT / CSV ========== */
function wireTheme(){
  const themeBtn=document.getElementById("btn-theme");
  if(themeBtn)themeBtn.addEventListener("click",()=>{
    setRetirementTheme(STATE.theme==="dark"?"light":"dark");
    applyChartTheme();
    themeBtn.textContent=STATE.theme==="dark"?"☀ Light":"🌙 Dark";
    rerenderAll();saveState();window.dispatchEvent(new Event("robinson-retirement-theme-changed"));
  });
  const printBtn=document.getElementById("btn-print");
  if(printBtn)printBtn.addEventListener("click",printSelectedPack);
  const resetBtn=document.getElementById("btn-reset");
  if(resetBtn)resetBtn.addEventListener("click",()=>{
    if(!confirm("Reset the active V23 plan to defaults? Your notes, scenario names, saved scenarios and checklist stay available. This replaces the previous local recovery copy."))return;
    if(!saveV23Recovery("reset"))return;
    archivePlan(captureScenarioState(),"Reset V23");
    try{
      // Keep this record in place of the active plan so old fallback plans cannot resurface.
      localStorage.setItem(LS_KEY,JSON.stringify({resetPlan:true,notes:STATE.notes,slotNames:STATE.slotNames}));
    }catch{setV23ImportStatus("Reset cancelled. This browser could not save the change.");return;}
    location.replace(v23ResetUrl(location.href).href);
  });
  const csvBtn=document.getElementById("btn-csv");
  if(csvBtn)csvBtn.addEventListener("click",exportCSV);
  wireSettingsExport();
  const importBtn=document.getElementById("btn-import-settings");
  const importInput=document.getElementById("inp-import-settings");
  if(importBtn&&importInput)importBtn.addEventListener("click",()=>importInput.click());
  if(importInput)importInput.addEventListener("change",()=>{importSettingsJSON(importInput.files?.[0]);importInput.value="";});
  wireV23ImportReview();
  const close=document.getElementById("btn-chart-focus-close");
  if(close)close.addEventListener("click",closeChartFocus);
  const focus=document.getElementById("chart-focus");
  if(focus)focus.addEventListener("click",e=>{if(e.target===focus)closeChartFocus();});
}

function exportCSV(){
  const p=getProfile();
  const sim=runModel({profile:p,abpReturn:STATE.likely,accumReturn:STATE.likely*0.85,gapBands:STATE.gapBands});
  const receipt=detailedPlanReceipt();
  const cols=["age","total","poolA","poolB","poolC","investmentReturn","mandDraw","realExit","extraDraw","poolCDraw","surplus","pensionSurplus","totalToPoolC","gap","targetSpend","pension","pensionSpent"];
  const header=["Age","Total","Pool A","Pool B","Pool C","Investment Earnings","Mandatory Draw","Spent from mandatory draw","Pool A or B Extra Draw","Pool C Draw","Mandatory Draw Surplus","PSS Pension Surplus","Total To Pool C","Portfolio Gap","Target Total Spend","PSS Pension Available","PSS Pension Consumed","Funded Total Spend","Retained Cashflow","Usable Income","One-off Requested","One-off Funded","One-off Unfunded","Plan ID","Calculation version","Opening investments exact ($)","Investment growth after drag exact ($)","Planned spending exact ($)","Pension spent exact ($)","Pools A/B spent exact ($)","Pool C spent exact ($)","Funded spending exact ($)","Unfunded spending exact ($)","Pension saved exact ($)","One-off paid exact ($)","Closing Pool A exact ($)","Closing Pool B exact ($)","Closing Pool C exact ($)","Closing investments exact ($)","Cash flow reconciliation difference ($)","Opening Pool C exact ($)","Pool C growth exact ($)","Mandatory surplus to Pool C exact ($)","Pool A ceiling transfer exact ($)","Total to Pool C exact ($)","Pool C withdrawals including one-offs exact ($)"].join(",");
  const rows=sim.rows.map((r,index)=>{
    const base=cols.map(c=>Math.round(r[c]||0));
    const spend=(r.realExit||0)+(r.extraDraw||0)+(r.poolCDraw||0);
    base.push(Math.round((r.pensionSpent??r.pension??0)+spend),Math.round((r.investmentReturn||0)+(r.pensionSurplus||0)-spend),Math.round((r.pensionSpent??r.pension??0)+spend));
    base.push(r.oneOffRequested,r.oneOffFunded,r.oneOffShortfall);
    const trace=cashTrace(sim.rows,index);
    base.push(receipt.planId,receipt.modelRevision,...[trace.opening,trace.change,r.targetSpend,r.pensionSpent,trace.abUsed,trace.cUsed,r.fundedTotalSpend,r.spendingShortfall,r.pensionSurplus,trace.oneOff,r.poolA,r.poolB,r.poolC,r.total,trace.balanceResidual,
      index?sim.rows[index-1].poolC:r.poolC+r.oneOffPoolCDrawn,index?sim.rows[index-1].poolC*r.rC:0,
      r.toPoolC-r.pensionToPoolC,r.ceilingTransfer,r.totalToPoolC,r.poolCDraw+r.oneOffPoolCDrawn].map(value=>(Math.abs(value)<.005?0:value).toFixed(2)));
    return base.join(",");
  });
  const csv=[header,...rows].join("\n");
  const blob=new Blob([csv],{type:"text/csv"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=`robinson_retirement_${APP_VERSION}_${STATE.profile}.csv`;a.click();
  URL.revokeObjectURL(url);
}
