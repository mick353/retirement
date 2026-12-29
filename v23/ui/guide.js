"use strict";
/* ═══════════════ V23 FEATURE LAYER ═══════════════
   Additive only — reads the existing engine's DOM/controls, never rewrites them.
   Namespaced v23-. All figures referenced are REAL (today's dollars).        */
(function(){

/* ---------- per-page guide content ---------- */
const GUIDE = {
executive:{t:"Executive summary",w:"Board-level snapshot: capital at the target age tested against the floor, target and strong bands, with traffic-light badges and the wash-strategy status line.",h:["Start every session here.","Badges recompute live as you move any assumption slider.","Green = clears the band on the likely path; amber = clears only in stronger cases; red = breach."],f:[
["Floor / Target / Strong badges","Capital at the selected target age tested against three planning bands. The minimum you set takes priority, even if the profile target or strong reference sits below it. This check does not test every intervening year."],
["Floor margin / Target margin","Dollar gap between projected capital at target age and that band. Negative = breach."],
["Wash strategy line","A planning status only: the engine uses a birthday-model proxy. A real wash requires the verified prior-30-June TSB, current cap, legal timing and provider/ATO eligibility confirmation."],
["TBC planning anchor","The $2.1M transfer balance cap used for Day-1 allocation (real dollars)."],
["Pool A / B / C start","Day-1 opening balances after the cap-kiss allocation."],
["Average usable income","Pension and investment withdrawals used for spending, averaged over the likely path to 95. This includes any Pool C amount spent under the active rule. Savings and recycled surplus stay invested."],
["Minimum investment goal","The badge compares investments with the minimum you set in Plan controls. Reaching the minimum exactly counts as meeting it."],
["Executive scenario table","The active return and the 4% and 5% comparisons show the balance and dollar margin at the selected age. Profile target and strong references have their own columns. A lower reference cannot pass the minimum check."],
["Active capital @target / reference range","The active card follows the selected likely-return control. The separate 4–5% range is a labelled comparison reference."],
["Day 1 values note","Opening balances follow Rail A or the selected source-backed Rail B election and provider basis. The prudent 100% election uses the 9 September source."],
["Capital @target — active / 4–5% reference","The active result uses your selected likely return. The conservative 4% and reference 5% paths remain visible only as comparison rails."],
["NCC blocked","A planning warning only. It cannot determine real non-concessional contribution eligibility because the model does not hold the actual prior-30-June TSB or provider timing evidence."]]},
decisionbrief:{t:"Decision brief",w:"See how much of your budget the plan can pay through your target age and how much stays invested.",h:["Set the target age and minimum investment goal in Plan controls. Add a later check to compare both ages.","Enter an after-tax essentials budget to check essential costs separately.","Run Compare alternatives to test the plans on the same 200 market paths. Under When spending first falls short, choose a plan and the full budget or essentials.","Select Inspect one path to see a simulated year's pension, withdrawals and closing balances. The first-shortfall button on the main brief opens the steady-return year.","Use Print → Brief pack for a readable copy. Export settings offers a plan-only file or a full backup with your notes."],f:[
["Active PSS election","Shows the current election and source basis, including any custom opening figures. Rail A is the historical benchmark."],
["Spending through the selected age","Shows how much of the plan the likely path funds and when the first shortfall starts. See Income & draws for the annual detail and the separate average through age 95."],
["Essentials","Checks the amount you need in each spending year through the selected age. A $122,000 budget against $130,000 essentials misses $8,000 by design, even when the pension could cover both. Preview the essentials budget to see all years at that level. The active budget stays in place until Apply."],
["See the figures","Open the exact first missed year from the spending summary. Check the requested budget, how much the pension and each pool paid, any unpaid amount and the remaining investments."],
["Why results differ","The steady path assumes the same real return each year. Drafts use the same 200 market paths for each alternative. Monte Carlo fan uses the run count in Plan controls. Command Centre Risk uses 600 paths and a different opening balance to initialise its sample. A matching seed alone cannot make these samples identical."],
["When spending first falls short","Each history counts once for the selected spending check. The cumulative count includes all first misses by that birthday. The typical gap is the median unpaid amount in the first year among histories that first missed in that year."],
["Investments at your checkpoints","Shows what remains across Pools A, B and C on each selected birthday. The figures exclude your home."],
["Capital at the target age","All three bars use the same election and spending policy. The steady returns are 4%, 5%, and the likely return you selected."],
["Investment floor","This is the minimum you want across all investments on the selected date. Your investments may clear the goal and still leave a spending gap if Pool C is protected."],
["Pool C reserve","The capped rule allows only the amount above this separate limit to be drawn after Pools A and B. Market losses can take Pool C below the reserve. Choose whether one-offs may draw under the same limit."]]},
overview:{t:"Overview",w:"The active Day-1 architecture: selected PSS election, TBC allocation, three-scenario trajectory and mandatory ABP draw schedule.",h:["Rail A is the historical March/V5 control. Both Rail B bases have four direct CSC estimates; the prudent 100% pension estimate is dated 9 September, while its other three elections are dated 1 September.","The allocation grid shows the order money moves on Day 1; the draw table shows planning minimums. The provider determines actual financial-year payments."],f:[
["Combined capital @60","PSS commuted lump sum + projected Hostplus balance — the total rollover pool."],
["Gross / Net PSS pension","Gross is the selected source pension before tax treatment; net is the source estimate of spendable pension income. The gross amount also determines the modelled ×16 transfer-balance special value."],
["Pension special value (SV)","Gross pension × 16 — the amount the DB pension consumes of the transfer balance cap. Fixed at commencement, never re-indexed."],
["TBC at retirement","$2.1M planning anchor (today's dollars)."],
["Initial TBC headroom","TBC − SV: the room left for Pool A."],
["PSS lump → Pool A","The lump sum absorbs headroom first."],
["Hostplus → Pool A","Hostplus fills the remaining headroom to the cap (less the $5k buffer)."],
["Hostplus → Pool B","Any overflow above the cap parks in accumulation (15% earnings tax) and is withdrawn to Pool C on Day 1."],
["Day-1 headroom remaining","Should read ≈ $5,000 — the deliberate buffer below the cap."],
["Mandatory draw schedule","Current ABP minimum percentage bands used for planning. The provider calculates the legal financial-year payment, including a pro-rated first year; these rows show available income, not spending that must occur."]]},
pre60:{t:"Pre-60 tracker",w:"A dated contribution-plan tracker to December 2033, with an editable Hostplus sensitivity and a comparison against the fixed source-backed retirement opening.",h:["Enter an actual Hostplus balance and age to test the tracker. This page displays a sensitivity; it does not replace the retirement opening used elsewhere.","The phase cards describe the original plan dates. Check actual contribution records before treating a phase as completed."],f:[
["Phase 1 (to Jul 2026)","Liquidity phase: growth only, no new contributions while the cash/debt runway completes."],
["Phase 2 (Jul 2026)","$650/pf salary sacrifice begins — all SS, nil direct."],
["Phase 3 (Mar 2028)","$650/pf SS + $550/pf direct = $1,200/pf total."],
["Current age / balance inputs","Recalibration inputs — use actual statement figures, not estimates."],
["Annual real return assumption","The pre-60 growth rate used for the Hostplus projection (real, after fees)."],
["Projected Hostplus @60","A quarterly tracker using your effective annual real return and prorated periods. It credits $650 gross salary sacrifice less 15% contributions tax and adds $550 after tax in the final phase. To change the retirement model’s opening, use Profile & PSS."],
["Reconciliation gap","The tracker and the fixed $317,448 retirement opening use different inputs and timing. A gap is a prompt to check current statements and contribution assumptions; editing this tracker does not automatically update the retirement model."]]},
twopool:{t:"Three-pool structure",w:"Mechanics and balances of Pool A (ABP, 0% earnings tax), Pool B (accumulation transit, normally opens $0) and Pool C (external ETF).",h:["Pool C stays invested by default. In Plan controls you can let it pay remaining spending after Pools A and B, or limit withdrawals to the amount above a reserve.","The opening cards show balances before any retirement expense. The birthday charts show what remains after payments and transfers."],f:[
["Pool A at retirement","Opening account-based pension balance before any one-off."],
["Pool B at retirement","$0 — transit vehicle only; anything landing here moves out on Day 1 (and later hosts wash re-contributions until each cycle commutes)."],
["Pool C at retirement","External ETF portfolio opening balance (Pool B Day-1 withdrawal + one-off seed)."],
["After withdrawals and transfers","The amount left after funding any one-off, withdrawals and transfers."],
["Closing accumulation balance","Pool B can be zero when the money moves out on retirement day."],
["Closing external balance","Pool C includes its own returns and any deposits, less withdrawals under the selected rule."],
["Chart series: Pool A (ABP) / Pool B (Accum) / Pool C (External ETF)","Balance of each pool by age. Pool B tracks flat at $0 for the whole projection — that is correct, it is a transit vehicle only."]]},
trajectory:{t:"Capital trajectory",w:"Total and per-pool investments by age, with a breakdown of how opening capital reaches the target-age balance on the likely path.",h:["Hover/tap any age for exact real-dollar figures.","Add net investment growth and pension saved to opening investments, then subtract funded spending from investments and any one-offs paid."],f:[
["Three-scenario chart","Conservative / Base / Strong total-capital lines against the floor, target and strong reference bands."],
["Opening to closing capital","The bars show cumulative amounts from retirement to the target age. Transfers between investment pools do not change total capital."],
["Pools chart","Pool A vs B vs C vs Total on the likely path — shows the A-shrinks/C-grows crossover."]]},
income:{t:"Income & draws",w:"Set your planned spending and see what the pension and investments can pay each year.",h:["For one budget, choose Total annual spending in Plan controls and select Apply spending.","To change spending with age, choose Spending by age. Pick Total spending for the whole after-tax budget, or Extra above net PSS for a pension top-up. A new band starting at 70 takes effect on your 70th birthday.","Read planned spending, funded spending and the shortfall together. A net pension larger than your budget leaves a surplus that goes into Pool C."],f:[
["Average annual spending funded","Total annual living costs the plan pays from retirement through age 95, divided by the number of spending years. The opening balance and separately itemised one-offs are outside the average. Compare with the planned amount and any average shortfall."],
["PSS net pension","Full after-tax pension in today’s dollars. The model invests any part left over after spending in Pool C."],
["Total spending funded to age 95","Cumulative amount spent over the modelled retirement years, in today’s dollars."],
["Income composition chart","Stacked bands: PSS pension + compulsory draw consumed + extra Pool A/B draw + any explicit Pool C support. Each source appears only when the active gap and funding policy require it."],
["Target funded","The share of your planned lifestyle gap that the active funding policy actually supplies in that phase. 100% = fully funded; 12% = only 12 cents of each planned gap dollar is delivered; 0% = the PSS pension continues but none of the additional gap is funded."],
["Mandatory used","The share of the compulsory ABP payment that you actually spend. It is capped at 100%; any spending above the compulsory payment appears separately as Extra Pool A withdrawal. N/A means there was no compulsory payment to compare."],
["Gap ÷ portfolio earnings","The funded lifestyle gap divided by investment earnings from Pool A + Pool C. At or below 100% means the gap fits inside current portfolio growth; above 100% means the plan also consumes capital. This is a comparison, not a spending control."],
["Avg portfolio earnings","Average annual investment return generated by Pool A + Pool C in that phase, before spending. Pool C remains a growth and estate pool unless you deliberately change that policy."],
["Avg compulsory ABP payment","Average minimum payment calculated from the Pool A balance and the applicable statutory age rate. It can become very small after Pool A has been heavily drawn down. Your provider determines the legal financial-year amount, including first-year pro-rating."],
["Avg planned gap / funded gap / shortfall","Planned gap is the amount requested above the PSS pension by your age band. Funded gap is what the active PSS, Pool A/B and Pool C policy actually delivers. Shortfall is the difference; it is never silently counted as income or spending."],
["Band input","The exact age-band setting that created this lifestyle phase. Editing or adding a 'From age' band creates one matching row; it is never averaged into a preset calendar bucket."],
["Avg lifestyle gap","The average annual amount spent from investments in that band. It includes the mandatory draw you used, any extra Pool A or B draw and any Pool C withdrawal allowed by your rule."],
["Avg spent from mandatory","The portion of the lifestyle gap funded from the compulsory ABP minimum draw."],
["Avg voluntary Pool A/B draw","The portion of the lifestyle gap that exceeds the compulsory ABP minimum and is funded from Pools A or B. It is structurally $0 in 'Override: % of mandatory drawdown' mode. Pool C support, when selected and needed, is shown separately."],
["Gross salary equivalent","The illustrative resident salary that leaves the same spendable amount, including a 2% Medicare levy. The table shows the comparison year. A Command Centre hand-off carries its selected year."],
["Max without extra draw","This line adds your net pension and the modelled mandatory draw for that year. A larger budget may need additional withdrawals or leave a shortfall."],
["Avg surplus→C","Average unconsumed mandatory draw recycled out of the ABP — the first $5,000 refills Pool A headroom, essentially everything after routes to Pool C."],
["Retained /yr","Average investment earnings plus saved PSS pension minus spending from investments. A negative amount means the plan uses more capital than those sources add over the period."],
["Retained (phase)","The same cashflow summed over all the years in the phase."],
["Avg funded spending /yr · /pf · Cumulative","Spending covered by the pension and investment withdrawals. The first two columns show the annual and fortnightly averages. Cumulative adds up funded spending from retirement through that row."],
["Lifestyle phases","Each phase follows a spending rule from the age-band editor. It can have several rows if its funding changes. For percentage bands, the Band input column includes the average mandatory draw or positive earnings that the percentage applies to."],
["Investment earnings (Pool A + Pool C)","Second chart, green area: the total return the portfolio generated that year, before any spending. This is the pot the '% of earnings' rule divides."],
["Lifestyle spending (gap)","The line shows the amount investments actually paid. Compare it with investment earnings for the same year. Spending above earnings uses capital."],
["Retained earnings (compounds)","Second chart, dashed line: earnings minus spending. Positive = growth left invested to compound. Below the zero line = net capital erosion."],
["AGES row","The final row averages annual dollar amounts over the whole retirement period. Retained (phase) and Cumulative show full-period totals. The percentages use totals, weighted by the actual dollars in each year."],
["Partly funded","One missed year counts even if the share rounds to 100%. Read the first missed year and the unpaid amount above the table. The average uses what was paid. CSV gives the annual amounts to cents."],
["Loss example","Pool A starts with $100,000. After a 30% loss only $70,000 is available, including any minimum withdrawal. With net PSS of $100,000, no Pool B and Pool C kept invested, a $200,000 budget gets $170,000 paid and $30,000 unpaid."],
["Exact dollars","Use the full-dollar table values when reconciling funded spending, mandatory draws and surplus. Rounded chart labels are for orientation."]]},
guardrails:{t:"Guardrail spending",w:"Advisory zone instructions remain the default. The opt-in Policy Comparator runs the same plan with closed-loop adaptive spending on identical economic assumptions and paired return paths.",h:["First enter annual essential total spending: the amount the rule must not cut. This is a spending budget, not automatically the PSS pension. Then choose comparison basis, optional second PSS election and any age-75/85 checks; press Compare advisory and adaptive.","Read funded spending, cut years and investment capital together. A higher balance may reflect spending less. Running the comparison never changes your saved plan."],f:[
["Spending zone at your target age","Your minimum takes priority. The Protect floor zone starts $100,000 above it as an early warning. A profile strong reference must sit above both the minimum and profile target to enable the higher spending zones."],
["Before guardrail multiplier","The spend level before any rail adjustment is applied."],
["Tighten / expand years","Years where the unchanged projection falls into a tighten or expand zone. The active plan is not automatically changed."],
["Opening expense","Check requested, paid and unpaid for each election first. A capital goal can pass even if a bill could not be paid. An unpaid one-off blocks the Lifestyle release trigger. The adaptive simulation remains a separate illustration."],
["Comparison inputs used","The completed result records the budget, essentials, age checks and economic assumptions it used. When these inputs change, rerun the comparison."],
["Base gap vs Guardrail gap","Your entered spending gap alongside the suggested gap after applying the advisory factors."],
["Zone (table)","The band the portfolio occupies at each age."],
["Spend factor","In advisory mode this is a suggested multiplier. In the opt-in adaptive comparison it adjusts only desired spending above the entered essential total budget."],
["Instruction","The suggested response for that age and zone. It remains advisory unless you separately choose to act or run an adaptive comparison."],
["Normal gap @target","What your live spend rule produces at the target age, before any guardrail adjustment."],
["Guardrail gap @target","The same gap after the zone multiplier. When any opening expense remains unpaid, the advisory display caps increases at 100%. The active ledger keeps your chosen budget."],
["Comparison basis","Hold total lifestyle keeps overall desired spending the same across PSS elections. Hold additional gap above PSS keeps the extra programme the same, so total spending changes with the pension."],
["Comparison availability","Across-election comparison requires Rail B. Hold total lifestyle needs dollar age bands or an explicit total-spending target. Percentage-of-current-return spending cannot run an opening-year adaptive decision."],
["Age 75 and 85 checks","These checks belong to this comparison. Informational shows the balance. Preferred tests a goal. Hard flags any miss against the amount you enter. Decision Brief and Monte Carlo use the ages and investment floor in Plan controls."],
["Paired Monte Carlo","Advisory and adaptive policies face the same simulated return path. The median averages the middle two values for an even sample. P10 gives a weaker result. Some paths can finish below it. Read the spending delta beside the investment delta."],
["Funded age 60–69 / 60–74 / lifetime","Cumulative total spending the ledger actually funds over each stated age span, in today's dollars. Age 60 is an opening snapshot: the 60–69 window sums ten spending years ending at ages 61–70, and 60–74 sums fifteen ending at ages 61–75. These columns are sums, not annual amounts."],
["Discretionary age 60–74","Cumulative funded spending above the entered essential total budget over the same fifteen spending years ending at ages 61–75. A higher value means more above-essential lifestyle was funded."],
["Investments @75 / @85","Pool A+B+C investment capital at those ages. The home, after-tax estate and any separately held asset outside these pools are excluded."],
["Cut / unfunded / core shortfall years","Cut years have an adaptive policy reduction from desired spending. Unfunded years miss permitted spending. Core shortfall years fund less than the entered essential budget. Check all three beside capital."],
["Paired delta and breach frequency","Adaptive minus advisory is computed within each identical return path. Positive capital delta may reflect less spending. A hard-check breach frequency is the share of sampled paths missing an explicitly entered hard threshold, not forecast odds."],
["Coverage boundary","The comparator does not rank after-tax inheritance or infer a cash reserve from invested Pool C assets. It leaves the active plan and Command Centre flat comparison unchanged."],
["Tighten / expand years","How many ages in the advisory projection fall into a cut zone versus an upside zone."]]},
reinvest:{t:"Drawdown & reinvestment",w:"Follow the parts of your pension and mandatory withdrawals that stay invested, and any withdrawals from Pool C.",h:["Unused pension and mandatory withdrawals can add to Pool C, alongside investment gains or losses.","Negative bars are Pool C withdrawals. They appear under the full or capped draw rule when Pool C pays a gap."],f:[
["Pool C recycling and use (chart)","Positive bars are dollars recycled to Pool A or Pool C; negative bars are Pool C used for spending after A/B under the selected policy."],
["Reinvestment table","Year-by-year: compulsory draw, amount spent, surplus banked, Pool C withdrawal, return and ending balance."],
["Surplus → Pool A (TBC headroom)","While transfer-balance headroom exists (e.g. after a wash commutation), surplus can re-enter the 0%-tax pension phase — the preferred destination."],
["Surplus → Pool C (External ETF)","Once the cap is saturated, surplus defaults outside super. This is the dominant recycling pathway in the plan."],
["Pool A ceiling transfer","When Pool A exceeds its modelled ceiling, the excess moves into C and counts toward total deposits. It is already part of your investments. Counting it as earnings would double count it."],
["Pool C reconciliation","The ending balance is the prior balance plus growth and deposits, less withdrawals. CSV includes the opening Pool C balance, earnings, deposits by source and withdrawals to cents. Individual cents can round differently from the total. For the capped rule, use the Decision Brief trace to see whether Pool C closed below its reserve."]]},
oneoff:{t:"One-off capacity",w:"See what the plan can pay at retirement while meeting your investment goal and any essentials budget you set.",h:["Enter the requested amount in Plan controls. Read the funded and unpaid amounts and check the effect on your ordinary spending.","If you use a capped Pool C draw, switch on one-off access in Plan controls to use the amount above the reserve for this expense."],f:[
["Max @ Conservative (4%)","Largest Day-1 one-off that still clears the floor if returns run at 4% real."],
["Max @ Base (5%) / Strong (7%)","Same test at the base and strong returns — the spread shows how return-sensitive spare capacity is."],
["One-off funding at retirement","Shows the requested, funded and unfunded amounts for the current Plan controls setting."],
["Max @ Likely (your return)","Capacity computed at whatever the sidebar likely-return slider says — the other cards pin 4/5/7%."],
["Essentials limit","The largest editable one-off that also meets your essentials budget every year through the selected age on the likely path."],
["Max @ Strong (7%)","One-off capacity computed under the optimistic 7% real return — the upper reference. Read alongside the 4%/5% cards to see how much the answer depends on returns."],
["Chart title","Shows the active target age and floor amount used for the one-off capacity test."]]},
bequest:{t:"Bequest projection",w:"Modelled investment capital by age and return scenario. This page excludes the home, taxes and any possible survivor entitlement.",h:["Read alongside Estate & DBT for illustrative tax effects and beneficiary assumptions.","The by-age table shows the projected pool balances, not a guaranteed inheritance amount."],f:[
["Bequest trajectory","Total capital (A+B+C) by age of death, per scenario."],
["Bequest at key ages","Snapshot table at 65/70/75/80/85/90/95."],
["Series: Conservative/Base/Likely — Total","Total-capital bequest paths per return scenario."],
["Likely — Pool A / B / C (Ext)","The likely path decomposed by pool, showing which vehicle the estate actually sits in at each age of death — this drives the DBT exposure on the Estate page."],
["Base — Total","The base-return (5%) bequest path, shown against Conservative and Likely so you can see how much of the estate is return-dependent."]]},
wash:{t:"NCC wash & DBT",w:"Illustration of potential tax on the original PSS lump still held in super.",h:[
"Set the amount, years and method to update the PSS-source tax on Wash and Estate. The investment balances follow the separate routing assumption.",
"The 'Status' column tells you exactly why a year did or did not wash.",
"Compare separate and merged interests to see why provider implementation matters."],
f:[
["The wash, in plain English","The illustration withdraws part of the original PSS-derived super interest and re-contributes an eligible after-tax amount into a separate interest. Under the modelled component method this can reduce taxable dollars exposed to death-benefit tax. It depends on contribution eligibility, provider setup and real account components."],
["Bring-forward and NCC eligibility","The model uses a one-year NCC planning amount. Actual capacity depends on the previous 30 June total super balance, current caps, prior contributions and eligibility. This page cannot establish whether a bring-forward arrangement is available; verify it with current ATO and fund records."],
["Component method — the execution control","<b>Separate interests:</b> the clean NCC amount is kept apart, so each commutation from the original interest uses that interest's opening component proportion. This is the strategy model.<br><b>Merged interest:</b> clean money is blended into the same interest and later washes become less effective. This is a warning comparator only. Confirm Hostplus supports the required structure before acting."],
["Annual wash amount","The default $130,000 is the model's 2026–27 one-year NCC planning amount, not a verified personal entitlement. Check the current cap and your own eligibility before any contribution."],
["Start age / Maximum washes / planning cutoff","Start and cutoff remain planning controls. The maximum is also capped mechanically by the active original PSS lump: Rail A 5, Rail B 60/40 6, 65/35 5, 70/30 4, and 100% pension 0. Recheck legal timing and eligibility before each contribution."],
["Stop when remaining DBT ≤","A modelled stop threshold for the wash schedule. It does not decide whether a real transaction is worthwhile after costs, tax and provider rules."],
["Year-by-year schedule (editable)","Type an amount into any year to override the annual default; leave blank to use the default; type 0 to skip that year. This is your hand-built schedule — useful if cash flow is lumpy or you want to pause in a weak market. 'Clear all overrides' resets to the flat annual amount."],
["Status column","Why a planning year washed or did not: before start age, max washes reached, DBT target met, or the planning cutoff. Verify real eligibility before any contribution."],
["NCC capacity","The simulator applies its planning cap to the attempted amount. It does not know your verified prior-30-June total super balance or remaining personal cap; check both before acting."],
["Residual taxable share (%) — right axis","The taxable proportion of the remaining modelled PSS principal in this illustration. The original principal is capped by remaining super and does not grow back after depletion."]]},
estate:{t:"Estate & DBT analysis",w:"Illustrative death-benefit-tax and Pool C gain scenarios beside gross investment capital.",h:["Rail A and each Rail B election use their own PSS source components. Hostplus components remain unresolved, so the modelled tax result is incomplete.","Confirm beneficiary status and current components. Death-benefit tax and any later sale of investments are different events."],f:[
["Gross investments","Modelled investment capital before the illustrated taxes and costs."],
["Higher-tax scenario","A sensitivity applying 17% to all super and 23.5% to the full Pool C balance."],
["PSS-source tax","The same estimate as the Wash page. The chart adds a separate Pool C sale sensitivity using a 15% effective rate on an assumed 50% unrealised gain."],
["Tax dependant note","The model's death-benefit-tax scenario assumes a non-tax-dependant beneficiary. Actual beneficiary classification and tax treatment must be confirmed."],
["Estate composition donut","Split of the target-age estate across pools and tax treatments."],
["Pool C after illustrative sale tax","The higher-tax scenario treats the entire Pool C balance as the gain. Actual sale tax requires the cost basis and the beneficiary’s circumstances."]]},
montecarlo:{t:"Monte Carlo fan",w:"See the range of spending and investment outcomes across simulated market histories.",h:["Set your investment floor and target age in Plan controls. Add a later check to use the same market histories at both ages.","Read the spending and investment checks first. Then use P10, the median and P90 to see the range of balances. Keep the seed fixed while comparing inputs."],f:[
["Full budget and capital floor","Counts histories that cover the full budget every year through the selected birthday and reach the investment goal on that birthday. The essentials result uses your separate essentials budget."],
["P10 (downside)","At each age, about 10% of this run's sampled capital values are below this percentile. It is a sample statistic, not a worst case."],
["P25 / P50 / P75","Lower quartile, middle balance and upper quartile. V23 averages the two middle results when the count is even. Other percentiles take the lower observation between ranks."],
["P90 (upside)","Only 10% of paths end above this — the lucky-decile outcome."],
["Fan width","Wider = more outcome uncertainty; driven directly by the volatility slider."],
["Floor reference line","The dashed line on the fan is the floor band — read P10 against it, not against zero."],
["P10/P25/Median/P75/P90 @target cards","The percentile capital values at the target age, matching the fan lines at that vertical slice."],
["Re-render stability","The fixed simulation seed keeps unchanged inputs identical across re-renders. Use New repeatable sample only when you deliberately want to inspect a different set of paths."],
["Median @target","The middle balance at your selected age. With an even number of simulations this is the average of the middle pair. It can lie between two simulated results."]]},
histogram:{t:"Outcome histogram",w:"See how much stays invested at the target age across simulated market paths.",h:["Read the number of runs below your minimum above the table. Amber marks a chart bar spanning that minimum.","Each run belongs to one table range. If all finishes are identical the chart shows one bar. Check the spending summary too, as capital can remain while spending goes unpaid."],f:[
["P10 / P25 / Median / P75 / P90","Percentile capital values at target age. The median uses the middle balance, averaging the middle two when the count is even. The same rule applies within each group."],
["Mean","The average balance across all runs. A few large outcomes can pull this above the median."],
["Investment range","The table orders the minimum, profile target and strong reference by dollar amount. Equal references share a boundary. A balance exactly at a boundary belongs to the higher range."],
["Median in range","The middle balance within that row, averaging the two middle balances when the count is even. A dash means no runs landed there. Rounded shares can differ slightly from 100% in total."],
["Repeatable sample","Unchanged inputs and seed give the same results. Use New repeatable sample to try a different set of paths."]]},
longevity:{t:"Longevity risk",w:"See the share of simulated paths reaching capital thresholds at later ages.",h:["Ages 85, 95 and 105 are fixed references. This longer forecast uses its own sample of up to 500 paths. For budget and investment checks at the ages you choose, open Monte Carlo fan.","Read each capital result alongside the Decision Brief or Income & draws to see whether spending was paid."],f:[
["Survival (≥floor) @85","Share of simulated paths at or above the minimum at 85."],
["Survival (≥floor) @95","The same test at age 95."],
["Survival curve","The share meeting each test at each birthday. A path can fall below a level, then recover."],
["Survival (≥target) @target","Share of paths at or above the profile target. With a $1.5 million minimum and $1 million profile target, $1.2 million meets the target but misses your minimum."],
["P(capital > 0)","Share of sampled paths with positive investment capital at that age. It does not show whether desired spending was fully funded."],
["P(>= floor) / P(>= target)","Probability that capital is still at or above the floor / target band at each age, so you can read survival deep into the tail rather than only at the target age."]]},
sequence:{t:"Sequence of returns",w:"Does the timing of gains and losses matter to this plan?",h:["Compare the two orders at the target birthday. Both use exactly the same set of annual returns through that birthday, with a steady rate afterwards. Changing the birthday rebuilds the set."],f:[
["Stronger years first / Weaker years first","A saver may benefit more from gains later. A person drawing down investments may benefit more from gains earlier. Check the two balances."],
["Smooth (likely)","The steady line uses the same return every year. A comparison against that line also changes the amount of year-to-year variation."]]},
sensitivity:{t:"Sensitivity scenarios",w:"Named what-if scenarios (return shifts, spending shifts, combinations) with end-capital under each.",h:["Use to find which combination first threatens the floor.","Pair with Tornado to see which single lever matters most."],f:[
["Scenario rows","Each row is one pre-defined assumption change from base."],
["Capital under each scenario","End-capital at target age; compare against the bands."],
["Floor / Target reference lines","Band lines drawn across the scenario bars — a bar ending below the floor line is the failure signature."],
["The four reference cases","The named low, default and higher gap cases use fixed-dollar spending rules. They remain reference points when your live plan uses a percentage override."],
["Your current spend rule","The last row is your live setting — whichever of the three modes is active. Compare it against the fixed-dollar references above it to see what your rule actually costs."]]},
breakeven:{t:"Breakeven returns",w:"How much investment capital remains at your target age at each steady real return?",h:["The cards list estimated ranges that reach each goal. A rise in returns can also raise spending. Look for more than one crossing and check unpaid amounts separately."],f:[
["Breakeven curve","Capital after spending for returns from 0% to 18% after inflation."],
["Band crossings","We test quarter percentage point steps and refine each observed crossing to roughly 0.01 percentage point. A narrow interval can fall between samples."],
["Floor / Target / Strong","The floor is your selected minimum. Target and strong are references. If no sampled rate reaches a goal, try a different spending rule or birthday."]]},
stress:{t:"Stress test",w:"A 30% loss in the first operating year, followed by five years at half your likely real return.",h:["Compare capital at your target age. Use Sequence of returns to explore different timing."],f:[
["Base vs adverse path","Likely path against the same path with the crash injected."],
["Stress sensitivity table","Capital at key ages under each stress variant, with floor margin."],
["Base case vs Adverse sequence","The two chart series: your likely path versus the same assumptions with the crash sequence injected."],
["Stress table columns","Capital at key ages for each variant, with the floor margin at each point — trough margin is the number that matters."]]},
probability:{t:"Simulation results",w:"Simplified Monte Carlo success frequencies, sliced by return assumption and age. They are diagnostic samples, not personal forecast probabilities.",h:["'Success' = sampled capital ending above the selected band — check both floor and target definitions.","The by-return chart shows how much the result depends on the return you assume."],f:[
["Target-hit frequency by real return","Share of simplified sampled paths above target as the return assumption varies."],
["Target-hit frequency by age","Share of sampled paths above the band at each age on the way through."],
["Simulation summary","Headline floor/target success frequencies under current settings."],
["P(>= strong)","Share of sampled paths clearing the aspirational band at the target age — a stress indicator, not odds."],
["P(capital > 0)","Sampled non-depletion frequency for the capital stack; the pension itself cannot deplete."],
["Re-render stability","Results reproduce for unchanged inputs and seed. A changed seed is a deliberately different sample, not a model-input result; compare inputs using the same seed."],
["P(>= floor) / P(>= target) / P(>= strong)","The share of sampled paths above each investment-capital band at the target age. The simulation uses the model's pool routing but does not represent future market regimes, rule changes, actual fund payment timing or personal spending shocks."]]},
tornado:{t:"Tornado sensitivity",w:"Which single change moves your investments most at the selected birthday?",h:["Compare case A and case B with the base. A positive bar means more capital remains. Check spending separately."],f:[
["Driver bars","The chart ranks the difference between the two cases. Either case can end higher."],
["Tornado detail table","The row label lists case A first, then B. Return and drag changes are percentage points. Spending overrides stay between 0% and 100%."],
["Return order","A puts the weaker returns first. B puts the stronger returns first. The same set is used in both cases up to the selected birthday."]]},
health:{t:"Health events",w:"Illustrative care bills applied to your active plan, including any existing retirement one-off.",h:["Select a scenario and check how much care the eligible pools can pay. A capital line can stay high while care goes unpaid if Pool C is preserved."],f:[
["Scenario cards","Only bills from your retirement birthday through 105 enter the projection. Earlier events are disabled. If a scenario starts before retirement, only its remaining payments count. A disabled event says nothing about its cost before retirement."],
["Impact chart/table","Capital path with the event versus without."],
["Capital @target / Floor status","End-capital and floor verdict for each health scenario."],
["Care funded / unfunded","The table adds up care bills through your selected target age. The selected scenario card adds them up through age 105."],
["Base (healthy)","Your current plan without any extra health costs."]]},
cpishock:{t:"CPI shock",w:"A modelled inflation pulse with pension-indexation lag and a chosen real-return drag.",h:["Set spike size, duration and starting age, then compare investment capital under base and shock paths.","The illustration does not prove that actual pension payments, expenses or invested assets will fully offset inflation."],f:[
["CPI shock magnitude","Size of the inflation pulse above baseline."],
["Shock duration (yrs)","How many years the pulse persists."],
["First affected year ending at age","63 means the year from age 62 to 63. A shock keeps its original dates after a change to retirement age. The model applies only years within the retirement forecast."],
["Real return drag","The real-return haircut applied to invested capital during the shock."],
["Base vs CPI shock series","The likely path with and without the inflation pulse — the wedge between them is the cumulative real-wealth cost of the shock."],
["Base @ / CPI shock @","Both paths include the current retirement one-off. The table also shows any planned spending the eligible pools could not fund through the target age."],
["Zero shock","Set both the CPI shock magnitude and the real return drag to zero to reproduce the base path."]]},
scencomp:{t:"Scenario comparison",w:"Compare the active V23 plan in Scenario A with a separate return, spending gap and volatility in Scenario B. The delta cards show the difference.",h:["Use it before changing your main plan. Scenario B is a preview and follows its own gap control.","Scenario save slots save the active V23 plan."],f:[
["Scenario A — Current (likely)","Snapshot of the live sidebar settings."],
["Right: Real return","Scenario B's real-return assumption (right-hand panel = B)."],
["Right: Annual gap","Scenario B's lifestyle gap — annual spending above the net pension, in real dollars."],
["Right: Volatility","Scenario B's return standard deviation for its Monte Carlo run."],
["Total capital / Pool A / B / C","End-values at target age under each scenario."],
["Mandatory draw / Lifestyle gap","Average forced draw and the spending gap each scenario assumes."],
["Delta (B − A) cards","Each signed difference is Alternative B minus Current A. The simulation-frequency differences use percentage points, not relative percent."],
["MC P(>= floor)","Share of that scenario's own Monte Carlo paths ending at or above the floor at the target age. Each side runs its own MC: A at the sidebar volatility, B at the Right: Volatility slider."],
["MC P(>= target)","Same test against the target band — the upside-probability counterpart."],
["vol N% (card sub-line)","Which volatility fed that card's Monte Carlo: A shows the sidebar setting, B shows its own slider. If the two vols differ, the probabilities are not like-for-like on risk."],
["'pts' (delta units)","Probability deltas are in percentage points (e.g. 92% → 85% = −7 pts), not relative percent."],
["Scenario B gap shape","B applies its gap as a single flat band from retirement — it ignores your age-band schedule. Comparing banded A against flat B at the same average spend is still meaningful, but timing effects belong to A only."],
["Re-render stability","Both MC cards use the same fixed seed so like-for-like input changes are visible. Choose a new sample only when you want to inspect sampling variation."],
["Scenario A vs B spend rules","A uses your LIVE rule (age bands or whichever override is active). B always applies its own flat dollar gap from the Right: Annual gap slider — it is pinned to fixed-dollar so that slider always works. When an override is active the B title says so explicitly. This means B is a fixed-dollar comparator, not a copy of your rule."]]},
saveslots:{t:"Scenario save slots",w:"Save and reload named plans in this browser.",h:["Use Export settings → Download full backup to move saved slots and notes. Plan only shares the active calculation inputs.","Keep one slot as the annual baseline so you can compare later changes."],f:[
["Save current","Writes the entire live assumption set to the slot."],
["Load","Restores every slider/band from the slot."],
["Clear","Empties this slot. An older saved version will stay cleared after reload and in new exports."],
["Scenario notes","Free-text rationale — write why the scenario exists."],
["Slot / Saved / Return","Three named scenario slots stored in the browser. Each captures the full assumption set — including the spend mode and % — so a saved slot reproduces exactly."],
["Storage keys","Slots live in this browser. Export settings → Download full backup keeps a portable copy. Reset V23 keeps slot names, saved plans, adviser notes and checklist."]]},
poolcetf:{t:"Pool C ETF tool",w:"A separate simplified sensitivity for the external Pool C portfolio: broad-market, growth-tilted and blended return assumptions.",h:["Compare the displayed after-distribution-tax returns and age-95 balances with the main model's separate 0.35% annual Pool C drag assumption.","This page compounds one selected Pool C starting balance. It does not replace the main ledger, model future deposits or calculate a sale-time CGT bill."],f:[
["Global ETF gross real return","Assumed real return for the broad-index sleeve."],
["Tech-tilted ETF gross real return","Assumed real return for the NDQ-style sleeve."],
["Marginal tax rate","Your rate applied to distributions (and effective CGT at half that with the 50% discount)."],
["Distribution yield","Share of each year's return paid out as taxable income rather than retained as growth."],
["Annual drag comparison","Resulting %/yr tax drag per strategy — compare to the 0.35% canonical figure."],
["VGS/BGBL @95 · Blend @95 · NDQ-adj @95","Pool C end-balances under each strategy."],
["Blend (default)","The modelled Pool C mix: 65% broad-market + 35% growth/tech, using the two return sliders."],
["Broad (e.g. VGS/BGBL)","The broad-market leg of the blend — its slider sets that component's gross return."],
["Effective CGT (50% disc)","A displayed marginal-rate illustration only. The age-95 lines subtract the selected tax rate from the distribution share; they do not apply this CGT figure to a later sale."]]},
reviewdelta:{t:"What changed?",w:"Annual review comparison of recorded and modelled balances at the same age.",h:["Enter the recorded age, Pool A/B/C balances and how much your annual spending exceeds net PSS."],f:[
["Actual Pool A / B / C","Live balances entered at review."],
["Model Pool A / B / C","What the projection said they should be at this date."],
["Delta","Actual − model, per pool and total."],
["Actual gap","The spending gap you enter from records; this page does not calculate it from the pool balances."],
["Status: Ahead / On track / Behind","A planning label based on the entered total's dollar difference from the model. Review actual evidence before changing the plan."],
["Actual vs model / Balance","Side-by-side of modelled versus real pool balances at review time, with the dollar delta per pool."],
["Balance difference","The percentage by which your recorded capital is ahead of or behind the same-age model balance. It includes the effects of cash flows as well as returns. When modelled capital is $0, read the dollar difference."]]},
triggers:{t:"Action triggers",w:"Planning prompts based on modelled thresholds, with a timeline view.",h:["When a trigger shows Active, check actual balances and the assumptions behind it before choosing an action. This page does not change spending automatically.","Adviser notes persist locally and export with settings."],f:[
["Trigger register","Each row: condition, threshold, action, status."],
["Active triggers","The count in the page and navigation comes from the same register. It includes unpaid opening expenses, missed annual budgets and missed essentials. Resolve a retirement bill before considering an increase."],
["Primary risk trigger","An early warning based on the investment floor margin. Read the funding triggers beside it."],
["Estate/tax trigger","A review prompt when the Pool C balance at the selected age exceeds the stated threshold."],
["Trigger timeline","When each trigger becomes testable across the horizon."],
["Floor defence trigger","Shows Active when modelled target-age capital is below the floor plus $100k. The displayed cut and pause are advisory prompts for review; this page does not apply them."],
["Floor margin @target","Capital at the target age minus the floor band — your headroom. This is the number the whole guardrail system watches."]]},
audit:{t:"Assumption audit",w:"Every live assumption with its source, default and current value — the integrity page.",h:["After any settings import or major change, verify this page reads sensibly before trusting outputs.","Source register maps each figure to its canonical document."],f:[
["Assumption register","Name, current value, default, and source for every model input."],
["Source file register","The canonical documents (iEstimator, master brief, statements) each figure traces to."],
["DBT parameters","Death-benefits tax 17%; opening PSS taxable dollars come directly from the active iEstimator. Hostplus components remain unresolved."],
["Parameter / Value / Notes","Every live assumption in one table, read straight from the current sliders — the page to screenshot before making changes so you can prove what the run assumed."],
["Pool A / B / C (Day 1)","The active profile opening. Rail A and shared Rail B remain distinct and must not reuse one another’s Pool A or Pool C values."],
["Pool C tax drag","The selected annual modelled reduction to Pool C return. The default is 0.35%; actual tax and fund costs may differ."],
["Floor / Target / Strong capital","The active investment-capital amounts for the three target-age planning bands. They exclude the home."]]},
recalibrate:{t:"Annual recalibration",w:"How would my spending hold up if I started from today's statement balances?",h:["Use the statement age and all three balances. Enter zero for an empty pool. These figures clear on reload.","Compare the most recently saved scenario, your current plan and a projection from the statement. Only future spending years through the current target age count. Opening bills are shown separately."],f:[
["Continue my plan","Keeps future budgets, growth since retirement, pension savings and access to Pool C. Changed balances can change percentage-based budgets."],
["Fixed gap above net pension","Spends all the pension plus the entered amount every year. Zero spends the whole pension. This test replaces your usual spending schedule on this page only."],
["Run recalibration","Uses your balances after past expenses, with modelled room to return money to super at the statement age. It cannot verify historical bills or explain investment performance."],
["Floor margin","Shows how far investments clear the goal. Check annual spending paid and unpaid separately, especially with protected money in Pool C."],
["Print one-page review","The separate review printout omits private notes unless selected. Longer notes and budgets appear as excerpts."]]},
checklist:{t:"Annual review checklist",w:"The full review procedure as a persistent tick-list, printable for filing.",h:["Progress saves in this browser and is included in Export settings. Print for a file copy.","Reset all at the start of each annual cycle."],f:[
["Checklist sections","Statement gathering → recalibration → delta review → triggers → decision log → export/backup."],
["Progress bar","Completion across all items this cycle."]]},
decisions:{t:"Decision log",w:"Settled decisions with dates and evidence — the do-not-relitigate register — plus version history of the dashboard itself.",h:["If a question is answered here, it is closed. Log any new decision with its evidence.","Version history records what changed in each dashboard build."],f:[
["Decision register","Records the active PSS election comparison, Hostplus assumptions, buffers and eventual decision evidence."],
["PSS election decision","Both Rail B bases have four source-backed what-ifs. The prudent 100% pension source is dated 9 September; use the register to record a later election and its evidence."],
["Version history","The dated model and interface changes recorded by the site. Use the current page heading and source date when filing a result."],
["Decision notes","Free-text log, saved locally, included in settings export."],
["Current version / Pool split (Day 1) / TBC anchor","The immutable record: which build produced a result, the locked Day-1 allocation, and the $2.1M transfer-balance-cap planning anchor."]]}
};

/* ---------- global control panel reference ---------- */
const CONTROLS = [
["Profile and PSS election","Rail A preserves the March control. The four Rail B election buttons load the selected provider estimates. The profile badge tells you whether V23 is using source figures or custom figures. Open Profile & PSS and select Reset custom figures to restore the figures for the selected basis and election and keep your spending plan."],
["Command Centre handoff","Read the active figures in the banner. Expand Imported Command Centre assumptions to see what came across. Use the carry-goals checkbox at the sending workspace to transfer the investment goal and later-age setting. Restore imported plan restores the imported inputs and clears custom profile figures."],
["Retirement age","The source plan opens at 60. Enter the gross and net pension, lump sum and accessible Hostplus for your chosen age. Before 60, accessible Hostplus must be $0 in this model. It cannot add a later release. Check the profile status for the active age."],
["100% pension example","Using Rail B with 8.2% fund growth, 5% salary growth and 2.5% CPI gives $143,104.26 net PSS. The prudent 6%, 5% and 3% basis gives $135,575.70. With a $122,000 annual budget the first-year pension surplus going to Pool C is $21,104.26 or $13,575.70 respectively."],
["Command Centre bank cash","The low point includes cash at opening and each day’s closing balance. A deposit on day one can leave opening cash as the low point. The first day short of cash uses closing balances only. V23’s annual investment ledger cannot show the day a bill is due."],
["Gross PSS pension (pa)","Selected source pension before tax treatment. The model also uses it to calculate the ×16 transfer-balance special value."],
["Net PSS pension (pa)","Annual pension after modelled tax. When the budget is smaller, the plan spends the budget and invests the surplus in Pool C."],
["PSS lump sum","The lump amount for the selected source election; it can be zero under 100% pension."],
["Hostplus at retirement","Enter the modelled balance on retirement day, then press Tab or Enter. V23 adds it to the PSS lump sum and recalculates every V23 page. Once Pool A reaches its modelled limit, the rest starts in Pool C. The edit is saved in this browser for V23. Command Centre and Atlas use their own sourced balances."],
["TBC at retirement","Transfer balance cap anchor ($2.1M real). Pool A is sized to this minus the special value minus the $5k buffer."],
["Default gap for band reset (pa)","The annual top-up above net pension used when resetting the age bands. Edit your current spending in Plan controls."],
["Minimum total investments ($)","The investment floor for all three pools together, excluding the home. Clear the field to use the active profile’s default floor. The profile also supplies Target and Strong guide levels."],
["Money trail","Under Income & draws or Capital trajectory choose the spending year and select Show money trail. A chart tap selects the year. In Decision brief inspect a comparison or simulated miss to trace that exact path. Compare pension spent and saved, transfers, paid costs, missing cash and opening and closing balances."],
["Spending by age","The first band always starts at retirement. You can change its amount. Add a later band for a different budget. Set bands in Plan controls and choose a Budget basis for each one. For example, choose Total spending and enter $160,000 from 60 and $122,000 from 70. Check First spending year beside each amount."],
["Band presets","Ramp and Front-load reduce top-ups later in life. They skip earlier steps if you retire later. At 70, the later $24,000 step applies immediately. New birthday bands run from the active retirement age through 94. Older schedules can use the year ending at 95. Check First spending year before relying on a date."],
["Gap real growth","Extra real escalation applied on top of the bands — models lifestyle creep beyond CPI."],
["Spending rule","Total annual spending is one after-tax budget. A budget below net PSS sends the remainder to Pool C. New age bands start on the birthday listed. Saved bands keep their original start timing and show the first spending year in the editor. When you change the budget basis, V23 uses the band's first year to find a starting amount. % draw is capped at 100% of the mandatory draw. If there is no draw or positive earnings to convert, the new percentage starts at zero. V23 remembers your flat budget and bands when you switch rules."],
["Spend % (override slider)","The caption names the active denominator: positive investment earnings or the modelled mandatory draw. The slider is inactive in age-band mode. Compare desired with funded spending after changing it; a target may exceed what the chosen pool policy supplies."],
["Target age for capital checks","Choose the birthday when you want to measure investments. Spending checks cover the years from retirement up to that birthday. The model projects through age 95."],
["Later check age","Optional. Enter a later birthday up to 95. Decision Brief and Monte Carlo check spending and investments at both ages, using the same market histories for the sampled results. Clear the field to keep one checkpoint."],
["Essential spending ($/yr after tax)","Enter what you need the plan to pay every year. The site checks this separately alongside your full budget. The adaptive comparison has its own essentials input."],
["Pool C spending policy","Choose to keep Pool C invested, use it after Pools A and B, or use only the amount above a reserve. With $320,000 in Pool C and a $300,000 reserve, up to $20,000 can be drawn from it for a remaining gap."],
["Keep invested in Pool C ($)","A blank reserve keeps Pool C invested. A $0 reserve lets the full available balance fund remaining spending. Market losses can take the balance below the reserve. The one-off switch also applies the cap to modelled care costs."],
["Likely real return","A chosen after-inflation return for the deterministic path and sampled-return mean. It is an assumption, not a forecast."],
["Volatility (std dev)","Annual return standard deviation for Monte Carlo. Higher = wider fan, fatter tails."],
["Requested one-off at retirement","A lump sum you want to withdraw at retirement. The funding note shows what the selected Pool C policy can actually fund."],
["Pool C ETF drag","The annual drag on Pool C defaults to 0.35% and can be changed in Plan controls. It is not a measured upper bound or a complete personal tax calculation."],
["MC runs","How many market histories Monte Carlo uses. More runs can smooth the sample, and take longer to calculate."],
["Try a plan safely","In Scenario → Compare, choose Preview this example in V23. Read the side-by-side results before choosing a workspace. Cancel or close the tab to leave both plans alone. Use in Command Centre takes the flat example there. Apply to V23 takes the flat budget into the detailed planner. Each website remembers its own settings."],
["Check what carries over","The aligned choice uses the provider figures, zero opening expense, Pool C held back, 0.35% drag, 12% volatility and no separate essentials target. If you have different V23 settings, the extra column shows their effect. Apply with my V23 settings keeps those amounts where compatible with the election. Check custom opening figures, reserve, minimum and later birthday before applying. Surface’s Pool C draft needs its separate approval."],
["Undo a change","Open Plan history for up to 12 earlier plans on this browser. Select a change to compare it, then Apply import to restore its earlier settings. Notes, checklist and slots stay in place. When importing a full backup, review slots A, B and C individually. Merge keeps the local name and scenario together. Replace takes both from the file and can empty a slot. A missing slot stays untouched. Plan history is local and can be cleared."],
["Export settings and Import","Plan only shares the active calculation inputs. Full backup also includes notes, saved slots and checklist. Import compares the file with your current plan before you apply. Undo import restores the previous plan in this tab and keeps later edits to saved records. Check the plan ID under Decision Brief. Invalid control values are rejected before Apply."],
["Reset V23 and recovery","Reset changes the active plan and keeps notes, names, saved scenarios and checklist. Before a reset or import V23 saves one previous plan in this browser. Choose Recover previous plan to compare it and Apply import to restore it. Later changes to saved records are kept. Each new reset, import or recovery replaces that copy. Download a full backup before clearing browser data."],
["Print and CSV","Choose Brief pack for the goal, trace and plan ID. CSV downloads the modelled annual ledger. Use Export settings to reopen an editable plan later."]];

/* ---------- glossary ---------- */
const _PRESET_NOTE=1;
const GLOSSARY = [
["Real dollars","Today's purchasing power. Every figure in this dashboard is real unless explicitly labelled nominal — a 2045 number is directly comparable to a 2026 one."],
["Minimum investment goal and profile references","The minimum is the amount you want invested on the selected birthday. The profile target and strong figures provide extra reference points. This checkpoint is a balance on one date."],
["Budget, funded and unfunded","The budget is what you plan to spend. Funded is the amount the pension and allowed withdrawals pay. Unfunded is the part of the budget they cannot pay."],
["Gap","The part of the annual budget above your net PSS pension that investments need to fund."],
["Pool C reserve","A withdrawal limit for one pool. The minimum investment goal measures all pools together at the selected birthday. Investment losses can take the Pool C balance below its reserve."],
["TBC — Transfer Balance Cap","Lifetime cap ($2.1M) on capital moved into 0%-tax retirement phase. The DB pension consumes special value; Pool A takes the rest."],
["Special value (SV)","Gross DB pension × 16 — the TBC amount the pension consumes at commencement. Fixed forever, never re-indexed."],
["TSB — Total Super Balance","All super interests measured each 30 June. Governs NCC eligibility — the wash commutation must land before the snapshot."],
["ABP minimum draw","Current annual ABP rate band used for planning. The provider calculates the legal financial-year minimum, including any first-year pro-rating; unspent withdrawals can route to Pool C."],
["DBT — Death benefits tax","The model applies a 17% illustrative rate to the sourced taxable-taxed PSS component under its non-tax-dependant beneficiary scenario. Hostplus components and real beneficiary circumstances need separate confirmation."],
["NCC wash","A modelled withdraw-and-recontribute strategy using the original PSS lump as a limited source. Cycles and tax effects depend on the chosen election, verified contribution eligibility and provider handling; 100% pension has no PSS lump to wash."],
["Taxable / tax-free components","Super's internal tax split. Rail A and each Rail B option use the exact split from their own PSS iEstimator; Hostplus is kept unresolved rather than borrowing the PSS ratio. Confirm provider execution before acting."],
["Sequence risk","Early weak investment returns can change later capital and spending support even when long-run average returns are similar. The Sequence page tests selected orderings."],
["P10 … P90","Monte Carlo percentiles: P10 = 10% of paths end lower (downside decile); P50 = the middle result or the average of the middle two; P90 = upside decile."],
["Guardrails","Zone-based spending suggestions are advisory by default. The opt-in Policy Comparator tests a closed-loop adaptive rule without changing the saved plan."],
["FAS / ABM / PCF","PSS pension inputs: Final Average Salary × Accrued Benefit Multiple ÷ Pension Conversion Factor (11 at 60)."],
["Cap-kiss allocation","Day-1 sequence sizing Pool A to just under the TBC ($5,000 buffer), overflow exiting via Pool B to Pool C."],
["MC P(>= X)","The share of this model's sampled return paths whose investment capital at the selected age is at or above threshold X. It depends on assumptions, volatility, seed and sample size; it is not a personal forecast probability."],
["Mandatory drawdown (ABP minimum)","The model uses current age bands to estimate Pool A payments in birthday-year planning rows. The fund calculates the actual financial-year minimum, including any first-year pro-rating. Unspent modelled payments may be routed to Pool C."],
["Earnings vs mandatory draw (the two denominators)","Earnings means modelled return on invested assets; the mandatory draw is a payment from Pool A under a separate age-based rule. They are not interchangeable. Compare the live dollar outputs before using a percentage spending rule."],
["Extra draw (voluntary)","A Pool A or B withdrawal above the compulsory minimum for living costs. V23 shows any Pool C withdrawal in a separate amount."],
["Sampling noise (MC jitter)","The Monte Carlo pages use a fixed seed, so the same inputs reproduce the same sample. Use New repeatable sample only when you deliberately want to inspect a different sample; raise Runs to smooth sample noise."],
["Percentage points (pts)","The unit for probability deltas: 90% − 85% = 5 pts. Never read as relative percent."]];

const $=s=>document.querySelector(s);
const el=(tag,attrs,html)=>{const e=document.createElement(tag);if(attrs)for(const k in attrs)e.setAttribute(k,attrs[k]);if(html!=null)e.innerHTML=html;return e;};
const store={get(k){try{return localStorage.getItem(k);}catch(_){return null;}},set(k,v){try{localStorage.setItem(k,v);}catch(_){}}};

function currentPage(){const a=document.querySelector("nav.side a.active");return a?a.dataset.page:"executive";}
function navTo(page){const a=document.querySelector(`nav.side a[data-page="${page}"]`);if(a)a.click();}
function pagesList(){return [...document.querySelectorAll("nav.side a[data-page]")].map(a=>({id:a.dataset.page,label:a.textContent.trim()}));}

/* ---------- table wrappers (mobile-safe scroll) ---------- */
function wrapTables(){
  document.querySelectorAll("main table").forEach(tb=>{
    if(tb.closest(".v23-tblwrap"))return;
    const w=el("div",{class:"v23-tblwrap",tabindex:"0",role:"region","aria-label":tb.caption?.textContent||tb.getAttribute("aria-label")||"Scrollable results table"});
    tb.parentNode.insertBefore(w,tb);w.appendChild(tb);
  });
}

/* ---------- assumptions ledger ---------- */
const LEDGER=[
  {k:"SPEND",lbl:"lbl-spendmode",ctl:"sel_spendmode",tip:"Active annual spending rule"},
  {k:"RET",lbl:"lbl-likely",ctl:"sl_likely",tip:"Likely real return"},
  {k:"VOL",lbl:"lbl-vol",ctl:"sl_vol",tip:"Volatility"},
  {k:"GAP▲",lbl:"lbl-gapgrowth",ctl:"sl_gapgrowth",tip:"Gap growth"},
  {k:"TGT AGE",lbl:"lbl-targetage",ctl:"sl_targetage",tip:"Target age"},
  {k:"1-OFF",lbl:"lbl-oo",ctl:"sl_oo",tip:"One-off event"},
  {k:"DRAG",lbl:"lbl-poolcdrag",ctl:"sl_poolcdrag",tip:"Pool C drag"},
  {k:"RUNS",lbl:"lbl-runs",ctl:"sl_runs",tip:"Monte Carlo runs"}
];
function buildLedger(){
  const bar=el("div",{id:"v23-ledger",role:"status","aria-label":"Active assumptions"});
  bar.appendChild(el("span",{class:"v23-chip v23-real",title:"All figures are in today's dollars"},"<b>REAL $</b>"));
  LEDGER.forEach(item=>{
    const c=el("span",{class:"v23-chip",title:item.tip+" — click to jump to control","data-ctl":item.ctl,"data-lbl":item.lbl,tabindex:"0",role:"button"},`${item.k} <b>—</b>`);
    const jump=()=>{
      if(item.ctl==="sel_spendmode"){openV23SpendingControls();return;}
      const t=document.getElementById(item.lbl)||document.getElementById(item.ctl);if(!t)return;
      if(matchMedia("(max-width:980px)").matches&&!document.body.classList.contains("nav-open")){const m=$("#btn-menu");if(m)m.click();}
      setTimeout(()=>{t.scrollIntoView({behavior:"smooth",block:"center"});const blk=t.closest(".slider-block")||t;blk.classList.remove("v23-flash");void blk.offsetWidth;blk.classList.add("v23-flash");},60);};
    c.addEventListener("click",jump);
    c.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();jump();}});
    bar.appendChild(c);
  });
  const hdr=document.querySelector("header");hdr.parentNode.insertBefore(bar,hdr.nextSibling);
  syncLedger();
  LEDGER.forEach(item=>{const s=document.getElementById(item.ctl);if(s)s.addEventListener("input",syncLedger);});
  const sm=document.getElementById("sel_spendmode");if(sm)sm.addEventListener("change",syncLedger);
  setInterval(syncLedger,2500); // catches programmatic changes (imports, resets, presets)
}
function syncLedger(){
  document.querySelectorAll("#v23-ledger .v23-chip[data-lbl]").forEach(c=>{
    const l=document.getElementById(c.dataset.lbl);
    if(l)c.querySelector("b").textContent=l.textContent.trim()||"—";
  });
}
window.syncV23AssumptionLedger=syncLedger;

