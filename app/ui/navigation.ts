import { type SectionKey, type ScenarioTool, type Theme, type ComparisonPlan } from "./command-model";

export const NAV: { key: SectionKey; label: string; group: string }[] = [
  { key: "overview", label: "Command Centre", group: "Decide" },
  { key: "scenario", label: "Scenario", group: "Decide" },
  { key: "pre60", label: "Present → 60", group: "Build" },
  { key: "pss", label: "PSS & three pools", group: "Build" },
  { key: "estate", label: "Tax & estate", group: "Protect" },
  { key: "vr", label: "VR option", group: "Protect" },
  { key: "benchmark", label: "Global position", group: "Context" },
  { key: "review", label: "Annual review", group: "Context" },
  { key: "evidence", label: "Evidence & audit", group: "Context" },
];

export const SCENARIO_TOOLS: { key: ScenarioTool; label: string; hint: string }[] = [
  { key: "lab", label: "Lab", hint: "Adjust one plan and see its immediate income, capital and estate effects." },
  { key: "explore", label: "Explore", hint: "See the plan as six interactive illustrations, annual income, return paths or a strategy map." },
  { key: "compare", label: "Compare", hint: "Compare the balanced, lifestyle-led and estate-first presets on like-for-like assumptions." },
  { key: "frontier", label: "Frontier", hint: "Trade annual spending against later investment capital and estate." },
  { key: "surface", label: "Surface", hint: "Compare what stays invested after spending from your pension and both investment pools." },
  { key: "risk", label: "Risk", hint: "Stress sequence, volatility and capital-routing outcomes." },
];

