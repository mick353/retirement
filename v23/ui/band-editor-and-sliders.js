/* ========== BAND EDITOR ========== */
function renderBandRows(){
  const container=document.getElementById("band-rows");
  if(!container||STATE.totalSpendTarget!==null||STATE.spendMode!=="fixed")return;
  STATE.gapBands=normaliseGapBands(STATE.gapBands).bands;
  const retirement=getProfile().retireAge;
  if(STATE.gapBands[0]?.age>retirement)STATE.gapBands=operatingBands(STATE.gapBands,retirement);
  const opening=bandForOperatingYear(retirement+1,STATE.gapBands);
  const modeNote=`<div class="note" style="margin-bottom:8px"><b>Your first budget starts at retirement (${retirement}).</b> Edit the amount here. To start a different budget later, add a band. Change retirement age in Profile &amp; PSS. ${opening.age!==retirement?"Earlier settings have been aligned with the first spending year. The model already used this amount from retirement. ":""}Choose a budget basis, then edit the amount. V23 converts the first year when it can. A switch to % draw is capped at 100% of the mandatory draw. The first spending year shown includes the timing of older saved bands.</div>`;
  container.innerHTML=STATE.gapBands.map((b,i)=>{
    if(i<STATE.gapBands.indexOf(opening))return "";
    const unit=b.unit||"dollar";
    const amountLabel=unit==="totalDollar"?"Total spending ($/yr)":unit==="returnPct"?"% of investment earnings":unit==="drawPct"?"% of mandatory draw":"Extra above net PSS ($/yr)";
    return `
    <div class="band-row">
      <div class="band-row-heading">
        <span class="muted smaller" data-band-year="${i}"></span>
        ${b!==opening?`<button class="rm" type="button" data-band-remove="${i}" aria-label="Remove band from age ${b.age}" title="Remove this band" onclick="STATE.gapBands.splice(${i},1);onBandChange()">×</button>`:""}
      </div>
      <label>From age <input type="number" min="${getProfile().retireAge}" max="${lastBandStart(b)}" value="${b===opening?retirement:b.age}" ${b===opening?'readonly aria-label="First budget starts at retirement"':""} data-band-age="${i}"
        aria-describedby="band-age-validation-${i}"></label>
      <label>${amountLabel} <input type="number" min="0" ${unit==="drawPct"?'max="100"':""} step="any" required inputmode="decimal" value="${b.amount}" data-band-amount="${i}"></label>
      <label class="band-basis">Budget basis <select data-band-unit="${i}" aria-describedby="band-conversion-${i}">
        <option value="totalDollar" ${unit==="totalDollar"?"selected":""}>Total spending ($)</option>
        <option value="dollar" ${unit==="dollar"?"selected":""}>Extra above net PSS ($)</option>
        <option value="returnPct" ${unit==="returnPct"?"selected":""}>% return</option>
        <option value="drawPct" ${unit==="drawPct"?"selected":""}>% draw</option>
      </select></label>
      <div class="band-budget-preview" data-band-preview="${i}"></div>
      <div class="band-conversion-note muted smaller" id="band-conversion-${i}" role="status"></div>
    </div>`;
  }).join("");
  container.innerHTML=modeNote+'<div id="band-preset-note" class="note" role="status" hidden></div>'+container.innerHTML;
  container.querySelectorAll("input[data-band-age]").forEach(input=>{
    const index=Number(input.dataset.bandAge);
    input.addEventListener("input",()=>previewBandAge(input,index));
    input.addEventListener("change",()=>previewBandAge(input,index));
    input.addEventListener("blur",()=>commitBandAge(input,index));
  });
  container.querySelectorAll("input[data-band-amount]").forEach(input=>{
    input.addEventListener("change",()=>{
      const index=Number(input.dataset.bandAmount);
      const band=STATE.gapBands[index];
      const value=input.valueAsNumber;
      if(!input.checkValidity()){input.reportValidity();input.value=String(band.amount);return;}
      band.amount=value;
      document.getElementById(`band-conversion-${index}`).textContent="";
      onBandChange({keepFields:true});
    });
    input.addEventListener("keydown",event=>{if(event.key==="Enter")input.blur();});
  });
  container.querySelectorAll("select[data-band-unit]").forEach(select=>{
    select.addEventListener("change",()=>{
      const index=Number(select.dataset.bandUnit);
      convertBandUnit(index,select.value);
      container.querySelector(`[data-band-unit="${index}"]`)?.focus({preventScroll:true});
    });
  });
  updateBandResults();
}

