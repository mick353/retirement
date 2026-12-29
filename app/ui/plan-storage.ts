import type { CommandImportInputs, CommandReviewRecords, ScenarioState } from "./command-model";

type Writes = Record<string, string | null>;
type PlanStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export class PlanRollbackError extends Error {}

// localStorage offers single-key writes only. Prepare every value and capture
// all old bytes before changing anything. The existing recovery item is first,
// so interruption leaves the same recovery path as an ordinary import.
export function writePlan(store: PlanStore, changes: Writes) {
  const pending = Object.entries(changes).map(([key, value]) => ({
    key, value, before: store.getItem(key),
  })).filter(item => item.before !== item.value);
  const applied: typeof pending = [];
  const write = (key: string, value: string | null) =>
    value === null ? store.removeItem(key) : store.setItem(key, value);
  try {
    for (const item of pending) {
      if (store.getItem(item.key) !== item.before) throw new Error("Plan changed in another tab");
      write(item.key, item.value);
      applied.push(item);
      if (store.getItem(item.key) !== item.value) throw new Error("Plan write did not persist");
    }
  } catch (failure) {
    let complete = true;
    for (const { key, before, value } of applied.reverse()) {
      try {
        // A second tab may have changed this key. Never erase its edits.
        const current = store.getItem(key);
        if (current === before) continue;
        if (current !== value) { complete = false; continue; }
        write(key, before);
        if (store.getItem(key) !== before) complete = false;
      } catch { complete = false; }
    }
    if (!complete) throw new PlanRollbackError("Browser storage changed. Check your plan and recovery copy before continuing.");
    throw failure;
  }
}

