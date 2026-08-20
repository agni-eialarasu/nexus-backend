// Beacon scoring model — single source of truth, mirrored on the frontend
// (frontend/src/utils/beaconScoring.ts). Derived values are computed, never stored,
// so capability inputs (maturity/pain/importance/target) can't drift from scores.
//
//   target = current + 2  if S >= 4 and M <= 2, else current + 1, capped at 5
//   gap    = max(0, target - current)
//   ps     = S * Pain * (5 - Maturity)        // Priority Score, range 0..100

export interface ScoreInputs {
  maturity: number;
  pain: number;
  importance: number;
  targetMaturity?: number | null;
}

/** Default target maturity per the model, used when none is explicitly set. */
export function defaultTarget(maturity: number, importance: number): number {
  const bump = importance >= 4 && maturity <= 2 ? 2 : 1;
  return Math.min(5, maturity + bump);
}

export function computeTarget(i: ScoreInputs): number {
  const t = i.targetMaturity ?? defaultTarget(i.maturity, i.importance);
  return Math.max(i.maturity, Math.min(5, t));
}

export function computeGap(i: ScoreInputs): number {
  return Math.max(0, computeTarget(i) - i.maturity);
}

export function computePriorityScore(i: ScoreInputs): number {
  return i.importance * i.pain * (5 - i.maturity);
}

/** Returns the raw inputs plus derived target/gap/ps. */
export function withScores<T extends ScoreInputs>(i: T) {
  return {
    ...i,
    target: computeTarget(i),
    gap: computeGap(i),
    ps: computePriorityScore(i),
  };
}
