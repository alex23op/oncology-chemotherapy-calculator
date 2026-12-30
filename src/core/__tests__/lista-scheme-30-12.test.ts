// Lista de scheme și căutarea (deciziile medicului din 29–30.12.2026).
import { describe, expect, it } from "vitest";
import { buildCatalog } from "../catalog";
import { CANCER_TYPES } from "../data";
import { buildSearchIndex, searchAll, searchInCancer } from "../regimenSearch";
import type { Regimen } from "../types";

const all = CANCER_TYPES.flatMap((c) => c.regimens);
const reg = (id: string) => all.find((r) => r.id === id)!;
const index = buildSearchIndex(CANCER_TYPES);
const ids = (l: Regimen[]) => l.map((r) => r.id);

describe("nume și dubluri", () => {
  it("nicio schemă din listă nu are stadiul sau linia în nume", () => {
    for (const r of all.filter((x) => !x.hidden)) expect(r.name).not.toMatch(/adjuvant|metastatic|first-line|second-line/i);
  });
  it("dublurile unite: aceleași doze, zile și faze ca schema rămasă; rămân în date", () => {
    const essence = (r: Regimen) => [r.drugs.map((d) => [d.name, d.dosage, d.unit, d.route, d.day, d.administrationDuration]), (r.phases || []).map((p) => [p.id, p.fromCycle, p.toCycle, p.use])];
    for (const [id, to] of [["ac-t-adj", "ac-t-neoadj"], ["dose-dense-ac-t-adj", "dose-dense-ac-t-neoadj"], ["gi-colorectal-001", "gi-colorectal-003"], ["gi-colorectal-002", "gi-colorectal-003"]]) {
      expect([id, reg(id).hidden, reg(id).replacedBy, reg(to).hidden]).toEqual([id, true, to, undefined]);
      expect(essence(reg(id))).toEqual(essence(reg(to)));
    }
    expect([reg("gi-colorectal-003").cycles, reg("ac-t-neoadj").cycles, reg("dose-dense-ac-t-neoadj").cycles]).toEqual([12, 8, 8]);
  });
  it("numele schemelor din aceeași subcategorie rămân distincte", () => {
    for (const c of CANCER_TYPES) {
      const seen = c.regimens.filter((r) => !r.hidden).map((r) => `${r.subtype}|${r.name}`);
      expect(seen.length).toBe(new Set(seen).size);
    }
  });
  it("programatorul: etichete fără stadiu și linie; dublurile sunt marcate ascunse", () => {
    const cat = buildCatalog(CANCER_TYPES);
    expect(new Set(cat.map((x) => x.l)).size).toBe(cat.length);
    for (const x of cat.filter((e) => !e.h)) expect(x.l).not.toMatch(/adjuvant|metastatic|advanced|-line/i);
    // etichetele de dinainte rămân recunoscute (programări salvate, calculatoare cu versiunea veche)
    expect(cat.find((x) => x.id === "ac-t-neoadj")).toMatchObject({ l: "AC-T [Breast Cancer]", o: "AC-T (Neoadjuvant) [Breast Cancer]" });
    expect(cat.find((x) => x.id === "ac-t-adj")).toMatchObject({ l: "AC-T (Adjuvant) [Breast Cancer] (adjuvant)", o: "AC-T (Adjuvant) [Breast Cancer]" });
    for (const x of cat.filter((e) => e.o)) expect(cat.some((y) => y.l === x.o)).toBe(false);
    expect(cat.filter((x) => x.h).length).toBe(all.filter((r) => r.hidden).length);
  });
});

describe("căutarea", () => {
  it("în categorie: mai multe cuvinte, orice ordine, fără diacritice, română și engleză", () => {
    const a = ids(searchInCancer(index, "lung-all", "carbo pembro"));
    expect(a.length).toBeGreaterThan(0);
    expect(new Set(ids(searchInCancer(index, "lung-all", "pembrolizumab carboplatină")))).toEqual(new Set(ids(searchInCancer(index, "lung-all", "CARBOPLATIN Pembrolizumab"))));
    expect(ids(searchInCancer(index, "breast", "ciclofosfamida"))).toEqual(ids(searchInCancer(index, "breast", "Ciclofosfamidă")));
    expect(ids(searchInCancer(index, "breast", "ciclofosfamida")).length).toBeGreaterThan(2);
    expect(ids(searchInCancer(index, "breast", ""))).toHaveLength(CANCER_TYPES.find((c) => c.id === "breast")!.regimens.filter((r) => !r.hidden).length);
    expect(searchInCancer(index, "breast", "xyzq")).toEqual([]);
  });
  it("subcategoria restrânge căutarea", () => {
    const l = searchInCancer(index, "gi-all", "folfox", "Colorectal");
    expect(l.length).toBeGreaterThan(3);
    expect(l.every((r) => r.subtype === "Colorectal")).toBe(true);
    expect(searchInCancer(index, "gi-all", "folfox").length).toBeGreaterThan(l.length);
  });
  it("în toate categoriile: numele potrivite întâi, fără dubluri ascunse", () => {
    const l = searchAll(index, "folfox");
    expect(l[0].regimen.name).toMatch(/FOLFOX/);
    expect(l.some((x) => x.regimen.hidden)).toBe(false);
    expect(new Set(searchAll(index, "carboplatina").map((x) => x.cancer.id)).size).toBeGreaterThan(2);
    expect(searchAll(index, "a")).toEqual([]);
    expect(searchAll(index, "")).toEqual([]);
  });
  it("numele unei categorii singur nu umple lista; împreună cu un medicament, da", () => {
    expect(searchAll(index, "mamar docetaxel").every((x) => x.cancer.id === "breast")).toBe(true);
    expect(searchAll(index, "mamar docetaxel").length).toBeGreaterThan(0);
  });
  it("fiecare schemă din listă se găsește după numele ei", () => {
    for (const e of index) expect([e.regimen.id, searchAll(index, e.regimen.name).some((x) => x.regimen.id === e.regimen.id)]).toEqual([e.regimen.id, true]);
  });
});