export function reviewWrites(records: Partial<CommandReviewRecords>): Writes {
  const writes: Writes = {};
  if (records.saved !== undefined) writes["robinson-retirement-scenarios"] = JSON.stringify(records.saved);
  if (records.reviewSnapshot !== undefined) writes["robinson-retirement-review-snapshot"] =
    records.reviewSnapshot === null ? null : JSON.stringify(records.reviewSnapshot);
  if (records.reviewChecks !== undefined) writes["robinson-retirement-review-checks"] = JSON.stringify(records.reviewChecks);
  if (records.actualCheckpoints !== undefined) writes["robinson-retirement-actual-checkpoints"] = JSON.stringify(records.actualCheckpoints);
  return writes;
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const numberLike = (v: unknown) => Number.isFinite(v) || typeof v === "string" && !!v.trim() && Number.isFinite(Number(v));
const cycles = (v: unknown) => v === undefined || typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const numericFields = ["spend","realReturn","targetAge","investmentFloor","homeValue","liquidityMonths","simulationSeed","laterCheckAge"];
const choices: Record<string, string[]> = {
  rail: ["A","B"], taxYear: ["2026-27","2027-28"],
  pssElection: ["60-40","65-35","70-30","100"], pssProjectionBasis: ["source-825","prudent-630"],
};

function validScenario(v: unknown) {
  return record(v) && Object.keys(v).some(key => numericFields.includes(key) || Object.hasOwn(choices, key))
    && numericFields.every(key => v[key] === undefined || key === "laterCheckAge" && v[key] === null || numberLike(v[key]))
    && Object.entries(choices).every(([key, allowed]) => v[key] === undefined || typeof v[key] === "string" && allowed.includes(v[key]))
    && cycles(v.washCycles);
}

function validEntry(v: unknown) {
  return record(v) && (v.note === undefined || typeof v.note === "string")
    && (v.reviewedAt === undefined || typeof v.reviewedAt === "string")
    && ["capital","spending","pension"].every(k => v[k] == null || Number.isFinite(v[k]))
    && (v.baseline === undefined || validForecast(v.baseline));
}

function validForecast(v: unknown) {
  return record(v) && ["capital","spending","pension"].every(k => Number.isFinite(v[k]));
}

// Older exports can omit scope and contain only some inputs. Reject a damaged
// collection as a whole rather than silently replacing good records with {}.
export function checkPlanFile(file: Record<string, unknown>, calendarValid: (v: unknown) => boolean) {
  if (file.exportScope !== undefined && file.exportScope !== "plan-only" && file.exportScope !== "backup")
    throw new Error("Unknown export scope. Choose a Command Centre settings file.");
  if (!cycles(file.washCycles) || file.current !== undefined && !validScenario(file.current))
    throw new Error("Check the plan settings in the file.");
  if (file.exportScope === "plan-only") return;
  const { saved, reviewChecks, actualCheckpoints, reviewSnapshot } = file;
  if (saved !== undefined && (!record(saved) || !Object.entries(saved).every(([key, v]) =>
    ["A","B","C"].includes(key) && record(v) && validScenario(v)
    && (v.calendar == null || calendarValid(v.calendar))
    && (v.riskEssentials == null || typeof v.riskEssentials === "number" && Number.isFinite(v.riskEssentials) && v.riskEssentials >= 0)
  ))) throw new Error("Check the saved comparisons in the file.");
  if (reviewChecks !== undefined && (!record(reviewChecks) || !Object.values(reviewChecks).every(v => typeof v === "boolean")))
    throw new Error("Check the review checklist in the file.");
  if (actualCheckpoints !== undefined && (!record(actualCheckpoints) || !Object.entries(actualCheckpoints)
    .every(([age, v]) => /^\d+$/.test(age) && validEntry(v))))
    throw new Error("Check the annual review records in the file.");
  if (reviewSnapshot != null && (!record(reviewSnapshot) || !validScenario(reviewSnapshot)
    || typeof reviewSnapshot.capturedAt !== "string" || !Number.isFinite(reviewSnapshot.endCapital)
    || reviewSnapshot.annualForecast !== undefined && (!record(reviewSnapshot.annualForecast)
      || !Object.values(reviewSnapshot.annualForecast).every(validForecast))))
    throw new Error("Check the review snapshot in the file.");
}

// A normalised import and a live plan can have different key orders.
function sameSettings(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((entry, i) => sameSettings(entry, b[i]));
  if (!record(a) || !record(b) || Object.keys(a).length !== Object.keys(b).length) return false;
  return Object.keys(a).every(key => Object.hasOwn(b, key) && sameSettings(a[key], b[key]));
}

export function matchesCurrentPlan(before: CommandImportInputs, after: CommandImportInputs,
  local: CommandReviewRecords, incoming: Partial<CommandReviewRecords>) {
  return sameSettings(before, after)
    && Object.entries(incoming).every(([key, value]) => sameSettings(local[key as keyof CommandReviewRecords], value));
}

// A damaged or newer plan must not be overwritten with defaults on mount.
export function readStoredScenario(active: string | null, goals: string | null) {
  let damaged = false;
  let cached: (Partial<ScenarioState> & { defaultsVersion?: number }) | null = null;
  let savedGoals: Partial<Pick<ScenarioState, "investmentFloor" | "laterCheckAge">> | null = null;
  if (active !== null) {
    try {
      const value = JSON.parse(active);
      if (!record(value) || !validScenario(value) || Number(value.version) > 7) damaged = true;
      else cached = value;
    } catch { damaged = true; }
  }
  if (goals !== null) {
    try {
      const value = JSON.parse(goals);
      if (!record(value) || !validScenario(value)) damaged = true;
      else savedGoals = { ...(Object.hasOwn(value, "investmentFloor") && { investmentFloor: value.investmentFloor }),
        ...(Object.hasOwn(value, "laterCheckAge") && { laterCheckAge: value.laterCheckAge }) } as Partial<Pick<ScenarioState, "investmentFloor" | "laterCheckAge">>;
    } catch { damaged = true; }
  }
  return { cached, savedGoals, damaged };
}
