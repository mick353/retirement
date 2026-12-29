import { checkPlanFile, matchesCurrentPlan, PlanRollbackError, reviewWrites, writePlan } from "./plan-storage";
import { scenarioWrites } from "./scenario";
import { readCalendarSettings } from "../retirement-payment-calendar";
import { RETIREMENT_ENGINE_VERSION, optionalNonNegative, undoImportedEntries } from "../retirement-core";
import {
  type ScenarioState, type ReviewSnapshot, type CommandImportInputs, type CommandReviewRecords,
  type CommandUndo, COMMAND_RECOVERY_KEY, PAYMENT_CALENDAR_KEY, RISK_ESSENTIALS_KEY,
} from "./command-model";
import { normaliseCommandPlan, commandImportFields } from "./plan-inputs";
import { useDashboardState } from "./useDashboardState";
import { useProjection } from "./useProjection";
import { usePlanActions } from "./usePlanActions";

export function usePlanTransfer(model: ReturnType<typeof useDashboardState> & ReturnType<typeof useProjection> & ReturnType<typeof usePlanActions>) {
  const {
    protectStoredPlan, setProtectStoredPlan, currentScenario, commandPlan, riskEssentials, activeCalendar, washCycles, setOmitCalendar,
    setPreparedSettings, saved, reviewSnapshot, reviewChecks, actualCheckpoints, exportDialog,
    omitCalendar, preparedSettings, pendingImport, applyCommandPlan, setRiskEssentials, setCalendar,
    setWashCycles, setSaved, setReviewSnapshot, setReviewChecks, setActualCheckpoints, importRequest,
    setPendingImport, setImportMessage, importedPlan, setHasRecovery, importDialog, setImportUndo,
    setImportedPlan, importUndo, importButton,
  } = model;
  const exportSettings = () => {
    const payload = { version: RETIREMENT_ENGINE_VERSION, exportedAt: new Date().toISOString(), current: currentScenario, plan: commandPlan, riskEssentials, calendar: activeCalendar, washCycles };
    setOmitCalendar(false);
    // A partial plan has no full-plan ID. Import keeps the recipient’s calendar.
    setPreparedSettings({
      name: commandPlan.planId,
      plan: JSON.stringify({ ...payload, exportScope: "plan-only" }, null, 2),
      sharing: JSON.stringify({ ...payload, calendar: undefined, plan: { ...commandPlan, planId: undefined }, exportScope: "plan-only" }, null, 2),
      backup: JSON.stringify({ ...payload, exportScope: "backup", saved, reviewSnapshot, reviewChecks, actualCheckpoints }, null, 2),
    });
    const preview = exportDialog.current?.querySelector("details");
    if (preview) preview.open = false;
    exportDialog.current?.showModal();
  };
  const planPreview = omitCalendar ? preparedSettings?.sharing : preparedSettings?.plan;
  const downloadSettings = (scope: "plan-only" | "backup") => {
    if (!preparedSettings || !planPreview) return;
    const blob = new Blob([scope === "plan-only" ? planPreview : preparedSettings.backup], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `robinson-retirement-${scope === "plan-only" && omitCalendar ? "without-calendar" : preparedSettings.name}-${scope}.json`; a.click(); URL.revokeObjectURL(url);
    exportDialog.current?.close();
  };

  const localImportInputs = { current: currentScenario, calendar: activeCalendar, riskEssentials, washCycles };
  const localReviewRecords = { saved, reviewSnapshot, reviewChecks, actualCheckpoints };
  const incomingFields = pendingImport ? commandImportFields(pendingImport.inputs) : [];
  const commitPlan = (inputs: CommandImportInputs, records: Partial<CommandReviewRecords>, recovery?: string) => {
    writePlan(localStorage, {
      ...(recovery !== undefined ? { [COMMAND_RECOVERY_KEY]: recovery } : {}),
      ...reviewWrites(records),
      [RISK_ESSENTIALS_KEY]: inputs.riskEssentials === null ? null : String(inputs.riskEssentials),
      [PAYMENT_CALENDAR_KEY]: inputs.calendar === null ? null : JSON.stringify(inputs.calendar),
      ...scenarioWrites(inputs.current, inputs.washCycles),
    });
    // Do not queue any React update until every affected browser key has committed.
    applyCommandPlan(inputs.current);
    setRiskEssentials(inputs.riskEssentials);
    setCalendar(inputs.calendar);
    setWashCycles(inputs.washCycles);
    if (records.saved !== undefined) setSaved(records.saved);
    if (records.reviewSnapshot !== undefined) setReviewSnapshot(records.reviewSnapshot);
    if (records.reviewChecks !== undefined) setReviewChecks(records.reviewChecks);
    if (records.actualCheckpoints !== undefined) setActualCheckpoints(records.actualCheckpoints);
  };
  const reverseRecordChanges = ({ records, after }: Pick<CommandUndo, "records" | "after">): Partial<CommandReviewRecords> => ({
    ...(after.saved && { saved: undoImportedEntries(saved, records.saved, after.saved) }),
    ...(after.reviewChecks && { reviewChecks: undoImportedEntries(reviewChecks, records.reviewChecks, after.reviewChecks) }),
    ...(after.actualCheckpoints && { actualCheckpoints: undoImportedEntries(actualCheckpoints, records.actualCheckpoints, after.actualCheckpoints) }),
    ...(after.reviewSnapshot !== undefined && JSON.stringify(reviewSnapshot) === JSON.stringify(after.reviewSnapshot) && { reviewSnapshot: records.reviewSnapshot }),
  });
  const importSettings = async (file?: File, recoveryDate?: string) => {
    if (!file) return;
    const request = ++importRequest.current;
    try {
      const parsed = JSON.parse(await file.text());
      if (request !== importRequest.current) return;
      const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
      if (!isRecord(parsed)) throw new Error("Choose a Command Centre settings file.");
      const receipt = isRecord(parsed.plan) ? parsed.plan : {};
      if (receipt.workspace === "v23" || parsed.state && !parsed.current) throw new Error("Open this detailed plan export in V23.");
      const candidate = parsed.current;
      if (candidate !== undefined && (!isRecord(candidate) || !Object.keys(currentScenario).some(key => Object.hasOwn(candidate, key)))) {
        throw new Error("Choose a file with Command Centre plan settings.");
      }
      checkPlanFile(parsed, value => Boolean(readCalendarSettings(value)));
      const incomingCalendar = parsed.calendar == null ? null : readCalendarSettings(parsed.calendar);
      if (parsed.calendar != null && !incomingCalendar) throw new Error("Check the calendar dates and amounts in the file.");
      const incomingEssentials = optionalNonNegative(parsed.riskEssentials);
      if (parsed.riskEssentials != null && incomingEssentials === null) throw new Error("Check the essentials budget in the file.");
      const records: Partial<CommandReviewRecords> = {};
      if (parsed.exportScope !== "plan-only") {
        if (isRecord(parsed.saved)) records.saved = Object.fromEntries(Object.entries(parsed.saved)
          .filter(([key, value]) => ["A", "B", "C"].includes(key) && isRecord(value))) as CommandReviewRecords["saved"];
        const snapshot = parsed.reviewSnapshot;
        if (recoveryDate && snapshot === null) records.reviewSnapshot = null;
        if (isRecord(snapshot) && typeof snapshot.capturedAt === "string" && Number.isFinite(snapshot.endCapital)) records.reviewSnapshot = snapshot as ReviewSnapshot;
        if (isRecord(parsed.reviewChecks)) records.reviewChecks = Object.fromEntries(Object.entries(parsed.reviewChecks)
          .filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"));
        if (isRecord(parsed.actualCheckpoints)) records.actualCheckpoints = Object.fromEntries(Object.entries(parsed.actualCheckpoints)
          .filter(([age, value]) => Number.isInteger(Number(age)) && isRecord(value))) as CommandReviewRecords["actualCheckpoints"];
      }
      if (candidate === undefined && !Object.keys(records).length && parsed.calendar === undefined
        && parsed.riskEssentials === undefined && parsed.washCycles === undefined) throw new Error("Choose a Command Centre settings file.");
      setPendingImport({
        recoveryDate,
        retainedCalendar: parsed.calendar === undefined,
        inputs: {
          current: candidate === undefined ? currentScenario : normaliseCommandPlan(candidate as Partial<ScenarioState>),
          riskEssentials: parsed.riskEssentials === undefined ? riskEssentials : incomingEssentials,
          calendar: parsed.calendar === undefined ? activeCalendar : incomingCalendar,
          washCycles: typeof parsed.washCycles === "number" && Number.isInteger(parsed.washCycles) && parsed.washCycles >= 0 ? parsed.washCycles : washCycles,
        },
        records,
        receipt: {
          planId: typeof receipt.planId === "string" ? receipt.planId : undefined,
          modelRevision: typeof receipt.modelRevision === "string" ? receipt.modelRevision : undefined,
        },
      });
      setImportMessage("");
    } catch (error) {
      if (request === importRequest.current) setImportMessage(error instanceof Error && !(error instanceof SyntaxError) ? error.message : "Could not read this settings JSON.");
    }
  };
  const reviewRecovery = () => {
    try {
      const copy = JSON.parse(localStorage.getItem(COMMAND_RECOVERY_KEY) ?? "null");
      if (!copy?.inputs?.current || !copy.savedAt || !copy.after || !copy.records) throw new Error();
      const prior = { ...copy.inputs, plan: copy.plan, ...reverseRecordChanges(copy) };
      void importSettings(new File([JSON.stringify(prior)], "local-recovery.json"), copy.savedAt);
    } catch {
      setImportMessage("Could not read this browser’s recovery copy. The active plan is unchanged.");
    }
  };
  const confirmImport = () => {
    if (!pendingImport) return;
    const undo = { inputs: localImportInputs, records: localReviewRecords, after: pendingImport.records, receipt: importedPlan };
    try {
      // Store only record collections affected by this import. Plan-only
      // recovery never needs an extra copy of review notes or saved plans.
      const records = Object.fromEntries(Object.entries(localReviewRecords).filter(([key]) => Object.hasOwn(undo.after, key)));
      if (!protectStoredPlan && matchesCurrentPlan(localImportInputs, pendingImport.inputs, localReviewRecords, pendingImport.records)) {
        setImportedPlan(pendingImport.receipt);
        setImportMessage("This plan is already active. The previous recovery copy has been kept.");
        return;
      }
      const recovery = JSON.stringify({
        savedAt: new Date().toISOString(), plan: commandPlan, inputs: undo.inputs, records, after: undo.after,
      });
      commitPlan(pendingImport.inputs, pendingImport.records, recovery);
      setHasRecovery(true);
      setProtectStoredPlan(false);
      setImportUndo(undo);
      setImportedPlan(pendingImport.receipt);
      setImportMessage("Import applied. Use Undo import in this tab or Review recovery copy after reloading this browser.");
    } catch (error) {
      setImportMessage(error instanceof PlanRollbackError ? error.message
        : "Import stopped. The browser could not save the plan and recovery copy. The active plan is unchanged.");
    } finally {
      importDialog.current?.close();
    }
  };
  const undoImport = () => {
    if (!importUndo) return;
    const { inputs, receipt } = importUndo;
    try {
      commitPlan(inputs, reverseRecordChanges(importUndo));
    } catch (error) {
      setImportMessage(error instanceof PlanRollbackError ? error.message
        : "Undo stopped. The browser could not save the previous plan. The active plan is unchanged.");
      return;
    }
    setImportedPlan(receipt);
    setImportUndo(null);
    setImportMessage("Import undone. Your previous plan is active. Later edits to saved records were kept.");
    importButton.current?.focus();
  };

  return {
    exportSettings, planPreview, downloadSettings, localImportInputs, incomingFields,
    importSettings, reviewRecovery,
    confirmImport, undoImport,
  };
}
