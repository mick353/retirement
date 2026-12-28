(function(){

  function syncPrecisionControls(root=document){
    root.querySelectorAll("input[type=range][data-v23-precise]").forEach(range=>{
      const wrap=range.closest(".v23-precision");
      if(!wrap)return;
      const exact=wrap.querySelector('input[type="number"]');
      const buttons=wrap.querySelectorAll("button");
      if(exact){exact.value=range.value;exact.disabled=range.disabled;}
      buttons.forEach(button=>{button.disabled=range.disabled;});
    });
  }

  function enhanceRangeControls(root=document){
    root.querySelectorAll(".slider-block input[type=range]:not([data-v23-precise])").forEach(range=>{
      range.dataset.v23Precise="1";
      if(!range.hasAttribute("aria-label")){
        const labelText=range.closest(".slider-block")?.querySelector(".lab span:first-child")?.textContent?.trim();
        range.setAttribute("aria-label",labelText||"Adjust value");
      }
      const wrap=document.createElement("div");wrap.className="v23-precision";
      const minus=document.createElement("button");minus.type="button";minus.textContent="−";minus.setAttribute("aria-label","Decrease value");
      const exact=document.createElement("input");exact.type="number";exact.inputMode="decimal";exact.min=range.min;exact.max=range.max;exact.step=range.step||"1";exact.value=range.value;exact.setAttribute("aria-label","Precise value");
      const plus=document.createElement("button");plus.type="button";plus.textContent="+";plus.setAttribute("aria-label","Increase value");
      range.parentNode.insertBefore(wrap,range);wrap.append(minus,range,exact,plus);
      const clamp=value=>Math.min(Number(range.max),Math.max(Number(range.min),value));
      const commit=value=>{range.value=String(clamp(value));exact.value=range.value;range.dispatchEvent(new Event("input",{bubbles:true}));};
      minus.addEventListener("click",()=>commit(Number(range.value)-Number(range.dataset.increment||range.step||1)));
      plus.addEventListener("click",()=>commit(Number(range.value)+Number(range.dataset.increment||range.step||1)));
      const commitExact=()=>{
        if(!exact.value.trim()||!exact.checkValidity()){
          exact.reportValidity();exact.value=range.value;return;
        }
        commit(Number(exact.value));
      };
      exact.addEventListener("change",commitExact);
      exact.addEventListener("keydown",event=>{if(event.key==="Enter")exact.blur();});
      range.addEventListener("input",()=>{exact.value=range.value;exact.disabled=range.disabled;minus.disabled=range.disabled;plus.disabled=range.disabled;});
    });
    syncPrecisionControls(root);
  }
  window.syncV23PrecisionControls=()=>syncPrecisionControls(document);

  function navigationScenario(){
    let saved=null;
    try{saved=JSON.parse(localStorage.getItem("robinson-retirement-shared-scenario")||"null");}catch(e){}
    const base=STATE.sharedImport?.scenario||saved||{rail:"B",pssElection:"70-30",pssProjectionBasis:"source-825",spend:110000,realReturn:.05,targetAge:75,homeValue:500000,taxYear:"2026-27",liquidityMonths:12,simulationSeed:20260814};
    const profile=getProfile();
    const rail=isRailBProfile(profile)?"B":"A";
    return{
      rail,
      pssElection:isRailBProfile(profile)?(profile.pssElection||STATE.pssElection||"60-40"):(base.pssElection||"60-40"),
      pssProjectionBasis:isRailBProfile(profile)?(profile.pssProjectionBasis||STATE.pssProjectionBasis||"source-825"):normaliseProjectionBasis(base.pssProjectionBasis),
      spend:Math.max(0,Math.round(firstYearPlannedSpend(profile))),
      realReturn:Number(STATE.likely||base.realReturn||.05),
      targetAge:Number(STATE.targetAge||base.targetAge||75),
      homeValue:Number(base.homeValue??500000),
      taxYear:STATE.salaryTaxYear,
      liquidityMonths:STATE.liquidityMonths,
      simulationSeed:STATE.simulationSeed
    };
  }

  function navigationUrl(path){
    const scenario=navigationScenario();
    const params=new URLSearchParams({shared:"1",rail:scenario.rail,pss:scenario.pssElection||"60-40",basis:normaliseProjectionBasis(scenario.pssProjectionBasis),spend:String(scenario.spend),return:String(Number(scenario.realReturn.toFixed(4))),age:String(scenario.targetAge),home:String(Math.round(scenario.homeValue)),taxYear:scenario.taxYear,reserveMonths:String(scenario.liquidityMonths),seed:String(scenario.simulationSeed),theme:STATE.theme});
    return `${path}?${params.toString()}`;
  }
  window.v23NavigationUrl=navigationUrl;

  function updateNavigation(){
    const command=navigationUrl("./");
    const atlas=navigationUrl("./")+"&section=scenario&tool=explore";
    ["v23-command-link","v23-shared-command-link","v23-mobile-command-link"].forEach(id=>{const link=document.getElementById(id);if(link)link.href=command;});
    const atlasLink=document.getElementById("v23-atlas-link");if(atlasLink)atlasLink.href=atlas;
  }

  window.syncV23Navigation=updateNavigation;

  function wireHandoffPreview(){
    const dialog=document.getElementById("v23-handoff-dialog");
    if(!dialog)return;
    const goals=document.getElementById("v23-handoff-goals");
    let destination=null;
    const render=()=>{
      if(!destination)return;
      const plan=navigationScenario();
      let saved=null;
      try{saved=JSON.parse(localStorage.getItem(RETIREMENT_ENGINE.COMMAND_CENTRE_GOALS_STORAGE_KEY)||"null");}catch(e){}
      const age=plan.targetAge;
      const later=RETIREMENT_ENGINE.laterInvestmentCheckAge(goals.checked?STATE.laterCheckAge:saved?.laterCheckAge,age);
      const comparison=flatHandoffComparison({...plan,investmentFloor:goals.checked?getProfile().floor*1000:saved?.investmentFloor});
      const {budget,realReturn,detailed,flat,floor,flatFloor,detailedPass,flatPass}=comparison;
      document.getElementById("v23-handoff-values").textContent=`${fmtFull(budget)} per year flat · ${fmtPctClean(realReturn)} real return · age ${age} · ${salaryYearLabel()} salary comparison.`;
      document.getElementById("v23-handoff-limits").textContent=`V23 sends its first-year planned budget as a flat amount. ${budget!==plan.spend?`The first year is ${fmtFull(plan.spend)}, outside the flat comparison range. The destination uses ${fmtFull(budget)}.`:"Later-year bands, one-offs and the V23 essentials check stay in V23."}`;
      const summary=check=>check.capital===null?"Outside forecast":`${fmtFull(check.capital)} invested · ${fmtFull(Math.max(0,check.planned-check.funded))} spending unfunded${check.openingMiss?` · ${fmtCents(check.oneOffShortfall)} opening expense unpaid`:""}`;
      const why=document.createElement("p");
      why.textContent=`V23 goal ${fmtFull(floor)}${STATE.laterCheckAge===null?"":` · later check at ${STATE.laterCheckAge}`}. Command Centre goal ${fmtFull(flatFloor)}${later===null?"":` · later check at ${later}`}. ${detailed.capital===null?"The detailed projection has no balance at this age.":detailedPass!==flatPass?`The combined verdict changes. ${detailedPass?"V23":"The flat comparison"} pays the full budget every year and reaches its investment goal.`:detailedPass?"Both views pay the full budget and reach their investment goals.":"Both views fall short on spending, investments or both."}`;
      document.getElementById("v23-handoff-comparison").replaceChildren(reportFields([[`V23 at ${age}`,summary(detailed)],[`Flat comparison at ${age}`,summary(flat)]]),why);
      const href=new URL(destination.href);
      if(goals.checked){href.searchParams.set("floor",String(floor));href.searchParams.set("checkAge",later===null?"none":String(later));}
      const open=document.getElementById("v23-handoff-open");
      open.href=href.href;
      open.textContent=destination.id==="v23-atlas-link"?"Open visual explorer":"Open flat comparison";
    };
    goals.addEventListener("change",render);
    document.addEventListener("click",event=>{
      const link=event.target.closest?.("#v23-command-link,#v23-shared-command-link,#v23-mobile-command-link,#v23-atlas-link");
      if(!link||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      destination=link;goals.checked=false;render();
      if(!dialog.open)dialog.showModal();
    });
  }

  function buildMobileCompact(){
    const main=document.querySelector("main");const profile=document.querySelector(".profile-bar");
    if(!main||!profile||document.getElementById("v23-mobile-compactbar"))return;
    const bar=document.createElement("div");bar.id="v23-mobile-compactbar";
    bar.innerHTML=`<div><span>Mobile workbench</span><b id="v23-mobile-summary">Task-focused view</b></div><div class="compact-actions"><a id="v23-mobile-command-link" href="./" class="btn">Summary</a><button class="btn" id="v23-adjust-toggle" type="button" aria-expanded="false">Adjust</button></div>`;
    main.insertBefore(bar,profile);
    const dock=document.createElement("nav");dock.className="v23-mobile-dock";dock.setAttribute("aria-label","V23 mobile tasks");
    const pages=[["executive","Snapshot","Executive summary"],["income","Cashflow","Cashflow"],["montecarlo","Risk","Risk"],["estate","Estate","Estate & tax"],["checklist","Review","Annual review"]];
    const pageHref=page=>{const url=new URL(location.href);url.searchParams.set("page",page);return url.pathname+url.search+url.hash;};
    dock.innerHTML=pages.map(([page,label,title])=>`<a href="${pageHref(page)}" data-v23-page="${page}" aria-controls="page-${page}" aria-label="Open ${title}">${label}</a>`).join("");
    document.body.appendChild(dock);
    const updateDock=page=>{
      const active=String(page||"").replace(/^page-/,"");
      dock.querySelectorAll("a[data-v23-page]").forEach(link=>{const selected=link.dataset.v23Page===active;link.classList.toggle("active",selected);if(selected)link.setAttribute("aria-current","page");else link.removeAttribute("aria-current");});
      const selected=pages.find(([id])=>id===active);const summary=document.getElementById("v23-mobile-summary");if(summary)summary.textContent=selected?`Current view: ${selected[2]}`:"Task-focused view";
    };
    const openMobilePage=page=>{
      if(typeof showPage!=="function"){location.assign(pageHref(page));return;}
      showPage(page);updateDock(page);
      try{history.pushState({v23Page:page},"",pageHref(page));}catch(e){}
      scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
    };
    dock.querySelectorAll("a[data-v23-page]").forEach(link=>link.addEventListener("click",event=>{event.preventDefault();openMobilePage(link.dataset.v23Page);}));
    document.querySelectorAll("nav.side a[data-page]").forEach(link=>link.addEventListener("click",()=>setTimeout(()=>updateDock(link.dataset.page),0)));
    addEventListener("popstate",()=>{const page=initialPageFromQuery().replace(/^page-/,"");if(typeof showPage==="function")showPage(page);updateDock(page);});
    updateDock((typeof currentPage==="string"?currentPage:"executive").replace(/^page-/,""));
    const toggle=document.getElementById("v23-adjust-toggle");
    toggle.addEventListener("click",()=>{
      if(typeof togglePlanControls==="function")togglePlanControls({scroll:true});
    });
    if(matchMedia("(max-width:700px)").matches&&typeof setPlanControlsExpanded==="function")setPlanControlsExpanded(false);
  }

  function start(){
    enhanceRangeControls();
    buildMobileCompact();
    wireHandoffPreview();
    updateNavigation();
    window.addEventListener("robinson-retirement-theme-changed",updateNavigation);
    try{if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});}catch(e){}
    new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1)enhanceRangeControls(node);}))).observe(document.body,{childList:true,subtree:true});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>setTimeout(start,0));else setTimeout(start,0);
})();
