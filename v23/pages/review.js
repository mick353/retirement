/* ========== RECALIBRATE ========== */
function reviewProjection(profile,point,balances,fixedGap){
  const [startAbp,startAcc,startPoolC]=balances;
  return runModel({
    profile,startAge:point.age,startAbp,startAcc,startPoolC,startHeadroom:point.headroom,oneOff:0,
    ...(fixedGap===null?{budgetYearOffset:point.age-profile.retireAge}:
      {gapBands:makeBandsFromGap(fixedGap,point.age),gapGrowth:0,spendMode:"fixed",totalSpendTarget:null})
  }).rows;
}

function reviewWindow(rows,age,target){
  const start=rows?.find(r=>r.age===age);
  const end=rows?.find(r=>r.age===target);
  if(!start||!end||target<age)return null;
  const years=rows.filter(r=>r.age>age&&r.age<=target);
  const sum=key=>years.reduce((n,row)=>n+row[key],0);
  return {paid:sum("fundedTotalSpend"),planned:sum("targetSpend"),unpaid:sum("spendingShortfall"),
    first:years.find(r=>r.spendingShortfall>=RETIREMENT_ENGINE.FUNDING_TOLERANCE)?.age??null,closing:end.total,years:years.length};
}

function latestReviewSlot(live){
  const list=["A","B","C"].map(slot=>({slot,entry:getSlot(slot)})).filter(item=>item.entry);
  if(!list.length)return {label:"No saved scenario. Save a plan in Scenario save slots to compare later."};
  if(list.some(item=>!Number.isFinite(Date.parse(item.entry.savedAt))))return {label:"A saved date is missing. Check Scenario save slots before comparing."};
  const {slot,entry}=list.sort((a,b)=>Date.parse(b.entry.savedAt)-Date.parse(a.entry.savedAt))[0];
  const label=`Latest saved plan · Slot ${slot} · ${new Date(entry.savedAt).toLocaleString("en-AU")}`;
  try{
    const {state}=prepareV23ImportState(entry.state,live);
    const {profile,sim}=scenarioStateResult(state);
    return {state,profile,rows:sim.rows,label};
  }catch{return {label:label+" · Unable to read this plan. Check its saved settings."};}
}

