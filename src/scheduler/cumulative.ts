// Dozele cumulative (antracicline, oxaliplatină, bleomicină, mitomicină) în programator: aceeași
// implementare ca în calculator, din src/core/cumulative (H9), cu numele folosite de programator.
export { CUMULATIVE_DRUGS as ANTHRA } from "@/core/data";
export {
  LIMITS_KEY as LIM_KEY,
  PRIOR_KEY,
  cumulativeKey as anthraKey,
  effectiveLimit,
  sheetAmounts,
  cumulativeFor,
  describeCumulativeRow as describeRow,
  loadCumulativeContext as loadCtx,
  cnpsByName,
  migratePrior,
  priorCnpKey,
  setPrior,
  liposomalText,
  multiAnthraText,
  describeUnmarked,
} from "@/core/cumulative";
export { validateCnp } from "@/core/patient";