/* ---------- modal helpers ---------- */
function makeOverlay(id){
  const o=el("dialog",{id,class:"v23-overlay"});
  o.addEventListener("keydown",cycleModalTab);
  o.addEventListener("click",e=>{if(e.target===o)closeOverlays();});
  document.body.appendChild(o);return o;
}
function cycleModalTab(event){
  if(event.key!=="Tab")return;
  const controls=[...event.currentTarget.querySelectorAll("button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled)")].filter(el=>el.getClientRects().length);
  const first=controls[0],last=controls.at(-1);
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
}
function closeOverlays(){
  document.querySelectorAll("dialog.v23-overlay[open]").forEach(dialog=>dialog.close());
}

/* ---------- guide ---------- */
function buildGuide(){
  const o=makeOverlay("v23-guide");
  o.setAttribute("aria-labelledby","v23-guide-h");
  const m=el("div",{class:"v23-modal"});
  m.innerHTML=`<button class="btn v23-close" id="v23-guide-x" autofocus>✕ Close</button>
    <div class="v23-kicker">V23 · User guide</div><h3 id="v23-guide-h">Guide</h3>
    <div class="v23-tabs" role="group" aria-label="Guide section">
      <button class="v23-tab active" data-tab="page" aria-pressed="true">This page</button>
      <button class="v23-tab" data-tab="quick" aria-pressed="false">Quick start</button>
      <button class="v23-tab" data-tab="controls" aria-pressed="false">Controls</button>
      <button class="v23-tab" data-tab="gloss" aria-pressed="false">Glossary</button>
      <button class="v23-tab" data-tab="all" aria-pressed="false">All pages</button>
      <button class="v23-tab" data-tab="keys" aria-pressed="false">Shortcuts</button>
    </div><div id="v23-guide-body"></div>`;
  o.appendChild(m);
  $("#v23-guide-x").addEventListener("click",closeOverlays);
  m.querySelectorAll(".v23-tab").forEach(t=>t.addEventListener("click",()=>selectGuideSection(t.dataset.tab)));
  $("#v23-guide-body").addEventListener("click",event=>{
    const page=event.target.closest("button[data-guide-page]")?.dataset.guidePage;
    if(!page)return;
    closeOverlays();navTo(page);
  });
}
function selectGuideSection(tab){
  const guide=$("#v23-guide");
  guide.querySelectorAll(".v23-tab").forEach(button=>{
    const active=button.dataset.tab===tab;
    button.classList.toggle("active",active);
    button.setAttribute("aria-pressed",String(active));
  });
  renderGuide(tab);
  guide.querySelector(".v23-modal").scrollTop=0;
}
function renderGuide(tab){
  const b=$("#v23-guide-body"),h=$("#v23-guide-h");
  const dl=rows=>`<div class="v23-dl">${rows.map(r=>`<div class="v23-field"><b>${r[0]}</b><span>${r[1]}</span></div>`).join("")}</div>`;
  const jump=(page,label)=>`<button class="btn" type="button" data-guide-page="${page}">${label}</button>`;
  const ages=STATE.laterCheckAge===null?`Age ${STATE.targetAge}`:`Ages ${STATE.targetAge} and ${STATE.laterCheckAge}`;
  const planContext=`<div class="v23-guide-context" aria-label="Active investment checks"><p><b>${ages}</b></p><p>${fmtFull(getProfile().floor*1000)} minimum total investments</p></div>`;
  if(tab==="page"){
    const page=currentPage();
    const g=GUIDE[page]||{t:"This page",w:"No guide entry.",h:[],f:[]};
    const checks=["decisionbrief","montecarlo"].includes(page)?planContext:"";
    h.textContent=g.t;
    b.innerHTML=`${checks}<p>${g.w}</p><ul>${g.h.map(x=>`<li>${x}</li>`).join("")}</ul>
      ${g.f&&g.f.length?`<details class="v23-guide-fields" open><summary>Read the figures on this page</summary>${dl(g.f)}</details>`:""}
      <p>Figures use today's dollars and the current pension source, spending rule and return assumptions.</p>`;
  }else if(tab==="controls"){
    h.textContent="Shared V23 plan controls";
    b.innerHTML=`${planContext}<p>Expand Plan controls to edit the active plan. The collapsed panel shows your spending rule and goal. On a phone, tap Adjust to open the controls.</p>${dl(CONTROLS)}`;
  }else if(tab==="gloss"){
    h.textContent="Glossary";
    b.innerHTML=`<p>Cross-cutting terms used throughout the dashboard.</p>${dl(GLOSSARY)}`;
  }else if(tab==="quick"){
    h.textContent="Quick start";
    b.innerHTML=`<div class="v23-steps">
      <div><p><b>Choose your pension.</b> Open Profile &amp; PSS and select a CSC basis and election. The badge shows whether you are using source or custom figures.</p></div>
      <div><p><b>Set your spending.</b> In Plan controls choose Total annual spending for one budget. For a changing budget, choose Spending by age and Total spending for each band. Enter $160,000 from 60 and $122,000 from 70 to see how a stepped budget works.</p></div>
      <div><p><b>Pick what to check.</b> Set minimum total investments and your target age. Add a later check or an essentials budget if useful. Read spending paid, any amount unpaid, and investments left in the Decision Brief. Select the first shortfall to see that year.</p></div>
      <div><p><b>Compare choices.</b> Compare alternatives uses the same market histories across plans and ages. Command Centre compares a flat annual budget in Lab, Explore, Compare, Frontier, Surface and Risk. Choose the carry-goals option when you want to share the investment checks.</p></div>
      <div><p><b>Save or share.</b> Use Download plan only for inputs and Download full backup for notes, slots and checklist. Import into the same workspace on either host. Use the Brief pack for a readable copy and CSV for the annual figures.</p></div>
    </div>
    <div class="v23-guide-links">${jump("income","Open Income &amp; draws")}${jump("decisionbrief","Open Decision Brief")}${jump("montecarlo","Open Monte Carlo fan")}</div>`;
  }else if(tab==="keys"){
    h.textContent="Keyboard shortcuts";
    b.innerHTML=`<p><span class="v23-kbd">Ctrl / ⌘</span> + <span class="v23-kbd">K</span> — page palette (search &amp; jump)<br>
    <span class="v23-kbd">?</span> — open this guide<br>
    <span class="v23-kbd">Alt</span> + <span class="v23-kbd">←</span> / <span class="v23-kbd">→</span> — previous / next page<br>
    <span class="v23-kbd">Esc</span> — close dialogs</p>`;
  }else{
    h.textContent="All pages";
    b.innerHTML=pagesList().map(p=>`<div class="v23-guide-item"><h4>${jump(p.id,p.label)}</h4><p>${GUIDE[p.id]?.w??""}</p></div>`).join("");
  }
}
function openGuide(){
  const guide=$("#v23-guide");
  if(guide.open)return;
  closeOverlays();
  selectGuideSection("page");
  guide.showModal();
  $("#v23-guide-x").focus();
}

