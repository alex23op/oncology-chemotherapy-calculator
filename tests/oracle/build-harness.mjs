// Builds tests/oracle/.cache/harness.html from the oracle (oncologie-oracle.html).
// The harness is the oracle plus read-only exposure of internal functions:
//   window.__oracle       (calculator module scope)
//   window.__oracleSched  (inside the scheduler iframe)
// Nothing in the oracle is replaced: code is only appended at two points.
// Functions that live inside React components (BSA, CrCl, per-drug pipeline)
// are copied verbatim, by exact text extraction, so their behaviour is identical.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const ORACLE = path.join(dir, "oncologie-oracle.html");
const OUT_DIR = path.join(dir, ".cache");
const OUT = path.join(OUT_DIR, "harness.html");

const src = fs.readFileSync(ORACLE, "utf8");
const expected = fs.readFileSync(path.join(dir, "oncologie-oracle.sha256"), "utf8").split(/\s+/)[0];
const actual = crypto.createHash("sha256").update(fs.readFileSync(ORACLE)).digest("hex");
if (expected !== actual) throw new Error(`oracle sha256 mismatch: ${actual} != ${expected}`);

function once(hay, needle, label) {
  const i = hay.indexOf(needle);
  if (i < 0 || hay.indexOf(needle, i + 1) >= 0) throw new Error(`anchor not unique/missing: ${label}`);
  return i;
}
function between(start, end, label) {
  const a = once(src, start, label + " start") + start.length;
  const b = src.indexOf(end, a);
  if (b < 0) throw new Error(`end anchor missing: ${label}`);
  return src.slice(a, b);
}

// Verbatim copies of closures inside components.
const bsaFn = between("M9(\"PatientForm\");const u=E.useCallback(", ",[]),h=E.useCallback(", "bsa");
const crclFn = between('action:"calculateBSA",error:v}),0}},[]),h=E.useCallback(', ",[]),g=j9(y=>{c(!0);try{const b=a9(y)", "crcl");
const drugCb = between("ae=he.useRef(j),X=E.useMemo(()=>t?t.drugs.map(", "):[],[t,p,n,i,s,H,I]);", "drugs");

// Dose-step closures (component Z$), copied verbatim; their free variables become parameters.
const editFn = between("R=E.useCallback((G,O,S)=>{P(", ")},[m]),Q=E.useCallb", "dose edit");
const plannedFn = between("_=E.useMemo(()=>", ",[ee,d==null?void 0:d.fullName,p,I,t==null?void 0:t.id])", "planned cumulative");
const gateFn = between("T=E.useCallback(", ",[d,ee,i,n,r,p,s,a,t,h,x.supportiveData,X,m,K])", "generate gate");

// Riscul emetogen (componenta CU, pasul 3), copiat exact.
const emesisFn = between("CU=({drugs:t,onRiskLevelChange:e})=>{const{t:n}=tn(),r=E.useMemo(()=>{", "},[t]);he.useEffect(()=>{e==null||e(r.overallRisk)", "emetogenic risk");

// Module-scope identifiers to expose (must exist at top level of the module).
const names = [
  "W$", "R$", "H$", "U$", "B$", "V$", "$y", "Y$", "X$", "mh", "Yf", "ch", "px", "JA", "a9",
  "__ocChecks", "__ocNotes", "__ocFinalAlert", "__ocValid", "__ocRenal", "__ocRenalLow", "__ocWho", "__ocNoLimit",
  "j$", "Ix", "C_", "L$", "M$", "F$", "Rx", "T$", "A$", "x_", "Tt", "tb", "AT", "Ln", "$0", "o9", "s9", "Wf", "nd", "It", "YU", "jx", "QU", "P$", "_$", "D$", "b_", "_e", "Oa", "V0", "fh", "w7", "g7", "y7", "v7", "b7",
  // Propunerea și retragerea ciclului următor (etapa 2b).
  "wU", "xU", "N7", "zx", "p7", "S$", "v_", "p_", "Ml", "h_", "Fx", "DT", "C7",
];
const expose =
  ";try{window.__oracle={" +
  `bsa:(${bsaFn}),crcl:(${crclFn}),` +
  `drugs:(t,p,n,i,s,H,I)=>t.drugs.map(${drugCb}),` +
  `doseEdit:(C,G,O,S,yt,m)=>(${editFn})(C),` +
  `plannedCumulative:(d,p,ee,I,t,F$)=>(()=>${plannedFn})(),` +
  `emetogenicRisk:(t)=>(()=>{${emesisFn}})(),` +
  `generateSheet:(d,X,K,ee,p,n,s,t,x,i,r,a,h,m,yt,window)=>(${gateFn})(),` +
  names.map((n) => `${JSON.stringify(n)}:(typeof ${n}==="undefined"?void 0:${n})`).join(",") +
  "}}catch(e){window.__oracleError=String(e&&e.stack||e)}\n";

// Insert at the end of the module script (last </script> before the inline classic scripts end).
const modStart = once(src, '<script type="module" crossorigin>', "module start");
const modEnd = src.indexOf("</script>", modStart);
let out = src.slice(0, modEnd) + expose + src.slice(modEnd);

// Scheduler iframe: expose its pure functions just before its startup call.
const schedAnchor = "  load();\n  setSel(today());\n})();";
once(out, schedAnchor, "scheduler start");
const schedNames = [
  "laneLayout", "dueList", "dueList2", "analysisAlerts", "findSlot", "nextTarget", "planSeries", "describeChange",
  "backupStatus", "normalizeAppts", "cleanTox", "toxSummary", "maxTox", "prevWithTox", "sameAppts", "compareAppts",
  "mergeAppts", "mergeHistory", "mergePatients", "matchSheet", "pruneSheets", "pharmacyRows", "mergeSheets",
  "anthraKey", "effectiveLimit", "sheetAmounts", "cumulativeFor", "describeRow", "cleanBlocks", "cleanLimits",
  "cleanPrior", "mergeExtras", "overlaps", "bedFree", "isWeekend", "weekDays", "pk", "nz", "TOX", "STATUSES",
  "ANTHRA", "drugLimits", "isFinal", "today", "todayIso", "addD", "daysFrom", "TR", "ALL", "IMUN", "PRE", "LUNI", "ZILE", "FIELDS", "TOX_LABEL",
];
const schedExpose =
  "  try{window.__oracleSched={" +
  schedNames.map((n) => `${JSON.stringify(n)}:(typeof ${n}==="undefined"?void 0:${n})`).join(",") +
  "}}catch(e){window.__oracleSchedError=String(e&&e.stack||e)}\n";
if (/[`]|\$\{/.test(schedExpose)) throw new Error("scheduler exposure must not contain template syntax");
out = out.replace(schedAnchor, schedExpose + schedAnchor);

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT, out);
console.log("harness written", OUT, out.length - src.length, "bytes added");