function renderReviewSheet({age,ageValid,balances,model,recal,fixed,problem}){
  const el=id=>document.getElementById(id);
  const live=captureScenarioState(),p=getProfile(),saved=latestReviewSlot(live),target=live.targetAge;
  const from=ageValid?age:null;
  const windowOf=rows=>reviewWindow(rows,from,target);
  const savedWindow=windowOf(saved.rows),active=windowOf(model),updated=windowOf(recal);
  const old=saved.state,sp=saved.profile,missing="Unavailable",date=el("rc_date").value;
  const statement=from===null?"Check age":`age ${from}`;
  el("rc_reference").textContent=`${saved.label} Statement · ${date||"date not entered"} · ${statement}. Projected spending covers only future years from this age through ${target}, in today's dollars. Opening expenses are shown separately.`;
  const money=v=>Number.isFinite(v)?fmtFull(v):missing;
  const balance=(rows,key)=>money(rows?.find(r=>r.age===from)?.[key]);
  const columns=["Last saved","Current plan","From statement"];
  const comparison=el("rc_compare");
  comparison.replaceChildren();
  const add=(name,a,b,c)=>{
    const row=document.createElement("div");
    row.className="rc-row"+(a!==missing&&a!==b&&name!=="Measure"?" rc-changed":"");
    const heading=document.createElement("b");heading.textContent=name;row.append(heading);
    [a,b,c].forEach((value,index)=>{
      const field=document.createElement("span");field.dataset.column=columns[index];field.textContent=value;row.append(field);
    });
    comparison.append(row);
  };
  add("Measure",...columns);
  const setting=(label,format,actual)=>add(label,old?format(old,sp):missing,format(live,p),actual??"As current");
  setting("Retire / check ages",s=>`${profileForScenario(s).retireAge} / ${s.targetAge}${s.laterCheckAge?" / "+s.laterCheckAge:""}`,statement);
  setting("Pension source",(_,profile)=>openingSourceLabel(profile));
  setting("Net pension / year",(_,profile)=>fmtCents(profile.netPension));
  setting("Budget",spendingRuleLabel,fixed?`Pension + ${money(el("rc_gap").valueAsNumber)}`:"Continue my plan");
  setting("Real return / growth / C drag",s=>[s.likely,s.gapGrowth,s.poolCDrag].map(rate=>fmtPctClean(rate,6)).join(" / "),fixed?"As current, 0% growth":"As current");
  setting("Pool C access",s=>modelledPoolCLabel(s.poolCPolicy,s.poolCReserve));
  setting("Goal",(_,profile)=>money(profile.floor*1000));
  setting("Essentials per year",s=>s.essentialSpending===null?"Unset":money(s.essentialSpending));
  const bill=r=>r?`${money(r.oneOffFunded)} / ${money(r.oneOffShortfall)}`:missing;
  add("One-off paid / unpaid",bill(saved.rows?.[0]),bill(model[0]),"Already reflected");
  ["poolA","poolB","poolC","total"].forEach((key,i)=>{
    const amount=i<3?balances[i]:balances.reduce((sum,x)=>sum+x,0);
    add(["Pool A","Pool B","Pool C","Total"][i]+" · "+statement,balance(saved.rows,key),balance(model,key),
      Number.isFinite(amount)&&amount>=0?money(amount):"Check balances");
  });
  const all=[savedWindow,active,updated];
  const metrics=(name,format)=>add(name,...all.map(w=>w?format(w):missing));
  metrics("Requested",w=>money(w.planned));
  metrics("Paid",w=>money(w.paid));
  metrics("Unpaid",w=>money(w.unpaid));
  metrics("First missed year",w=>w.first?agePeriodLabel(w.first):w.years?"None":"No years");
  metrics(`Invested at ${target}`,w=>money(w.closing));
  const difference=(a,b)=>Math.abs(a-b)<.005?"the same amount":`${fmtCents(Math.abs(a-b))} ${a>b?"more":"less"}`;
  const changes=[];
  if(savedWindow&&active)changes.push(`Compared with the saved plan, current assumptions leave ${difference(active.closing,savedWindow.closing)} invested and ${difference(active.unpaid,savedWindow.unpaid)} unpaid.`);
  if(model[0].oneOffShortfall>=.005)changes.push("The current plan leaves part of the opening bill unpaid. Verify this separately before treating the remaining capital as available.");
  if(problem)changes.push(problem);
  else if(!updated)changes.push("Choose a target age at or after the statement age.");
  else if(!updated.years)changes.push("The checkpoint is the statement balance. There are no spending years to compare.");
  else{
    changes.push(`Using your balances${fixed?" and the fixed gap":""} leaves ${difference(updated.closing,active.closing)} invested and ${difference(updated.unpaid,active.unpaid)} unpaid versus the current plan.`);
    if(updated.first)changes.push(`Cash falls short despite any remaining investments. ${poolCPolicyExplanation()}`);
  }
  el("rc_explain").textContent=changes.join(" ");
  return updated;
}

function printReviewSheet(){
  const copy=document.getElementById("rc_sheet").cloneNode(true);
  copy.id="rc_print_copy";
  const notes=copy.querySelector("#rc_print_note");
  if(document.getElementById("rc_notes").checked){
    const note=String(STATE.notes?.reviewdelta||"").trim();
    notes.textContent=note?`What changed? · ${note.slice(0,240)}${note.length>240?"… (excerpt)":""}`:"No review note entered.";
    notes.hidden=false;
  }
  copy.querySelectorAll("[id]").forEach(node=>node.removeAttribute("id"));
  // Bound unusually long multi-band schedules on the one-page print copy only.
  copy.querySelectorAll(".rc-row span").forEach(field=>{
    if(field.textContent.length>112)field.textContent=field.textContent.slice(0,104)+"… (see plan)";
  });
  document.body.append(copy);document.body.classList.add("rc-print");
  const cleanup=()=>{window.removeEventListener("afterprint",cleanup);copy.remove();document.body.classList.remove("rc-print");};
  window.addEventListener("afterprint",cleanup);setTimeout(cleanup,90000);
  window.print();
}