/* ---------- command palette ---------- */
let palSel=0;
function buildPalette(){
  const o=makeOverlay("v23-palette");
  o.setAttribute("aria-label","Find a V23 page");
  const m=el("div",{class:"v23-modal"});
  m.innerHTML=`<input id="v23-pal-input" type="text" placeholder="Jump to page…  (type to filter)" autocomplete="off"><ul id="v23-pal-list"></ul>`;
  o.appendChild(m);
  $("#v23-pal-input").addEventListener("input",()=>{palSel=0;renderPal();});
  $("#v23-pal-input").addEventListener("keydown",e=>{
    const items=[...document.querySelectorAll("#v23-pal-list li")];
    if(e.key==="ArrowDown"){e.preventDefault();palSel=Math.min(palSel+1,items.length-1);renderPalSel(items);}
    else if(e.key==="ArrowUp"){e.preventDefault();palSel=Math.max(palSel-1,0);renderPalSel(items);}
    else if(e.key==="Enter"){e.preventDefault();const it=items[palSel];if(it){navTo(it.dataset.page);closeOverlays();}}
  });
}
function renderPal(){
  const q=($("#v23-pal-input").value||"").toLowerCase();
  const list=$("#v23-pal-list");
  const rows=pagesList().filter(p=>p.label.toLowerCase().includes(q)||p.id.includes(q));
  list.innerHTML=rows.map((p,i)=>`<li data-page="${p.id}" class="${i===palSel?"sel":""}">${p.label}<span class="v23-palgrp">${p.id}</span></li>`).join("")||`<li>No match</li>`;
  list.querySelectorAll("li[data-page]").forEach(li=>li.addEventListener("click",()=>{navTo(li.dataset.page);closeOverlays();}));
}
function renderPalSel(items){items.forEach((it,i)=>it.classList.toggle("sel",i===palSel));const s=items[palSel];if(s)s.scrollIntoView({block:"nearest"});}
function openPalette(){
  const palette=$("#v23-palette");
  if(palette.open)return;
  const input=$("#v23-pal-input");
  palSel=0;input.value="";renderPal();
  palette.showModal();input.focus();
}

