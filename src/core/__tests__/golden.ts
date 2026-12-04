/* eslint-disable @typescript-eslint/no-explicit-any -- golden JSON is untyped test data */
// Helpers to compare results with the oracle goldens (tests/golden).
import fs from "node:fs";
import path from "node:path";

export const GOLDEN = path.resolve(__dirname, "../../../tests/golden");
export const readGolden = <T = any>(rel: string): T => JSON.parse(fs.readFileSync(path.join(GOLDEN, rel), "utf8"));

/** JSON round-trip (drops undefined, like the stored goldens). */
export const plain = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** Deep comparison; numbers equal within 1e-9 (relative), everything else exact. Returns differences. */
export function diff(a: unknown, b: unknown, p = "", out: string[] = [], limit = 20): string[] {
  if (out.length >= limit) return out;
  if (typeof a === "number" && typeof b === "number") {
    if (a === b || Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))) return out;
    out.push(`${p}: ${a} != ${b}`);
    return out;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    if (Array.isArray(a) !== Array.isArray(b)) {
      out.push(`${p}: array/object mismatch`);
      return out;
    }
    const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
    for (const k of keys) diff((a as any)[k], (b as any)[k], p + "." + k, out, limit);
    return out;
  }
  if (a !== b) out.push(`${p}: ${JSON.stringify(a)?.slice(0, 200)} != ${JSON.stringify(b)?.slice(0, 200)}`);
  return out;
}
