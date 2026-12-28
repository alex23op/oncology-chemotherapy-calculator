// Ginecologic, urologic, cap și gât: schemele cerute de medic la 28.12.2026.
import { expect, it } from "vitest";
import { cycleIntervalDays } from "../catalog";
import { cumulativeKey } from "../cumulative";
import { CANCER_TYPES } from "../data";
import { calculateRegimen } from "../dose";
import { classifyEmetogenicRisk } from "../emetogenic";
import { applyPhase } from "../phases";

const reg = (id: string) => CANCER_TYPES.flatMap((t) => t.regimens).find((r) => r.id === id)!;
const at = (id: string, c: number, weight = 70) => calculateRegimen(applyPhase(reg(id), c), { bsa: 1.7, weight, age: 60, crcl: 100 }, {}, c);
const iv = (id: string, c: number) => cycleIntervalDays(applyPhase(reg(id), c));

// [schema, ciclul, intervalul, [medicament, doza la 70 kg / 1,7 m² / ClCr 100, zile în plus]]
const CASES: [string, number, number | undefined, [string, number, number[]?][]][] = [
  ["gyn-ovarian-carbo-pld", 1, 28, [["Pegylated Liposomal Doxorubicin", 51], ["Carboplatin", 625]]],
  ["gyn-ovarian-carbo-gem-bev", 6, 21, [["Bevacizumab", 1050], ["Gemcitabine", 1700, [8]], ["Carboplatin", 500]]],
  ["gyn-ovarian-carbo-gem-bev", 7, 21, [["Bevacizumab", 1050]]],
  ["gyn-endometrial-durvalumab", 6, 21, [["Durvalumab", 1120], ["Paclitaxel", 297.5], ["Carboplatin", 625]]],
  ["gyn-endometrial-durvalumab", 7, 28, [["Durvalumab", 1500]]],
  ["gyn-endometrial-durva-olaparib", 1, 21, [["Durvalumab", 1120], ["Paclitaxel", 297.5], ["Carboplatin", 625]]],
  ["gyn-endometrial-durva-olaparib", 7, 28, [["Durvalumab", 1500], ["Olaparib", 300]]],
  ["gu-nivolumab-gc", 6, 21, [["Nivolumab", 360], ["Gemcitabine", 1700, [8]], ["Cisplatin", 119]]],
  ["gu-nivolumab-gc", 7, 28, [["Nivolumab", 480]]],
  ["gu-durvalumab-gc-periop", 4, 21, [["Durvalumab", 1500], ["Gemcitabine", 1700, [8]], ["Cisplatin", 119]]],
  ["gu-durvalumab-gc-periop", 5, 28, [["Durvalumab", 1500]]],
  ["gu-durvalumab-gc-periop", 12, 28, [["Durvalumab", 1500]]],
  ["gu-ddmvac", 1, 14, [["Methotrexate", 51], ["Vinblastine", 5.1, [2]], ["Doxorubicin", 51, [2]], ["Cisplatin", 119, [2]]]],
  ["gu-tip", 1, 21, [["Paclitaxel", 297.5], ["Cisplatin", 34], ["Mesna", 680], ["Ifosfamide", 2040]]],
  ["gu-abiraterone-mhspc", 1, undefined, [["Abiraterone", 1000], ["Prednisone", 5]]],
  ["gu-abiraterone-mcrpc", 1, undefined, [["Abiraterone", 1000], ["Prednisone", 10]]],
  ["gu-enzalutamide", 1, undefined, [["Enzalutamide", 160]]],
  ["gu-apalutamide", 1, undefined, [["Apalutamide", 240]]],
  ["gu-nivo-ipi-rcc", 4, 21, [["Nivolumab", 210], ["Ipilimumab", 70]]],
  ["gu-nivo-ipi-rcc", 5, 14, [["Nivolumab", 240]]],
  ["gu-pembro-axitinib", 9, 21, [["Pembrolizumab", 200], ["Axitinib", 5]]],
  ["hn-gp-induction", 1, 21, [["Gemcitabine", 1700, [8]], ["Cisplatin", 136]]],
  ["hn-pembro-periop", 2, 21, [["Pembrolizumab", 200]]],
  ["hn-pembro-periop", 3, 21, [["Pembrolizumab", 200], ["Cisplatin", 170]]],
  ["hn-pembro-periop", 6, 21, [["Pembrolizumab", 200]]],
  ["hn-nivolumab-240", 1, 14, [["Nivolumab", 240]]],
  ["hn-nivolumab-480", 1, 28, [["Nivolumab", 480]]],
];
it.each(CASES)("%s, ciclul %i", (id, c, days, drugs) => {
  const q = at(id, c);
  expect(q.map((x) => [x.drug.name, x.finalDose, x.drug.extraDays])).toEqual(drugs.map(([n, d, e]) => [n, d, e]));
  if (days) expect(iv(id, c)).toBe(days);
  expect(q.filter((x) => x.doseAlert).map((x) => x.drug.name)).toEqual([]);
});

it("durvalumab la cel mult 30 kg: 15 mg/kg cu chimioterapia la endometru, în rest 20 mg/kg", () => {
  const alert = (id: string, c: number) => JSON.stringify(at(id, c, 30)[0].doseAlert);
  expect(alert("gyn-endometrial-durvalumab", 1)).toContain("450 mg (15 mg/kg");
  expect(alert("gyn-endometrial-durvalumab", 7)).toContain("600 mg (20 mg/kg");
  expect(alert("gu-durvalumab-gc-periop", 1)).toContain("600 mg (20 mg/kg");
});

it("numărul de cicluri", () => {
  expect(["gyn-ovarian-carbo-pld", "gu-durvalumab-gc-periop", "gu-ddmvac", "gu-tip", "hn-gp-induction", "hn-pembro-periop", "00696a"].map((id) => reg(id).cycles)).toEqual([6, 12, 6, 4, 3, 17, 999]);
});

it("doxorubicina liposomală nu se adună la doxorubicina clasică și are risc emetogen scăzut", () => {
  expect(cumulativeKey("Pegylated Liposomal Doxorubicin")).toBeNull();
  expect(classifyEmetogenicRisk([{ name: "Pegylated Liposomal Doxorubicin" }]).overallRisk).toBe("low");
});
