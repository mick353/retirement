import { useDashboardState } from "./useDashboardState";
import { useProjection } from "./useProjection";
import { usePlanActions } from "./usePlanActions";
import { usePlanTransfer } from "./usePlanTransfer";

export function useDashboardModel() {
  const state = useDashboardState();
  const projection = useProjection(state);
  const active = { ...state, ...projection };
  const actions = usePlanActions(active);
  const interactive = { ...active, ...actions };
  const transfer = usePlanTransfer(interactive);
  return { ...interactive, ...transfer };
}

export type DashboardModel = ReturnType<typeof useDashboardModel>;
