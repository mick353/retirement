import assert from "node:assert/strict";

// Run before the fixed-gap checks in the existing isolated edge-case journey.
export async function verifyV2317Review(page) {
  const el = id => page.locator("#" + id);
  const original = await page.evaluate(() => captureScenarioState());
  assert.equal(await el("rc_mode").inputValue(), "plan");
  assert.match(await el("rc_error").innerText(), /all three pool balances/);
  assert.equal(await el("rc_result_panel").isVisible(), false);
  assert.equal(await el("rc_gap").isVisible(), false);
  await el("rc_age").fill("60");
  await el("rc_poolA").fill("840887");
  await el("rc_poolB").fill("0");
  await el("rc_poolC").fill("51362");
  assert.equal(await el("rc_result_panel").isVisible(), true);
  assert.match(await el("rc_compare").innerText(), /Unpaid.*First missed year/s);
  assert.match(await el("rc_reference").innerText(), /Latest saved plan|No saved scenario/);
  await el("rc_poolC").fill("");
  assert.equal(await el("rc_result_panel").isVisible(), false, "Missing balances cancel stale projections");
  await el("rc_poolC").fill("51362");

  // Compare the displayed chart and the same annual row on the detail page.
  const expected = await page.evaluate(() => Chart.getChart("rc_chart").data.datasets[0].data[8]);
  await page.locator("#rc_chart-trail [data-trail-age]").selectOption("68");
  await page.locator("#rc_chart-trail button").click();
  assert.match(await el("decision-trace-label").innerText(), /Statement projection.*age 67 to 68/i);
  const figures = await page.locator("#decision-trace-results").evaluate(root => Object.fromEntries(
    Array.from(root.querySelectorAll("dt"), term => [term.innerText, term.nextElementSibling.innerText])
  ));
  assert.ok(Math.abs(Number(figures["Closing investments"].replace(/[$,]/g, "")) - expected) < .006);
  assert.equal(figures["Cash flow reconciliation difference"], "$0.00");
  assert.ok(figures["Opening Pool A"]);
  assert.ok(figures["Transfer from Pool A above its ceiling to Pool C"]);
  await page.evaluate(() => showPage("recalibrate"));

  // Exercise only this printout, preserving the platform's print handler and all notes.
  const copies = await page.evaluate(() => {
    const print = window.print, notes = STATE.notes, captured = [];
    try {
      STATE.notes = { ...notes, reviewdelta: "Private review test", decisions: "Unrelated test note" };
      window.print = () => {
        captured.push(document.getElementById("rc_print_copy").textContent);
        window.dispatchEvent(new Event("afterprint"));
      };
      for (const checked of [false, true]) {
        document.getElementById("rc_notes").checked = checked;
        document.getElementById("rc_print").click();
      }
    } finally {
      window.print = print;
      STATE.notes = notes;
      document.getElementById("rc_notes").checked = false;
    }
    return captured;
  });
  assert.equal(copies.length, 2);
  assert.match(copies[0], /Annual review/);
  assert.doesNotMatch(copies[0], /Private review test|Unrelated test note/);
  assert.match(copies[1], /Private review test/);
  assert.doesNotMatch(copies[1], /Unrelated test note/);
  assert.equal(await el("rc_print_copy").count(), 0);
  assert.deepEqual(await page.evaluate(() => captureScenarioState()), original);

  await el("rc_mode").selectOption("fixed");
  assert.equal(await el("rc_gap").isVisible(), true);
  assert.equal(await el("rc_result_panel").isVisible(), false, "Blank fixed gaps require an explicit choice");
}