/* ---------- welcome (first run) ---------- */
function buildWelcome(){
  if(store.get("v23_welcome")==="done"||STATE.sharedImport||sharedV23ScenarioFromQuery(location.search))return;
  const o=makeOverlay("v23-welcome");
  o.setAttribute("aria-labelledby","v23-welcome-heading");
  const m=el("div",{class:"v23-modal"});
  m.innerHTML=`<div class="v23-kicker">PSS defined benefit · Three-pool capital system</div>
    <h3 id="v23-welcome-heading">Robinson Retirement Planner</h3>
    <p>A modelling tool for the PSS defined-benefit pension and the three-pool capital system. Every figure is in <b>real (today's) dollars</b> unless explicitly labelled otherwise.</p>
    <div class="v23-steps">
      <div><p><b>Ledger strip</b> under the header mirrors your live assumptions — tap a chip to jump to its control.</p></div>
      <div><p><b>Guide</b> — the ？ button (or <span class="v23-kbd">?</span>) explains every page and how to read it.</p></div>
       <div><p><b>Palette</b> — <span class="v23-kbd">Ctrl/⌘ K</span> searches all 33 pages.</p></div>
      <div><p><b>Mobile</b> — ☰ Menu opens navigation; tables scroll sideways; everything else adapts.</p></div>
    </div>
    <div class="v23-btnrow">
      <button class="btn" id="v23-w-skip">Don't show again</button>
      <button class="btn v23-primary" id="v23-w-go">Open the guide</button>
    </div>`;
  o.appendChild(m);o.showModal();
  $("#v23-w-skip").addEventListener("click",()=>{store.set("v23_welcome","done");closeOverlays();});
  $("#v23-w-go").addEventListener("click",()=>{store.set("v23_welcome","done");closeOverlays();openGuide();});
}

