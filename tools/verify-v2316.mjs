import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Synthetic plans from the December triage. The caller owns a disposable browser
// context. Keep each fixture separate, including when checking either live host.
const shared = { shared: 1, rail: "B", pss: "70-30", basis: "prudent-630", spend: 122000, return: ".05", age: 75, floor: 1200000 };
const button = (root, name) => root.getByRole("button", { name, exact: true });
const show = (page, view) => page.evaluate(id => showPage(id), view);

async function openFresh(page, destination) {
  if (page.url() !== "about:blank") {
    assert.equal(new URL(page.url()).origin, destination.origin);
    await page.evaluate(() => localStorage.clear());
  }
  const response = await page.goto(destination.href, { waitUntil: "domcontentloaded" });
  assert.equal(response?.status(), 200, destination.href);
}

async function edit(page, selector, value, key = "Tab") {
  const field = page.locator(selector);
  await field.fill(String(value));
  await field.press(key);
}

async function expand(page, selector) {
  const toggle = page.locator(selector);
  if (await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
}

async function loadJSON(input, payload) {
  await input.setInputFiles({ name: "synthetic-plan.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(payload)) });
}

async function downloadedText(page, trigger) {
  const download = page.waitForEvent("download");
  await trigger.click();
  return readFile(await (await download).path(), "utf8");
}

async function checkRecords(page) {
  // The pension alone covers essentials, but the budget instruction pays less.
  await expand(page, "#plan-controls-toggle");
  await edit(page, "#v23_essentials", 130000);
  assert.match(await page.locator("#v23-essential-warning").innerText(), /budget below essentials.*\$8,000.*Net PSS alone/is);
  await page.locator("#v23-preview-essentials").click();
  const draft = page.locator("#decision-draft-preview");
  assert.match(await draft.innerText(), /\$130,000/);
  assert.equal(await page.evaluate(() => STATE.totalSpendTarget), 122000);
  await button(draft, "Keep current plan").click();

  const note = "SYNTHETIC RESET NOTE";
  await page.locator("[data-note-key=decisionbrief]").fill(note);
  await show(page, "checklist");
  await page.locator('#checklist_container input[data-id="cl1"]').check();
  await show(page, "saveslots");
  await edit(page, '[aria-label="Scenario slot A name"]', "Synthetic scenario");
  const cards = page.locator("#slot_cards .card");
  await button(cards.first(), "Save current").click();
  const records = () => page.evaluate(() => ({
    name: STATE.slotNames.A, note: STATE.notes.decisionbrief, checked: readChecklist().cl1, saved: getSlot("A")
  }));
  const before = await records();
  assert.equal(before.note, note);
  assert.equal(before.name, "Synthetic scenario");
  assert.equal(before.saved.state.totalSpendTarget, 122000);
  assert.equal(before.checked, true);
  const backup = await page.evaluate(() => settingsExportPayload(false));
  await page.reload();
  assert.deepEqual(await records(), before);
  page.once("dialog", prompt => prompt.dismiss());
  await page.locator("#btn-reset").click();
  assert.deepEqual(await records(), before);
  assert.equal(await page.evaluate(() => STATE.totalSpendTarget), 122000);
  page.once("dialog", prompt => prompt.accept());
  await Promise.all([page.waitForURL(url => !url.searchParams.has("shared")), page.locator("#btn-reset").click()]);
  await page.reload();
  assert.deepEqual(await records(), before);
  assert.equal(await page.evaluate(() => STATE.sharedImport), null);
  assert.equal(await page.evaluate(() => STATE.totalSpendTarget), 110000);
  if (await page.locator("#v23-w-skip").isVisible()) await page.locator("#v23-w-skip").click();
  await page.locator("#btn-recover-v23").click();
  const dialog = page.locator("#v23-import-dialog");
  await button(dialog, "Apply import").click();
  assert.equal(await page.evaluate(() => STATE.totalSpendTarget), 122000);
  assert.deepEqual(await records(), before);

  const active = await page.evaluate(() => captureScenarioState());
  for (const [invalid, reason] of [[{ oneOff: -50000 }, /one-off/i], [{ likely: 3 }, /real return/i]]) {
    await loadJSON(page.locator("#inp-import-settings"), { exportScope: "plan-only", state: { ...active, ...invalid } });
    await page.locator("#v23-import-result").filter({ hasText: reason }).waitFor();
    assert.equal(await dialog.isVisible(), false);
    assert.deepEqual(await page.evaluate(() => captureScenarioState()), active);
  }

  // Mixed, older-only and current-only slots must all stay cleared on reload.
  await page.evaluate(() => {
    const saved = JSON.stringify(getSlot("A"));
    localStorage.setItem(legacySlotKey("A"), saved);
    localStorage.setItem(legacySlotKey("B"), saved);
    localStorage.setItem(slotKey("C"), saved);
    showPage("saveslots");
  });
  assert.deepEqual(await page.evaluate(() => ["A", "B", "C"].map(k => !!getSlot(k))), [true, true, true]);
  for (let i = 0; i < 3; i++) await button(cards.nth(i), "Clear").click();
  await page.reload();
  assert.deepEqual(await page.evaluate(() => settingsExportPayload(false).slots), { A: null, B: null, C: null });
  await show(page, "decisionbrief");
  await page.locator("[data-note-key=decisionbrief]").fill("Edited after backup");
  await show(page, "checklist");
  await page.locator('#checklist_container input[data-id="cl1"]').uncheck();
  await show(page, "saveslots");
  await edit(page, '[aria-label="Scenario slot A name"]', "Temporary rename");
  await loadJSON(page.locator("#inp-import-settings"), backup);
  await button(dialog, "Apply import").click();
  await page.reload();
  const restored = await records();
  assert.equal(restored.name, before.name);
  assert.equal(restored.note, before.note);
  assert.equal(restored.checked, true);
  assert.equal(restored.saved.state.totalSpendTarget, 122000);
}

async function checkHistogram(page, floor, exhausted = false) {
  const { samples, bars, rows } = await page.evaluate(() => ({
    samples: runMC({}).samplesAtTarget,
    bars: Chart.getChart("hist_chart").data.datasets[0].data,
    rows: Array.from(document.querySelectorAll("#hist_tbl tbody tr"), row => Array.from(row.cells, cell => cell.textContent.trim()))
  }));
  assert.equal(samples.length, 500);
  assert.equal(bars.reduce((a, b) => a + b, 0), samples.length);
  if (exhausted) {
    assert.ok(samples.every(n => n === 0));
    assert.deepEqual(bars, [500]);
  }
  const cuts = [...new Set([floor, 1000000, 1500000])].sort((a, b) => a - b);
  const groups = Array.from({ length: cuts.length + 1 }, () => []);
  for (const n of samples) groups[cuts.filter(cut => n >= cut).length].push(n);
  assert.equal(rows.length, groups.length);
  groups.forEach((group, index) => {
    group.sort((a, b) => a - b);
    const n = group.length;
    const mid = Math.floor(n / 2);
    const median = n % 2 ? group[mid] : (group[mid - 1] + group[mid]) / 2;
    const expected = n ? "$" + Math.round(median).toLocaleString("en-US") : "—";
    assert.deepEqual(rows[index].slice(1), [String(n), (100 * n / samples.length).toFixed(1) + "%", expected], rows[index][0]);
  });
}

async function checkSpending(page) {
  await page.locator("#hist_tbl tbody tr").first().waitFor();
  await expand(page, "#plan-controls-toggle");
  await checkHistogram(page, 1200000);
  for (const floor of [500000, 1000000]) {
    await edit(page, "#v23_investment_floor", floor);
    await checkHistogram(page, floor);
  }
  await show(page, "income");
  await edit(page, "#v23-flat-spend", 122410, "Enter");
  const total = await page.locator("#in_tbl tbody tr").last().innerText();
  assert.match(total, /Partly funded/i);
  assert.doesNotMatch(total, /Fully funded/i);
  assert.match(await page.locator("#in_phase_context").innerText(), /\$171/);
  assert.match(await page.locator("#in_phase_guide").innerText(), /99\.9%.*\$170\.74.*age 95/s);
  assert.equal(await page.locator("#in_cards .value").first().innerText(), "$122,405/yr");
  const csv = await downloadedText(page, page.locator("#btn-csv"));
  const [header, ...rows] = csv.trim().split("\n").map(row => row.split(","));
  const unpaid = rows.map(row => Number(row[header.indexOf("Unfunded spending exact ($)")]));
  assert.deepEqual(unpaid.filter(n => n !== 0), [170.74]);
  assert.equal(unpaid.at(-1), 170.74);
  assert.ok(Math.abs(await page.evaluate(() => grossSalaryEquivalent(300000)) - 501641.5094) < .005);

  await page.locator("#sl_targetage").press("End");
  const verdict = page.locator("#v23-spending-verdict");
  assert.match(await verdict.innerText(), /Unpaid to 95\s*\$171.*94–95/is);
  await verdict.locator("summary").click();
  assert.match(await verdict.innerText(), /500 paths.*200 matching paths.*600 paths.*seed/is);
  await verdict.locator('[data-decision-trace-age="95"]').first().click();
  assert.equal(await page.locator("#decision-trace-age").inputValue(), "95");
  assert.match(await page.locator("#decision-trace-results").innerText(), /\$170\.74/);
  await show(page, "income");
  await expand(page, "#plan-controls-toggle");
  await edit(page, "#v23-flat-spend", 300000, "Enter");
  await page.selectOption("#sel_poolcpolicy", "after-abp");
  await page.locator("#sl_oo").press("End");
  await show(page, "histogram");
  await checkHistogram(page, 1000000, true);
}

async function checkAges(page) {
  await expand(page, "#profile-controls-toggle");
  await expand(page, "#plan-controls-toggle");
  for (const [field, n] of Object.entries({ retire: 55, grossPension: 100000, netPension: 90000, lump: 310000, hostplus: 0 })) {
    await edit(page, "#cf_" + field, n);
  }
  await page.selectOption("#sel_spendmode", "fixed");
  await page.locator("#btn-band-preset-ramp").click();
  assert.equal(await page.locator('[data-band-age="0"]').inputValue(), "55");
  await edit(page, '[data-band-age="1"]', 58);
  assert.equal(await page.evaluate(() => STATE.gapBands[1].age), 58);
  await page.reload();
  assert.equal(await page.evaluate(() => STATE.gapBands[1].age), 58);
  await expand(page, "#profile-controls-toggle");
  await expand(page, "#plan-controls-toggle");
  for (const age of [60, 65, 70]) {
    await edit(page, "#cf_retire", age);
    await page.locator("#btn-band-preset-ramp").click();
    const bands = await page.evaluate(() => STATE.gapBands);
    assert.equal(bands[0].age, age);
    assert.equal(bands[0].amount, age === 70 ? 24000 : 30000);
    assert.equal(new Set(bands.map(band => band.age)).size, bands.length);
  }
  assert.match(await page.locator("#band-preset-note").innerText(), /70/);
  await page.locator("#btn-add-band").click();
  await edit(page, '[data-band-age="2"]', 94);
  assert.equal(await page.evaluate(() => STATE.gapBands.at(-1).age), 94);
  assert.equal(await page.locator('[data-band-age="2"]').getAttribute("max"), "94");
  await show(page, "health");
  assert.ok(await page.locator("[data-health=minor]").isDisabled());
  assert.ok(await page.locator("[data-health=ongoing]").isEnabled());
  await show(page, "longevity");
  await page.locator("#v23-btn-guide").click();
  const guide = await page.locator("#v23-guide-body").innerText();
  assert.doesNotMatch(guide, /stricter test/i);
  assert.match(guide, /profile target/i);
  await page.keyboard.press("Escape");
}

async function checkFrontier(page, command) {
  const summary = page.locator(".spending-summary");
  const check160 = async () => {
    const through75 = summary.locator(".spending-check").first();
    await through75.filter({ hasText: "$414,055" }).waitFor();
    assert.deepEqual(await through75.locator("dd").allTextContents(), ["$2,400,000", "$1,985,945", "$414,055", "$717,616"]);
    assert.match(await through75.innerText(), /68–69.*unfunded/is);
    assert.match(await summary.innerText(), /Pool C kept invested/i);
  };
  await command({ section: "overview" });
  await check160();
  const banner = await page.locator(".decision-banner").innerText();
  assert.match(banner, /Requested budget.*Average funded spending.*payroll deductions.*10 September 2026/is);
  assert.doesNotMatch(banner, /uplift|after all expenses/i);

  await command({ tool: "frontier" });
  await check160();
  assert.match(await page.locator(".frontier-point.active.has-shortfall").getAttribute("aria-label"), /68–69/);
  const detail = summary.locator(".spending-year-detail").first();
  await detail.locator("summary").click();
  assert.match(await detail.innerText(), /\$95,434\.30.*unpaid.*age 69/is);
  const changes = page.locator(".spending-tradeoffs");
  await changes.locator("summary").click();
  assert.match(await changes.innerText(), /600 histories.*seed.*Pool C/is);
  const preview = changes.locator("[data-spending-preview]");
  for (const step of [-10000, -5000, 5000, 10000]) {
    await changes.locator('[data-spending-change="' + step + '"]').click();
    assert.match(await preview.innerText(), /600 matching market histories/);
    assert.ok((await preview.locator("h4").first().innerText()).includes((160000 + step).toLocaleString("en-US")));
    await check160();
  }
  assert.equal(await preview.locator("article").count(), 2);
  const first = await preview.locator("article").first().innerText();
  assert.match(first, /age 75.*\$1,968,596.*\$581,404.*\$717,616.*\$717,616.*67–68/is);
  assert.match(await preview.locator("article").last().innerText(), /age 85.*600 matching/is);
  await button(preview, "Cancel preview").click();
  await check160();
  assert.equal(await preview.isVisible(), false);
  await changes.locator('[data-spending-change="10000"]').click();
  await button(preview, "Apply $170,000 budget").click();
  assert.match(await summary.innerText(), /\$170,000.*67–68.*\$581,404/s);
  await command({ tool: "frontier", spend: 300000 });
  await changes.waitFor();
  assert.ok(await changes.locator('[data-spending-change="5000"]').isDisabled());
  assert.match(await page.locator("main").innerText(), /gross equivalent\s+\$501,642/i);
}

async function checkExamples(page, command) {
  await command({ tool: "compare" });
  const cards = page.locator(".compare-cards article");
  await cards.last().waitFor();
  const examples = [[110000, "B"], [130000, "B"], [90000, "A"]];
  const destinations = async () => {
    const links = [];
    assert.equal(await cards.count(), examples.length);
    for (const [i, [spend, rail]] of examples.entries()) {
      const card = cards.nth(i);
      assert.match(await card.locator(".spending-summary").innerText(), /unfunded/i);
      const link = card.getByRole("link", { name: /Preview this example in V23/ });
      const url = new URL(await link.getAttribute("href"), page.url());
      assert.equal(url.searchParams.get("preview"), "1");
      assert.equal(url.searchParams.get("rail"), rail);
      assert.equal(Number(url.searchParams.get("spend")), spend);
      assert.equal(Number(url.searchParams.get("return")), .05);
      assert.equal(Number(url.searchParams.get("age")), 75);
      links.push(url);
    }
    return links;
  };
  const links = await destinations();
  await button(cards.last(), "Use spend & rail").click();
  // Adoption takes us back to Lab. Re-open Compare using the live controls.
  await page.locator(".dated-payment").waitFor();
  await page.getByRole("tab", { name: /^Compare\b/ }).click();
  await cards.last().waitFor();
  await destinations();
  for (const [i, link] of links.entries()) {
    await openFresh(page, link);
    await page.locator("#in_cards .value").first().waitFor();
    assert.deepEqual(await page.evaluate(() => [STATE.totalSpendTarget, STATE.profile === "michael" ? "A" : "B"]), examples[i]);
  }
}

async function checkRisk(page) {
  const funded = page.locator(".risk-checkpoint").first().locator(".metric").filter({ hasText: "Full budget every year" });
  assert.match(await funded.innerText(), /600 of 600/);
  const readout = page.locator(".volume-readout");
  assert.match(await readout.innerText(), /Pool A empty at opening/i);
  assert.doesNotMatch(await readout.innerText(), /broken|failure/i);
  await button(page, "Pool A remaining").click();
  const size = page.viewportSize().width < 760 ? "1,500" : "6,000";
  await page.getByText(new RegExp("Pool A at age 95 selects 0 of " + size + " lines", "i")).waitFor();
  await button(page, "6,000").click();
  await page.getByText(/Pool A at age 95 selects 0 of 6,000 lines/i).waitFor();
  await edit(page, "#cc-risk-essentials", 130000);
  const warning = page.locator(".risk-funding .essentials-warning");
  assert.match(await warning.innerText(), /\$8,000.*net pension alone/is);
  await warning.locator(":scope > details > summary").click();
  assert.match(await warning.locator(".spending-summary").innerText(), /\$130,000.*funded through 95/is);
  assert.match(await funded.innerText(), /600 of 600/);
}

async function checkCalendar(page) {
  await page.locator(".dated-payment > summary").click();
  await page.locator(".payment-calendar-inputs summary").click();
  const payday = page.locator("[name=firstPssPayday]");
  const cash = page.locator("[name=startingCash]");
  await payday.fill("2034-01-05");
  await cash.fill("2500");
  await button(page, "Calculate cash balance").click();
  assert.equal(await payday.inputValue(), "2034-01-05");
  await cash.fill("3500");
  const election = page.locator(".control-panel").getByLabel(/^PSS election/);
  await election.selectOption("100");
  assert.equal(await payday.inputValue(), "2034-01-05");
  assert.equal(await cash.inputValue(), "3500");
  await election.selectOption("70-30");
  await button(page, "Update calendar").click();
  assert.equal(await cash.inputValue(), "3500");

  const review = page.getByRole("dialog", { name: "Review Command Centre settings import" });
  const preview = async (amount, extra = []) => {
    await loadJSON(page.locator(".scenario-actions input[type=file]"), {
      exportScope: "plan-only", calendar: {
        retirementDate: "2033-12-21", abpStart: "2033-12-21", abpOpening: 441674.4, abpAge: 60,
        nextJulyAge: 60, nextJulyBalance: null, firstPssPayday: "2034-01-05",
        cashBridge: { startingCash: 2500, days: 10, events: [amount, ...extra].map(value => ({ kind: "bill", amount: value, date: "2033-12-22" })) }
      }
    });
    await review.waitFor();
  };
  const low = page.locator("#cash-bridge-lowest");
  const apply = () => button(review, "Apply import").click();
  await preview(100);
  await apply();
  assert.match(await low.innerText(), /-\$1,983\.56/);
  await preview(10000);
  const movement = review.locator("tr.settings-change").filter({ hasText: /Cash movement/i }).first();
  assert.match(await movement.innerText(), /bill.*\$100.*\$10,000/is);
  const lowest = review.locator("tr.settings-change").filter({ hasText: "Lowest bank balance" });
  assert.match(await lowest.innerText(), /\$1,983\.56.*\$11,883\.56/s);
  assert.ok(await review.getByText("First negative day", { exact: true }).isVisible());
  await button(review, "Cancel").click();
  assert.match(await low.innerText(), /-\$1,983\.56/);
  // The second matching bill stays unchanged even if its position moves.
  await preview(10000, [100]);
  const changes = review.locator("tr.settings-change").filter({ hasText: /Cash movement/i });
  assert.equal(await changes.count(), 1);
  assert.match(await changes.innerText(), /Added.*\$10,000/is);
  await button(review, "Cancel").click();
  await preview(10000);
  await apply();
  assert.match(await low.innerText(), /-\$11,883\.56/);
  await page.locator("#cc-recovery").click();
  await review.getByText(/Recovery copy from/).waitFor();
  assert.match(await review.innerText(), /\$1,983\.56/);
  await button(review, "Cancel").click();
  await button(page, "Undo import").click();
  assert.match(await low.innerText(), /-\$1,983\.56/);

  await button(page, "Export settings").click();
  const dialog = page.getByRole("dialog", { name: "Export your Command Centre plan" });
  await dialog.getByText("Preview the plan-only file", { exact: true }).click();
  const file = async () => JSON.parse(await dialog.locator("pre").textContent());
  assert.equal((await file()).calendar.cashBridge.events[0].amount, 100);
  await dialog.locator("#cc-omit-calendar").check();
  const share = await file();
  assert.equal(share.exportScope, "plan-only");
  assert.equal(share.calendar, undefined);
  assert.doesNotMatch(JSON.stringify(share), /cashBridge|startingCash|2033-12-22|2034-01-05/);
  assert.deepEqual(JSON.parse(await downloadedText(page, button(dialog, "Download plan only"))), share);
}

export async function verifyV2316(page, base) {
  const start = (file, params) => openFresh(page, new URL(file + "?" + new URLSearchParams({ ...shared, ...params }), base));
  const command = params => start("", { section: "scenario", spend: 160000, floor: 500000, checkAge: 85, ...params });
  await start("deep-model.html", { page: "decisionbrief", pss: "100" });
  await checkRecords(page);
  await start("deep-model.html", { page: "histogram" });
  await checkSpending(page);
  await start("deep-model.html", { page: "income" });
  await checkAges(page);
  await checkFrontier(page, command);
  await checkExamples(page, command);
  await command({ tool: "risk", pss: "100", age: 95, spend: 122000, checkAge: "none" });
  await checkRisk(page);
  await command({ tool: "lab" });
  await checkCalendar(page);
  await command({ section: "review" });
  const actuals = page.locator(".actual-plan-inputs input");
  await actuals.first().waitFor();
  const original = page.viewportSize();
  try {
    for (const width of [320, 340]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(await page.evaluate(w => document.documentElement.scrollWidth <= w, width), "Annual Review fits " + width + "px");
      assert.ok(await actuals.evaluateAll((inputs, w) => inputs.every(node => node.getBoundingClientRect().right <= w), width));
    }
  } finally {
    await page.setViewportSize(original);
    await page.evaluate(() => localStorage.clear());
  }
}