function updateBandResults(){
  const container=document.getElementById("band-rows");
  if(!container?.querySelectorAll||STATE.totalSpendTarget!==null||STATE.spendMode!=="fixed")return;
  const rows=runModel({}).rows.filter(row=>!row.launchSnapshot);
  container.querySelectorAll("[data-band-preview]").forEach(preview=>{
    const index=Number(preview.dataset.bandPreview);
    const band=STATE.gapBands[index];
    if(!band)return;
    const row=rows.find(year=>bandForOperatingYear(year.age,STATE.gapBands)===band);
    container.querySelector(`[data-band-year="${index}"]`).textContent=row?`First spending year ${row.age-1}–${row.age}`:"No active spending years";
    container.querySelector(`[data-band-remove="${index}"]`)?.setAttribute("aria-label",`Remove band from age ${band.age}`);
    if(!row){preview.textContent="The plan has no years using this band.";return;}
    const basis=band.unit==="drawPct"?` · Mandatory draw ${fmtFull(row.mandDraw)}`:band.unit==="returnPct"?` · Positive earnings ${fmtFull(Math.max(0,row.investmentReturn))}`:"";
    const outcome=row.spendingShortfall>=.005?` · ${fmtFull(row.spendingShortfall)} unfunded`:row.pensionSurplus>=.005?` · ${fmtFull(row.pensionSurplus)} pension surplus to Pool C`:"";
    preview.innerHTML=`<b>${fmtFull(row.targetSpend)} planned in year one</b> · ${fmtFull(row.fundedTotalSpend)} funded${basis}${outcome}`;
  });
  const data={labels:rows.map(row=>row.age-1),datasets:[{label:"Planned annual spending",data:rows.map(row=>row.targetSpend),backgroundColor:getThemeColors().acc+"99",borderWidth:0}]};
  const existing=STATE.charts["band-mini-chart"];
  if(existing){existing.data=data;existing.update("none");return;}
  makeChart("band-mini-chart",{type:"bar",data,options:{maintainAspectRatio:false,responsive:true,
    plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>fmtFull(c.parsed.y)+" planned spending"}}},scales:{y:{ticks:{callback:moneyTick}}}}});
}
function onBandChange({keepFields=false}={}){
  const note=document.getElementById("band-preset-note");if(note)note.hidden=true;
  STATE.totalSpendTarget=null;
  STATE.gapBands=normaliseGapBands(STATE.gapBands).bands;
  updateLabels();
  if(!keepFields)renderBandRows();
  rerenderAll();saveState();
}