/* ---------- FABs, topbar button, keys ---------- */
function buildChrome(){
  $("#v23-handoff-dialog")?.addEventListener("keydown",cycleModalTab);
  $("#v23-settings-dialog")?.addEventListener("keydown",cycleModalTab);
  $("#v23-import-dialog")?.addEventListener("keydown",cycleModalTab);
  $("#decision-draft-preview")?.addEventListener("keydown",cycleModalTab);
  const g=el("button",{class:"v23-fab",id:"v23-fab-guide",title:"Guide (press ?)","aria-label":"Open guide"},"？");
  g.addEventListener("click",openGuide);document.body.appendChild(g);
  const up=el("button",{class:"v23-fab",id:"v23-fab-top",title:"Back to top","aria-label":"Back to top"},"↑");
  up.addEventListener("click",()=>scrollTo({top:0,behavior:"smooth"}));document.body.appendChild(up);
  addEventListener("scroll",()=>{up.classList.toggle("show",scrollY>600);},{passive:true});
  const themeBtn=$("#btn-theme");
  if(themeBtn){
    const gb=el("button",{class:"btn",id:"v23-btn-guide",title:"User guide (?)"},"？ Guide");
    gb.addEventListener("click",openGuide);
    themeBtn.parentNode.insertBefore(gb,themeBtn);
  }
  addEventListener("keydown",e=>{
    const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if(document.querySelector("dialog.v23-overlay[open]"))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();openPalette();return;}
    if(e.key==="Escape"){closeOverlays();return;}
    if(typing)return;
    if(e.key==="?"){e.preventDefault();openGuide();}
    if(e.altKey&&(e.key==="ArrowRight"||e.key==="ArrowLeft")){
      e.preventDefault();
      const ps=pagesList();const cur=ps.findIndex(p=>p.id===currentPage());
      const nxt=ps[(cur+(e.key==="ArrowRight"?1:ps.length-1))%ps.length];
      if(nxt)navTo(nxt.id);
    }
  });
}

