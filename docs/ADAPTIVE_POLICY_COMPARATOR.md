# Adaptive Policy Comparator — Phase 1

The V23 Guardrail spending page compares the active plan with an adaptive version of that same plan. It does not change the active plan. Advisory remains the default everywhere else.

## Check the opening expense first

At **Guardrail spending → Policy Comparator**, enter essentials and choose the comparison basis. Read **Opening expense** before comparing the balances. A one-off happens on retirement day, before investment returns and annual spending begin. The table shows how much you asked to spend, how much the eligible pools actually paid and how much remains unpaid. For any given election, this happens identically in the advisory and adaptive cases on every market path.

For example, use the prudent provider basis at age 60, a $122,000 annual budget, $100,000 essentials, a $190,000 retirement expense and the rule that keeps Pool C invested. Compare 70/30 with 100% pension. The 70/30 case can pay the bill from Pool A. The 100% pension case has no money in A or B, so the entire $190,000 goes unpaid. At 6.5% steady real return the latter can still clear a $500,000 investment check at 75 with no missed annual budget. You cannot treat the bill as paid just because those checks pass.

Review the expense and eligible funding sources before considering any spending increase. An unpaid bill prevents **Lifestyle release** in Action triggers and blocks suggested increases in the advisory display. The opt-in simulation still illustrates the specified adaptive policy. Its annual shortfall count covers only operating years. The main CSV records the active plan’s one-off request, funded amount and shortfall on the opening row.

## Calculation order

Each annual row starts with the prior closing Pool A/B/C balances. The policy checks those opening balances against the existing V23 investment-capital zones, then adjusts only the explicitly classified discretionary part of desired total spending. The existing V23 ledger calculates PSS spending or surplus, mandatory ABP draw, returns, extra withdrawals, Pool C routing, one-offs and closing balances. The next decision uses those closing balances. The current period's return never enters the policy decision.

The default multipliers are the existing advisory zone values: 70%, 90%, 100%, 120% and 135%. The essential total budget is entered separately and is never multiplied. If essentials exceed desired spending, the comparison stops. V23 rejects a percentage of current earnings when it is actually used, because the result is unknown at the start of the year. A percentage of the mandatory draw uses the opening balance. To test that rule, choose **Hold additional gap above PSS constant** and **Current election only**. An unused percentage-of-return band under that override does not block the comparison. Returning to age bands reactivates the check in every affected year.

## Checking a gap

If the spending instruction falls below essentials, inspect the affected years before changing it. The essentials preview shows a different spending instruction and requires an explicit choice to apply it. Unpaid spending measures a shortfall against the instruction itself. The common V23 verdict shows the active schedule. Use the comparator table for the two policies. Command Centre Frontier uses a separate set of 600 paths to compare two flat budgets.

## Comparison contract

- **Same total lifestyle:** the selected election's desired total is carried across elections, including every dollar band and growth step. A larger PSS pension can create a surplus routed by the existing ledger.
- **Same additional gap above PSS:** the current election replays the active plan, including total budgets below its pension. For a total budget, recover the additional gap separately in each operating year after applying budget growth and subtracting the current election's pension. The other election adds that amount to its own pension.
- Return, volatility, seed, provider projection basis, horizon, one-offs, Pool C policy and other economic assumptions stay common. The return matrix is generated once without an election-dependent seed and reused for all policies and elections.
- Age 75 and 85 checks measure investment capital (Pools A+B+C), excluding the home. Informational and inactive checks have no pass/fail threshold. Preferred checks report headroom but do not affect hard-feasibility status. Hard checks require an explicit amount; all active hard checks must pass. An age outside the horizon is not evaluated.

The results distinguish desired, permitted and funded spending; an adaptive cut does not erase an unmet desired lifestyle. Funded discretionary spending is the amount funded above the explicitly entered essential budget. Core shortfalls compare funded spending to that budget. The table reports actual investment balances and cut/shortfall years; paired Monte Carlo reports absolute values and within-path deltas.

Read the median as the middle balance or, for even samples, the average of the middle pair. The Monte Carlo fan, histogram, grouped results and paired outcomes use that convention. Other percentiles use the lower observed rank when the requested percentile falls between observations. Read the median change within identical paths separately from the difference between two displayed medians.

The output lists the essentials budget, election basis, age checks and economic settings used. A change to the plan or comparison fields clears the previous result until the user reruns it. The essentials budget in Plan controls is a separate planning test. Comparison essentials support an explicit what-if and leave the saved plan in advisory mode.

Age 60–69 and 60–74 totals include only spending years that begin within the stated range. An earlier custom start does not add extra years to either sum. Across-election comparisons use the provider's age-60 estimates. To compare policies with a custom retirement age, keep the current election.

## Coverage boundary

Estate analysis remains illustrative while Hostplus components and Pool C cost bases are incomplete. The age checks use gross investment capital across Pools A, B and C. The separate one-off tool tests a single upfront cost on the likely path against essential spending and the selected-age investment floor.

`npm run validate:policy` checks advisory and all-ones parity, changed adaptive paths, opening-period causality, random-path reproducibility, election semantics, hard-check classification, opening-bill shortfalls and rendered comparator output. The V23 scenario matrix also checks partial payment, action triggers, attention to the active spending rule and the median convention. It is part of the production build gate.