function wireBandEditor(){
  const spendingForm=document.getElementById("v23-flat-spend-form");
  if(spendingForm)spendingForm.addEventListener("submit",event=>{
    event.preventDefault();
    const input=document.getElementById("v23-flat-spend");
    const amount=input.valueAsNumber;
    if(!Number.isFinite(amount)||amount<0)return;
    setV23FlatSpending(amount);
    updateLabels();rerenderAll();saveState();
  });
  document.getElementById("v23-edit-spending")?.addEventListener("click",openV23SpendingControls);
  const compare=document.getElementById("pc_run");
  if(compare)compare.addEventListener("click",renderPolicyComparator);
  POLICY_INPUT_IDS.forEach(id=>{
    const input=document.getElementById(id);
    input?.addEventListener("input",invalidatePolicyResult);
    input?.addEventListener("change",invalidatePolicyResult);
  });
  const add=document.getElementById("btn-add-band");
  if(add)add.addEventListener("click",()=>{
    const age=nextAvailableBandAge();
    if(age===null){alert(`No unused birthday starts remain between ages ${getProfile().retireAge} and ${BAND_MAX_AGE-1}.`);return;}
    const previous=bandAtAge(age,STATE.gapBands);
    STATE.gapBands.push(previous?.unit==="totalDollar"?{...previous,age,startOnBirthday:true}:{age,amount:20000,unit:"dollar",startOnBirthday:true});onBandChange();
  });
  const reset=document.getElementById("btn-reset-bands");
  if(reset)reset.addEventListener("click",()=>{STATE.gapBands=[...getProfile().defaultGapBands.map(b=>({...b}))];onBandChange();});
  const flat=document.getElementById("btn-band-preset-flat");
  if(flat)flat.addEventListener("click",()=>{STATE.gapBands=[{age:getProfile().retireAge,amount:getProfile().defaultGap,unit:"dollar"}];onBandChange();});
  for(const [preset,amount] of [["ramp",30000],["frontload",40000]]){
    document.getElementById("btn-band-preset-"+preset)?.addEventListener("click",()=>{
      const ra=getProfile().retireAge;
      const bands=[{age:ra,amount,unit:"dollar"},{age:70,amount:24000,unit:"dollar"},{age:80,amount:18000,unit:"dollar"}];
      STATE.gapBands=activePresetBands(bands,ra);
      onBandChange();explainPreset(bands);
    });
  }
  document.querySelectorAll("[data-scenario-preset]").forEach(btn=>btn.addEventListener("click",()=>applyScenarioPreset(btn.dataset.scenarioPreset)));
  renderBandRows();
}

/* ========== SLIDERS ========== */
function validEssentialSpending(value){return Number.isFinite(value)&&value>=0?value:null;}
function wireSliders(){
  for(const [id,,min,max,step] of Object.values(V23_CONTROL_LIMITS)){
    const control=document.getElementById(id);
    if(control)Object.assign(control,{min,max,step});
  }
  const bind=(id,fn)=>{const el=document.getElementById(id);if(!el)return;
    el.addEventListener("input",()=>{fn(el.value);updateLabels();rerenderAll();saveState();});};
  bind("sl_likely",v=>STATE.likely=parseFloat(v)/100);
  bind("sl_vol",v=>STATE.vol=parseFloat(v)/100);
  bind("sl_runs",v=>STATE.runs=parseInt(v));
  bind("sl_targetage",v=>{
    STATE.targetAge=parseInt(v);
    STATE.laterCheckAge=RETIREMENT_ENGINE.laterInvestmentCheckAge(STATE.laterCheckAge,STATE.targetAge);
    document.getElementById("v23_later_check_age").value=STATE.laterCheckAge??"";
  });
  bind("sl_gapgrowth",v=>STATE.gapGrowth=parseFloat(v)/100);
  bind("sl_spendreturn",v=>{STATE.spendReturnPct=parseFloat(v)/100;});
  bind("sl_oo",v=>STATE.oneOff=parseInt(v));
  bind("sl_poolcdrag",v=>STATE.poolCDrag=parseFloat(v)/100);
  const essentials=document.getElementById("v23_essentials");
  essentials?.addEventListener("change",()=>{
    if(!essentials.checkValidity()){
      essentials.reportValidity();
      essentials.value=STATE.essentialSpending??"";
      return;
    }
    STATE.essentialSpending=validEssentialSpending(essentials.valueAsNumber);
    rerenderAll();saveState();
  });
  essentials?.addEventListener("keydown",event=>{if(event.key==="Enter")essentials.blur();});
  document.getElementById("v23-set-essentials")?.addEventListener("click",()=>{
    setPlanControlsExpanded(true);
    essentials?.focus();
  });
  const rw=()=>{updateLabels();rerenderAll();saveState();};
  for(const [id,key] of [["v23_investment_floor","investmentFloor"],["v23_later_check_age","laterCheckAge"],["v23_poolc_reserve","poolCReserve"]]){
    const field=document.getElementById(id);
    field?.addEventListener("change",()=>{
      if(!field.checkValidity()){
        field.reportValidity();
        field.value=STATE[key]??"";
        return;
      }
      STATE[key]=key==="laterCheckAge"?RETIREMENT_ENGINE.laterInvestmentCheckAge(field.valueAsNumber,STATE.targetAge):validEssentialSpending(field.valueAsNumber);
      rw();
    });
    field?.addEventListener("keydown",event=>{if(event.key==="Enter")field.blur();});
  }
  document.getElementById("v23_poolc_oneoffs")?.addEventListener("change",event=>{STATE.useReserveForOneOffs=event.currentTarget.checked;rw();});
  const bw=(id,fn)=>{const el=document.getElementById(id); if(el)el.addEventListener("input",()=>{fn(el.value);rw();});};
  bw("sl_washstart",v=>STATE.wash.startAge=Number(v));
  bw("sl_washamt",  v=>STATE.wash.annual=Number(v));
  bw("sl_washmax",  v=>STATE.wash.maxWashes=Number(v));
  bw("sl_washtgt",  v=>STATE.wash.targetDBT=Number(v));
  bw("sl_washcut",  v=>STATE.wash.cutoffAge=Number(v));
  const _wOn=document.getElementById("sel_washon");
  if(_wOn)_wOn.addEventListener("change",()=>{STATE.wash.enabled=_wOn.value==="1";rw();});
  const _wMe=document.getElementById("sel_washmethod");
  if(_wMe)_wMe.addEventListener("change",()=>{STATE.wash.method=_wMe.value;rw();});
  bind("sl_cpi",v=>STATE.cpi=parseFloat(v));
  bind("sl_cpidur",v=>STATE.cpiDur=parseFloat(v));
  bind("sl_cpiage",v=>STATE.cpiAge=parseFloat(v));
  bind("sl_cpidrag",v=>STATE.cpiDrag=parseFloat(v));
  const spendMode=document.getElementById("sel_spendmode");
  if(spendMode)spendMode.addEventListener("change",()=>setV23SpendingRule(spendMode.value));
  const poolCPolicy=document.getElementById("sel_poolcpolicy");
  if(poolCPolicy)poolCPolicy.addEventListener("change",()=>{STATE.poolCPolicy=normaliseV23PoolCPolicy(poolCPolicy.value);rw();});
  // Scenario comp sliders
  ["sc_sl_ret","sc_sl_gap","sc_sl_vol"].forEach(id=>{
    const el=document.getElementById(id);if(!el)return;
    el.addEventListener("input",()=>{updateLabels();if(currentPage==="page-scencomp")renderScenComp();});
  });
  // ETF sliders
  ["petf_sl_vgs","petf_sl_ndq","petf_sl_tax","petf_sl_yield"].forEach(id=>{
    const el=document.getElementById(id);if(!el)return;
    el.addEventListener("input",()=>{updateLabels();if(currentPage==="page-poolcetf")renderPoolCETF();});
  });
}