function renderRecalibrate(){
  const p=getProfile(),el=id=>document.getElementById(id);
  const panel=el("rc_result_panel");if(!panel)return;
  const ageInput=el("rc_age"),age=ageInput.valueAsNumber;
  ageInput.min=p.retireAge;
  const fixed=el("rc_mode").value==="fixed";
  el("rc_gap_label").hidden=!fixed;
  el("rc_age_help").textContent=(fixed
    ?"Fixed gap uses all your net pension plus the amount entered every year. Zero spends the whole pension. This alternative replaces future bands, savings from spending below your pension and budget growth."
    :"Continue my plan keeps future spending rules, growth and pension savings.")
    +` Use a whole age from ${p.retireAge} through 95. Both options keep current Pool C rules and the modelled room for returning money to super at that age. They leave your saved plan alone.`;
  const error=el("rc_error");
  const balances=["rc_poolA","rc_poolB","rc_poolC"].map(id=>el(id).valueAsNumber);
  const gap=el("rc_gap").valueAsNumber;
  const ageValid=Number.isInteger(age)&&ageInput.validity.valid;
  const problem=!ageValid?"Enter a whole age within the retirement forecast.":
    balances.some(value=>!Number.isFinite(value)||value<0)?"Enter all three pool balances. Use zero for an empty pool.":
    fixed&&(!Number.isFinite(gap)||gap<0)?"Enter a non-negative annual spending gap.":"";
  error.textContent=problem;error.hidden=!problem;
  panel.style.display=problem?"none":"block";
  const model=runModel({profile:p}).rows;
  const point=model.find(r=>r.age===age);
  const recal=problem?null:reviewProjection(p,point,balances,fixed?gap:null);
  const checked=renderReviewSheet({age,ageValid,balances,model,recal,fixed,problem});
  if(problem)return;
  const total=recal[0].total,margin=checked?.closing-p.floor*1000;
  const target=STATE.targetAge,base=model.find(r=>r.age===target);
  const card=(label,value,note,tone="")=>`<div class="card ${tone}"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${note}</div></div>`;
  el("rc_cards").innerHTML=[
    card(`Actual vs model at age ${age}`,fmtFull(total-point.total),pctDiff(point.total,total)),
    card("Actual pool total",fmtFull(total),`A ${fmt$(balances[0])} · B ${fmt$(balances[1])} · C ${fmt$(balances[2])}`),
    card(`Recalibrated @${target}`,checked?fmtFull(checked.closing):"—",checked?`Base path ${fmtFull(base.total)}`:`The target age comes before your starting age of ${age}.`),
    card("Floor margin",checked?fmtFull(margin):"—","Investment balance only",margin<0?"warn":""),
    card(`Paid through ${target}`,checked?fmtFull(checked.paid):"—",checked?`${checked.years} spending years`:"Outside forecast"),
    card(`Unpaid through ${target}`,checked?fmtFull(checked.unpaid):"—",checked?.first?`First missed year · ${agePeriodLabel(checked.first)}`:checked?.years?"Budget paid every year":"No spending years",checked?.first?"warn":"")
  ].join("");
  const ages=recal.map(r=>r.age),tc=getThemeColors();
  makeChart("rc_chart",{type:"line",data:{labels:ages,datasets:[
    {label:"Recalibrated total",data:recal.map(r=>r.total),borderColor:tc.good,tension:.2,borderWidth:3},
    {label:"Current model",data:model.filter(r=>r.age>=age).map(r=>r.total),borderColor:tc.acc,borderDash:[4,4],tension:.2},
    {label:"Floor",data:ages.map(()=>p.floor*1000),borderColor:tc.bad,borderDash:[4,4],pointRadius:0}
  ]},options:{maintainAspectRatio:false,responsive:true,interaction:{mode:"index",intersect:false},plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+fmtFull(c.parsed.y)}}},scales:{y:{ticks:{callback:moneyTick}}}}});
  attachMoneyTrail("rc_chart",recal,"Statement projection");
  renderTable("rc_tbl",recal.map(r=>[r.age,fmtFull(r.poolA),fmtFull(r.poolB),fmtFull(r.poolC),fmtFull(r.total),fmtFull(r.targetSpend),fmtFull(r.fundedTotalSpend),fmtFull(r.spendingShortfall)]),["Closing age","Pool A","Pool B","Pool C","Invested","Requested","Paid","Unpaid"]);
}

