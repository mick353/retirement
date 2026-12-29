// Page-wide lexical scope for the detailed workbench. Only declarations for inputs
// supplied outside the engine and types shared by its classic scripts belong here.
interface Window {
  RetirementEngine: typeof import("../../app/retirement-core");
}
type Election = import("../../app/retirement-core").PssElectionKey;
type Basis = import("../../app/retirement-core").PssProjectionBasisKey;
type PoolPolicy = import("../../app/retirement-core").PoolCSpendingPolicy;
type SpendMode = "fixed" | "returnPct" | "drawPct";
type BandUnit = "totalDollar" | "dollar" | Exclude<SpendMode,"fixed">;
interface Band {
  age: number;
  amount: number;
  unit?: BandUnit;
  startOnBirthday?: boolean;
}

interface ProfileInputs {
  retireAge: number;
  grossPension: number;
  netPension: number;
  lumpSum: number;
  hostplus: number;
  tbc: number;
  defaultGap: number;
  // The UI stores investment objectives in thousands, unlike annual cash flows.
  floor: number;
  target: number;
  strong: number;
}
type CustomInputs = Partial<ProfileInputs>;
interface Profile extends ProfileInputs {
  name: string;
  pssElection?: Election;
  pssProjectionBasis?: Basis;
  locked: boolean;
  fas?: number;
  defaultGapBands: Band[];
  poolA_day1?: number;
  poolB_day1?: number;
  poolC_day1?: number;
  tsbBuffer?: number;
  dbSpecialValue?: number;
  tbcHeadroom?: number;
  tbcExcess?: number;
  lumpTaxFree: number;
  lumpTaxableTaxed: number;
  lumpUntaxed: number;
  washSourceGross: number;
  washTaxableShare: number;
  washMax: number;
  washEvidence: string;
  washAge?: number;
  washCapThrough?: number;
  customInputs?: CustomInputs;
  pendingRetireAge?: number;
  customLumpWithoutComponents?: boolean;
}
interface WashPlan {
  enabled: boolean;
  annual: number;
  startAge: number;
  cutoffAge: number;
  maxWashes: number;
  targetDBT: number;
  method: "separate" | "merged";
  schedule?: Record<number, number | null>;
  tsbBuffer: number;
}
interface Budget {
  gapBands: Band[];
  gapGrowth: number;
  spendMode: SpendMode;
  spendReturnPct: number;
  totalSpendTarget: number | null;
  oneOff: number;
  poolCPolicy: PoolPolicy;
  poolCReserve: number | null;
  poolCDrag: number;
  useReserveForOneOffs: boolean;
}
interface WorkbenchState extends Budget {
  salaryTaxYear: import("../../app/retirement-core").TaxYear;
  profile: "michael" | "custom";
  customProfileInputs: CustomInputs;
  pssProjectionBasis: Basis;
  investmentFloor: number | null;
  essentialSpending: number | null;
  targetAge: number;
  simulationSeed: number;
  runs: number;
  vol: number;
  likely: number;
  wash: WashPlan;
  cpi: number;
  cpiAge: number;
  cpiDur: number;
  cpiDrag: number;
}
declare const STATE: WorkbenchState;
declare function guardrailIndex(capital: number, profile: Profile): 0 | 1 | 2 | 3 | 4;
declare function v23TotalSpendLabel(): string;
declare function onBandChange(options?: {keepFields: boolean}): void;
declare function validEssentialSpending(value: unknown): number | null;