/* ---------- boot ---------- */
function boot(){
  try{buildLedger();}catch(err){console.warn("v23 ledger:",err);}
/* ---------- mobile chart tooltips: long dataset labels overflowed the canvas ----------
   Chart.js sizes a tooltip to its content and does not wrap. Labels like
   "Max without extra draw (PSS + mandatory draw)" made the tooltip wider than a phone
   canvas, so the value column ran off-screen. On narrow viewports we shorten the label
   text and tighten the tooltip metrics. makeChart is a global function declaration in the
   engine's classic script, so wrapping window.makeChart also intercepts the engine's own
   internal calls. Desktop rendering is untouched. */
(function(){
  const NARROW = 700;
  const SHORT = {
    "Max without extra draw (PSS + mandatory draw)":"Max w/o extra draw",
    "Pool B then A (extra above mandatory)":"Pool B/A extra",
    "Investment earnings (Pool A + Pool C)":"Earnings",
    "Retained earnings (compounds)":"Retained",
    "Lifestyle spending (gap)":"Spending",
    "Pool A draw consumed":"Pool A draw",
    "Lifestyle band low ($95k)":"Band low",
    "Lifestyle band high ($105k)":"Band high",
    "Pool C (External ETF)":"Pool C",
    "Pool B (Accum)":"Pool B",
    "Pool A (ABP)":"Pool A",
    "PSS net pension":"PSS pension",
    "Adverse sequence":"Adverse seq",
    "Stronger years first":"Strong first",
    "Weaker years first":"Weak first",
    "Smooth (likely)":"Smooth"
  };
  const squeeze = t => {
    if(typeof t !== "string") return t;
    if(SHORT[t]) return SHORT[t];
    return t.length > 22 ? t.slice(0,21).trimEnd() + "\u2026" : t;
  };
  const orig = window.makeChart;
  if(typeof orig !== "function") return;
  window.makeChart = function(id, cfg){
    try{
      if(window.innerWidth <= NARROW && cfg && cfg.data && Array.isArray(cfg.data.datasets)){
        cfg.options = cfg.options || {};
        cfg.options.plugins = cfg.options.plugins || {};
        const tt = cfg.options.plugins.tooltip = cfg.options.plugins.tooltip || {};
        tt.bodyFont   = Object.assign({size:10}, tt.bodyFont);
        tt.titleFont  = Object.assign({size:10}, tt.titleFont);
        tt.footerFont = Object.assign({size:10}, tt.footerFont);
        tt.boxWidth = 6; tt.boxHeight = 6; tt.boxPadding = 2;
        tt.padding = 6; tt.caretSize = 4; tt.caretPadding = 2;
        tt.position = "nearest";
        tt.callbacks = tt.callbacks || {};
        const tooltipLabel=tt.callbacks.label||Chart.defaults.plugins.tooltip.callbacks.label;
        tt.callbacks.label=function(item){
          const label=tooltipLabel.call(this,item);
          const name=item.dataset.label;
          return typeof label==="string"&&name?label.replace(name,()=>squeeze(name)):label;
        };
        const lg = cfg.options.plugins.legend = cfg.options.plugins.legend || {};
        lg.labels = Object.assign({boxWidth:8, boxHeight:8, font:{size:10}, padding:6}, lg.labels);
        const legendLabels=lg.labels.generateLabels||Chart.overrides[cfg.type]?.plugins?.legend?.labels?.generateLabels||Chart.defaults.plugins.legend.labels.generateLabels;
        lg.labels.generateLabels=function(chart){
          return legendLabels.call(this,chart).map(item=>({...item,text:squeeze(item.text)}));
        };
      }
    }catch(e){ console.warn("v23 chart-mobile:", e); }
    return orig.call(this, id, cfg);
  };
})();

/* ---------- spend-mode slider affordance ---------- */
function syncSpendControls(){
  const sel=document.getElementById("sel_spendmode");
  const sl=document.getElementById("sl_spendreturn");
  if(!sel||!sl)return;
  const mode=sel.value;
  const on=(mode==="returnPct"||mode==="drawPct");
  sl.disabled=!on;
  const blk=sl.closest(".slider-block");
  if(blk)blk.classList.toggle("v23-inert",!on);
  window.syncV23PrecisionControls?.();
}
try{
  window.syncV23SpendControls=syncSpendControls;
  syncSpendControls();
}catch(err){console.warn("v23 spendctl:",err);}

  try{buildGuide();buildPalette();buildChrome();}catch(err){console.warn("v23 chrome:",err);}
  try{wrapTables();new MutationObserver(()=>wrapTables()).observe($("main")||document.body,{childList:true,subtree:true});}catch(err){console.warn("v23 tables:",err);}
  try{buildWelcome();}catch(err){console.warn("v23 welcome:",err);}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
