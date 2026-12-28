import assert from "node:assert/strict";

const plan = "deep-model.html?page=income&shared=1&rail=B&basis=prudent-630&pss=70-30&age=75&floor=500000&checkAge=85&return=.065&spend=";
const load = (p, base, path) => p.goto(new URL(path,base).href,{waitUntil:"domcontentloaded"});
const clean = async (p,base) => {
  await p.evaluate(()=>{localStorage.clear();localStorage.setItem("v23_welcome","done");});
  await load(p,base,plan+122000);
  await p.locator("#in_cards .value").first().waitFor();
};
const upload=(p,data)=>p.locator("#inp-import-settings").setInputFiles({
  name:"qa.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))
});
const applyFile=p=>p.locator('#v23-import-dialog button[value="apply"]').click();
const change=async(p,changes)=>{
  const state=await p.evaluate(()=>captureScenarioState());
  await upload(p,{state:{...state,...changes},exportScope:"plan-only"});
  await applyFile(p);
};
const show=(p,id)=>p.evaluate(id=>showPage(id),id);
const saved=p=>p.evaluate(()=>Object.fromEntries(["v23_4_state","v23_plan_history","robinson-retirement-shared-scenario","v23_previous_change","v23_slot_A"].map(k=>[k,localStorage.getItem(k)])));

export async function checkHandoff(p,base){
  await clean(p,base);
  await change(p,{oneOff:400000,poolCPolicy:"after-abp",totalSpendTarget:143000});
  await p.evaluate(()=>setSlot("A"));
  await load(p,base,"?section=scenario&tool=compare&shared=1&rail=B&pss=70-30&basis=prudent-630&age=75&return=.05&spend=160000");
  const link=p.locator(".compare-cards article").last().getByRole("link",{name:/Preview this example/});
  await link.waitFor();
  const before=await saved(p);
  assert.equal(JSON.parse(before["robinson-retirement-shared-scenario"]).spend,160000);
  const url=new URL(await link.getAttribute("href"),p.url());
  const tabEvent=p.waitForEvent("popup");
  await link.click();
  const tab=await tabEvent;
  await tab.locator("#v23-handoff-review").waitFor();
  if(p.viewportSize().width<680)assert.ok(await tab.locator("#v23-draft-table").evaluate(t=>t.scrollWidth<=t.parentElement.clientWidth+1));
  await tab.reload({waitUntil:"domcontentloaded"});
  await tab.locator("#v23-handoff-review").waitFor();
  await tab.close();
  assert.deepEqual(await saved(p),before,"Preview, refresh and close leave both plans and saved data intact");
  await load(p,base,url);
  assert.match(await p.locator("#v23-draft-table").innerText(),/400,000/);
  await Promise.all([p.waitForURL(u=>!u.searchParams.has("preview")),p.locator("#v23-cancel-draft").click()]);
  assert.equal(await p.evaluate(()=>STATE.totalSpendTarget),143000);
  assert.deepEqual(await saved(p),before);
  await load(p,base,plan+160000);
  await Promise.all([p.waitForURL(u=>!u.searchParams.has("shared")),p.locator("#v23-keep-local").click()]);
  assert.match(await p.locator("#v23-shared-title").textContent(),/retained V23/);
  assert.deepEqual(await p.evaluate(()=>[STATE.oneOff,STATE.poolCPolicy,STATE.totalSpendTarget]),[400000,"after-abp",160000]);
  await load(p,base,url);
  await Promise.all([p.waitForURL(u=>!u.searchParams.has("shared")),p.locator("#v23-apply-aligned").click()]);
  assert.deepEqual(await p.evaluate(()=>[STATE.profile,STATE.totalSpendTarget,STATE.oneOff,STATE.poolCPolicy]),["michael",90000,0,"preserve"]);
  assert.equal((await saved(p))["robinson-retirement-shared-scenario"],before["robinson-retirement-shared-scenario"]);
  await p.evaluate(()=>{STATE.notes.decisionbrief="later edit";saveState();});
  await p.locator("#btn-v23-history").click();
  await p.locator("#v23-history-items button").first().click();
  await applyFile(p);
  assert.deepEqual(await p.evaluate(()=>[STATE.totalSpendTarget,STATE.oneOff,STATE.notes.decisionbrief]),[160000,400000,"later edit"]);
  await load(p,base,url);
  await p.locator("#v23-use-command").click();
  await p.locator(".shared-plan-controls").first().waitFor();
  assert.equal(JSON.parse((await saved(p))["robinson-retirement-shared-scenario"]).spend,90000);
  assert.equal(JSON.parse((await saved(p)).v23_4_state).totalSpendTarget,160000);
}