interface ModelOptions extends Partial<Budget> {
  profile?: Profile;
  startAge?: number;
  endAge?: number;
  startAbp?: number;
  startAcc?: number;
  startPoolC?: number;
  startHeadroom?: number;
  gap?: number;
  abpReturn?: number;
  accumReturn?: number;
  oneOffAge?: number;
  oneOffSpread?: number;
  annualReturns?: { A: number; B: number }[];
  healthCostsByAge?: ReadonlyMap<number, number>;
  policy?: { mode: "advisory" } | { mode: "adaptive"; essentialTotal: number; multipliers?: number[] };
  budgetYearOffset?: number;
  referencePension?: number;
  totalBandGapReferencePension?: number;
  annualPension?: number[];
}
interface ProjectionOptions extends ModelOptions {
  targetAge?: number;
  mean?: number;
  sd?: number;
  runs?: number;
  includeFunding?: boolean;
}
interface OneOffOptions extends ModelOptions {
  floor?: number;
  essentials?: number | null;
  limit?: number;
}
type HealthCosts = Pick<ReturnType<typeof fundHealthEvent>,
  "healthCostRequested" | "healthCostFunded" | "healthCostUnfunded">;
// Opening snapshots do not carry a policy decision. Reject any operating
// year missing its budget, policy, or funding data.
interface OpeningSnapshot {
  launchSnapshot: true;
  desiredTotal?: never;
  openingPools: {poolA: number; poolB: number; poolC: number};
}
interface OperatingYear {
  launchSnapshot?: false;
  desiredTotal: number;
  policyMultiplier: number;
  policyZone: string;
  policyCut: number;
}
type LedgerRow = LedgerAmounts & (OpeningSnapshot | OperatingYear);
interface LedgerAmounts extends Partial<HealthCosts>, ReturnType<typeof fundOneOff> {
  age: number;
  targetSpend: number;
  gap: number;
  fundedGap: number;
  fundedTotalSpend: number;
  spendingShortfall: number;
  investmentReturn: number;
  mandDraw: number;
  draw: number;
  realExit: number;
  surplus: number;
  toABP: number;
  toPoolC: number;
  pensionToPoolC: number;
  ceilingTransfer: number;
  totalToPoolC: number;
  extraDraw: number;
  poolCDraw: number;
  poolCReserve: number | null;
  poolCReserveGap: number;
  poolA: number;
  poolB: number;
  total: number;
  pension: number;
  pensionSpent: number;
  pensionSurplus: number;
  headroom: number;
  rA: number;
  rB: number;
  rC: number;
}
interface LifestylePhase {
  band?: Band;
  start: number;
  end: number;
  label: string;
  input: string;
}
type CashflowPhase = LifestylePhase & {routine: ReturnType<typeof cashflowRoutine>};
interface GapInputs {
  band?: Band;
  t: number;
  gapGrowth: number;
  investmentReturn: number;
  mandDraw: number;
  spendMode?: SpendMode;
  spendReturnPct?: number;
}
interface PolicyDecisionInputs {
  age: number;
  openingCapital: number;
  desiredTotal: number;
  essentialTotal: number;
  p: Profile;
  multipliers?: number[];
}
interface ReturnPathSettings {
  years: number;
  mean: number;
  sd: number;
  seed: number;
}
interface PolicyCheck {
  age: number;
  kind: "informational" | "preferred" | "hard" | "inactive";
  amount: number | null;
}
interface Constraint extends PolicyCheck {
  value: number | null;
  headroom: number | null;
  breach: boolean;
}
interface PolicyTotals {
  openingMiss: boolean;
  oneOffRequested: number;
  oneOffFunded: number;
  oneOffShortfall: number;
  fundedLifetime: number;
  funded60to69: number;
  funded60to74: number;
  discretionary60to74: number;
  age75: number | null;
  age85: number | null;
  cutYears: number;
  anyCutOver10: boolean;
  shortfallYears: number;
  coreShortfallYears: number;
  terminalInvestment: number;
}
interface PolicySummary extends PolicyTotals {
  constraints: Constraint[];
  hardBreach: boolean;
  binding: Constraint | null;
}

// Paired policies use a fixed horizon of 95. Shorter projections can
// legitimately omit the age-85 value and are not inputs to paired outcomes.
type PairedPolicySummary = PolicySummary & {age85: number};

// Exact IDs and option values come from markup/planning.html.
interface Document {
  getElementById(id: `pc_${number}_kind`): (HTMLSelectElement & {value: PolicyCheck["kind"]}) | null;
  getElementById(id: `pc_${number}_amount`): HTMLInputElement | null;
}