/* ========== CHECKLIST ========== */
const CHECKLIST_KEY="v23_checklist";
const CHECKLIST_FALLBACK_KEY="v21c1_checklist";
function normaliseChecklist(value){
  return Object.fromEntries(Object.entries(value||{}).filter(([key,done])=>/^cl(?:[1-9]|1[0-8])$/.test(key)&&typeof done==="boolean"));
}
function readChecklist(){
  try{return normaliseChecklist(JSON.parse(localStorage.getItem(CHECKLIST_KEY)||localStorage.getItem(CHECKLIST_FALLBACK_KEY)||"{}"));}
  catch{return{};}
}
function renderChecklist(){
  const stored=readChecklist();
  const items=[
    {id:"cl1",cat:"Pension",text:"Confirm PSS gross pension amount matches latest payslip"},
    {id:"cl2",cat:"Pension",text:"Verify net pension after tax and check marginal rate"},
    {id:"cl3",cat:"Pension",text:"Review CPI indexation applied this financial year"},
    {id:"cl4",cat:"Super",text:"Confirm Hostplus balance in Profile & PSS, or use recorded pool balances in Recalibrate"},
    {id:"cl5",cat:"Super",text:"Check Pool A (ABP) balance and mandatory draw rate"},
    {id:"cl6",cat:"Super",text:"Review Pool B (Accumulation) earnings and tax paid"},
    {id:"cl7",cat:"Tax",text:"Confirm TBC utilisation — no excess transfers"},
    {id:"cl8",cat:"Tax",text:"Review Pool C ETF portfolio — dividends, CGT events"},
    {id:"cl9",cat:"Tax",text:"Submit tax return or confirm lodgement date"},
    {id:"cl10",cat:"Planning",text:"Update gap bands to reflect actual lifestyle spending"},
    {id:"cl11",cat:"Planning",text:"Review and confirm target age assumption"},
    {id:"cl12",cat:"Planning",text:"Run Monte Carlo — inspect simplified success frequencies"},
    {id:"cl13",cat:"Planning",text:"Review estate/bequest assumptions with lawyer/adviser"},
    {id:"cl14",cat:"Planning",text:"Check health insurance premiums and adequacy"},
    {id:"cl15",cat:"Planning",text:"Review beneficiary nominations (super and non-super)"},
    {id:"cl16",cat:"Admin",text:"Update this decision log with any changes made"},
    {id:"cl17",cat:"Admin",text:"File all documents and statements for year just ended"},
    {id:"cl18",cat:"Admin",text:"Schedule next annual review date"}
  ];
  const cats=[...new Set(items.map(i=>i.cat))];
  const done=items.filter(i=>stored[i.id]).length;
  const progress=document.getElementById("checklist_progress");
  if(progress)progress.textContent=`${done} / ${items.length} complete`;
  document.getElementById("checklist_container").innerHTML=cats.map(cat=>`
    <div class="check-group">${cat}</div>
    <div class="checklist">
      ${items.filter(i=>i.cat===cat).map(i=>`
        <label class="check-item ${stored[i.id]?"checked":""}">
          <input type="checkbox" data-id="${i.id}" ${stored[i.id]?"checked":""} onchange="toggleCheck('${i.id}',this.checked)">
          <span class="ci-label">${i.text}</span>
        </label>`).join("")}
    </div>`).join("");
  const reset=document.getElementById("btn-checklist-reset");
  if(reset&&!reset.dataset.wired){reset.dataset.wired="1";reset.addEventListener("click",()=>{localStorage.setItem(CHECKLIST_KEY,"{}");renderChecklist();});}
  const print=document.getElementById("btn-checklist-print");
  if(print&&!print.dataset.wired){print.dataset.wired="1";print.addEventListener("click",()=>window.print());}
}
function toggleCheck(id,val){
  const stored=readChecklist();
  stored[id]=val;localStorage.setItem(CHECKLIST_KEY,JSON.stringify(stored));
  renderChecklist();
  document.querySelector(`#checklist_container input[data-id="${id}"]`)?.focus({preventScroll:true});
}

