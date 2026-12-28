// Type-check the classic-script boundary against the actual engine API.
interface Window {
  RetirementEngine: typeof import("../../app/retirement-core");
}
declare const STATE: { salaryTaxYear: string };
