function printPackPages(kind){
  const packs={
    current:[currentPage],
    brief:["page-decisionbrief","page-guardrails","page-triggers"],
    risk:["page-montecarlo","page-histogram","page-longevity","page-probability","page-tornado","page-stress"],
    governance:["page-decisionbrief","page-reviewdelta","page-triggers","page-audit","page-checklist","page-decisions"],
    full:Array.from(document.querySelectorAll("section.page")).map(s=>s.id)
  };
  return packs[kind]||packs.current;
}
function printSelectedPack(){
  const sel=document.getElementById("sel-print-pack");
  const kind=sel?.value||"full";
  const pages=printPackPages(kind);
  document.querySelectorAll("section.page").forEach(p=>p.classList.toggle("print-pack-include",pages.includes(p.id)));
  const packMode=kind!=="current";
  document.body.classList.toggle("print-pack",packMode);
  const openedForPrint=pages.includes("page-decisionbrief")?["decision-cash-trace","decision-plan-receipt"]
    .map(id=>document.getElementById(id)).filter(details=>details&&!details.open):[];
  openedForPrint.forEach(details=>{details.open=true;});
  // render every included page so its DOM + charts exist while it is visible
  if(pages.includes("page-probability")&&(packMode||probabilityTimer!==null))renderProbability(true);
  if(packMode)pages.forEach(id=>{if(id!=="page-probability"&&PAGE_RENDERERS[id]){try{PAGE_RENDERERS[id]();}catch(e){}}});
  // force every chart to redraw at its now-visible size, animation off, before the print snapshot
  const settle=()=>{try{Object.values(STATE.charts||{}).forEach(c=>{if(c&&c.resize){c.resize();c.update("none");}});}catch(e){}};
  requestAnimationFrame(()=>requestAnimationFrame(settle));
  let done=false;
  const cleanup=()=>{if(done)return;done=true;
    window.removeEventListener("afterprint",cleanup);
    document.body.classList.remove("print-pack");
    openedForPrint.forEach(details=>{details.open=false;});
    document.querySelectorAll(".print-pack-include").forEach(p=>p.classList.remove("print-pack-include"));
    requestAnimationFrame(settle); // re-fit on-screen charts after returning
  };
  window.addEventListener("afterprint",cleanup);
  // generous settle for a full 36-page render (charts + layout); short for single page
  setTimeout(()=>window.print(),packMode?550:120);
  setTimeout(cleanup,90000); // safety fallback only if afterprint never fires
}

/* ========== PAGE RENDERERS MAP ========== */
const PAGE_RENDERERS={
  "page-executive":renderExecutive,
  "page-decisionbrief":renderDecisionBrief,
  "page-overview":renderOverview,
  "page-pre60":renderPre60,
  "page-twopool":renderTwoPool,
  "page-guardrails":renderGuardrails,
  "page-trajectory":renderTrajectory,
  "page-income":renderIncome,
  "page-reinvest":renderReinvest,
  "page-oneoff":renderOneOff,
  "page-bequest":renderBequest,
  "page-estate":renderEstate,
  "page-wash":renderWash,
  "page-montecarlo":renderMC,
  "page-histogram":renderHistogram,
  "page-longevity":renderLongevity,
  "page-sequence":renderSequence,
  "page-sensitivity":renderSensitivity,
  "page-breakeven":renderBreakeven,
  "page-stress":renderStress,
  "page-probability":renderProbability,
  "page-tornado":renderTornado,
  "page-health":renderHealth,
  "page-cpishock":renderCPI,
  "page-scencomp":renderScenComp,
  "page-saveslots":renderSaveSlots,
  "page-poolcetf":renderPoolCETF,
  "page-reviewdelta":renderReviewDelta,
  "page-triggers":renderTriggers,
  "page-audit":renderAudit,
  "page-recalibrate":renderRecalibrate,
  "page-checklist":renderChecklist,
  "page-decisions":renderDecisions
};