/* ========== DECISIONS ========== */
function renderDecisions(){
  const p=getProfile();
  const activeBasis=PSS_PROJECTION_BASES[STATE.pssProjectionBasis];
  const tbcAlloc=calcTBCAllocation(p.grossPension,p.lumpSum,p.hostplus,p.tbc);
  document.getElementById("dec_cards").innerHTML=`
    <div class="decision-card"><div class="k">Active PSS election</div><div class="v">${isRailBProfile(p)?(activeBasis.elections[p.pssElection]?.label||"Selected"):"Rail A control"}</div><div class="s">Both provider bases supply four direct options. The prudent 100% option uses its later 9 September source and is not inferred from another estimate.</div></div>
    <div class="decision-card"><div class="k">TBC anchor</div><div class="v">${fmt$(p.tbc)}</div><div class="s">2026-27 indexed planning assumption, all today's dollars.</div></div>
    <div class="decision-card"><div class="k">Pool split (Day 1)</div><div class="v">${fmt$(p.poolA_day1??tbcAlloc.poolA)} / ${fmt$(p.poolB_day1??tbcAlloc.poolB)} / ${fmt$(p.poolC_day1??0)}</div><div class="s">${openingPoolNote(p)}</div></div>
    <div class="decision-card"><div class="k">Current version</div><div class="v">${APP_VERSION}</div><div class="s">Feature-rich dashboard after Codex wiring pass.</div></div>
  `;
  renderTable("dec_tbl",[
    ["Rail B PSS election","Selectable",`Active option: ${isRailBProfile(p)?(activeBasis.elections[p.pssElection]?.label||"selected"):"Rail A control"}. Every available option uses its own direct source values.`,"Compare income, liquidity, TBC, wash capacity and estate results before the retirement election."],
    ["PSS projection basis",activeBasis.label,`${activeBasis.shortLabel}% means fund earnings / salary growth / CPI before retirement. The site return is separate and starts after retirement.`,activeBasis.key==="prudent-630"?"All four elections verified; prudent 100% uses the later 9 September source.":"All four elections verified."],
    ["$2.1M TBC anchor","Current assumption","Used as 2026-27 real-dollar planning anchor.","Review annually against ATO indexation and personal cap rules."],
    ["Pool C external ETF",openingSourceLabel(p),`Pool C opens at ${fmt$(p.poolC_day1??0)}. NCC wash controls begin at age ${p.washAge??61}; surplus draws continue to externalise.`,"Review ETF drag and tax assumptions annually."],
    ["Dynamic target age","Added in v17C","Shows how results change from age 70-90.","Use for adviser-style sensitivity reviews."],
    ["Annual recalibration","Added in v17C","Actual balances can be compared against the model path.","Run after new statements or major market moves."]
  ],["Decision","Status","Rationale","Review trigger"]);
  renderTable("change_tbl",[
    ["v23.17","Dec 2026","Review handoffs, restore plan history, reconcile annual cash flow and compare like-for-like market paths."],
    ["v23.16","Dec 2026","Plan recovery, investment distribution, funding checks, early retirement bands and health timing."],
    ["v23.15","Nov 2026","Minimum investment verdict, first-shortfall histories, import review and undo, and Command Centre cash timing."],
    ["v23.14","Nov 2026","Updated the on-site guide, control instructions and reading examples."],
    ["v23.13","Nov 2026","Added a shared investment goal, an optional later spending check, a capped Pool C draw and plan-only exports."],
    ["v23.12","Nov 2026","The Decision Brief can compare and apply drafts, trace annual cash flows, and identify plans in settings exports and print."],
    ["v23.11.2","Nov 2026","The Decision Brief heading and small result details are easier to read in both themes."],
    ["v23.11.1","Nov 2026","Offline navigation opens the saved Decision Brief on both hosts."],
    ["v23.11","Nov 2026","Decision Brief combines essential spending, planned spending and investment balances. Risk tests spending on the same paths, old policy results are hidden after edits, and trigger statuses agree across views."],
    ["v23.10.2","Nov 2026","Spending-band controls fit their fields, budget-basis changes apply immediately, and lifestyle phases show annual funded amounts and what each percentage is based on."],
    ["v23.10.1","Nov 2026","The Decision Brief now follows the active PSS election and shows the plan’s funding and capital floor checks."],
    ["v23.10","Nov 2026","Aligned the spending averages, fixed age-band conversions and the policy comparator, protected source figures from unsupported retirement dates, and reconciled the PSS-source tax shown in Wash and Estate."],
    ["v23.9","Sep 2026","Added an opt-in closed-loop adaptive spending comparison to the V23 Guardrail page. It uses explicit essential spending, paired return paths, election semantics and configurable age-75/85 investment checks; the active plan remains advisory."],
    ["v23.8","Sep 2026","Activated the direct prudent-basis 100% pension estimate from the 9 September CSC source, preserving its own $162,485.36 FAS and no-lump/TBC treatment. Added the latest 9 September payroll evidence without mixing payroll cashflow with provider retirement outputs."],
    ["v23.7","Sep 2026","Added an explicit Pool C spending policy (preserve, or use only after Pools A and B), with ledger-level withdrawals, shortfall protection, reinvestment reconciliation and CSV/state persistence. Profile and plan controls now collapse to live summaries; the lifestyle table defaults to an essential view with full accounting available on demand; chart keyboard labels describe the visible series."],
    ["v23.6","Sep 2026","Replaced the easily misread funded-gap-versus-minimum ratios in the lifestyle table with Target funded, Mandatory used and Gap ÷ portfolio earnings. Added plain-English funding conclusions and repeated the active PSS option, CSC provider basis and post-retirement real return beside the results."],
    ["v23.4","Sep 2026","Activated the direct 6% fund / 5% salary / 3% CPI CSC estimates for 60/40, 65/35 and 70/30, including the separate $162,380.20 FAS and source-specific tax components. The unavailable 100% option remains gated; shared-state schema advanced to v7."],
    ["v23.3","Sep 2026","Added a governed PSS projection-basis layer across V23, shared links, local persistence, audit and AI context. The current 8.2% / 5% / 2.5% source set remains active; the 6% / 5% / 3% sensitivity is visible but source-gated so pension, lump and tax components can never be inferred or mixed silently."],
    ["v23.2","Sep 2026","Four source-backed Rail B PSS elections added across the complete model. Imported spending is treated as total net spending: when PSS exceeds the target, the excess routes to Pool C. PSS washes use each iEstimator's actual original-lump components and stop at the source limit; 100% pension has no PSS wash."],
    ["v23","Jul 2026","New spend mode \u2014 Override: % of mandatory drawdown. The gap becomes a percentage of the compulsory ABP minimum draw, so it can never exceed that minimum and no voluntary extra Pool A draw occurs at any setting; the unspent remainder routes to Pool C. A matching % draw age-band unit is added. The existing return-based override is renamed % of investment earnings: the two denominators differ (earnings run about 1.72x the mandatory draw at 6.5%). The income chart gains a max-without-extra-draw ceiling line (PSS + mandatory draw). Extra-draw series and columns relabelled Pool B \u2192 Pool A, because extraDraw is funded from Pool A while Pool B holds $0 throughout the projection. DBT taxable share corrected to 70.97%. Guide system, assumptions ledger and spend-mode affordances added."],
    ["v20","Jun 2026","V5.0 alignment: Day 1 balances updated (Pool A $840,887, Pool B $0, Pool C $51,362); Pool C drag corrected to 0.35%; wash strategy status display; localStorage keys bumped to v20_state; all engine start values, display cards, audit table, recalibrate defaults updated."],
    ["v19","Jun 2026","Deep QA/version bump: chart focus now opens only by double-click or keyboard, pop-up readout is opaque/high-contrast, save slots correctly label global % of positive-return spending, reduced-motion support and small accessibility fixes added."],
    ["v18C-fixed1","Jun 2026","Estate & DBT page rebuilt: chart now shows a realistic mid-case vs worst-case ceiling band (not a single misleading line); cards labelled '(max tax)' to flag worst-case framing; added a visible four-factor caveats block (spouse exemption, tax-free component, CGT on gain only with cost-base transfer, late-life withdrawal). Realistic-case columns added to the key-ages table."],
    ["v18C-fixed","Jun 2026","Audit fixes: pre-60 tracker calendar-anchored phase ages (Phase 2 @52.6, Phase 3 @54.25); estate DBT card corrected (was showing CGT cost as a saving) with honest Pool C death-tax framing; income chart/table now include Pool A supplemental draws (above mandatory minimum); CPI shock draws extra during pension lag year; health page scenario selector wired; checklist styling repaired; CSV export adds draw decomposition columns."],
    ["v17C","Jun 2026","Dynamic target age, histogram, survival curve, waterfall, donuts, CSV, scenario comparison, Pool C ETF, recalibration, checklist, DBT estate analysis. Codex repaired wiring in place."],
    ["v16","Jun 2026","Executive summary, assumption audit, decision log, print mode, v16 state isolation, mobile menu retained."],
    ["v15","Jun 2026","Retractable mobile menu and $2.1M today's-dollar TBC anchor."],
    ["V3 workbook","May 2026","Canonical spreadsheet with formula-driven TBC allocation and Pool C correction."]
  ],["Version","Date","Change"]);
}
