// Căutarea schemelor (decizia medicului, 30.12.2026): în fiecare categorie și în toate odată. Se caută toate
// cuvintele, în orice ordine, fără diacritice, în numele schemei, medicamente (română și engleză), descriere,
// subcategorie și tipul de cancer.
import { clinicalText, drugDisplayName } from "./data";
import { foldDiacritics } from "./text";
import type { CancerType, Regimen } from "./types";

const words = (q: string) => foldDiacritics(q).split(/[\s,;+/]+/).filter(Boolean);
const fold = (parts: unknown[]) => foldDiacritics(parts.filter(Boolean).join(" | "));

interface Entry {
  cancer: CancerType;
  regimen: Regimen;
  /** textul schemei (nume, medicamente, descriere) și locul ei (subcategorie, tip de cancer) */
  own: string;
  place: string;
}
export function buildSearchIndex(types: CancerType[]): Entry[] {
  return types.flatMap((cancer) =>
    cancer.regimens
      .filter((r) => !r.hidden)
      .map((regimen) => {
        const drugs = [...regimen.drugs, ...(regimen.phases || []).flatMap((p) => p.drugs || [])];
        const desc = String(regimen.description || "");
        const sub = String(regimen.subtype || "");
        return {
          cancer,
          regimen,
          // și numele de dinainte: „weekly”, „maintenance” (02.01.2027)
          own: fold([regimen.name, regimen.formerName, ...drugs.flatMap((d) => [d.name, drugDisplayName(d.name)]), desc, clinicalText("regimenDescriptions", desc)]),
          place: fold([sub, sub && clinicalText("subtypes", sub), cancer.name, clinicalText("cancerTypes", cancer.name)]),
        };
      }),
  );
}

/** Numele potrivite întâi, apoi restul, în ordinea din listă. */
const byName = (list: Entry[], w: string[]) => {
  const inName = (e: Entry) => w.every((x) => foldDiacritics(e.regimen.name).includes(x));
  return [...list.filter(inName), ...list.filter((e) => !inName(e))];
};

/** Schemele unei categorii (și, dacă e aleasă, ale unei subcategorii). Fără text: toate. */
export function searchInCancer(index: Entry[], cancerId: string, query: string, subtype?: string): Regimen[] {
  const w = words(query);
  const list = index.filter((e) => e.cancer.id === cancerId && (!subtype || e.regimen.subtype === subtype) && w.every((x) => e.own.includes(x) || e.place.includes(x)));
  return (w.length ? byName(list, w) : list).map((e) => e.regimen);
}

/**
 * Schemele din toate categoriile. Cel puțin un cuvânt trebuie să fie din schemă, nu doar din numele categoriei
 * („mamar” arată categoria, „mamar docetaxel” arată schemele).
 */
export function searchAll(index: Entry[], query: string): { cancer: CancerType; regimen: Regimen }[] {
  const w = words(query);
  if (w.join("").length < 2) return [];
  return byName(index.filter((e) => w.every((x) => e.own.includes(x) || e.place.includes(x)) && w.some((x) => e.own.includes(x) && !e.place.includes(x))), w).map(({ cancer, regimen }) => ({ cancer, regimen }));
}
