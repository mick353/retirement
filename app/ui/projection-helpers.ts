import { ledgerEndingAtAge } from "../engine/simulation";
import { projectHostplusAt60 } from "../retirement-core";
import { type Rail, type TaxYear } from "../engine/types";

export function endingWithShock(rail: Rail, spend: number, mean: number, targetAge: number, shockAge: number, shock: number, taxYear: TaxYear) {
  const annualReturns = Array.from({ length: 35 }, (_, index) => 61 + index === shockAge ? shock : mean);
  return ledgerEndingAtAge(rail, spend, mean, targetAge, taxYear, annualReturns);
}

export function contributionWhatIf(phase2: number, phase3: number, nominalReturn: number) {
  return projectHostplusAt60(phase2, phase3, nominalReturn);
}
