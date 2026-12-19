# Adaptive Policy Comparator — Phase 1

The V23 Guardrail spending page compares the active plan with an adaptive version of that same plan. It does not change the active plan. Advisory remains the default everywhere else.

## Calculation order

Each annual row starts with the prior closing Pool A/B/C balances. The policy checks those opening balances against the existing V23 investment-capital zones, then adjusts only the explicitly classified discretionary part of desired total spending. The existing V23 ledger calculates PSS spending or surplus, mandatory ABP draw, returns, extra withdrawals, Pool C routing, one-offs and closing balances. The next decision uses those closing balances. The current period's return never enters the policy decision.

The default multipliers are the existing advisory zone values: 70%, 90%, 100%, 120% and 135%. The essential total budget is entered separately and is never multiplied. If essentials exceed desired spending, the comparison stops. V23's percentage-of-current-return spending rule is ex-post; adaptive comparison rejects it until a lagged rule is designed and validated.

## Checking a gap

If the spending instruction falls below essentials, inspect the affected years before changing it. The essentials preview shows a different spending instruction and requires an explicit choice to apply it. Unpaid spending measures a shortfall against the instruction itself. The common V23 verdict shows the active schedule. Use the comparator table for the two policies. Command Centre Frontier uses a separate set of 600 paths to compare two flat budgets.

## Comparison contract

- **Same total lifestyle:** the selected election's desired total is carried across elections, including every dollar band and growth step. A larger PSS pension can create a surplus routed by the existing ledger.
- **Same additional gap above PSS:** the current election replays the active plan, including total budgets below its pension. For a total budget, recover the additional gap separately in each operating year after applying budget growth and subtracting the current election's pension. The other election adds that amount to its own pension.
- Return, volatility, seed, provider projection basis, horizon, one-offs, Pool C policy and other economic assumptions stay common. The return matrix is generated once without an election-dependent seed and reused for all policies and elections.
- Age 75 and 85 checks measure investment capital (Pools A+B+C), excluding the home. Informational and inactive checks have no pass/fail threshold. Preferred checks report headroom but do not affect hard-feasibility status. Hard checks require an explicit amount; all active hard checks must pass. An age outside the horizon is not evaluated.

The results distinguish desired, permitted and funded spending; an adaptive cut does not erase an unmet desired lifestyle. Funded discretionary spending is the amount funded above the explicitly entered essential budget. Core shortfalls compare funded spending to that budget. The table reports actual investment balances and cut/shortfall years; paired Monte Carlo reports absolute values and within-path deltas.

The output lists the essentials budget, election basis, age checks and economic settings used. A change to the plan or comparison fields clears the previous result until the user reruns it. The essentials budget in Plan controls is a separate planning test. Comparison essentials support an explicit what-if and leave the saved plan in advisory mode.

Age 60–69 and 60–74 totals include only spending years that begin within the stated range. An earlier custom start does not add extra years to either sum. Across-election comparisons use the provider's age-60 estimates. To compare policies with a custom retirement age, keep the current election.

## Coverage boundary

Estate analysis remains illustrative while Hostplus components and Pool C cost bases are incomplete. The age checks use gross investment capital across Pools A, B and C. The separate one-off tool tests a single upfront cost on the likely path against essential spending and the selected-age investment floor.

`npm run validate:policy` checks advisory and all-ones parity, changed adaptive paths, opening-period causality, random-path reproducibility, election semantics, hard-check classification and rendered comparator output. It is part of the production build gate.