export type GuideCopy = { use: string; read: string; limit: string };
export const SECTION_GUIDES: Partial<Record<SectionKey, GuideCopy>> = {
  overview: { use: "Open Active comparison plan to check your pension election, annual spending, investment return and target age.", read: "Planned spending is your budget. Funded spending is what the pension and allowed withdrawals pay. A shortfall is the unpaid part of the budget.", limit: "Investment balances exclude the home. Gross estate adds your home before costs and tax. The payslip shows pay after payroll deductions. Household bills are unknown, so the comparison cannot show spare cash." },
  pre60: { use: "Follow the dated contribution phases and change the contribution inputs to test the balance at 60.", read: "Compare the projected Hostplus balance with the source-backed retirement opening; a sensitivity is not a new provider estimate.", limit: "Contribution timing and investment returns are assumptions. Check actual balances and contribution records before using a result." },
  pss: { use: "Select one CSC projection basis and one PSS election, then inspect the pension, lump sum and Pool A/B/C opening.", read: "A larger pension may leave a smaller lump and less Pool A headroom; compare spending support as well as capital.", limit: "The two provider bases use different source snapshots. Hostplus tax components and future provider execution remain unresolved." },
  estate: { use: "Review gross and illustrative after-tax estate separately, then inspect the source-limited NCC wash assumptions.", read: "Notice which assets are in super, outside super and in the home before comparing outcomes.", limit: "Beneficiary status, actual tax components, gains and contribution eligibility must be confirmed; these are modelled tax comparisons." },
  vr: { use: "Choose an age and pathway, then inspect the age-60 source anchor and the illustrated bridge from earlier retirement.", read: "Compare pension start, investable cash and the capital at 60 for each pathway.", limit: "Ages 57–59 are illustrations, not CSC quotations. Obtain formal estimates and tax components before deciding." },
  benchmark: { use: "Use the external spending figures as context beside your own after-tax cashflow and active plan.", read: "Compare household type and assumptions before drawing a conclusion from a benchmark.", limit: "The pay reference is after payroll deductions. Household costs are unknown. Check funded retirement spending in Risk before comparing budgets." },
  review: { use: "Select Capture current snapshot before recording actual spending or investment balances. Use the checklist to record your review.", read: "Compare the snapshot, actuals and latest forecast for the same age. Recorded actuals stay tied to their saved forecast.", limit: "Review records are saved in this browser. Use Export settings and Download full backup to include them." },
  evidence: { use: "Check the source register and the EXACT, ESTIMATED, MODELLED and SPECULATIVE labels.", read: "Trace an important figure to its active rail, election, provider basis and dated source.", limit: "The site publishes derived figures, not the private source PDFs; revisit source and rule changes before acting." },
};
export const SCENARIO_GUIDES: Record<ScenarioTool, GuideCopy> = {
  lab: { use: "Set an annual after-tax budget and read the ledger. Use Solve and spend to preview a spending or return change. Open First retirement year and fund payment dates to enter starting bank cash, dated deposits and extra bills.", read: "Compare spending paid and unpaid with investments left. Select Update calendar for date changes and Calculate cash balance for deposits and bills. The lowest bank balance checks opening cash and each closing balance. The first day short checks closing cash only. Apply a Solve and spend result when you want to use it in the active plan.", limit: "The cash estimate depends on the dates and amounts you enter. Check your investment goal separately in Risk." },
  explore: { use: "Choose an illustration or Income by year. Tap the chart or move the age control to inspect a year.", read: "Use Income by year to see what funded spending. Open Table for the full ledger. The gap is the budget above net PSS. Gross draw is the actual withdrawal, including any surplus saved. Select Compare Rail for both sets of balances at the inspected age. Changing the age you inspect keeps the plan's investment checkpoint in Active comparison plan.", limit: "Explore uses Command Centre's flat budget and keeps Pool C invested. Set spending by age and other Pool C rules in V23." },
  compare: { use: "Read the preset cards with the current investment return and target age. Select Use spend & rail to adopt a card's budget and rail here. Preview this example in V23 opens a temporary, read-only copy. Your working plans stay put until you explicitly apply a change.", read: "Read spending, investments and gross estate together. The joint count requires every annual budget to be paid and the investment goal to be reached. Compare and Risk test both rails against the same 600 histories. Add a later age in Active comparison plan to see that balance too.", limit: "A higher investment balance can come from spending less. Use Risk to check whether the budget is paid in every year." },
  frontier: { use: "Select a spending point or move the annual spending control. Use Active comparison plan to change the target age.", read: "Compare what you requested with what was actually paid. When withdrawals run out, a smaller request can fund more spending over time. The estate figure adds the selected home value.", limit: "A triangle flags unpaid spending. Red marks investments below your goal. Preview the next budget before applying it. Open Risk for the year-by-year breakdown." },
  surface: { use: "Tap a point or select it with the arrow keys to preview an annual budget and assumed real return. The preview stays visible after selection.", read: "Compare keeping Pool C invested with drawing it after Pools A and B. Read the amount unfunded alongside investments left at your target age.", limit: "Apply updates the budget and return in Command Centre, where Pool C stays invested. Open the V23 draft to test Pool C withdrawals." },
  risk: { use: "Open Edit investment goal and ages to set your minimum and the birthdays to check. Enter an essentials budget to check it separately.", read: "The joint check counts histories that pay the budget every year and reach the investment minimum at the chosen age. When spending first falls short counts each history once. The typical gap is the median unpaid amount in that first year. Select Inspect one path to see how it was funded.", limit: "The funding and investment checks use the same 600 histories with 12% volatility and keep Pool C invested. If essentials exceed the annual budget, preview spending that amount first. A gap can come from the lower spending instruction alone. The 3D volume uses a separate sample with its own size and volatility. Its filters track Pool A at 95. Only the annual funding checks tell you whether bills were paid." },
};

export const FRONTIER_SPENDS = [90_000, 100_000, 110_000, 120_000, 130_000];
export const RETURNS = [0.04, 0.05, 0.065];

export const THEME_STORAGE_KEY = "robinson-retirement-theme";
export const NAV_DRAWER_MEDIA = "(max-width: 1180px)";

export function normaliseTheme(value: string | null | undefined): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}

export function initialTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  const queryTheme = normaliseTheme(new URLSearchParams(window.location.search).get("theme"));
  if (queryTheme) return queryTheme;
  try {
    return normaliseTheme(window.localStorage.getItem(THEME_STORAGE_KEY))
      ?? normaliseTheme(window.localStorage.getItem("robinson-atlas-theme"))
      ?? "dark";
  } catch {
    return "dark";
  }
}

export const COMPARISON_PLANS: Record<string, ComparisonPlan> = {
  baseline: { label: "Balanced baseline", intent: "Central lifestyle and estate compromise", rail: "B", spend: 110_000 },
  lifestyle: { label: "Lifestyle-led", intent: "More active-retirement spending", rail: "B", spend: 130_000 },
  estate: { label: "Estate-first", intent: "Lower draw and conservative rail", rail: "A", spend: 90_000 },
};
