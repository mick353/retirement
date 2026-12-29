import { bases, elections, loadCore } from "./load.mjs";
import { pathToFileURL } from "node:url";

const rates = [-.55, -.12, -.0035, 0, .02, .05, .065, .09];

// Independent cash identities and withdrawal constraints at every birthday.
// Keep the long matrix local and a smaller boundary set in the standard suite.
export function checkMatrix(engine, spends) {
  let cases = 0, years = 0, maxResidual = 0;
  for (const basis of bases) for (const key of elections) {
    const { poolA, poolC, netPension } = engine.railBOpeningPosition(key, basis);
    for (const drawPoolCForShortfall of [false, true]) for (const realReturn of rates) for (const spend of spends) {
      const input = { poolA, poolC, netPension, spend, realReturn, drawPoolCForShortfall };
      const path = engine.calculateFlatRetirementLedger(input);
      if (path.length !== 36 || path[0].age !== 60 || path[0].ending !== poolA + poolC) {
        throw Error("Opening or horizon mismatch " + JSON.stringify(input));
      }
      for (let i = 1; i < path.length; i++) {
        const prev = path[i - 1], row = path[i], external = row.poolCDraw ?? 0;
        const age = i + 60;
        const pct = age <= 65 ? 4 : age <= 75 ? 5 : age <= 80 ? 6 : age <= 85 ? 7 : age <= 90 ? 9 : age <= 95 ? 11 : 14;
        const mandatory = prev.poolA * pct / 100;
        const residual = Math.max(
          Math.abs(row.opening - prev.ending),
          Math.abs(row.mandatoryDraw - mandatory),
          Math.abs(row.ending - row.poolA - row.poolC),
          Math.abs(row.fundedSpend + row.shortfall - spend),
          Math.abs(row.ending + row.fundedSpend - prev.ending * (1 + realReturn) + prev.poolC * .0035 - netPension),
          Math.abs(row.poolA + row.draw - prev.poolA * (1 + realReturn)),
          Math.abs(row.reinvestment + row.fundedSpend - netPension - row.draw - external),
          Math.abs(row.externalTaxDrag - prev.poolC * .0035),
        );
        if (!(residual <= .000001) || row.age !== age ||
            Math.min(row.shortfall, row.fundedSpend, row.poolA, row.poolC, row.draw, external) < 0 ||
            row.draw > prev.poolA || external > prev.poolC ||
            (!drawPoolCForShortfall && external !== 0) ||
            row.draw < mandatory - .000001 ||
            (row.shortfall > .005 && row.reinvestment > 0)) {
          throw Error("Cash identity or funding failure " + JSON.stringify({ basis, key, input, row, prev, residual }));
        }
        maxResidual = Math.max(maxResidual, residual);
        years++;
      }
      cases++;
    }
  }
  return { cases, years, maxResidual };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = checkMatrix(loadCore(), Array.from({ length: 801 }, (_, i) => 76000 + i * 280));
  if (result.cases !== 102528 || result.years !== result.cases * 35) throw Error("Incomplete matrix");
  console.log(JSON.stringify(result));
}