function wireIncomeTableMode(){
  document.querySelectorAll("[data-income-table-mode]").forEach(button=>button.addEventListener("click",()=>{
    STATE.incomeTableMode=button.dataset.incomeTableMode==="full"?"full":"essential";
    renderIncome();saveState();
  }));
}
function wireReinvestTableMode(){
  document.querySelectorAll("[data-reinvest-table-mode]").forEach(button=>button.addEventListener("click",()=>{
    STATE.reinvestTableMode=button.dataset.reinvestTableMode==="all"?"all":"key";
    renderReinvest();saveState();
  }));
}

/* ========== NAV ========== */
function wireNav(){
  const menuBtn=document.getElementById("btn-menu");
  document.querySelectorAll("a[data-page]").forEach(link=>{
    if(!link.hasAttribute("href"))link.href=`#${link.dataset.page}`;
    link.addEventListener("click",e=>{
      e.preventDefault();
      showPage(link.dataset.page);
      // Close mobile nav after selecting a page
      document.body.classList.remove("nav-open");
      if(menuBtn){menuBtn.setAttribute("aria-expanded","false");menuBtn.textContent="☰ Menu";}
    });
  });
  // Mobile sidebar toggle — uses body.nav-open per CSS rule
  const sideNav=document.getElementById("side-nav");
  if(menuBtn&&sideNav)menuBtn.addEventListener("click",()=>{
    const open=document.body.classList.toggle("nav-open");
    menuBtn.setAttribute("aria-expanded",open);
    menuBtn.textContent=open?"✕ Close":"☰ Menu";
  });
}
