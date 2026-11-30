// A sign change may be a pole rather than a zero. Verify the residual before accepting it.
export function zeroCrossing(a: number, b: number, at: (t: number) => number): number | null {
  let lo = 0,
    hi = 1,
    fa = a;
  const tolerance = Math.max(1e-12, Math.min(Math.abs(a), Math.abs(b)) * 1e-5);
  let t = a / (a - b);
  for (let i = 0; i < 22; i++) {
    const f = at(t);
    if (Number.isFinite(f) && Math.abs(f) <= tolerance) return t;
    if (!Number.isFinite(f)) return null;
    if (fa >= 0 === f >= 0) {
      lo = t;
      fa = f;
    } else hi = t;
    t = (lo + hi) / 2;
  }
  return null;
}
