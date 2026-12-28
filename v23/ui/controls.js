/* ========== LABELS UPDATE ========== */
function updateLabels(){
  const p=getProfile();
  const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
  const flatSpend=STATE.totalSpendTarget!==null;
  const spendRule=flatSpend?"flatTotal":STATE.spendMode;
  const percentSpend=spendRule==="returnPct"||spendRule==="drawPct";
  const modeSelect=document.getElementById("sel_spendmode");
  if(modeSelect)modeSelect.value=spendRule;
  const show=(id,visible)=>{const el=document.getElementById(id);if(el)el.hidden=!visible;};
  show("v23-flat-spend-form",flatSpend);
  show("v23-age-band-editor",spendRule==="fixed");
  show("v23-spend-percentage",percentSpend);
  show("v23-spend-percentage-detail",percentSpend);
  const spendingInput=document.getElementById("v23-flat-spend");
  if(flatSpend&&spendingInput!==document.activeElement&&spendingInput)spendingInput.value=String(STATE.totalSpendTarget);
  if(flatSpend){
    const difference=p.netPension-STATE.totalSpendTarget;
    const cashflow=difference>0?`${fmtFull(difference)} of net PSS goes to Pool C`
      : difference<0?`${fmtFull(-difference)} is the gap for your investments to fund`:"Net PSS covers the budget exactly";
    set("v23-flat-spend-detail",`First year in today’s dollars: net PSS ${fmtFull(p.netPension)}. ${cashflow}.`);
  }
  set("lbl-likely",realReturnPercent(STATE.likely)+"%");
  set("lbl-vol",(STATE.vol*100).toFixed(0)+"%");
  set("lbl-runs",STATE.runs);
  set("lbl-targetage","Age "+STATE.targetAge);
  set("lbl-investment-floor",fmtFull(p.floor*1000));
  const floorInput=document.getElementById("v23_investment_floor");
  if(floorInput)floorInput.placeholder=String(PROFILES[STATE.profile].floor*1000);
  set("v23-investment-floor-note",`Minimum balance across Pools A, B and C, excluding the home. Clear this field to use the profile default of ${fmtFull(PROFILES[STATE.profile].floor*1000)}.`);
  const checkAge=document.getElementById("v23_later_check_age");
  if(checkAge){checkAge.min=String(STATE.targetAge+1);checkAge.disabled=STATE.targetAge>=95;}
  set("v23-later-check-note",STATE.targetAge===95?"Age 95 is the last year modelled.":`Optional. Choose an age from ${STATE.targetAge+1} to 95 to check spending and investments again.`);
  set("lbl-gapgrowth",fmtPctClean(STATE.gapGrowth));
  set("lbl-gapgrowth-basis",flatSpend?"Total spending growth above inflation":spendRule==="fixed"&&hasTotalSpendingBands(STATE.gapBands)?"Dollar budget growth above inflation":"Spending gap growth above inflation");
  const _W=STATE.wash||{};
  set("lbl-washon",_W.enabled?"On":"Off");
  set("lbl-washstart","Age "+_W.startAge);
  set("lbl-washamt",fmtFull(_W.annual));
  set("lbl-washmax",String(Math.min(_W.maxWashes,p.washMax??_W.maxWashes)));
  set("lbl-washtgt",fmtFull(_W.targetDBT));
  set("lbl-washcut","Age "+_W.cutoffAge);
  set("lbl-washmethod",_W.method==="merged"?"Merged (inefficient)":"Separate interests");
  const _wo=document.getElementById("sel_washon"); if(_wo)_wo.value=_W.enabled?"1":"0";
  const _wm=document.getElementById("sel_washmethod"); if(_wm)_wm.value=_W.method;
  const _ws=document.getElementById("sl_washstart"); if(_ws)_ws.value=_W.startAge;
  const _wa=document.getElementById("sl_washamt"); if(_wa)_wa.value=_W.annual;
  const _wx=document.getElementById("sl_washmax"); if(_wx)_wx.value=_W.maxWashes;
  const _wt=document.getElementById("sl_washtgt"); if(_wt)_wt.value=_W.targetDBT;
  const _wc=document.getElementById("sl_washcut"); if(_wc)_wc.value=_W.cutoffAge;
  const noPssWash=Number(p.washSourceGross??p.lumpSum??0)<=0;
  [_wo,_ws,_wa,_wx,_wt,_wc,_wm].forEach(control=>{if(control)control.disabled=noPssWash;});
  set("lbl-spendmode",flatSpend?fmtFull(STATE.totalSpendTarget)+"/yr":STATE.spendMode==="returnPct"?"% earnings":(STATE.spendMode==="drawPct"?"% draw":"Age bands"));
  set("lbl-spendbasis",STATE.spendMode==="returnPct"?"Spend % of annual investment earnings":(STATE.spendMode==="drawPct"?"Spend % of mandatory drawdown":"Spend % (override slider — inactive)"));
  set("lbl-spendreturn",fmtPctClean(STATE.spendReturnPct,0));
  set("lbl-oo",STATE.oneOff%1000?fmtFull(STATE.oneOff):"$"+(STATE.oneOff/1000).toFixed(0)+"k");
  const oneOffNote=document.getElementById("one-off-funding-note");
  if(oneOffNote){
    oneOffNote.hidden=STATE.oneOff<=0;
    if(!oneOffNote.hidden){
      const payment=runModel({profile:p,endAge:p.retireAge}).rows[0];
      oneOffNote.textContent=`${fmtFull(payment.oneOffFunded)} funded at retirement · ${fmtFull(payment.oneOffShortfall)} unfunded under the selected Pool C policy.`;
    }
  }
  set("lbl-poolcdrag",fmtPctClean(STATE.poolCDrag,2));
  set("lbl-poolcpolicy",STATE.poolCPolicy==="above-reserve"?"Limit withdrawals":STATE.poolCPolicy==="after-abp"?"Use after A/B":"Preserve");
  show("v23-poolc-reserve-fields",STATE.poolCPolicy==="above-reserve");
  set("poolc-policy-note",poolCPolicyExplanation());
  const planRuleLabel=flatSpend
    ? "Annual spending budget"
    : STATE.spendMode==="fixed"?"Annual gap by age band":"Active annual gap rule";
  const planRuleSummary=flatSpend
    ? v23TotalSpendLabel()
    : STATE.spendMode==="returnPct"
    ? `${fmtPctClean(STATE.spendReturnPct,0)} of positive investment earnings`
    : STATE.spendMode==="drawPct"
    ? `${fmtPctClean(STATE.spendReturnPct,0)} of the mandatory ABP draw`
    : bandsToString(STATE.gapBands);
  const planRuleContext=flatSpend?"Total spending active":STATE.spendMode==="fixed"?"Age bands active":"Percentage rule active";
  set("plan-control-rule-label",planRuleLabel);
  set("lbl-gap-summary",planRuleSummary);
  set("plan-control-context",`${planRuleContext} · ${fmtPctClean(STATE.likely,6)} real return · ${fmtFull(p.floor*1000)} goal at age ${STATE.targetAge}${STATE.laterCheckAge===null?"":` and ${STATE.laterCheckAge}`} · ${modelledPoolCLabel(STATE.poolCPolicy,STATE.poolCReserve)}`);
  set("lbl-cpi",STATE.cpi+"%");
  set("lbl-cpidur",STATE.cpiDur+" yrs");
  set("lbl-cpiage","age "+STATE.cpiAge);
  set("lbl-cpidrag",STATE.cpiDrag+"%");
  const spendNote=document.getElementById("spend-mode-note");
  if(spendNote){
    spendNote.innerHTML=STATE.spendMode==="returnPct"
      ? `<b>Override — % of investment EARNINGS:</b> gap above PSS = ${fmtPctClean(STATE.spendReturnPct,0)} of each year’s positive investment earnings (Pool A + Pool C). Earnings exceed the mandatory draw at typical returns, so a high % <b>can</b> push spending past the ABP minimum and pull a voluntary extra draw from Pool A. Negative-return years give a $0 gap. Age-band rows are saved but ignored.`
      : (STATE.spendMode==="drawPct"
      ? `<b>Override — % of MANDATORY DRAWDOWN:</b> gap above PSS = ${fmtPctClean(STATE.spendReturnPct,0)} of the compulsory ABP minimum draw at that age. Spending can <b>never</b> exceed the mandatory draw, so there is <b>no extra Pool A draw at any setting</b> — the unspent remainder routes to Pool C. 100% = spend the entire compulsory draw, $0 to Pool C. Age-band rows are saved but ignored.`
      : `<b>Age-band mode:</b> each age range sets its own rule. <span class="kbd">$ pa</span> = fixed dollar gap · <span class="kbd">% return</span> = that % of positive investment earnings · <span class="kbd">% draw</span> = that % of the mandatory ABP draw (never exceeds it).`);
  }
  // Scenario comp labels
  const scSlRet=document.getElementById("sc_sl_ret");
  const scSlGap=document.getElementById("sc_sl_gap");
  const scSlVol=document.getElementById("sc_sl_vol");
  if(scSlRet)set("sc_lbl_ret",(parseFloat(scSlRet.value)).toFixed(1)+"%");
  if(scSlGap)set("sc_lbl_gap","$"+(parseInt(scSlGap.value)/1000).toFixed(0)+"k pa");
  if(scSlVol)set("sc_lbl_vol",parseFloat(scSlVol.value).toFixed(0)+"%");
  // ETF labels
  const pVgs=document.getElementById("petf_sl_vgs");
  const pNdq=document.getElementById("petf_sl_ndq");
  const pTax=document.getElementById("petf_sl_tax");
  const pYld=document.getElementById("petf_sl_yield");
  if(pVgs)set("petf_lbl_vgs",parseFloat(pVgs.value).toFixed(2)+"%");
  if(pNdq)set("petf_lbl_ndq",parseFloat(pNdq.value).toFixed(2)+"%");
  if(pTax)set("petf_lbl_tax",parseInt(pTax.value)+"%");
  if(pYld)set("petf_lbl_yield",parseInt(pYld.value)+"%");
  // Profile summary bar
  const customFigures=Boolean(p.customInputs);
  const inputStatus=document.getElementById("profile-input-status");
  if(inputStatus){
    inputStatus.textContent=p.pendingRetireAge?`Age ${p.pendingRetireAge} pending`:customFigures?"Custom figures active":"Source figures active";
    inputStatus.classList.toggle("is-custom",customFigures);
  }
  const resetCustom=document.getElementById("reset-custom-profile");
  if(resetCustom)resetCustom.disabled=!customFigures;
  const ps=document.getElementById("profile-summary");
  if(ps){
    const al=calcTBCAllocation(p.grossPension,p.lumpSum,p.hostplus,p.tbc);
    const pa=p.poolA_day1??al.poolA;const pb=p.poolB_day1??al.poolB;const pc=p.poolC_day1??0;
    ps.innerHTML=`Net PSS <strong>${fmtCents(p.netPension)}/yr</strong> | Gross PSS <strong>${fmtCents(p.grossPension)}/yr</strong> | Lump sum <strong>$${p.lumpSum.toLocaleString()}</strong> | Pool A <strong>$${pa.toLocaleString()}</strong> | Pool B <strong>$${pb.toLocaleString()}</strong> | Pool C <strong>$${pc.toLocaleString()}</strong> | TBC <strong>$${p.tbc.toLocaleString()}</strong>`;
    const status=document.getElementById("custom-profile-status");
    if(status)status.textContent=p.pendingRetireAge
      ?`Age ${p.pendingRetireAge} is pending. The forecast still starts at age ${p.retireAge} with the source opening figures. Enter gross and net PSS, lump sum and accessible Hostplus for the requested age. For an age below 60, enter $0 accessible Hostplus. V23 cannot model a later release of Hostplus in this age sensitivity.`
      :customFigures?`Hostplus at retirement ${fmtFull(p.hostplus)}. Combined opening investments ${fmtFull(pa+pb+pc)}. ${p.retireAge!==60?"This projection uses your custom opening estimates for that age. ":""}Reset custom figures restores the selected source figures and keeps your spending plan.`
      :"Edit an opening assumption and press Tab or Enter to update V23. To use a different retirement age, enter pension, lump sum and accessible Hostplus estimates for that age.";
  }
  const basis=PSS_PROJECTION_BASES[STATE.pssProjectionBasis];
  document.querySelectorAll("[data-pss-election]").forEach(button=>{
    const option=basis.elections[button.dataset.pssElection];
    button.disabled=!option;button.setAttribute("aria-disabled",String(!option));
    button.classList.toggle("active",isRailBProfile(p)&&button.dataset.pssElection===p.pssElection);
    const label=button.dataset.pssElection==="100"?"100% pension":button.dataset.pssElection.replace("-"," / ");
    button.textContent=option?label:`${label} · source required`;
  });
  const basisCurrent=document.getElementById("pss-basis-current");
  if(basisCurrent){basisCurrent.classList.toggle("active",STATE.pssProjectionBasis==="source-825");basisCurrent.setAttribute("aria-pressed",String(STATE.pssProjectionBasis==="source-825"));}
  const basisPrudent=document.getElementById("pss-basis-prudent");
  if(basisPrudent){basisPrudent.classList.toggle("active",STATE.pssProjectionBasis==="prudent-630");basisPrudent.setAttribute("aria-pressed",String(STATE.pssProjectionBasis==="prudent-630"));}
  const basisBoundary=document.getElementById("pss-basis-boundary");
  if(basisBoundary)basisBoundary.innerHTML=`<span><b>CSC before retirement</b>${basis.shortLabel}% · ${fmtPct(basis.realFundEarnings,2)} real fund equivalent</span><i>→</i><span><b>Retirement-day opening</b>PSS pension, lump and tax components</span><i>→</i><span><b>V23 after retirement</b>${fmtPct(STATE.likely)} real · every output updates</span>`;
  const electionSummary=document.getElementById("pss-election-summary");
  if(electionSummary){
    const e=basis.elections[p.pssElection];
    electionSummary.innerHTML=isRailBProfile(p)&&e
      ? `<b>${e.label} ${p.customInputs?"source with custom inputs":"active"} · ${basis.shortLabel}:</b> net PSS ${fmtFull(p.netPension)} p.a. · lump ${fmtFull(p.lumpSum)} · ${p.customLumpWithoutComponents?"wash unavailable for unsourced lump":`${p.washMax} source-limited wash cycle${p.washMax===1?"":"s"}`}${p.tbcExcess>0?` · ${fmtFull(p.tbcExcess)} DB special-value excess over the modelled cap`:` · ${fmtFull(p.tbcHeadroom)} Pool A limit after the $5k planning buffer`}`
      : `<b>${STATE.profile==="custom"?"Custom inputs based on Rail A.":"Rail A control active."}</b> Choose a Rail B election above to load its PSS estimate.`;
  }
  const planCopy=document.getElementById("v23-plan-authority-copy");
  const planBasis=document.getElementById("v23-plan-authority-basis");
  if(planCopy){
    planCopy.textContent=STATE.totalSpendTarget!==null&&STATE.totalSpendTarget!==undefined
      ? `${v23TotalSpendLabel()}; V23 derives the annual PSS gap or surplus.`
      : (STATE.spendMode==="fixed"
        ? `Active age bands: ${bandsToString(STATE.gapBands)} per year.`
        : `${STATE.spendMode==="returnPct"?"Investment-earnings":"Mandatory-draw"} override active at ${fmtPctClean(STATE.spendReturnPct,0)}; saved age bands are temporarily ignored.`);
  }
  if(planBasis)planBasis.textContent=`Active V23 basis: ${fmtPct(STATE.likely)} post-retirement real return · target age ${STATE.targetAge}. Command Centre and its visual explorer use a flat-spending comparison, not this age-band schedule.`;
  syncSharedV23Banner();
  window.syncV23Navigation?.();
  window.syncV23SpendControls?.();
  window.syncV23AssumptionLedger?.();
}