export async function checkSlots(p,base){
  await clean(p,base);
  const empty=await p.evaluate(()=>settingsExportPayload(false));
  await change(p,{totalSpendTarget:178000});
  await p.evaluate(()=>{renameSlot("A","Named plan");setSlot("A");localStorage.setItem(legacySlotKey("A"),JSON.stringify(getSlot("A")));});
  const pair=()=>p.evaluate(()=>[STATE.slotNames.A,getSlot("A")?.state.totalSpendTarget??null]);
  for(const choice of ["keep","replace"]){
    await upload(p,empty);
    await p.getByLabel("Import scenario A").selectOption(choice);
    await applyFile(p);
    assert.deepEqual(await pair(),choice==="keep"?["Named plan",178000]:["Scenario A",null]);
  }
  await load(p,base,"deep-model.html?page=saveslots");
  assert.deepEqual(await pair(),["Scenario A",null]);
  await p.locator("#btn-recover-v23").click();await applyFile(p);
  assert.deepEqual(await pair(),["Named plan",178000]);
  await upload(p,{...empty,slots:{B:null}});await applyFile(p);
  assert.deepEqual(await pair(),["Named plan",178000]);
}

export async function verifyV2317(page,base){
  await checkHandoff(page,base);
  await checkSlots(page,base);
  await checkMoney(page,base);
  await checkExplorer(page,base);
}
export async function checkMoney(p,base){
  await clean(p,base);
  await change(p,{totalSpendTarget:null,spendMode:"fixed",gapBands:[{age:67,unit:"totalDollar",amount:140000,startOnBirthday:true}]});
  await p.locator("#plan-controls-toggle").click();
  const first=p.locator('[data-band-age="0"]');
  assert.equal(await first.inputValue(),"60");
  assert.equal(await first.isEditable(),false);
  assert.match(await p.locator("#lbl-gap-summary").textContent(),/60.*140/);
  await clean(p,base);
  await show(p,"reinvest");
  assert.match(await p.locator("#ri_tbl").innerText(),/2,143\.14/);
  const downloaded=p.waitForEvent("download");
  await p.locator("#btn-csv").click();
  const csv=await (await downloaded).createReadStream();
  let text="";for await(const chunk of csv)text+=chunk.toString();
  const [header,,year]=text.split(/\r?\n/).map(row=>row.split(","));
  for(const [label,expected] of [["Pool A ceiling transfer exact ($)",2143.14],["Total to Pool C exact ($)",2143.14],["Closing Pool C exact ($)",387376.19]])
    assert.equal(Number(year[header.indexOf(label)]),expected,label);
  await change(p,{oneOff:190000,essentialSpending:100000});
  await show(p,"guardrails");
  const set=async(id,val)=>{await p.locator(id).fill(String(val));await p.locator(id).press("Tab");};
  await p.selectOption("#pc_election","100");await set("#pc_essential",100000);await set("#pc_runs",12);
  await p.selectOption("#pc_75_kind","hard");await set("#pc_75_amount",500000);
  await p.locator("#pc_run").click();
  const rows=await p.locator("#pc_opening tbody tr").allInnerTexts();
  assert.equal(rows.length,4);
  for(const row of rows.slice(2))assert.match(row,/190,000.*\$0.*190,000.*Unpaid expense/i);
  await change(p,{pssElection:"100",targetAge:85,laterCheckAge:null});
  await show(p,"triggers");
  assert.doesNotMatch(await p.locator("#trigger_tbl tr").filter({hasText:"Lifestyle release"}).innerText(),/\bActive\b/i);
  await change(p,{targetAge:95,oneOff:0,vol:.20,runs:100});
  await show(p,"montecarlo");
  const median=await p.evaluate(()=>Chart.getChart("mc_chart").data.datasets.find(d=>d.label.includes("P50")).data.at(-1));
  assert.equal(Math.round(median),2677552);
  await show(p,"histogram");assert.match(await p.locator("#hist_cards").innerText(),/Median\s+\$2\.68M/i);
  await change(p,{targetAge:75});await show(p,"sequence");
  assert.match(await p.locator("#sq_note").innerText(),/same 15 annual returns/);
  await change(p,{pssElection:"70-30",gapBands:[{age:60,unit:"returnPct",amount:110,startOnBirthday:true}],spendMode:"fixed",totalSpendTarget:null,poolCPolicy:"after-abp",poolCDrag:.015,investmentFloor:740000});
  await show(p,"breakeven");
  assert.match(await p.locator("#be_cards .card").first().innerText(),/740,000.*% to .*%/s);
  await change(p,{spendMode:"drawPct",spendReturnPct:.50});
  await show(p,"guardrails");await p.selectOption("#pc_basis","gap");await p.selectOption("#pc_election","same");
  await set("#pc_essential",80000);await set("#pc_runs",12);await p.locator("#pc_run").click();
  assert.match(await p.locator("#pc_status").innerText(),/Comparison complete/);
  await change(p,{targetAge:80,totalSpendTarget:122000,spendMode:"fixed",customProfileInputs:{retireAge:70,grossPension:100000,netPension:90000,lumpSum:310000,hostplus:0},cpiAge:63,cpiDur:3});
  await show(p,"twopool");assert.match(await p.locator("#tpCards").innerText(),/Pool A @70/i);
  assert.equal(await p.locator("#donut_80").count(),1);
  // renderTwoPool creates the canvases synchronously and draws on the next task.
  const donuts=p.locator("#donut_row canvas");
  assert.deepEqual(await donuts.evaluateAll(cs=>cs.map(c=>c.id)),["donut_80"]);
  assert.match(await p.locator("#donut_row").innerText(),/Age 90.*No investments left/s);
  await p.waitForFunction(id=>{
    const chart=Chart.getChart(id);
    return chart && chart.canvas===document.getElementById(id) && chart.width>0 && chart.height>0;
  },"donut_80",{timeout:5000});
  await show(p,"cpishock");assert.match(await p.locator("#cp_interval").innerText(),/No shock applied/);
}
export async function checkExplorer(p,base){
  await clean(p,base);
  const scenario=(tool,spend,pss="70-30",rate=".05")=>load(p,base,"?section=scenario&tool="+tool+"&shared=1&rail=B&pss="+pss+"&basis=prudent-630&age=75&return="+rate+"&spend="+spend);
  const frame=p.frameLocator(".integrated-explorer iframe").first();
  const el=s=>frame.locator(s);
  await scenario("frontier",170000);
  await el("#spendDeltaDetail").filter({hasText:/17,349/}).waitFor();
  assert.match(await el("#spendDeltaDetail").innerText(),/actually paid.*17,349.*unpaid.*167,349/);
  await scenario("frontier",76000);await el("#spendDeltaDetail").filter({hasText:/minimum annual budget/}).waitFor();
  await scenario("explore",160000,"100");
  await el('[data-visual-mode="sunburst"]').click();
  await el("#estateLegend").waitFor();
  assert.ok(await el("#estateLegend").evaluate(legend=>legend.getBoundingClientRect().top>=document.getElementById("visualCanvas").getBoundingClientRect().bottom-1));
  await el("#visualAgeRange").press("Home");
  assert.match(await el("#visualInspectorDraw").innerText(),/^\$0\b/);
  await el("#visualAgeRange").press("ArrowRight");
  assert.match(await el("#visualInspectorUnpaid").innerText(),/24,424/);
  await el("#visualCompareRail").click();
  for(const view of ["sunburst","waterfall","orbit","river","horizon","table"]){
    await el('[data-visual-mode="'+view+'"]').click();
    const readout=await el("#visualRailComparison").innerText();
    assert.match(readout,/Rail A.*invested/is);assert.match(readout,/Rail B.*invested/is);
  }
  const table=await el("#visualTableWrap").innerText();
  await el("#visualCompareRail").click();assert.notEqual(await el("#visualTableWrap").innerText(),table);
  await scenario("explore",160000,"70-30",".052534");
  await p.getByText("Return comparison",{exact:true}).first().click();
  // The iframe can expose the canvas before its trailing Chart.js script loads.
  const canvas=el("#capitalChart");
  await canvas.waitFor();
  const active=await canvas.evaluate(async c=>{
    const deadline=performance.now()+10000;
    while(performance.now()<deadline){
      const chart=globalThis.Chart?.getChart(c);
      if(chart?.canvas===c && c.isConnected && chart.width>0 && chart.height>0){
        return chart.data.datasets.filter(x=>/active/.test(x.label)).length;
      }
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
    throw new Error("Return comparison chart did not render on the visible canvas");
  });
  assert.equal(active,1);
}
