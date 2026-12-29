/* ========== INIT ========== */
function init(){
  loadState();
  priorPlan=captureScenarioState();
  importSharedV23Scenario(location.search);
  initialiseRetirementTheme();
  applyStateToInputs();
  applyChartTheme();
  wireNav();
  window.addEventListener("beforeprint",()=>{
    if(probabilityTimer!==null)renderProbability(true);
  });
  wireProfileControls();
  wirePlanControls();
  wireSliders();
  wireDecisionTools();
  wireIncomeTableMode();
  wireReinvestTableMode();
  const mcSeed=document.getElementById("btn-mc-new-seed");
  if(mcSeed)mcSeed.addEventListener("click",()=>{STATE.simulationSeed=STATE.simulationSeed>=2147000000?20260814:STATE.simulationSeed+1;updateLabels();rerenderAll();saveState();});
  document.getElementById("v23-restore-shared")?.addEventListener("click",restoreSharedV23Plan);
  wireProfile();
  wireTheme();
  wireBandEditor();
  wireNotes();
  updateLabels();
  // Pre-60 recal: dynamic on every keystroke
  const pre60Btn=document.getElementById("btn-pre60-recalc");
  if(pre60Btn)pre60Btn.addEventListener("click",()=>{if(typeof renderPre60==="function")renderPre60();});
  ["pre60_current","pre60_cpage","pre60_ret"].forEach(id=>{
    const el=document.getElementById(id);if(!el)return;
    el.addEventListener("input",()=>{if(currentPage==="page-pre60"&&typeof renderPre60==="function")renderPre60();});
  });
  // Recalibrate: dynamic on every keystroke
  const rcBtn=document.getElementById("btn-rc-run");
  if(rcBtn)rcBtn.addEventListener("click",()=>{if(typeof renderRecalibrate==="function")renderRecalibrate();});
  document.getElementById("rc_print")?.addEventListener("click",printReviewSheet);
  ["rc_age","rc_poolA","rc_poolB","rc_poolC","rc_gap","rc_mode","rc_date"].forEach(id=>{
    const el=document.getElementById(id);if(!el)return;
    el.addEventListener("input",()=>{if(typeof renderRecalibrate==="function")renderRecalibrate();});
  });
  ["rv_age","rv_poolA","rv_poolB","rv_poolC","rv_gap"].forEach(id=>{
    const el=document.getElementById(id);if(!el)return;
    el.addEventListener("input",()=>{if(currentPage==="page-reviewdelta"&&typeof renderReviewDelta==="function")renderReviewDelta();});
  });
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeChartFocus();});
  showPage(currentPage||"executive");
  wirePlanHistory();
  if(handoffDraft)reviewHandoff();
}

document.addEventListener("DOMContentLoaded",init);
