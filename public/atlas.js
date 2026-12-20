(function () {
  "use strict";

  const TBC = 2_100_000;
  const TSB_BUFFER = 5_000;
  const HOME_FLOOR = 500_000;
  const GROSS_ESTATE_FLOOR = 1_000_000;
  const WASH_AMOUNT = 130_000;
  const MAX_FLAT_SPEND = 300_000;
  const THEME_STORAGE_KEY = "robinson-retirement-theme";
  const retirementEngine = globalThis.RetirementEngine;
  if (!retirementEngine) throw new Error("The canonical retirement engine did not load");
  const POOL_C_DRAG = retirementEngine.POOL_C_MODELLED_DRAG;

  const PSS_ELECTIONS = {
    "60-40": { key: "60-40", label: "60% pension / 40% lump", pensionPercent: 60, lumpPercent: 40, fas: 168_256.05, grossPension: 91_776.03, netPension: 86_240.18, netPensionPf: 3_316.93, lumpSum: 673_024.21, lumpTaxFree: 160_278.23, lumpTaxableTaxed: 512_745.98, lumpTaxableUntaxed: 0 },
    "65-35": { key: "65-35", label: "65% pension / 35% lump", pensionPercent: 65, lumpPercent: 35, fas: 168_256.05, grossPension: 99_424.03, netPension: 93_888.34, netPensionPf: 3_611.09, lumpSum: 588_896.19, lumpTaxFree: 140_243.46, lumpTaxableTaxed: 448_652.73, lumpTaxableUntaxed: 0 },
    "70-30": { key: "70-30", label: "70% pension / 30% lump", pensionPercent: 70, lumpPercent: 30, fas: 168_256.05, grossPension: 107_072.03, netPension: 101_536.24, netPensionPf: 3_905.24, lumpSum: 504_768.16, lumpTaxFree: 120_208.67, lumpTaxableTaxed: 384_559.49, lumpTaxableUntaxed: 0 },
    "100": { key: "100", label: "100% pension / no lump", pensionPercent: 100, lumpPercent: 0, fas: 168_256.05, grossPension: 152_960.05, netPension: 143_104.26, netPensionPf: 5_504.01, lumpSum: 0, lumpTaxFree: 0, lumpTaxableTaxed: 0, lumpTaxableUntaxed: 0 },
  };
  const PSS_PRUDENT_ELECTIONS = {
    "60-40": { key: "60-40", label: "60% pension / 40% lump", pensionPercent: 60, lumpPercent: 40, fas: 162_380.20, grossPension: 88_571.01, netPension: 80_672.54, netPensionPf: 3_102.79, lumpSum: 649_520.78, lumpTaxFree: 177_975.75, lumpTaxableTaxed: 471_545.03, lumpTaxableUntaxed: 0, source: "00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026-diffCPIandReturns-60-40.pdf" },
    "65-35": { key: "65-35", label: "65% pension / 35% lump", pensionPercent: 65, lumpPercent: 35, fas: 162_380.20, grossPension: 95_951.93, netPension: 88_053.42, netPensionPf: 3_386.67, lumpSum: 568_330.69, lumpTaxFree: 155_728.77, lumpTaxableTaxed: 412_601.91, lumpTaxableUntaxed: 0, source: "00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026-diffCPIandReturns-65-35.pdf" },
    "70-30": { key: "70-30", label: "70% pension / 30% lump", pensionPercent: 70, lumpPercent: 30, fas: 162_380.20, grossPension: 103_332.85, netPension: 95_434.30, netPensionPf: 3_670.55, lumpSum: 487_140.59, lumpTaxFree: 133_481.80, lumpTaxableTaxed: 353_658.78, lumpTaxableUntaxed: 0, source: "00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026-diffCPIandReturns-70-30.pdf" },
    "100": { key: "100", label: "100% pension / no lump", pensionPercent: 100, lumpPercent: 0, fas: 162_485.36, grossPension: 147_713.96, netPension: 135_575.70, netPensionPf: 5_214.45, lumpSum: 0, lumpTaxFree: 0, lumpTaxableTaxed: 0, lumpTaxableUntaxed: 0, source: "00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator 2026Aug29_100--6-5-3.pdf" },
  };

  const PSS_PROJECTION_BASES = {
    "source-825": { key: "source-825", label: "Current CSC source basis", shortLabel: "8.2 / 5 / 2.5", fundEarnings: .082, salaryGrowth: .05, cpi: .025, realFundEarnings: 1.082 / 1.025 - 1, realSalaryGrowth: 1.05 / 1.025 - 1, sourceStatus: "source-backed", sourceDate: "1 September 2026", elections: PSS_ELECTIONS },
    "prudent-630": { key: "prudent-630", label: "Prudent sensitivity basis", shortLabel: "6 / 5 / 3", fundEarnings: .06, salaryGrowth: .05, cpi: .03, realFundEarnings: 1.06 / 1.03 - 1, realSalaryGrowth: 1.05 / 1.03 - 1, sourceStatus: "source-backed", sourceDate: "1 and 9 September 2026", elections: PSS_PRUDENT_ELECTIONS },
  };

  function normaliseProjectionBasis(value) {
    return retirementEngine.normaliseProjectionBasis(value);
  }

  function normaliseElectionForBasis(basisKey, value) {
    return retirementEngine.normaliseElectionForBasis(basisKey, value);
  }

  function railBForElection(electionKey, basisKey = "source-825") {
    const engine = retirementEngine.railBOpeningPosition(electionKey, basisKey);
    return {
      key: "B", electionKey: engine.key, electionLabel: engine.label,
      title: `Rail B — ${engine.label}`, short: `Spending frontier · ${engine.label}`,
      source: engine.source,
      purpose: `Tests the selected ${engine.basisLabel.toLowerCase()} election against spending, TBC, drawdown, tax and estate objectives.`,
      fas: engine.fas, grossPension: engine.grossPension, netPension: engine.netPension,
      lumpSum: engine.lumpSum, hostplus: engine.hostplus, capital: engine.capital, dbSpecialValue: engine.dbSpecialValue, poolA: engine.poolA, poolC: engine.poolC,
      pensionPercent: engine.pensionPercent, lumpPercent: engine.lumpPercent,
      lumpTaxFree: engine.lumpTaxFree, lumpTaxableTaxed: engine.lumpTaxableTaxed, lumpTaxableUntaxed: engine.lumpTaxableUntaxed,
      tbcHeadroom: engine.tbcHeadroom, tbcExcess: engine.tbcExcess, washTaxableShare: engine.washTaxableShare,
      washEvidence: engine.washEvidence,
      taxStatus: engine.lumpSum > 0 ? "Direct CSC component evidence" : "No PSS lump wash",
    };
  }

  const RAILS = {
    A: {
      key: "A",
      title: "Rail A — conservative wealth benchmark",
      short: "Conservative wealth / investment benchmark",
      source: "March iEstimator · V5/V23 control",
      purpose: "Preserves the March/V5 control baseline for investment-only wealth benchmarks and the canonical NCC-wash mechanics research.",
      fas: 143_700.42,
      grossPension: 78_382.04,
      netPension: 76_041.68,
      lumpSum: 574_801.66,
      hostplus: 317_447.66,
      capital: 892_249.32,
      dbSpecialValue: 1_254_112.64,
      poolA: 840_887.36,
      poolC: 51_361.96,
      electionKey: "rail-a", electionLabel: "March 2026 60/40 control", pensionPercent: 60, lumpPercent: 40,
      lumpTaxFree: 141_581.47,
      lumpTaxableTaxed: 433_220.20,
      lumpTaxableUntaxed: 0,
      tbcHeadroom: 845_887.36,
      tbcExcess: 0,
      washTaxableShare: 433_220.20 / 574_801.66,
      washEvidence: "Direct March 2026 CSC split: 75.37% taxable-taxed, 24.63% tax-free and 0% untaxed. Washing is limited to the original PSS lump; Hostplus components remain unresolved.",
      taxStatus: "Direct March CSC component evidence",
    },
    B: railBForElection("60-40"),
  };

  function washOutcome(rail, cycles, annualAmount = WASH_AMOUNT) {
    return retirementEngine.calculateWashOutcome(rail, cycles, annualAmount);
  }

  const $ = (id) => document.getElementById(id);
  const money0 = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
  const money2 = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const compact = (value) => value >= 1_000_000 ? `$${(value / 1_000_000).toFixed(2)}m` : `$${Math.round(value / 1_000).toLocaleString("en-AU")}k`;
  const pct = (value, digits = 1) => `${(value * 100).toFixed(digits)}%`;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const normaliseTheme = (value) => value === "dark" || value === "light" ? value : null;
  const activeTheme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";

  const params = new URLSearchParams(location.search);
  const embedded = typeof window !== "undefined" && params.get("embedded") === "1" && window.parent !== window;
  const embedPanel = params.get("panel") || "studio";
  const sendHost = (message) => { if (embedded) window.parent.postMessage({channel:"retirement-explorer-v1",...message},location.origin); };
  const parsedReturn = Number(params.get("return"));
  const parsedElection = Object.hasOwn(PSS_ELECTIONS, params.get("pss")) ? params.get("pss") : "70-30";
  const parsedBasis = normaliseProjectionBasis(params.get("basis"));
  const state = {
    rail: params.get("rail") === "A" ? "A" : "B",
    pssElection: normaliseElectionForBasis(parsedBasis, parsedElection),
    pssProjectionBasis: parsedBasis,
    spend: clamp(Number(params.get("spend")) || 110_000, 76_000, MAX_FLAT_SPEND),
    realReturn: clamp(Number.isFinite(parsedReturn) && parsedReturn > 0 ? parsedReturn : 0.05, 0.02, 0.075),
    targetAge: clamp(Number(params.get("age")) || 75, 70, 95),
    home: clamp(Number(params.get("home")) || HOME_FLOOR, 300_000, 1_000_000),
    taxYear: params.get("taxYear") === "2027-28" ? "2027-28" : "2026-27",
    liquidityMonths: clamp(Number(params.get("reserveMonths")) || 12, 0, 24),
    simulationSeed: clamp(Number(params.get("seed")) || 20260814, 1, 2_147_483_647),
    selectedIncomeAge: 61,
    selectedCapitalAge: clamp(Number(params.get("age")) || 75, 60, 95),
    inspectionAge: clamp(Number(params.get("age")) || 75, 60, 95),
    washCycles: 6,
    visualMode: ["horizon", "river", "orbit", "waterfall", "sunburst", "table"].includes(params.get("view")) ? params.get("view") : "horizon",
    visualPerspective: true,
    compareRail: false,
  };

  let charts = { income: null, capital: null, frontier: null };
  let activeVisualLedger = [];
  let visualGeometry = null;
  let visualPointerDown = false;
  let visualPlayTimer = null;
  let toastTimer;

  function incomeTax(gross, taxYear = state.taxYear) {
    const lowerRate = taxYear === "2027-28" ? 0.14 : 0.15;
    let tax = 0;
    if (gross > 18_200) tax += (Math.min(gross, 45_000) - 18_200) * lowerRate;
    if (gross > 45_000) tax += (Math.min(gross, 135_000) - 45_000) * 0.30;
    if (gross > 135_000) tax += (Math.min(gross, 190_000) - 135_000) * 0.37;
    if (gross > 190_000) tax += (gross - 190_000) * 0.45;
    return Math.max(0, tax);
  }

  function salaryNet(gross, taxYear = state.taxYear) {
    return gross - incomeTax(gross, taxYear) - gross * 0.02;
  }

  function grossForNet(target, taxYear = state.taxYear) {
    let low = target;
    let high = Math.max(500_000, target);
    while (salaryNet(high, taxYear) < target) high *= 2;
    for (let index = 0; index < 70; index += 1) {
      const midpoint = (low + high) / 2;
      if (salaryNet(midpoint, taxYear) < target) low = midpoint;
      else high = midpoint;
    }
    return high;
  }

  function operationalLedger(rail, spend, realReturn) {
    return retirementEngine.calculateFlatRetirementLedger({
      poolA: rail.poolA, poolC: rail.poolC, netPension: rail.netPension,
      spend, realReturn, poolCDrag: POOL_C_DRAG, startAge: 60, endAge: 95,
    }).map((row) => ({
      year: row.isOpening ? "2033 launch" : `${2033 + row.age - 60}-${String(34 + row.age - 60).slice(-2)}`,
      age: row.age, pension: row.pension,
      openingA: row.openingPoolA, openingC: row.openingPoolC,
      poolA: row.poolA, poolC: row.poolC, mandatory: row.mandatoryDraw,
      draw: row.draw, spend: row.spend, fundedSpend: row.fundedSpend,
      shortfall: row.shortfall, reinvestment: row.reinvestment,
      externalTaxDrag: row.externalTaxDrag, netIncome: row.netIncome,
      grossEquivalent: row.isOpening ? 0 : grossForNet(row.netIncome),
      ending: row.ending,
    }));
  }

  function endingAt(rail, spend, realReturn, age) {
    return operationalLedger(rail, spend, realReturn).find((row) => row.age === age)?.ending ?? rail.capital;
  }

  function rowAt(ledger, age) {
    return ledger.find((row) => row.age === age) || ledger[ledger.length - 1];
  }

  function currentRail() {
    return state.rail === "A" ? RAILS.A : railBForElection(state.pssElection, state.pssProjectionBasis);
  }

  function scenarioQuery() {
    const query = new URLSearchParams({
      shared: "1",
      rail: state.rail,
      pss: state.pssElection,
      basis: state.pssProjectionBasis,
      spend: String(Math.round(state.spend)),
      return: String(state.realReturn),
      age: String(state.targetAge),
      home: String(Math.round(state.home)),
      taxYear: state.taxYear,
      reserveMonths: String(state.liquidityMonths),
      seed: String(state.simulationSeed),
      view: state.visualMode,
      theme: activeTheme(),
    });
    return query.toString();
  }

  function persistScenario() {
    if (embedded) return; // Command Centre alone owns scenario storage and its URL.
    const payload = { version: 7, defaultsVersion: 2, updatedAt: new Date().toISOString(), rail: state.rail, pssElection: state.pssElection, pssProjectionBasis: state.pssProjectionBasis, spend: state.spend, realReturn: state.realReturn, targetAge: state.targetAge, homeValue: state.home, taxYear: state.taxYear, liquidityMonths: state.liquidityMonths, simulationSeed: state.simulationSeed };
    try { localStorage.setItem("robinson-retirement-shared-scenario", JSON.stringify(payload)); } catch { /* device-local convenience only */ }
    history.replaceState(null, "", `${location.pathname}?${scenarioQuery()}${location.hash}`);
    const v23 = `./deep-model.html?${scenarioQuery()}`;
    $("headerV23").href = v23;
    $("v23Link").href = v23;
    document.querySelectorAll('[data-target="v23"]').forEach((link) => { link.href = v23; });
    const command = `./?${scenarioQuery()}`;
    $("commandLink").href = command;
    document.querySelectorAll('[data-target="command"]').forEach((link) => { link.href = command; });
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    $("toast").textContent = message;
    $("toast").classList.add("show");
    toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2200);
  }

  function chartTheme() {
    const style = getComputedStyle(document.documentElement);
    return {
      text: style.getPropertyValue("--muted").trim(),
      line: style.getPropertyValue("--line").trim(),
      blue: style.getPropertyValue("--blue").trim(),
      green: style.getPropertyValue("--green").trim(),
      amber: style.getPropertyValue("--amber").trim(),
      violet: style.getPropertyValue("--violet").trim(),
      danger: style.getPropertyValue("--danger").trim(),
    };
  }

  function baseChartOptions(onClick) {
    const colors = chartTheme();
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      animation: { duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300 },
      onClick,
      plugins: {
        legend: { position: "bottom", labels: { color: colors.text, usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 18, font: { size: 10, weight: 700 } } },
        tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${money0.format(context.parsed.y)}` } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: colors.text, maxTicksLimit: 9, font: { size: 10, weight: 700 } } },
        y: { beginAtZero: true, grid: { color: colors.line }, ticks: { color: colors.text, callback: (value) => compact(Number(value)), font: { size: 10, weight: 700 } } },
      },
    };
  }

  function chartIndex(chart, event, elements) {
    if (elements.length) return elements[0].index;
    const point = Chart.helpers.getRelativePosition(event, chart);
    return clamp(Math.round(chart.scales.x.getValueForPixel(point.x)), 0, chart.data.labels.length - 1);
  }

  function renderIncomeChart(ledger) {
    const operatingRows = ledger.filter((row) => row.age > 60);
    const colors = chartTheme();
    if (charts.income) charts.income.destroy();
    charts.income = new Chart($("incomeChart"), {
      type: "line",
      data: {
        labels: operatingRows.map((row) => `${row.age - 1}→${row.age}`),
        datasets: [
          { label: "Target spending", data: operatingRows.map((row) => row.spend), borderColor: colors.amber, backgroundColor: colors.amber, borderWidth: 2.5, pointRadius: 0, tension: .18 },
          { label: "Funded spending", data: operatingRows.map((row) => row.fundedSpend), borderColor: colors.green, backgroundColor: colors.green, borderWidth: 2.25, pointRadius: 0, borderDash: [5, 4], tension: .18 },
          { label: "Net PSS pension", data: operatingRows.map((row) => row.pension), borderColor: colors.violet, backgroundColor: colors.violet, borderWidth: 3, pointRadius: 0, tension: .12 },
          { label: "ABP draw", data: operatingRows.map((row) => row.draw), borderColor: colors.blue, backgroundColor: colors.blue, borderWidth: 2.5, pointRadius: 0, tension: .18 },
          { label: "Reinvested surplus", data: operatingRows.map((row) => row.reinvestment), borderColor: colors.green, backgroundColor: colors.green, borderWidth: 2, pointRadius: 0, borderDash: [5, 4], tension: .18 },
        ],
      },
      options: baseChartOptions((event, elements, chart) => {
        const index = chartIndex(chart, event, elements);
        state.selectedIncomeAge = operatingRows[index].age;
        renderSelectedCashflow(operatingRows[index]);
      }),
    });
  }

  function renderSelectedCashflow(row) {
    $("incomeAgeSelect").value = String(row.age);
    $("selectedAge").textContent = `${row.age - 1}→${row.age}`;
    $("selectedPension").textContent = money0.format(row.pension);
    $("selectedDraw").textContent = money0.format(row.draw);
    $("selectedGap").textContent = money0.format(Math.max(0,row.spend-row.pension));
    $("selectedSpend").textContent = money0.format(row.spend);
    $("selectedFundedSpend").textContent = money0.format(row.fundedSpend);
    $("selectedShortfall").textContent = row.shortfall >= .005 ? money2.format(row.shortfall) : "—";
    $("selectedReinvestment").textContent = money0.format(row.reinvestment);
    $("selectedGross").textContent = money0.format(row.grossEquivalent);
    $("selectedSpendGross").textContent = money0.format(grossForNet(row.fundedSpend));
  }

  function withAlpha(color, alpha) {
    if (/^#[0-9a-f]{6}$/i.test(color)) return `${color}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;
    return color;
  }

  const VISUAL_MODE_COPY = {
    horizon: {
      label: "RETIREMENT HORIZON",
      hint: "Drag across the terrain or use the age controls",
      summary: "The active ledger is illuminated inside a deterministic real-return corridor. Change the return above and the full surface recalculates.",
      disclosure: "Horizon compares deterministic real-return paths around the active rate. These are scenario slices, not probabilities. The illuminated path and every readout use the active annual ledger.",
    },
    river: {
      label: "FINANCIAL RIVER",
      hint: "Move the time gate to inspect what funds each year",
      summary: "Annual PSS, portfolio draw and reinvestment flows sit above a separately scaled Pool A and Pool C capital river, avoiding any mix of income and stock units.",
      disclosure: "Financial River keeps annual cash flows and capital stocks on separate visual scales. Flow widths and the selected-age gate recalculate from the same active ledger.",
    },
    orbit: {
      label: "LEGACY ORBIT",
      hint: "Drag around the age orbit or select a capital layer",
      summary: "A spatial cross-section separates Pool A, Pool C and the real home while the age orbit moves the same ledger through time.",
      disclosure: "Legacy Orbit is a composition view. The central layers are real capital and home values; the PSS floor remains an annual-income halo and is never added to estate capital.",
    },
    waterfall: {
      label: "CAPITAL WATERFALL",
      hint: "Use the age controls to reconcile any planning year",
      summary: "Opening capital, real earnings, draw, external tax drag and reinvestment reconcile exactly to the selected year-end balance.",
      disclosure: "Waterfall uses exact annual ledger movements in real dollars. Pool A and Pool C earnings are calculated at the active real return; Pool C then carries the modelled 0.35% distribution drag.",
    },
    sunburst: {
      label: "ESTATE SUNBURST",
      hint: "Move through time to see the composition rebalance",
      summary: "The selected estate is decomposed into Pool A, Pool C and the real home, with the PSS coverage ring shown separately as annual income context.",
      disclosure: "Sunburst shows composition, not certainty. The home is held constant in real dollars and the investment layers come from the active annual ledger.",
    },
    table: {
      label: "EXACT ANNUAL LEDGER",
      hint: "Select a row or use the age controls",
      summary: "Every birthday-year row exposes the exact values behind all five graphical views.",
      disclosure: "Opening is before any payments. The requested gap is the budget above net PSS. Actual draw can exceed it when a compulsory payment goes back into savings, or fall short when Pool A runs out. Paid includes pension. Compare Rail adds the other plan below each year.",
    },
  };

  function canvasFrame() {
    const canvas = $("visualCanvas");
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(320, Math.round(rect.width));
    const height = Math.max(360, Math.round(rect.height));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const context = canvas.getContext("2d");
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    return { canvas, context, width, height };
  }

  function visualPalette() {
    const light = document.documentElement.dataset.theme !== "dark";
    return light ? {
      bg: "#f8fbff", panel: "#ffffff", text: "#10203a", muted: "#637994", grid: "#d8e3f2",
      blue: "#2f67dc", green: "#11845e", amber: "#d17a12", violet: "#7650c8", cyan: "#47b9d7", danger: "#c53c56",
    } : {
      bg: "#030b16", panel: "#08182b", text: "#edf4ff", muted: "#8da7ca", grid: "#17304e",
      blue: "#5f8dff", green: "#4bd9aa", amber: "#f3aa52", violet: "#bd79ff", cyan: "#54c7e8", danger: "#ff728c",
    };
  }

  function traceLine(context, values, x, y) {
    context.beginPath();
    values.forEach((value, index) => index ? context.lineTo(x(index), y(value, index)) : context.moveTo(x(index), y(value, index)));
  }

  function fillBetween(context, upper, lower, x, y, fill) {
    context.beginPath();
    upper.forEach((value, index) => index ? context.lineTo(x(index), y(value, index)) : context.moveTo(x(index), y(value, index)));
    for (let index = lower.length - 1; index >= 0; index -= 1) context.lineTo(x(index), y(lower[index], index));
    context.closePath();
    context.fillStyle = fill;
    context.fill();
  }

  function drawPerspectiveFloor(context, width, height, pad, palette) {
    const horizon = height - pad.b;
    const depth = state.visualPerspective ? Math.min(68, height * .14) : 0;
    context.save();
    context.strokeStyle = withAlpha(palette.grid, .72);
    context.lineWidth = 1;
    for (let index = 0; index <= 8; index += 1) {
      const xx = pad.l + index / 8 * (width - pad.l - pad.r);
      context.beginPath();
      context.moveTo(xx, horizon);
      context.lineTo(width / 2 + (xx - width / 2) * .72, horizon - depth);
      context.stroke();
    }
    for (let index = 0; index <= 4; index += 1) {
      const yy = horizon - index / 4 * depth;
      const inset = index / 4 * (width * .07);
      context.beginPath();
      context.moveTo(pad.l + inset, yy);
      context.lineTo(width - pad.r - inset, yy);
      context.stroke();
    }
    context.restore();
  }

  function returnSeries(comparisons) {
    const selected = { rate: state.realReturn, active: true };
    const other = comparisons.filter(rate => Math.abs(rate - selected.rate) > 1e-12);
    return [selected, ...other.map(rate => ({ rate, active: false }))].sort((a,b) => a.rate - b.rate);
  }

  const rateLabel = rate => `${(rate * 100).toLocaleString("en-AU", { minimumFractionDigits: 1, maximumFractionDigits: 6 })}%`;

  function drawHorizon(frame, ledger, comparison = null) {
    const { context, width, height } = frame;
    const palette = visualPalette();
    const pad = { l: width < 620 ? 48 : 68, r: width < 620 ? 24 : 76, t: 76, b: 62 };
    const rates = returnSeries([.02, .04, .065, .075]);
    const paths = rates.map(({rate, active}) => active ? ledger : operationalLedger(currentRail(), state.spend, rate));
    const maximum = Math.max(...paths.flatMap(path => path.map(row => row.ending)), ...(comparison ?? []).map(row => row.ending), 1) * 1.08;
    const x = (index) => pad.l + index / Math.max(1, ledger.length - 1) * (width - pad.l - pad.r);
    const y = (value, index = 0, layer = 0) => pad.t + (1 - value / maximum) * (height - pad.t - pad.b) - (state.visualPerspective ? layer * 5 + index * .08 : 0);
    const gradient = context.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, document.documentElement.dataset.theme === "dark" ? "#0a2441" : "#e5f0ff");
    gradient.addColorStop(1, palette.bg);
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    drawPerspectiveFloor(context, width, height, pad, palette);

    context.font = "700 10px Arial, sans-serif";
    context.fillStyle = palette.muted;
    context.textBaseline = "middle";
    for (let tick = 0; tick <= 4; tick += 1) {
      const yy = pad.t + tick / 4 * (height - pad.t - pad.b);
      context.strokeStyle = withAlpha(palette.grid, .72);
      context.beginPath(); context.moveTo(pad.l, yy); context.lineTo(width - pad.r, yy); context.stroke();
      context.textAlign = "right";
      context.fillText(compact(maximum * (1 - tick / 4)), pad.l - 8, yy);
    }

    const sortedValues = paths.map((path) => path.map((row) => row.ending));
    for (let index = 0; index < sortedValues.length - 1; index += 1) {
      fillBetween(context, sortedValues[index + 1], sortedValues[index], x, (value, point) => y(value, point, index), withAlpha(index % 2 ? palette.blue : palette.violet, .13 + index * .035));
    }

    paths.forEach((path, layer) => {
      const active = rates[layer].active;
      const values = path.map((row) => row.ending);
      traceLine(context, values, x, (value, index) => y(value, index, layer));
      context.strokeStyle = active ? palette.green : [palette.violet, palette.blue, palette.cyan, palette.amber, palette.violet][layer];
      context.lineWidth = active ? 4 : 1.6;
      context.globalAlpha = active ? 1 : .62;
      context.shadowColor = active ? palette.green : "transparent";
      context.shadowBlur = active ? 13 : 0;
      context.stroke();
      context.shadowBlur = 0;
      context.globalAlpha = 1;
      const last = values.length - 1;
      context.fillStyle = active ? palette.green : palette.muted;
      context.font = active ? "900 10px Arial, sans-serif" : "700 9px Arial, sans-serif";
      context.textAlign = "left";
      if (width >= 620) context.fillText(`${rateLabel(rates[layer].rate)}${active ? " active" : ""}`, x(last) + 7, y(values[last], last, layer), pad.r - 10);
    });

    if (comparison) {
      traceLine(context, comparison.map(row => row.ending), x, (value, index) => y(value, index, rates.findIndex(series => series.active)));
      context.setLineDash([7, 6]); context.strokeStyle = palette.amber; context.lineWidth = 2; context.globalAlpha = .9; context.stroke(); context.setLineDash([]); context.globalAlpha = 1;
    }

    const selectedIndex = clamp(state.selectedCapitalAge - 60, 0, ledger.length - 1);
    const selectedX = x(selectedIndex);
    const plane = context.createLinearGradient(selectedX, pad.t, selectedX, height - pad.b);
    plane.addColorStop(0, withAlpha(palette.cyan, .03)); plane.addColorStop(.5, withAlpha(palette.cyan, .26)); plane.addColorStop(1, withAlpha(palette.cyan, .04));
    context.fillStyle = plane; context.fillRect(selectedX - 5, pad.t, 10, height - pad.t - pad.b);
    context.strokeStyle = palette.cyan; context.lineWidth = 2; context.beginPath(); context.moveTo(selectedX, pad.t); context.lineTo(selectedX, height - pad.b); context.stroke();
    const selectedY = y(ledger[selectedIndex].ending, selectedIndex, rates.findIndex(series => series.active));
    context.beginPath(); context.arc(selectedX, selectedY, 7, 0, Math.PI * 2); context.fillStyle = palette.green; context.shadowColor = palette.green; context.shadowBlur = 15; context.fill(); context.shadowBlur = 0;
    context.textAlign = "center"; context.fillStyle = palette.text; context.font = "800 10px Arial, sans-serif";
    ledger.forEach((row, index) => { if (row.age % 5 === 0 || row.age === 95) context.fillText(String(row.age), x(index), height - 27); });
    context.textAlign = "left"; context.fillStyle = palette.muted; context.font = "800 9px Arial, sans-serif"; context.fillText("REAL INVESTMENT CAPITAL · RETURN SCENARIO SLICES", pad.l, 58);
    visualGeometry = { mode: "linear", plotLeft: pad.l, plotWidth: width - pad.l - pad.r, width, height };
  }

  function drawRibbon(context, values, x, centre, widthScale, color, label, palette) {
    const upper = values.map((value, index) => centre(index) - Math.max(3, value * widthScale) / 2);
    const lower = values.map((value, index) => centre(index) + Math.max(3, value * widthScale) / 2);
    context.beginPath();
    upper.forEach((value, index) => index ? context.lineTo(x(index), value) : context.moveTo(x(index), value));
    for (let index = lower.length - 1; index >= 0; index -= 1) context.lineTo(x(index), lower[index]);
    context.closePath();
    const gradient = context.createLinearGradient(x(0), 0, x(values.length - 1), 0);
    gradient.addColorStop(0, withAlpha(color, .45)); gradient.addColorStop(.5, withAlpha(color, .8)); gradient.addColorStop(1, withAlpha(color, .5));
    context.fillStyle = gradient; context.shadowColor = withAlpha(color, .35); context.shadowBlur = 12; context.fill(); context.shadowBlur = 0;
    context.strokeStyle = color; context.lineWidth = 1.5; context.stroke();
    context.fillStyle = palette.text; context.font = "800 9px Arial, sans-serif"; context.textAlign = "left"; context.fillText(label, x(0), centre(0) - Math.max(3, values[0] * widthScale) / 2 - 10);
  }

  function drawRiver(frame, ledger, comparison = null) {
    const { context, width, height } = frame;
    const palette = visualPalette();
    const pad = { l: width < 620 ? 42 : 70, r: 30, t: 92, b: 46 };
    const x = (index) => pad.l + index / Math.max(1, ledger.length - 1) * (width - pad.l - pad.r);
    const annualMax = Math.max(state.spend, currentRail().netPension, ...ledger.map((row) => row.draw), 1);
    const widthScale = Math.min(50, height * .09) / annualMax;
    context.fillStyle = palette.bg; context.fillRect(0, 0, width, height);
    context.strokeStyle = palette.grid; context.lineWidth = 1;
    ledger.forEach((row, index) => { if (row.age % 5 === 0 || row.age === 95) { context.beginPath(); context.moveTo(x(index), pad.t); context.lineTo(x(index), height - pad.b); context.stroke(); } });

    const pssValues = ledger.map((row) => row.age === 60 ? 0 : row.pension);
    const drawValues = ledger.map((row) => row.draw);
    const surplusValues = ledger.map((row) => row.reinvestment);
    drawRibbon(context, pssValues, x, (index) => height * .28 + Math.sin(index * .35) * 8, widthScale, palette.green, "INDEXED PSS · ANNUAL FLOW", palette);
    drawRibbon(context, drawValues, x, (index) => height * .43 + Math.sin(index * .27 + .8) * 13, widthScale, palette.blue, "POOL A DRAW · ANNUAL FLOW", palette);
    drawRibbon(context, surplusValues, x, (index) => height * .56 + Math.sin(index * .31 + 1.4) * 8, widthScale, palette.violet, "REINVESTED SURPLUS · ANNUAL FLOW", palette);

    const capitalTop = height * .70;
    const capitalBottom = height - pad.b;
    const maximum = Math.max(...ledger.map(row => row.ending), ...(comparison ?? []).map(row => row.ending), 1) * 1.06;
    const capitalY = (value) => capitalBottom - value / maximum * (capitalBottom - capitalTop);
    fillBetween(context, ledger.map((row) => row.ending), ledger.map(() => 0), x, capitalY, withAlpha(palette.blue, .22));
    fillBetween(context, ledger.map((row) => row.poolC), ledger.map(() => 0), x, capitalY, withAlpha(palette.violet, .32));
    traceLine(context, ledger.map((row) => row.ending), x, capitalY); context.strokeStyle = palette.blue; context.lineWidth = 3; context.stroke();
    traceLine(context, ledger.map((row) => row.poolC), x, capitalY); context.strokeStyle = palette.violet; context.lineWidth = 2; context.stroke();
    context.fillStyle = palette.muted; context.font = "800 8px Arial, sans-serif"; context.textAlign = "left"; context.fillText("CAPITAL STOCK · SEPARATE SCALE", pad.l, capitalTop - 12);
    if (comparison) {
      traceLine(context, comparison.map((row) => row.ending), x, capitalY); context.setLineDash([6, 5]); context.strokeStyle = palette.amber; context.lineWidth = 2; context.stroke(); context.setLineDash([]);
    }

    const selectedIndex = clamp(state.selectedCapitalAge - 60, 0, ledger.length - 1);
    const gateX = x(selectedIndex);
    const gate = context.createLinearGradient(gateX, 0, gateX, height);
    gate.addColorStop(0, withAlpha(palette.violet, .02)); gate.addColorStop(.5, withAlpha(palette.violet, .22)); gate.addColorStop(1, withAlpha(palette.violet, .04));
    context.fillStyle = gate; context.fillRect(gateX - 6, 70, 12, height - 105);
    context.strokeStyle = palette.violet; context.lineWidth = 2; context.beginPath(); context.moveTo(gateX, 72); context.lineTo(gateX, height - 34); context.stroke();
    context.beginPath(); context.arc(gateX, 72, 7, 0, Math.PI * 2); context.fillStyle = palette.panel; context.fill(); context.strokeStyle = palette.violet; context.lineWidth = 3; context.stroke();
    const selected = ledger[selectedIndex];
    const calloutWidth = 142;
    const calloutX = gateX > width - calloutWidth - 28 ? gateX - calloutWidth - 12 : gateX + 12;
    context.fillStyle = withAlpha(palette.panel, .93); context.fillRect(calloutX, 92, calloutWidth, 68); context.strokeStyle = withAlpha(palette.violet, .35); context.strokeRect(calloutX, 92, calloutWidth, 68);
    context.textAlign = "left"; context.fillStyle = palette.text; context.font = "900 9px Arial, sans-serif"; context.fillText(`AGE ${selected.age} FLOW GATE`, calloutX + 9, 108);
    context.fillStyle = palette.muted; context.font = "700 8px Arial, sans-serif"; context.fillText(`PSS ${money0.format(selected.pension)} p.a.`, calloutX + 9, 125); context.fillText(`Draw ${money0.format(selected.draw)} p.a.`, calloutX + 9, 140); context.fillText(`Reinvest ${money0.format(selected.reinvestment)} p.a.`, calloutX + 9, 155);
    context.fillStyle = palette.text; context.font = "900 10px Arial, sans-serif"; context.textAlign = "center";
    ledger.forEach((row, index) => { if (row.age % 5 === 0 || row.age === 95 || row.age === state.selectedCapitalAge) context.fillText(String(row.age), x(index), height - 22); });
    visualGeometry = { mode: "linear", plotLeft: pad.l, plotWidth: width - pad.l - pad.r, width, height };
  }

  function drawEllipsePlatform(context, cx, cy, rx, ry, depth, color, label, value, palette) {
    for (let offset = depth; offset >= 1; offset -= 1) {
      context.beginPath(); context.ellipse(cx, cy + offset, rx, ry, 0, 0, Math.PI * 2); context.fillStyle = withAlpha(color, .16 + offset / Math.max(1, depth) * .16); context.fill();
    }
    const gradient = context.createRadialGradient(cx - rx * .28, cy - ry * .35, 4, cx, cy, rx);
    gradient.addColorStop(0, withAlpha("#ffffff", .22)); gradient.addColorStop(.22, withAlpha(color, .94)); gradient.addColorStop(1, withAlpha(color, .5));
    context.beginPath(); context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); context.fillStyle = gradient; context.shadowColor = withAlpha(color, .45); context.shadowBlur = 15; context.fill(); context.shadowBlur = 0; context.strokeStyle = withAlpha("#ffffff", .34); context.lineWidth = 1; context.stroke();
    if (rx > 65) { context.fillStyle = palette.text; context.font = "900 9px Arial, sans-serif"; context.textAlign = "center"; context.fillText(label, cx, cy - 3); context.fillStyle = withAlpha(palette.text, .8); context.font = "700 9px Arial, sans-serif"; context.fillText(money0.format(value), cx, cy + 10); }
  }

  function drawOrbit(frame, ledger) {
    const { context, width, height } = frame;
    const palette = visualPalette();
    context.fillStyle = palette.bg; context.fillRect(0, 0, width, height);
    const cx = width * .53;
    const cy = height * .49;
    const orbitRx = Math.min(width * .39, 410);
    const orbitRy = Math.min(height * .35, 185);
    const start = Math.PI * 1.12;
    const span = Math.PI * 1.72;
    context.strokeStyle = withAlpha(palette.blue, .65); context.lineWidth = 2; context.shadowColor = palette.blue; context.shadowBlur = 8; context.beginPath(); context.ellipse(cx, cy, orbitRx, orbitRy, 0, start, start + span); context.stroke(); context.shadowBlur = 0;
    context.strokeStyle = withAlpha(palette.green, .23); context.lineWidth = 10; context.beginPath(); context.ellipse(cx, cy, orbitRx - 18, orbitRy - 8, 0, start, start + span); context.stroke();
    const selected = rowAt(ledger, state.selectedCapitalAge);
    const estate = Math.max(1, selected.ending + state.home);
    const maxRadius = Math.min(width * .24, 225);
    const radius = (value, floor) => Math.max(floor, Math.sqrt(Math.max(0, value) / estate) * maxRadius);
    drawEllipsePlatform(context, cx, cy + 83, radius(state.home, 105), Math.max(25, radius(state.home, 105) * .27), state.visualPerspective ? 18 : 2, palette.amber, "HOME · ESTATE BASE", state.home, palette);
    drawEllipsePlatform(context, cx, cy + 29, radius(selected.poolA, 120), Math.max(29, radius(selected.poolA, 120) * .27), state.visualPerspective ? 16 : 2, palette.blue, "POOL A · FLEXIBLE CAPITAL", selected.poolA, palette);
    drawEllipsePlatform(context, cx, cy - 25, radius(selected.poolC, 68), Math.max(22, radius(selected.poolC, 68) * .3), state.visualPerspective ? 14 : 2, palette.violet, "POOL C · INVESTED RESERVE", selected.poolC, palette);
    context.beginPath(); context.ellipse(cx, cy - 72, Math.min(82, maxRadius * .42), 25, 0, 0, Math.PI * 2); context.strokeStyle = palette.green; context.lineWidth = 5; context.shadowColor = palette.green; context.shadowBlur = 14; context.stroke(); context.shadowBlur = 0;
    context.fillStyle = palette.green; context.font = "900 9px Arial, sans-serif"; context.textAlign = "center"; context.fillText(`PSS FLOOR ${money0.format(currentRail().netPension)} P.A.`, cx, cy - 72);

    const zones = [];
    ledger.forEach((row) => {
      const progress = (row.age - 60) / 35;
      const angle = start + progress * span;
      const x = cx + Math.cos(angle) * orbitRx;
      const y = cy + Math.sin(angle) * orbitRy;
      zones.push({ age: row.age, x, y, r: row.age === state.selectedCapitalAge ? 13 : 7 });
      if (row.age % 5 === 0 || [60, 67, 70, state.targetAge, 85, 95].includes(row.age)) {
        context.beginPath(); context.arc(x, y, row.age === state.selectedCapitalAge ? 10 : 4, 0, Math.PI * 2); context.fillStyle = row.age === state.selectedCapitalAge ? palette.cyan : [67, 70, 85, 95].includes(row.age) ? palette.violet : palette.blue; context.shadowColor = context.fillStyle; context.shadowBlur = row.age === state.selectedCapitalAge ? 18 : 6; context.fill(); context.shadowBlur = 0;
        context.fillStyle = row.age === state.selectedCapitalAge ? palette.text : palette.muted; context.font = row.age === state.selectedCapitalAge ? "900 18px Arial, sans-serif" : "800 9px Arial, sans-serif"; context.textAlign = "center"; context.fillText(String(row.age), x, y - (row.age === state.selectedCapitalAge ? 20 : 13));
      }
    });
    const selectedZone = zones[state.selectedCapitalAge - 60];
    context.strokeStyle = palette.cyan; context.lineWidth = 2; context.beginPath(); context.moveTo(selectedZone.x, selectedZone.y); context.lineTo(cx, cy - 44); context.stroke();
    context.fillStyle = palette.muted; context.font = "800 8px Arial, sans-serif"; context.textAlign = "center"; context.fillText("AGE ORBIT · 60 TO 95", cx, height - 24);
    visualGeometry = { mode: "orbit", zones, width, height };
  }

  function drawWaterfall(frame, ledger) {
    const { context, width, height } = frame;
    const palette = visualPalette();
    context.fillStyle = palette.bg; context.fillRect(0, 0, width, height);
    const row = rowAt(ledger, state.selectedCapitalAge);
    const isOpening = row.age === 60;
    const opening = row.openingA + row.openingC;
    const earnA = isOpening ? 0 : row.openingA * state.realReturn;
    const earnC = isOpening ? 0 : row.openingC * state.realReturn;
    const items = isOpening ? [
      { label: "Opening capital", value: row.ending, total: true },
    ] : [
      { label: "Opening capital", value: opening, total: true },
      { label: "Pool A earnings", value: earnA },
      { label: "Pool C earnings", value: earnC },
      { label: "Portfolio draw", value: -row.draw },
      { label: "External drag", value: -row.externalTaxDrag },
      { label: "Reinvested surplus", value: row.reinvestment },
      { label: "Ending capital", value: row.ending, total: true },
    ];
    const pad = { l: 56, r: 28, t: 110, b: 82 };
    const plotHeight = height - pad.t - pad.b;
    const maximum = Math.max(opening + Math.max(0, earnA) + Math.max(0, earnC) + Math.max(0, row.reinvestment), row.ending, 1) * 1.08;
    const y = (value) => pad.t + (1 - value / maximum) * plotHeight;
    const gap = (width - pad.l - pad.r) / items.length;
    let running = 0;
    context.strokeStyle = palette.grid; context.lineWidth = 1;
    [0, .25, .5, .75, 1].forEach((tick) => { const yy = pad.t + tick * plotHeight; context.beginPath(); context.moveTo(pad.l, yy); context.lineTo(width - pad.r, yy); context.stroke(); context.fillStyle = palette.muted; context.font = "700 9px Arial, sans-serif"; context.textAlign = "right"; context.fillText(compact(maximum * (1 - tick)), pad.l - 8, yy); });
    items.forEach((item, index) => {
      const x = pad.l + index * gap + gap * .16;
      const barWidth = gap * .68;
      const startValue = item.total ? 0 : running;
      const endValue = item.total ? item.value : running + item.value;
      const top = y(Math.max(startValue, endValue));
      const bottom = y(Math.min(startValue, endValue));
      const color = item.total ? palette.blue : item.value >= 0 ? palette.green : item.label === "Portfolio draw" ? palette.amber : palette.danger;
      const gradient = context.createLinearGradient(0, top, 0, bottom);
      gradient.addColorStop(0, withAlpha(color, .95)); gradient.addColorStop(1, withAlpha(color, .45));
      context.fillStyle = gradient; context.fillRect(x, top, barWidth, Math.max(4, bottom - top)); context.strokeStyle = withAlpha("#ffffff", .22); context.strokeRect(x, top, barWidth, Math.max(4, bottom - top));
      context.fillStyle = palette.text; context.font = "800 9px Arial, sans-serif"; context.textAlign = "center"; context.fillText(item.total ? money0.format(item.value) : `${item.value >= 0 ? "+" : "−"}${money0.format(Math.abs(item.value))}`, x + barWidth / 2, Math.max(94, top - 10));
      const words = item.label.split(" "); context.fillStyle = palette.muted; context.font = "700 8px Arial, sans-serif"; words.forEach((word, wordIndex) => context.fillText(word, x + barWidth / 2, height - 48 + wordIndex * 10));
      if (!item.total) running = endValue; else if (index === 0) running = item.value;
      if (index < items.length - 1 && !items[index + 1].total) { context.setLineDash([4, 4]); context.strokeStyle = palette.grid; context.beginPath(); context.moveTo(x + barWidth, y(running)); context.lineTo(x + gap, y(running)); context.stroke(); context.setLineDash([]); }
    });
    context.fillStyle = palette.muted; context.font = "800 9px Arial, sans-serif"; context.textAlign = "left"; context.fillText(`${isOpening ? "RETIREMENT-DAY OPENING" : `AGE ${row.age - 1}→${row.age}`} · ${pct(state.realReturn)} REAL RETURN USED`, pad.l, 76);
    visualGeometry = { mode: "static", width, height };
  }

  function drawSunburst(frame, ledger) {
    const { context, width, height } = frame;
    const palette = visualPalette();
    context.fillStyle = palette.bg; context.fillRect(0, 0, width, height);
    const row = rowAt(ledger, state.selectedCapitalAge);
    const parts = [
      { label: "Pool A", value: row.poolA, color: palette.blue },
      { label: "Pool C", value: row.poolC, color: palette.violet },
      { label: "Home", value: state.home, color: palette.amber },
    ];
    const total = Math.max(1, parts.reduce((sum, part) => sum + part.value, 0));
    const cx = width / 2;
    const cy = height / 2;
    const outer = Math.min(width, height) * .36;
    const inner = outer * .62;
    let angle = -Math.PI / 2;
    for (let depth = state.visualPerspective ? 18 : 2; depth >= 1; depth -= 1) {
      let sideAngle = -Math.PI / 2;
      parts.forEach((part) => { const sweep = part.value / total * Math.PI * 2; context.beginPath(); context.arc(cx, cy + depth, outer, sideAngle, sideAngle + sweep); context.arc(cx, cy + depth, inner, sideAngle + sweep, sideAngle, true); context.closePath(); context.fillStyle = withAlpha(part.color, .14 + depth / 18 * .13); context.fill(); sideAngle += sweep; });
    }
    parts.forEach((part) => {
      const sweep = part.value / total * Math.PI * 2;
      const gradient = context.createRadialGradient(cx, cy, inner, cx, cy, outer);
      gradient.addColorStop(0, withAlpha(part.color, .46)); gradient.addColorStop(1, part.color);
      context.beginPath(); context.arc(cx, cy, outer, angle, angle + sweep); context.arc(cx, cy, inner, angle + sweep, angle, true); context.closePath(); context.fillStyle = gradient; context.shadowColor = withAlpha(part.color, .35); context.shadowBlur = 13; context.fill(); context.shadowBlur = 0; context.strokeStyle = withAlpha("#ffffff", .3); context.lineWidth = 2; context.stroke();
      angle += sweep;
    });
    const maxTextWidth = inner * 1.72;
    context.fillStyle = palette.text;
    context.textAlign = "center";
    context.font = "800 14px Arial, sans-serif";
    context.fillText(`AGE ${row.age} ESTATE`, cx, cy - 9, maxTextWidth);
    context.font = "900 21px Arial, sans-serif";
    context.fillText(money0.format(total), cx, cy + 17, maxTextWidth);
    const coverage = currentRail().netPension / Math.max(1, state.spend);
    context.beginPath();
    context.arc(cx, cy, outer + 28, -.5 * Math.PI, -.5 * Math.PI + Math.min(1, coverage) * Math.PI * 2);
    context.strokeStyle = palette.green; context.lineWidth = 7; context.lineCap = "round"; context.stroke();
    // Keep text out of the ring and let browser zoom reflow the real figures.
    $("estateLegend").innerHTML = `<strong>Gross estate at ${row.age} · ${money0.format(total)}</strong>
      <div>${parts.map(part => `<span><i style="background:${part.color}"></i>${part.label}
        <b>${money0.format(part.value)}</b> ${pct(part.value / total)}</span>`).join("")}</div>
      <p>Net PSS covers ${pct(Math.min(coverage,1))} of your annual budget. The green ring shows how much pension would cover each year, up to 100%. Estate values are before costs and residual death benefits tax.</p>`;
    visualGeometry = { mode: "static", width, height };
  }

  function renderVisualTable(ledger, comparison) {
    const rowHtml = (row, rail) => {
      const period = row.age === 60 ? "60 · opening" : `${row.age - 1}→${row.age}`;
      const values = [row.openingA, row.openingC, row.pension, row.spend, Math.max(0, row.spend - row.pension),
        row.mandatory, row.draw, row.fundedSpend, row.shortfall, row.reinvestment,
        row.externalTaxDrag, row.poolA, row.poolC, row.ending, row.ending + state.home];
      return `<tr tabindex="0" data-visual-row-age="${row.age}" data-row-rail="${rail}" class="${row.age === state.selectedCapitalAge ? "active" : ""}">
        <td>${period} · Rail ${rail}</td>${values.map(value => `<td>${money2.format(value)}</td>`).join("")}</tr>`;
    };
    const focused = document.activeElement?.dataset;
    $("visualTableBody").innerHTML = ledger.map((row,i) => rowHtml(row, state.rail)
      + (comparison ? rowHtml(comparison[i],state.rail === "A" ? "B" : "A") : "")).join("");
    $("visualTableBody").querySelectorAll("tr").forEach((row) => {
      if (focused?.visualRowAge === row.dataset.visualRowAge && focused?.rowRail === row.dataset.rowRail) row.focus({ preventScroll: true });
      const select = () => selectCapitalAge(ledger, Number(row.dataset.visualRowAge));
      row.addEventListener("click", select);
      row.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); select(); } });
    });
  }

  function renderVisualInspector(ledger) {
    const rail = currentRail();
    const row = rowAt(ledger, state.selectedCapitalAge);
    const isOpening = row.age === 60;
    const estate = row.ending + state.home;
    const total = Math.max(1, estate);
    $("visualAgeRange").value = String(row.age);
    $("visualAgeOut").textContent = String(row.age);
    $("visualStageAge").textContent = `AGE ${row.age}`;
    $("visualInspectorAge").textContent = `Age ${row.age}`;
    $("visualInspectorYear").textContent = isOpening ? "Retirement-day opening before any annual payments" : `End of planning year ${row.age - 60} · age ${row.age - 1}→${row.age}`;
    $("visualInspectorCapital").textContent = money0.format(row.ending);
    $("visualInspectorCapitalChange").textContent = `${rateLabel(state.realReturn)} real return used · after inflation`;
    $("visualInspectorEstate").textContent = money0.format(estate);
    $("visualInspectorPoolA").textContent = money0.format(row.poolA);
    $("visualInspectorPoolC").textContent = money0.format(row.poolC);
    $("visualInspectorPension").textContent = `${money0.format(row.pension)} p.a.`;
    $("visualInspectorGap").textContent = `${money0.format(Math.max(0, row.spend - row.pension))} p.a.`;
    $("visualInspectorDraw").textContent = `${money0.format(row.draw)} p.a.`;
    $("visualInspectorPaid").textContent = `${money0.format(row.fundedSpend)} p.a.`;
    $("visualInspectorUnpaid").textContent = `${(row.shortfall > 0 && row.shortfall < 1 ? money2 : money0).format(row.shortfall)} p.a.`;
    $("visualInspectorReinvestment").textContent = `${money0.format(row.reinvestment)} p.a.`;
    $("visualInspectorDrag").textContent = `${money0.format(row.externalTaxDrag)} p.a.`;
    $("visualInspectorGross").textContent = isOpening ? "Begins in year 1" : `${money0.format(row.grossEquivalent)} p.a.`;
    $("visualSpendGross").textContent = isOpening ? "Begins in year 1" : `${money0.format(grossForNet(row.fundedSpend))} p.a.`;
    $("visualInspectorCoverage").textContent = pct(Math.min(1, rail.netPension / Math.max(1, state.spend)));
    $("visualShareA").textContent = pct(row.poolA / total);
    $("visualShareC").textContent = pct(row.poolC / total);
    $("visualShareHome").textContent = pct(state.home / total);
    $("visualCanvas").setAttribute("aria-valuenow", String(row.age));
    $("visualCanvas").setAttribute("aria-valuetext", `Age ${row.age}: ${money0.format(row.ending)} investments and ${money0.format(estate)} gross estate using ${pct(state.realReturn)} real return`);
    $("visualMilestones").querySelectorAll("button").forEach((button) => { const active = Number(button.dataset.visualAge) === row.age; button.classList.toggle("active", active); button.setAttribute("aria-pressed", String(active)); });
    $("visualV23Link").href = `./deep-model.html?${scenarioQuery()}`;
  }

  function renderVisualStudio(ledger) {
    activeVisualLedger = ledger;
    const otherRail = state.rail === "A" ? "B" : "A";
    const railB = railBForElection(state.pssElection, state.pssProjectionBasis);
    const comparison = state.compareRail
      ? operationalLedger(otherRail === "A" ? RAILS.A : railB, state.spend, state.realReturn)
      : null;
    const readout = $("visualRailComparison");
    readout.hidden = !comparison;
    if (comparison) {
      const snapshot = (key, rows) => {
        const row = rowAt(rows, state.selectedCapitalAge);
        const name = key === "A" ? "March control" : railB.electionLabel;
        return `<div><strong>Rail ${key} · ${name}</strong>
          <b>${money0.format(row.ending)} invested</b>
          <span>Pool A ${money0.format(row.poolA)} · Pool C ${money0.format(row.poolC)}</span>
          <span>${money0.format(row.ending + state.home)} estate</span>
          <span>${row.age === 60 ? "Opening before any payments" :
            `${row.age-1}–${row.age} · ${money0.format(row.fundedSpend)} paid · ${money2.format(row.shortfall)} unpaid`}</span></div>`;
      };
      const overlay = ["horizon", "river"].includes(state.visualMode);
      readout.innerHTML = `<p>Age ${state.selectedCapitalAge} · ${state.visualMode === "table" ? "Each year shows both rails." :
        overlay ? `The dashed line tracks Rail ${otherRail} investments.` : `The chart shows Rail ${state.rail}. Compare both rails here.`}</p>
        ${snapshot(state.rail,ledger)}${snapshot(otherRail,comparison)}`;
    }
    $("visualHover").hidden = true;
    const copy = VISUAL_MODE_COPY[state.visualMode];
    $("visualWorkspace").dataset.mode = state.visualMode;
    $("visualStageMode").textContent = copy.label;
    $("visualStageHint").textContent = copy.hint;
    $("visualSummary").textContent = copy.summary;
    $("visualDisclosure").textContent = copy.disclosure;
    $("visualRail").textContent = state.rail === "B" ? `B · ${currentRail().electionLabel}` : "A · March 2026 control";
    $("visualSpend").textContent = `${money0.format(state.spend)} p.a.`;
    $("visualReturn").textContent = `${rateLabel(state.realReturn)} p.a.`;
    $("visualTarget").textContent = String(state.targetAge);
    $("visualDimensionToggle").classList.toggle("active", state.visualPerspective);
    $("visualDimensionToggle").setAttribute("aria-pressed", String(state.visualPerspective));
    $("visualDimensionToggle").textContent = state.visualPerspective ? "Perspective" : "Flat";
    $("visualCompareRail").classList.toggle("active", state.compareRail);
    $("visualCompareRail").setAttribute("aria-pressed", String(state.compareRail));
    $("visualCompareRail").textContent = state.compareRail ? `Rail ${state.rail === "A" ? "B" : "A"} visible` : `Compare Rail ${state.rail === "A" ? "B" : "A"}`;
    $("visualModeTabs").querySelectorAll("button").forEach((button) => { const active = button.dataset.visualMode === state.visualMode; button.classList.toggle("active", active); button.setAttribute("aria-selected", String(active)); });
    const tableMode = state.visualMode === "table";
    $("visualCanvas").setAttribute("aria-label", copy.label + " · change the inspected age with the arrow keys");
    $("visualWorkspace").hidden = tableMode;
    $("visualTableWrap").hidden = !tableMode;
    renderVisualInspector(ledger);
    if (tableMode) {
      renderVisualTable(ledger, comparison);
      return;
    }
    const frame = canvasFrame();
    if (!frame) return;
    if (state.visualMode === "horizon") drawHorizon(frame, ledger, comparison);
    else if (state.visualMode === "river") drawRiver(frame, ledger, comparison);
    else if (state.visualMode === "orbit") drawOrbit(frame, ledger);
    else if (state.visualMode === "waterfall") drawWaterfall(frame, ledger);
    else drawSunburst(frame, ledger);
  }

  function selectCapitalAge(ledger, age) {
    state.selectedCapitalAge = clamp(Number(age), 60, 95);
    renderCapitalReadout(rowAt(ledger, state.selectedCapitalAge));
    renderVisualStudio(ledger);
  }

  function visualAgeFromPoint(event) {
    if (!visualGeometry || !activeVisualLedger.length) return state.selectedCapitalAge;
    const rect = $("visualCanvas").getBoundingClientRect();
    const pointX = (event.clientX - rect.left) / Math.max(1, rect.width) * visualGeometry.width;
    const pointY = (event.clientY - rect.top) / Math.max(1, rect.height) * visualGeometry.height;
    if (visualGeometry.mode === "linear") return clamp(Math.round(60 + (pointX - visualGeometry.plotLeft) / Math.max(1, visualGeometry.plotWidth) * 35), 60, 95);
    if (visualGeometry.mode === "orbit") return visualGeometry.zones.reduce((nearest, zone) => Math.hypot(zone.x - pointX, zone.y - pointY) < Math.hypot(nearest.x - pointX, nearest.y - pointY) ? zone : nearest, visualGeometry.zones[0]).age;
    return state.selectedCapitalAge;
  }

  function renderVisualHover(event) {
    if (!visualGeometry || visualGeometry.mode === "static") { $("visualHover").hidden = true; return; }
    const age = visualAgeFromPoint(event);
    const row = rowAt(activeVisualLedger, age);
    const rect = $("visualCanvas").getBoundingClientRect();
    const hover = $("visualHover");
    hover.innerHTML = `<b>Age ${age}</b><span>${money0.format(row.ending)} investments</span><span>${money0.format(row.ending + state.home)} estate</span><span>${pct(state.realReturn)} real return used</span>`;
    hover.style.left = `${clamp(event.clientX - rect.left + 14, 10, Math.max(10, rect.width - 220))}px`;
    hover.style.top = `${clamp(event.clientY - rect.top + 14, 64, Math.max(64, rect.height - 100))}px`;
    hover.hidden = false;
  }

  function stopVisualPlay() {
    clearInterval(visualPlayTimer);
    visualPlayTimer = null;
    $("visualPlay").setAttribute("aria-pressed", "false");
    $("visualPlay").textContent = "Play retirement";
    $("visualPlayMobile").textContent = "Play";
  }

  function toggleVisualPlay() {
    if (visualPlayTimer) { stopVisualPlay(); return; }
    if (state.selectedCapitalAge >= 95) selectCapitalAge(activeVisualLedger, 60);
    $("visualPlay").setAttribute("aria-pressed", "true");
    $("visualPlay").textContent = "Pause";
    $("visualPlayMobile").textContent = "Pause";
    visualPlayTimer = setInterval(() => {
      if (state.selectedCapitalAge >= 95) { stopVisualPlay(); return; }
      selectCapitalAge(activeVisualLedger, state.selectedCapitalAge + 1);
    }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 900 : 420);
  }

  function renderCapitalChart(rail, activeLedger) {
    const colors = chartTheme();
    const returns = returnSeries([.04, .065]);
    const colorPool = [colors.amber, colors.violet, colors.blue];
    const ledgers = returns.map(({rate, active}) => active ? activeLedger : operationalLedger(rail, state.spend, rate));
    if (charts.capital) charts.capital.destroy();
    charts.capital = new Chart($("capitalChart"), {
      type: "line",
      data: {
        labels: ledgers[0].map((row) => row.age),
        datasets: ledgers.map((ledger, index) => ({
          label: `${rateLabel(returns[index].rate)} real${returns[index].active ? " · active" : ""}`,
          data: ledger.map((row) => row.ending),
          borderColor: returns[index].active ? colors.green : colorPool[index],
          backgroundColor: returns[index].active ? colors.green : colorPool[index],
          borderWidth: returns[index].active ? 4 : 2,
          pointRadius: 0,
          tension: .16,
        })),
      },
      options: baseChartOptions((event, elements, chart) => {
        const index = chartIndex(chart, event, elements);
        selectCapitalAge(activeLedger, Number(chart.data.labels[index]));
      }),
    });
  }

  function renderCapitalReadout(row) {
    $("capitalAgeSelect").value = String(row.age);
    $("capitalAge").textContent = row.age;
    $("capitalPoolA").textContent = money0.format(row.poolA);
    $("capitalPoolC").textContent = money0.format(row.poolC);
    $("capitalTotal").textContent = money0.format(row.ending);
    $("capitalEstate").textContent = money0.format(row.ending + state.home);
  }

  function frontierPoints(rail) {
    const spends = [...new Set([state.spend, ...Array.from({ length: 13 }, (_, index) => 80_000 + index * 5_000)])].sort((a, b) => a - b);
    return spends.map((spend) => {
      const first = retirementEngine.calculateFlatRetirementLedger({
        poolA: rail.poolA, poolC: rail.poolC, netPension: rail.netPension, spend, realReturn: state.realReturn, endAge: 61
      })[1];
      const capital = endingAt(rail, spend, state.realReturn, state.targetAge);
      return { spend, gap: Math.max(0, spend - rail.netPension), first, capital, estate: capital + state.home };
    });
  }

  function renderFrontierChart(points) {
    const colors = chartTheme();
    if (charts.frontier) charts.frontier.destroy();
    charts.frontier = new Chart($("frontierChart"), {
      type: "line",
      data: {
        labels: points.map((point) => `$${point.spend / 1000}k`),
        datasets: [{
          label: `Gross estate at age ${state.targetAge}`,
          data: points.map((point) => point.estate),
          borderColor: colors.green,
          backgroundColor: points.map((point) => point.spend === state.spend ? colors.blue : colors.green),
          pointBorderColor: points.map((point) => point.spend === state.spend ? colors.blue : colors.green),
          pointRadius: points.map((point) => point.spend === state.spend ? 8 : 5),
          pointHoverRadius: 9,
          borderWidth: 3,
          tension: .16,
        }],
      },
      options: baseChartOptions((event, elements, chart) => {
        const index = chartIndex(chart, event, elements);
        state.spend = points[index].spend;
        $("spend").value = state.spend;
        renderAll();
      }),
    });
  }

  function renderMetrics(rail, targetRow) {
    $("metricPension").textContent = money0.format(rail.netPension);
    $("metricPensionPf").textContent = `[CSC ESTIMATE] ${money2.format(rail.netPension / 26)} per fortnight · ${rail.electionLabel}`;
    $("metricCapital60").textContent = money0.format(rail.capital);
    $("metricCapitalSource").textContent = `[MODELLED] ${money0.format(rail.lumpSum)} PSS lump + ${money0.format(rail.hostplus)} Hostplus`;
    $("metricCapitalLabel").textContent = `Investments at ${state.targetAge}`;
    $("metricCapital").textContent = money0.format(targetRow.ending);
    $("metricCapitalSub").textContent = `[MODELLED] ${pct(state.realReturn)} real · reconciled birthday-year planning ledger`;
    $("metricEstateLabel").textContent = `Gross estate at ${state.targetAge}`;
    $("metricEstate").textContent = money0.format(targetRow.ending + state.home);
    $("metricEstateSub").textContent = `[MODELLED] Includes ${money0.format(state.home)} assumed home · before costs and residual DBT`;
  }

  function renderArchitecture(rail) {
    $("flowLumpLabel").textContent = `${rail.lumpPercent}% PSS lump`;
    $("flowLump").textContent = money0.format(rail.lumpSum);
    $("flowHostplus").textContent = money0.format(rail.hostplus);
    $("flowCapital").textContent = money0.format(rail.capital);
    $("poolAValue").textContent = money0.format(rail.poolA);
    $("poolCValue").textContent = money0.format(rail.poolC);
    $("poolABar").style.width = `${rail.poolA / rail.capital * 100}%`;
    $("poolCBar").style.width = `${rail.poolC / rail.capital * 100}%`;
    $("dbSpecial").textContent = money0.format(rail.dbSpecialValue);
    $("tbcPoolA").textContent = money0.format(rail.poolA);
    $("tbcDbBar").style.width = `${Math.min(100, rail.dbSpecialValue / TBC * 100)}%`;
    $("tbcAbpBar").style.width = `${rail.poolA / TBC * 100}%`;
    $("tbcBufferBar").style.width = `${TSB_BUFFER / TBC * 100}%`;
    $("tbcTotal").textContent = rail.tbcExcess > 0
      ? `${money0.format(rail.dbSpecialValue)} DB special value · ${money0.format(rail.tbcExcess)} above the ${money0.format(TBC)} planning anchor`
      : `${money0.format(rail.dbSpecialValue + rail.poolA)} total super-balance structure`;
  }

  function budgetChange(rail) {
    const lower = retirementEngine.commandCentreSpend(state.spend - 10_000);
    if (lower >= state.spend) return { title: "No lower comparison", detail: "This is the minimum annual budget in Command Centre." };
    const [{ current, preview }] = retirementEngine.compareFlatBudgets(
      { ...rail, spend: state.spend, realReturn: state.realReturn }, lower, [state.targetAge], 0, []
    );
    const delta = key => {
      const amount = preview[key] - current[key];
      if (Math.abs(amount) < .005) return "no change";
      return (amount > 0 ? "+" : "−") + (Math.abs(amount) < 1 ? money2 : money0).format(Math.abs(amount));
    };
    return {
      title: `${money0.format(state.spend)} to ${money0.format(lower)} a year · through age ${state.targetAge}`,
      detail: `Over ${current.years} years · requested ${delta("planned")} · actually paid ${delta("funded")} · unpaid ${delta("unpaid")} · invested at ${state.targetAge} ${delta("capital")}.`,
    };
  }

  function renderTradeTable(rail, points) {
    $("tradeAssumptions").textContent = `${pct(state.realReturn)} real return p.a. after inflation · Rail ${state.rail} · ${rail.electionLabel} · age ${state.targetAge} · ${money0.format(state.home)} real home. Each row tests a flat budget. The gap is the request above net PSS. Year 1 (60–61) shows the actual draw, what you spent including pension, what was saved and what went unpaid. Select a row to change your plan.`;
    $("tradeCapitalHead").textContent = `Investments @${state.targetAge}`;
    $("tradeEstateHead").textContent = `Estate @${state.targetAge}`;
    $("tradeRows").innerHTML = points.filter((point) => point.spend === state.spend || (point.spend >= 90_000 && point.spend <= 130_000 && point.spend % 10_000 === 0)).map((point) => `
      <tr data-spend="${point.spend}" class="${point.spend === state.spend ? "active" : ""}" tabindex="0" aria-label="Use ${money0.format(point.spend)} spending">
        <td>${money0.format(point.spend)}</td><td>${money0.format(point.gap)}</td><td>${money0.format(point.first.draw)}</td>
        <td>${money0.format(point.first.fundedSpend)}</td><td>${money0.format(point.first.reinvestment)}</td>
        <td>${money2.format(point.first.shortfall)}</td><td>${money0.format(point.capital)}</td><td>${money0.format(point.estate)}</td>
      </tr>`).join("");
    $("tradeRows").querySelectorAll("tr").forEach((row) => {
      const select = () => { state.spend = Number(row.dataset.spend); $("spend").value = state.spend; sendHost({type:"spend",spend:state.spend}); renderAll(); };
      row.addEventListener("click", select);
      row.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); select(); } });
    });

    const change = budgetChange(rail);
    $("spendDelta").textContent = change.title;
    $("spendDeltaDetail").textContent = change.detail;
  }

  function renderObjectives(rail, ledger) {
    const at75 = rowAt(ledger, 75);
    const at85 = rowAt(ledger, 85);
    const target = rowAt(ledger, state.targetAge);
    const coverage = rail.netPension / state.spend;
    const targetEstate = target.ending + state.home;
    const estateMargin = targetEstate - GROSS_ESTATE_FLOOR;
    const capitalRatio = target.ending / rail.capital;
    const capitalChange = capitalRatio - 1;
    const drag = ledger.filter((row) => row.age <= state.targetAge).reduce((sum, row) => sum + row.externalTaxDrag, 0);
    const objectives = [
      ["1 · Retirement income", money0.format(rail.netPension), coverage >= .7 ? "Strong floor" : "Protected floor", `${pct(coverage)} of selected spending is covered by indexed PSS.`],
      ["2 · Spending power", money0.format(state.spend), state.spend <= 110_000 ? "Balanced" : state.spend <= 120_000 ? "Lifestyle-led" : "High utility", `${money2.format(state.spend / 26)} per fortnight; gross salary equivalent ${money0.format(grossForNet(state.spend))}.`],
      ["3 · Capital preservation", `${capitalChange >= 0 ? "+" : ""}${pct(capitalChange)}`, capitalRatio >= 1 ? "Real growth" : capitalRatio >= .65 ? "Preserved" : "Drawdown", `${pct(capitalRatio)} of starting capital retained: ${money0.format(target.ending)} from ${money0.format(rail.capital)} at age ${state.targetAge} [MODELLED].`],
      ["4 · Age-75 wealth", money0.format(at75.ending), at75.ending >= 1_200_000 ? "Benchmark strong" : at75.ending >= 750_000 ? "Substantial" : "Lifestyle cost", `Investment-only capital; the home and pension replacement value are excluded.`],
      ["5 · Age-85 wealth", money0.format(at85.ending), at85.ending >= 750_000 ? "Substantial" : at85.ending >= 300_000 ? "Moderate" : "Guardrail", `Uses the same constant real spending and return assumptions through age 85.`],
      ["6 · Estate outcome", money0.format(targetEstate), estateMargin >= 500_000 ? "Strong margin" : estateMargin >= 0 ? "Floor retained" : "Below floor", `${estateMargin >= 0 ? money0.format(estateMargin) + " above" : money0.format(Math.abs(estateMargin)) + " below"} the $1.0m property-inclusive floor.`],
      ["7 · Tax efficiency", money0.format(drag), rail.lumpSum > 0 ? "Source-limited wash" : "No PSS lump wash", `Cumulative Pool C distribution drag [MODELLED] through age ${state.targetAge}; ${rail.washEvidence}`],
      ["8 · Optionality", money0.format(target.ending), target.ending >= 750_000 ? "Flexible capital" : target.ending >= 300_000 ? "Meaningful" : "Narrowing", `Investment capital remains separate from the mortgage-free home and lifelong PSS floor. Pool C is invested, not cash; the active reserve target is ${state.liquidityMonths} months of the starting gap.`],
    ];
    $("objectiveGrid").innerHTML = objectives.map(([label, value, verdict, detail]) => `<article class="objective-card"><div><span>${label}</span><em>${verdict}</em></div><strong>${value}</strong><small>${detail}</small></article>`).join("");

    const orientation = state.spend <= 95_000 ? "estate-first" : state.spend <= 110_000 ? "balanced lifestyle and estate" : state.spend <= 125_000 ? "lifestyle-led" : "high-spending optionality";
    const change = budgetChange(rail);
    $("priorityReading").textContent = `Rail ${state.rail} at ${money0.format(state.spend)} is ${orientation}.`;
    $("priorityTradeoff").textContent = `${change.title}. ${change.detail}`;
  }

  function renderTax(rail, ledger) {
    const cumulativeDrag = ledger.filter((row) => row.age <= state.targetAge).reduce((sum, row) => sum + row.externalTaxDrag, 0);
    const wash = washOutcome(rail, state.washCycles);
    const effectiveCycles = wash.applied.length;
    $("poolCDragTotal").textContent = `${money0.format(cumulativeDrag)} cumulative modelled drag through age ${state.targetAge}; actual tax depends on distributions, gains and implementation.`;
    $("washCyclesOut").textContent = effectiveCycles;
    $("washCycles").max = wash.maxCycles;
    $("washCycles").disabled = wash.maxCycles === 0;
    $("washCycles").value = Math.min(state.washCycles, wash.maxCycles);
    $("washTrack").style.width = `${wash.maxCycles > 0 ? effectiveCycles / wash.maxCycles * 100 : 0}%`;
    const taxableStart = wash.taxableStart;
    const modelledDbtStart = taxableStart * .17;
    const remainingDbt = wash.taxableRemaining * .17;
    $("washStatus").textContent = rail.lumpSum > 0
      ? `${rail.electionLabel}: ${wash.maxCycles} source-limited cycle${wash.maxCycles === 1 ? "" : "s"} can recycle the ${money0.format(rail.lumpSum)} PSS lump; the final cycle is partial when required.`
      : `${rail.electionLabel}: no PSS lump exists, so the PSS wash schedule is unavailable.`;
    $("washBadge").className = "badge modelled";
    $("washBadge").textContent = rail.lumpSum > 0 ? `Direct components · Rail ${rail.key}` : "No PSS wash source";
    $("washSavedLabel").textContent = "Modelled DBT remaining";
    $("washSaved").textContent = money2.format(remainingDbt);
    $("washSavedSub").textContent = `${money2.format(modelledDbtStart - remainingDbt)} modelled reduction after ${effectiveCycles} cycle${effectiveCycles === 1 ? "" : "s"} · ${money0.format(wash.washed)} recycled`;
    const fullWash = Math.min(WASH_AMOUNT, rail.lumpSum);
    $("washTaxablePerCycle").textContent = money0.format(fullWash * rail.washTaxableShare);
    $("washTaxablePerCycleSub").textContent = rail.lumpSum > 0 ? `${pct(rail.washTaxableShare, 2)} direct active-source proportion` : "No PSS lump under this election";
    $("washDbtPerCycle").textContent = money2.format(fullWash * rail.washTaxableShare * .17);
    $("taxEvidence").innerHTML = `
      <div class="evidence-row"><div><b>Direct PSS lump component source</b><span class="badge exact">EXACT</span></div><p>${pct(rail.washTaxableShare, 2)} taxable-taxed, ${rail.lumpSum > 0 ? pct(rail.lumpTaxFree / rail.lumpSum, 2) : "0.00%"} tax-free and 0% untaxed; ${money0.format(taxableStart)} starting taxable component. ${rail.washEvidence}</p></div>
      <div class="evidence-row"><div><b>${rail.electionLabel} components</b><span class="badge exact">EXACT</span></div><p>${money2.format(rail.lumpTaxFree)} tax-free and ${money2.format(rail.lumpTaxableTaxed)} taxable-taxed; taxable-untaxed is ${money2.format(rail.lumpTaxableUntaxed)}.</p></div>
      <div class="evidence-row"><div><b>Illustrative DBT before washes</b><span class="badge modelled">MODELLED</span></div><p>${money2.format(modelledDbtStart)} at the 17% taxed-element planning rate for adult non-dependants.</p></div>
      <div class="evidence-row"><div><b>Provider execution check</b><span class="badge speculative">UNKNOWN</span></div><p>Confirm Hostplus can preserve the re-contributed NCC money as a separate pension interest; refresh actual components before every cycle.</p></div>`;
  }

  function renderGuardrails(rail, inspectionRow) {
    const coverage = rail.netPension / state.spend;
    const estate = inspectionRow.ending + state.home;
    const margin = estate - GROSS_ESTATE_FLOOR;
    $("guardrailIncome").textContent = `PSS covers ${pct(coverage)} of selected spending`;
    $("guardrailCapital").textContent = `${money0.format(inspectionRow.ending)} at inspected age ${state.inspectionAge} [MODELLED]`;
    $("guardrailEstate").textContent = margin >= 0 ? `${money0.format(margin)} above $1.0m gross floor at age ${state.inspectionAge}` : `${money0.format(Math.abs(margin))} below $1.0m gross floor at age ${state.inspectionAge}`;
  }

  function renderFrontierText(rail, points, targetRow) {
    const coverage = rail.netPension / state.spend;
    const estate = targetRow.ending + state.home;
    let verdict = "Balanced lifestyle and estate";
    if (state.spend <= 95_000) verdict = "Estate-maximisation profile";
    else if (state.spend <= 105_000) verdict = "Strong wealth / lifestyle compromise";
    else if (state.spend <= 115_000) verdict = "Balanced lifestyle and estate";
    else if (state.spend <= 125_000) verdict = "Lifestyle-led balance";
    else verdict = "High-spending optionality";
    $("frontierTitle").textContent = `Estate frontier at age ${state.targetAge}`;
    $("frontierSub").textContent = `${pct(state.realReturn)} real return · includes ${money0.format(state.home)} home`;
    $("frontierVerdict").textContent = verdict;
    $("frontierMargin").textContent = `PSS covers ${pct(coverage)} of spending; modelled estate is ${estate >= GROSS_ESTATE_FLOOR ? money0.format(estate - GROSS_ESTATE_FLOOR) + " above" : money0.format(GROSS_ESTATE_FLOOR - estate) + " below"} the $1.0m gross floor.`;
    renderTradeTable(rail, points);
  }

  function renderControls(rail) {
    const basis = PSS_PROJECTION_BASES[state.pssProjectionBasis];
    $("railTitle").textContent = rail.title;
    $("railSourceBadge").textContent = state.rail === "B" ? `${basis.shortLabel} · ${rail.electionKey}` : "March/V5 control";
    $("railSourceBadge").className = `badge ${state.rail === "B" ? "exact" : "modelled"}`;
    $("railPurpose").textContent = rail.purpose;
    $("railA").classList.toggle("active", state.rail === "A");
    $("railB").classList.toggle("active", state.rail === "B");
    $("railA").setAttribute("aria-selected", state.rail === "A");
    $("railB").setAttribute("aria-selected", state.rail === "B");
    document.querySelectorAll("[data-pss-election]").forEach((button) => {
      const option = basis.elections[button.dataset.pssElection];
      const active = state.rail === "B" && button.dataset.pssElection === state.pssElection;
      button.disabled = !option;
      button.setAttribute("aria-disabled", String(!option));
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
      const detail = button.querySelector("small");
      if (detail) detail.textContent = option ? `${money0.format(option.netPension)} net · ${option.lumpSum > 0 ? money0.format(option.lumpSum) + " lump" : "no lump"}` : "6/5/3 PDF not supplied";
    });
    $("electionContext").textContent = state.rail === "B"
      ? `${rail.electionLabel} · ${money2.format(rail.netPension / 26)} net/pf · ${money0.format(rail.lumpSum)} lump. Provider basis: ${pct(basis.fundEarnings)} earnings, ${pct(basis.salaryGrowth)} salary growth, ${pct(basis.cpi)} CPI before retirement; the ${pct(state.realReturn)} site return is separate and post-retirement.`
      : "Rail A is the March/V5 historical control. Choose a September election above to return to Rail B.";
    $("basisCurrent").classList.toggle("active", state.pssProjectionBasis === "source-825");
    $("basisCurrent").setAttribute("aria-pressed", String(state.pssProjectionBasis === "source-825"));
    $("basisPrudent").classList.toggle("active", state.pssProjectionBasis === "prudent-630");
    $("basisPrudent").setAttribute("aria-pressed", String(state.pssProjectionBasis === "prudent-630"));
    $("basisBoundary").innerHTML = `<span><b>CSC before retirement</b>${basis.shortLabel}% · ${pct(basis.realFundEarnings, 2)} real fund equivalent</span><i>→</i><span><b>Retirement-day opening</b>PSS pension, lump and tax components</span><i>→</i><span><b>Site after retirement</b>${pct(state.realReturn)} real · all projections update</span>`;
    $("spend").value = state.spend;
    $("return").value = state.realReturn * 100;
    $("targetAge").value = state.targetAge;
    $("home").value = state.home;
    $("spendOut").textContent = money0.format(state.spend);
    $("returnOut").textContent = pct(state.realReturn);
    $("ageOut").textContent = state.targetAge;
    $("homeOut").textContent = money0.format(state.home);
    $("cashflowContext").textContent = `Rail ${state.rail} · ${money0.format(state.spend)} spending · ${pct(state.realReturn)} real · ${state.taxYear} salary equivalent`;
    const startingGap = Math.max(0, state.spend - rail.netPension);
    const reserveTarget = startingGap * state.liquidityMonths / 12;
    const reserveGap = Math.max(0, reserveTarget - rail.poolC);
    $("basisReturn").textContent = `${pct(state.realReturn)} real p.a.`;
    $("basisReserve").textContent = `${state.liquidityMonths} months = ${money0.format(reserveTarget)}`;
    $("basisReserveDetail").textContent = `Pool C currently ${money0.format(rail.poolC)} and is invested, not cash.${reserveGap > 0 ? ` Policy gap ${money0.format(reserveGap)}.` : ""}`;
  }

  function renderAll() {
    const rail = currentRail();
    const ledger = operationalLedger(rail, state.spend, state.realReturn);
    const targetRow = rowAt(ledger, state.targetAge);
    const inspectionRow = rowAt(ledger, state.inspectionAge);
    state.selectedIncomeAge = clamp(state.selectedIncomeAge, 61, 95);
    state.selectedCapitalAge = clamp(state.selectedCapitalAge, 60, 95);
    const points = frontierPoints(rail);

    if (embedded) {
      renderControls(rail);
      activeVisualLedger = ledger;
      if(embedPanel==="studio"){renderVisualStudio(ledger);}
      if(embedPanel==="cashflow"){renderIncomeChart(ledger);renderSelectedCashflow(rowAt(ledger,state.selectedIncomeAge));}
      if(embedPanel==="returns"){renderCapitalChart(rail,ledger);renderCapitalReadout(rowAt(ledger,state.selectedCapitalAge));}
      if(embedPanel==="map"){renderArchitecture(rail);renderObjectives(rail,ledger);renderGuardrails(rail,inspectionRow);
        document.querySelectorAll("#timeline button").forEach(button=>{const active=Number(button.dataset.age)===state.inspectionAge;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});
      }
      if(embedPanel==="trade"){renderTradeTable(rail,points);}
      return;
    }
    renderControls(rail);
    renderMetrics(rail, targetRow);
    renderArchitecture(rail);
    renderIncomeChart(ledger);
    renderSelectedCashflow(rowAt(ledger, state.selectedIncomeAge));
    renderCapitalChart(rail, ledger);
    renderCapitalReadout(rowAt(ledger, state.selectedCapitalAge));
    renderVisualStudio(ledger);
    renderFrontierChart(points);
    renderFrontierText(rail, points, targetRow);
    renderObjectives(rail, ledger);
    renderTax(rail, ledger);
    renderGuardrails(rail, inspectionRow);
    document.querySelectorAll("#timeline button").forEach((button) => {
      const active = Number(button.dataset.age) === state.inspectionAge;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    persistScenario();
  }

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#03080f" : "#eef3fb";
    $("themeToggle").textContent = theme === "dark" ? "Light" : "Dark";
    $("themeToggle").setAttribute("aria-label", `Switch to ${theme === "dark" ? "light" : "dark"} theme`);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
      localStorage.setItem("robinson-atlas-theme", theme);
    } catch { /* preference only */ }
    renderAll();
  }

  $("railA").addEventListener("click", () => { state.rail = "A"; state.washCycles = washOutcome(RAILS.A, 99).maxCycles; renderAll(); });
  $("railB").addEventListener("click", () => { state.rail = "B"; state.washCycles = washOutcome(railBForElection(state.pssElection, state.pssProjectionBasis), 99).maxCycles; renderAll(); });
  function selectProjectionBasis(basisKey) {
    state.pssProjectionBasis = normaliseProjectionBasis(basisKey);
    state.pssElection = normaliseElectionForBasis(state.pssProjectionBasis, state.pssElection);
    state.rail = "B";
    state.washCycles = washOutcome(railBForElection(state.pssElection, state.pssProjectionBasis), 99).maxCycles;
    renderAll();
  }
  $("basisCurrent").addEventListener("click", () => selectProjectionBasis("source-825"));
  $("basisPrudent").addEventListener("click", () => selectProjectionBasis("prudent-630"));
  document.querySelectorAll("[data-pss-election]").forEach((button) => button.addEventListener("click", () => {
    state.pssElection = button.dataset.pssElection;
    state.rail = "B";
    state.washCycles = washOutcome(railBForElection(state.pssElection, state.pssProjectionBasis), 99).maxCycles;
    renderAll();
  }));
  $("spend").addEventListener("input", (event) => { state.spend = Number(event.target.value); renderAll(); });
  $("return").addEventListener("input", (event) => { state.realReturn = Number(event.target.value) / 100; renderAll(); });
  $("targetAge").addEventListener("input", (event) => { state.targetAge = Number(event.target.value); state.selectedCapitalAge = state.targetAge; state.inspectionAge = state.targetAge; renderAll(); });
  $("home").addEventListener("input", (event) => { state.home = Number(event.target.value); renderAll(); });
  $("incomeAgeSelect").addEventListener("change", (event) => {
    state.selectedIncomeAge = Number(event.target.value);
    renderSelectedCashflow(rowAt(operationalLedger(currentRail(), state.spend, state.realReturn), state.selectedIncomeAge));
  });
  $("capitalAgeSelect").addEventListener("change", (event) => {
    selectCapitalAge(operationalLedger(currentRail(), state.spend, state.realReturn), Number(event.target.value));
  });
  $("visualAgeRange").addEventListener("input", (event) => selectCapitalAge(activeVisualLedger, Number(event.target.value)));
  $("visualMilestones").querySelectorAll("button").forEach((button) => button.addEventListener("click", () => selectCapitalAge(activeVisualLedger, Number(button.dataset.visualAge))));
  $("visualModeTabs").querySelectorAll("button").forEach((button) => button.addEventListener("click", () => {
    state.visualMode = button.dataset.visualMode;
    sendHost({type:"view",view:state.visualMode});
    stopVisualPlay();
    renderAll();
  }));
  $("visualDimensionToggle").addEventListener("click", () => { state.visualPerspective = !state.visualPerspective; renderVisualStudio(activeVisualLedger); });
  $("visualCompareRail").addEventListener("click", () => { state.compareRail = !state.compareRail; renderVisualStudio(activeVisualLedger); });
  $("visualFocusToggle").addEventListener("click", () => {
    const active = document.body.classList.toggle("visual-focus-open");
    $("visualFocusToggle").classList.toggle("active", active);
    $("visualFocusToggle").setAttribute("aria-pressed", String(active));
    $("visualFocusToggle").textContent = active ? "Close focus" : "Focus view";
    setTimeout(() => renderVisualStudio(activeVisualLedger), 40);
  });
  $("visualPlay").addEventListener("click", toggleVisualPlay);
  $("visualPlayMobile").addEventListener("click", toggleVisualPlay);
  $("visualCanvas").addEventListener("pointerdown", (event) => {
    if (!visualGeometry || visualGeometry.mode === "static") return;
    visualPointerDown = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    selectCapitalAge(activeVisualLedger, visualAgeFromPoint(event));
  });
  $("visualCanvas").addEventListener("pointermove", (event) => {
    renderVisualHover(event);
    if (visualPointerDown) selectCapitalAge(activeVisualLedger, visualAgeFromPoint(event));
  });
  $("visualCanvas").addEventListener("pointerup", () => { visualPointerDown = false; });
  $("visualCanvas").addEventListener("pointercancel", () => { visualPointerDown = false; });
  $("visualCanvas").addEventListener("pointerleave", () => { visualPointerDown = false; $("visualHover").hidden = true; });
  $("visualCanvas").addEventListener("keydown", (event) => {
    if (["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp", "Home", "End"].includes(event.key)) event.preventDefault();
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") selectCapitalAge(activeVisualLedger, state.selectedCapitalAge - 1);
    if (event.key === "ArrowRight" || event.key === "ArrowUp") selectCapitalAge(activeVisualLedger, state.selectedCapitalAge + 1);
    if (event.key === "Home") selectCapitalAge(activeVisualLedger, 60);
    if (event.key === "End") selectCapitalAge(activeVisualLedger, 95);
  });
  let visualResizeTimer;
  window.addEventListener("resize", () => { clearTimeout(visualResizeTimer); visualResizeTimer = setTimeout(() => { if (activeVisualLedger.length) renderVisualStudio(activeVisualLedger); }, 100); });
  $("washCycles").addEventListener("input", (event) => { state.washCycles = Number(event.target.value); renderTax(currentRail(), operationalLedger(currentRail(), state.spend, state.realReturn)); });
  $("resetScenario").addEventListener("click", () => {
    stopVisualPlay();
    Object.assign(state, { rail: "B", pssElection: "70-30", pssProjectionBasis: "source-825", spend: 110_000, realReturn: .05, targetAge: 75, home: 500_000, taxYear: "2026-27", liquidityMonths: 12, simulationSeed: 20260814, selectedIncomeAge: 61, selectedCapitalAge: 75, inspectionAge: 75, washCycles: 4, visualMode: "horizon", visualPerspective: true, compareRail: false });
    renderAll();
    showToast("Rail B central baseline restored.");
  });
  $("themeToggle").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
  $("menuToggle").addEventListener("click", () => {
    const open = $("mobileNav").classList.toggle("open");
    $("menuToggle").setAttribute("aria-expanded", open);
    $("menuToggle").textContent = open ? "Close" : "Menu";
  });
  $("mobileNav").querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
    $("mobileNav").classList.remove("open");
    $("menuToggle").setAttribute("aria-expanded", "false");
    $("menuToggle").textContent = "Menu";
  }));
  $("timeline").querySelectorAll("button").forEach((button) => button.addEventListener("click", () => {
    state.inspectionAge = clamp(Number(button.dataset.age), 60, 95);
    state.selectedCapitalAge = state.inspectionAge;
    renderAll();
    document.getElementById("lifecycle").scrollIntoView({ behavior: "smooth", block: "start" });
  }));
  $("copyScenario").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      showToast("Scenario link copied.");
    } catch {
      showToast("Copy was unavailable; use the browser address bar.");
    }
  });

  document.addEventListener("keydown", (event) => {
    if (embedded && event.key === "Escape") sendHost({type:"close-focus"});
    if (event.key === "Escape" && document.body.classList.contains("visual-focus-open")) {
      document.body.classList.remove("visual-focus-open");
      $("visualFocusToggle").classList.remove("active");
      $("visualFocusToggle").setAttribute("aria-pressed", "false");
      $("visualFocusToggle").textContent = "Focus view";
      setTimeout(() => renderVisualStudio(activeVisualLedger), 40);
      return;
    }
    if (!embedded && (event.key === "r" || event.key === "R") && !/input|textarea|select/i.test(document.activeElement.tagName)) {
      state.rail = state.rail === "A" ? "B" : "A";
      state.washCycles = washOutcome(currentRail(), 99).maxCycles;
      renderAll();
    }
  });

  const initialTheme = (() => {
    const fromQuery = normaliseTheme(params.get("theme"));
    if (fromQuery) return fromQuery;
    try {
      return normaliseTheme(localStorage.getItem(THEME_STORAGE_KEY))
        || normaliseTheme(localStorage.getItem("robinson-atlas-theme"))
        || "light";
    } catch { return "light"; }
  })();
  document.documentElement.dataset.theme = initialTheme === "dark" ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = initialTheme === "dark" ? "#03080f" : "#eef3fb";
  try { if(!embedded) localStorage.setItem(THEME_STORAGE_KEY, document.documentElement.dataset.theme); } catch { /* preference only */ }
  $("themeToggle").textContent = initialTheme === "dark" ? "Light" : "Dark";
  $("themeToggle").setAttribute("aria-label", `Switch to ${initialTheme === "dark" ? "light" : "dark"} theme`);
  $("incomeAgeSelect").innerHTML = Array.from({ length: 35 }, (_, index) => 61 + index).map((age) => `<option value="${age}">Year ${age - 60} · age ${age - 1}→${age}</option>`).join("");
  $("capitalAgeSelect").innerHTML = Array.from({ length: 36 }, (_, index) => 60 + index).map((age) => `<option value="${age}">Age ${age}</option>`).join("");
  state.washCycles = washOutcome(currentRail(), 99).maxCycles;
  renderAll();

  if (embedded) {
    window.addEventListener("message",(event)=>{
      if(event.origin!==location.origin || event.source!==window.parent || event.data?.channel!=="retirement-explorer-v1" || event.data.type!=="scenario")return;
      const input=event.data.scenario;
      if(!input || !Number.isFinite(input.realReturn) || !Number.isFinite(input.spend))return;
      const oldTarget=state.targetAge;
      state.rail=input.rail==="A"?"A":"B";
      state.pssProjectionBasis=normaliseProjectionBasis(input.pssProjectionBasis);
      state.pssElection=normaliseElectionForBasis(state.pssProjectionBasis,input.pssElection);
      state.spend=clamp(input.spend,76000,MAX_FLAT_SPEND);
      state.realReturn=clamp(input.realReturn,.02,.075);
      state.targetAge=clamp(Number(input.targetAge)||75,70,95);
      state.home=clamp(Number(input.homeValue)||500000,300000,1000000);
      state.taxYear=input.taxYear==="2027-28"?"2027-28":"2026-27";
      state.liquidityMonths=clamp(Number(input.liquidityMonths)||0,0,24);
      state.simulationSeed=Number(input.simulationSeed)||20260814;
      if(oldTarget!==state.targetAge){state.selectedCapitalAge=state.targetAge;state.inspectionAge=state.targetAge;}
      document.documentElement.dataset.theme=event.data.theme==="dark"?"dark":"light";
      renderAll();
    });
    let previousHeight=0;
    const reportHeight=()=>{
      const height=Math.ceil(document.body.getBoundingClientRect().height);
      if(Math.abs(height-previousHeight)>2){previousHeight=height;sendHost({type:"height",height});}
    };
    new ResizeObserver(reportHeight).observe(document.body);
    sendHost({type:"ready"});
    reportHeight();
    document.querySelectorAll('a').forEach(link=>{link.target="_top";});
  }
})();
