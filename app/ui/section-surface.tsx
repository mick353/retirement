import { SectionHeading } from "./controls";
import { clamp } from "./format";
import { MAX_FLAT_SPEND, sharedPageUrl } from "./scenario";
import { DecisionSurface } from "./surface";
import { type DashboardModel } from "./dashboard-model";

export function renderSurface(model: DashboardModel) {
  const {
    targetAge, rail, spend, realReturn, theme, currentScenario, carryGoalsToV23, setSpend, setRealReturn,
  } = model;
  return <>
    <SectionHeading eyebrow="Decision workspace" title="Compare spending and returns" copy={`See your investments at age ${targetAge} under your current plan, then explore other spending and return assumptions.`} />
    <DecisionSurface
      rail={rail}
      spend={spend}
      realReturn={realReturn}
      targetAge={targetAge}
      theme={theme}
      draftUrl={(next) => sharedPageUrl("deep-model.html?page=decisionbrief&poolC=after-abp", { ...currentScenario, ...next }, theme, carryGoalsToV23)}
      onAdopt={({ spend: nextSpend, realReturn: nextReturn }) => {
        setSpend(clamp(nextSpend, 76_000, MAX_FLAT_SPEND));
        setRealReturn(clamp(nextReturn, 0.02, 0.075));
      }}
    />
  </>;
}
