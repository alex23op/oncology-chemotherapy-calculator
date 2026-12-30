// Fișele și pacienții șterși rămân șterși (auditul din 29.12.2026): fără un marcaj, fișierul de date (sau alt
// calculator) îi aducea înapoi la combinare. Marcajul ține id-ul și momentul; o fișă pusă la loc primește un marcaj
// nou, „readus”. La combinare câștigă marcajul mai nou. Id-ul pacientului (CNP-ul) nu se păstrează, doar o amprentă.
export const SHEETS_DEL = "onco_sheets_v1_del";
export const PATIENTS_DEL = "onco_patients_v1_del";
const KEEP_MS = 400 * 864e5;
const MAX = 5000;

type Store = Pick<Storage, "getItem" | "setItem">;
/** `d` = 1: șters la momentul `t`; 0: readus */
export interface Mark {
  id: string;
  t: number;
  d: 0 | 1;
}

/** Amprenta unui id (două FNV-1a pe 32 de biți): marcajul nu conține CNP-ul. */
export function fingerprint(id: string): string {
  const h = (seed: number) => {
    let x = seed;
    for (let i = 0; i < id.length; i++) x = Math.imul(x ^ id.charCodeAt(i), 16777619) >>> 0;
    return x.toString(36);
  };
  return `${h(2166136261)}-${h(84696351)}`;
}

export function cleanMarks(list: unknown): Mark[] {
  return (Array.isArray(list) ? list : [])
    .filter((x) => x && typeof x === "object" && typeof x.id === "string" && x.id.length < 60 && Number(x.t) > 0)
    .map((x) => ({ id: x.id.replace(/[^\w.-]/g, ""), t: Number(x.t), d: x.d === 0 ? 0 : 1 }));
}
export function loadMarks(key: string, store: Pick<Storage, "getItem"> = localStorage): Map<string, Mark> {
  let list: Mark[] = [];
  try {
    list = cleanMarks(JSON.parse(store.getItem(key) || "[]"));
  } catch {
    /* fără marcaje */
  }
  return newest(list);
}
const newest = (list: Mark[]): Map<string, Mark> => {
  const m = new Map<string, Mark>();
  for (const x of list) if (!m.has(x.id) || x.t > m.get(x.id)!.t) m.set(x.id, x);
  return m;
};
function saveMarks(key: string, m: Map<string, Mark>, store: Store, now: number) {
  const list = [...m.values()].filter((x) => x.t > now - KEEP_MS).sort((a, b) => a.t - b.t);
  store.setItem(key, JSON.stringify(list.slice(-MAX)));
}

/** Ține minte ce s-a șters și ce s-a pus la loc (doar dacă avea marcaj de ștergere). */
export function recordChanges(key: string, c: { removed?: string[]; restored?: string[] }, store: Store = localStorage, now = Date.now()): void {
  const m = loadMarks(key, store);
  let n = 0;
  for (const id of c.removed || []) {
    m.set(id, { id, t: now, d: 1 });
    n++;
  }
  for (const id of c.restored || [])
    if (m.get(id)?.d === 1) {
      m.set(id, { id, t: now, d: 0 });
      n++;
    }
  if (n) saveMarks(key, m, store, now);
}

/** Adaugă marcajele din fișier; la același id rămâne cel mai nou. */
export function mergeMarks(key: string, incoming: unknown, store: Store = localStorage, now = Date.now()): Map<string, Mark> {
  const local = loadMarks(key, store);
  const add = cleanMarks(incoming);
  if (!add.length) return local;
  const m = newest([...local.values(), ...add]);
  saveMarks(key, m, store, now);
  return m;
}

/** Înregistrarea a fost ștearsă după ultima ei salvare? (salvată din nou după ștergere: rămâne) */
export const isGone = (m: Map<string, Mark>, id: string, savedAt: unknown): boolean => {
  const x = m.get(id);
  return !!x && x.d === 1 && x.t > (Number(savedAt) || 0);
};