/* ========== NAVIGATION ========== */
function initialPageFromQuery(){
  const requested=(window.location?.search||"").match(/[?&]page=([a-z]+)/i)?.[1];
  const id=requested?`page-${requested}`:"page-executive";
  return document.getElementById(id)?id:"page-executive";
}
let currentPage=initialPageFromQuery();
function setProfileControlsExpanded(expanded){
  const body=document.getElementById("profile-controls-body");
  const bar=document.getElementById("profile-controls");
  const toggle=document.getElementById("profile-controls-toggle");
  if(!body||!bar||!toggle)return;
  const open=Boolean(expanded);
  body.hidden=!open;bar.classList.toggle("collapsed",!open);toggle.setAttribute("aria-expanded",String(open));
  const label=document.getElementById("profile-controls-toggle-label");
  if(label)label.textContent=open?"Hide profile & PSS":"Edit profile & PSS";
}
function wireProfileControls(){
  const toggle=document.getElementById("profile-controls-toggle");
  if(toggle)toggle.addEventListener("click",()=>setProfileControlsExpanded(toggle.getAttribute("aria-expanded")!=="true"));
  setProfileControlsExpanded(false);
}
function setPlanControlsExpanded(expanded,{scroll=false}={}){
  const body=document.getElementById("plan-controls-body");
  const bar=document.getElementById("plan-controls");
  const toggle=document.getElementById("plan-controls-toggle");
  if(!body||!bar||!toggle)return;
  const open=Boolean(expanded);
  body.hidden=!open;
  bar.classList.toggle("collapsed",!open);
  toggle.setAttribute("aria-expanded",String(open));
  const label=document.getElementById("plan-controls-toggle-label");
  if(label)label.textContent=open?"Hide controls":"Edit controls";
  const mobileToggle=document.getElementById("v23-adjust-toggle");
  if(mobileToggle){mobileToggle.textContent=open?"Hide controls":"Adjust";mobileToggle.setAttribute("aria-expanded",String(open));}
  if(open&&scroll)bar.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});
}
function togglePlanControls({scroll=false}={}){
  const body=document.getElementById("plan-controls-body");
  setPlanControlsExpanded(Boolean(body?.hidden),{scroll});
}
function wirePlanControls(){
  const toggle=document.getElementById("plan-controls-toggle");
  if(toggle)toggle.addEventListener("click",()=>togglePlanControls());
  setPlanControlsExpanded(false);
}
function openV23SpendingControls(){
  setPlanControlsExpanded(true,{scroll:true});
  document.getElementById(STATE.totalSpendTarget!==null?"v23-flat-spend":"sel_spendmode")?.focus({preventScroll:true});
}
function showPage(id){
  if(id&&!id.startsWith("page-"))id="page-"+id;
  document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
  document.querySelectorAll("nav.side a").forEach(l=>{l.classList.remove("active");l.removeAttribute("aria-current");});
  const page=document.getElementById(id);
  if(page)page.classList.add("active");
  document.querySelectorAll(`nav.side a[data-page="${id.replace(/^page-/,"")}"]`).forEach(l=>{l.classList.add("active");l.setAttribute("aria-current","page");const details=l.closest("details");if(details)details.open=true;});
  cancelProbability();
  currentPage=id;
  const summary=document.getElementById("v23-decision-summary");
  if(summary)summary.hidden=id!=="page-decisionbrief";
  invalidatePolicyResult();
  invalidateDecisionDrafts();
  if(PAGE_RENDERERS[id])PAGE_RENDERERS[id]();
  applyNotesToTextareas();
  updateNavBadges();
  saveState();
}

function rerenderAll(){
  invalidatePolicyResult();
  invalidateDecisionDrafts();
  updateBandResults();
  if(PAGE_RENDERERS[currentPage])PAGE_RENDERERS[currentPage]();
  applyNotesToTextareas();
  updateNavBadges();
}