function applyStateToInputs(){
  const set=(id,v)=>{
    const el=document.getElementById(id);if(!el)return;
    const numeric=Number(v);
    el.value=Number.isFinite(numeric)&&!Number.isInteger(numeric)
      ? numeric.toFixed(2).replace(/\.00$/,"").replace(/(\.\d)0$/,"$1")
      : v;
  };
  const likely=document.getElementById("sl_likely");
  if(likely)likely.value=Number((STATE.likely*100).toFixed(6));
  set("sl_vol",(STATE.vol*100).toFixed(0));
  set("sl_runs",STATE.runs);
  set("v23_essentials",STATE.essentialSpending??"");
  set("v23_investment_floor",STATE.investmentFloor??"");
  set("v23_later_check_age",STATE.laterCheckAge??"");
  set("v23_poolc_reserve",STATE.poolCReserve??"");
  const reserveOneOffs=document.getElementById("v23_poolc_oneoffs");
  if(reserveOneOffs)reserveOneOffs.checked=STATE.useReserveForOneOffs;
  set("sl_targetage",STATE.targetAge);
  set("sl_gapgrowth",Number((STATE.gapGrowth*100).toFixed(1)));
  set("sel_spendmode",STATE.totalSpendTarget===null?STATE.spendMode:"flatTotal");
  set("sel_poolcpolicy",STATE.poolCPolicy);
  set("sl_spendreturn",Math.round(STATE.spendReturnPct*100));
  set("sl_oo",STATE.oneOff);
  set("sl_poolcdrag",Number((STATE.poolCDrag*100).toFixed(2)));
  set("sl_cpi",STATE.cpi);
  set("sl_cpidur",STATE.cpiDur);
  set("sl_cpiage",STATE.cpiAge);
  set("sl_cpidrag",STATE.cpiDrag);
  document.documentElement.setAttribute("data-theme",STATE.theme||"dark");
  const themeBtn=document.getElementById("btn-theme");
  if(themeBtn)themeBtn.textContent=(STATE.theme||"dark")==="dark"?"☀ Light":"🌙 Dark";
  document.querySelectorAll("[data-profile]").forEach(b=>b.classList.toggle("active",b.dataset.profile===STATE.profile));
  const cf=document.getElementById("customForm");
  if(cf)cf.classList.toggle("show",STATE.profile==="custom");
  if(STATE.profile==="custom"){
    const p=PROFILES[STATE.profile];
    for(const [id,key] of Object.entries(V23_CUSTOM_FIELDS)){
      set(id,p.pendingRetireAge?(p.customInputs?.[key]??p[key]):p[key]);
    }
  }
  if(typeof queueMicrotask==="function")queueMicrotask(()=>window.syncV23PrecisionControls?.());
  else window.syncV23PrecisionControls?.();
}
