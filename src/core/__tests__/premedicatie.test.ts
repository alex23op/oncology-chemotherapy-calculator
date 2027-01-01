// Doza premedicației (B-09, 01.01.2027): doza în mg, legată de numărul de fiole; fără ghicit.
import { describe, expect, it } from "vitest";
import catalog from "../data/supportive-catalog.json";
import unitsJson from "../data/premed-units.json";
import { editPremed, newPremed, premedDoseLine, premedMissing, type PremedItemDose } from "../premedDose";

const P = { bsa: 1.85, weight: 75 };
const all = (catalog as unknown as { agents: (PremedItemDose & { name: string })[] }[]).flatMap((c) => c.agents);
const agent = (name: string) => newPremed(all.find((a) => a.name === name)!);
const line = (m: PremedItemDose) => premedDoseLine(m, P);

describe("doza premedicației", () => {
  it("lista de fiole are numai medicamente din catalog", () => {
    for (const n of Object.keys(unitsJson.units)) expect(all.some((a) => a.name === n), n).toBe(true);
  });
  it("20 mg de dexametazonă = 2.5 fiole de 8 mg, oricare câmp se scrie", () => {
    const d = agent("Dexametazonă");
    expect(line(d)).toBe("8 mg (1 fiolă de 8 mg)");
    expect(line(editPremed(d, "dose", "20", P))).toBe("20 mg (2.5 fiole de 8 mg)");
    expect(line(editPremed(d, "unitCount", "2.5", P))).toBe("20 mg (2.5 fiole de 8 mg)");
    expect(line(editPremed(d, "unitCount", "2,5", P))).toBe("20 mg (2.5 fiole de 8 mg)");
  });
  it("altă fiolă decât cea din listă: doza rămâne, numărul se recalculează", () => {
    const d = editPremed(agent("Dexametazonă"), "dose", "20", P);
    expect(line(editPremed(d, "strength", "4", P))).toBe("20 mg (5 fiole de 4 mg)");
    const fara = editPremed(d, "strength", "", P);
    expect(line(fara)).toBe("20 mg (2.5 fiole)");
    expect(line(editPremed(d, "unitType", "flacoane", P))).toBe("20 mg (2.5 flacoane de 8 mg)");
    // comprimate: cât conține unul nu se știe, deci rămâne doza
    expect(line(editPremed(d, "unitType", "comprimate", P))).toBe("20 mg");
  });
  it("mg/m² și mg/kg se calculează pentru pacient", () => {
    expect(line(agent("Dexrazoxan"))).toBe("555 mg (300 mg/m²; 2.22 flacoane de 250 mg)");
    expect(line(agent("Rasburicază"))).toBe("15 mg (0.2 mg/kg; 10 flacoane de 1.5 mg)");
    // medicul scrie altă doză: apare a lui, fără „300 mg/m²”
    expect(line(editPremed(agent("Dexrazoxan"), "dose", "500", P))).toBe("500 mg (2 flacoane de 250 mg)");
    // câmpul golit nu se recompletează singur
    const gol = editPremed(agent("Dexrazoxan"), "dose", "", P);
    expect(premedMissing(gol, P)).toBe(true);
    // fără greutate și înălțime nu se ghicește
    expect(premedMissing(agent("Dexrazoxan"), {})).toBe(true);
  });
  it("interval sau fiolă care nu se potrivește: doza o scrie medicul", () => {
    for (const n of ["Atropină", "Difenhidramină", "Furosemid", "Vitamina C (fiolă)", "Vitamina B6 (fiolă)", "Gluconat de calciu", "Metilprednisolon", "Sulfat de magneziu", "Lorazepam"]) {
      expect(premedMissing(agent(n), P), n).toBe(true);
      expect(line(agent(n)), n).toBe("doză necompletată");
    }
    expect(line(editPremed(agent("Atropină"), "dose", "0.5", P))).toBe("0.5 mg (0.5 fiole de 1 mg)");
    expect(line(editPremed(agent("Vitamina C (fiolă)"), "unitCount", "1", P))).toBe("750 mg (1 fiolă de 750 mg)");
    // fiola de 10 ml, 100 mg/ml
    expect(line(editPremed(agent("Sulfat de magneziu"), "dose", "2", P))).toBe("2 g (2 fiole de 1 g)");
  });
  it("manitol: grame, cu mililitrii soluției", () => {
    expect(line(agent("Manitol"))).toBe("12.5 g (83.33 ml din soluția 150 mg/ml)");
    expect(line(editPremed(agent("Manitol"), "unitCount", "250", P))).toBe("37.5 g (250 ml din soluția 150 mg/ml)");
    // „mg” scris în formularul vechi nu se ia drept grame
    expect(line({ name: "Manitol", dosage: "12.5", unit: "g", unitCount: 12500, unitType: "mg" })).toBe("12500 mg");
  });
  it("mEq cu volumul soluției", () => {
    expect(line(agent("Clorură de potasiu"))).toBe("20 mEq (20 ml din soluția 74.56 mg/ml)");
    expect(line(agent("Bicarbonat de sodiu"))).toBe("50 mEq (50 ml din soluția 84 mg/ml)");
  });
  it("comprimate și medicamente fără doză în mg", () => {
    expect(line(agent("Furosemid p.o."))).toBe("doză necompletată");
    expect(line(editPremed(agent("Furosemid p.o."), "unitCount", "1", P))).toBe("40 mg (1 comprimat de 40 mg)");
    expect(line(agent("Paracetamol"))).toBe("1000 mg");
    expect(line(editPremed(editPremed(agent("Paracetamol"), "unitType", "comprimate", P), "strength", "500", P))).toBe("1000 mg (2 comprimate de 500 mg)");
    expect(line(agent("Solu-Vit (fiolă)"))).toBe("1 fiolă");
  });
  it("formularele din versiunea veche", () => {
    const old = { name: "Dexametazonă", dosage: "8", unit: "mg" };
    expect(line(old)).toBe("8 mg");
    expect(line({ ...old, unitCount: 2, unitType: "fiole" })).toBe("16 mg (2 fiole de 8 mg)");
    expect(line({ ...old, unitCount: 20, unitType: "mg" })).toBe("20 mg (2.5 fiole de 8 mg)");
    // comprimate cu conținut necunoscut: cum a scris medicul
    expect(line({ ...old, unitCount: 2, unitType: "comprimate" })).toBe("2 comprimate");
    expect(line({ name: "Atropină", dosage: "0.25-1", unit: "mg" })).toBe("0.25-1 mg");
    expect(line({ name: "Aspatofort", dosage: "Per protocol", unit: "", unitCount: 500, unitType: "mg" })).toBe("500 mg");
    expect(line(editPremed({ ...old, unitCount: 2, unitType: "fiole" }, "dose", "20", P))).toBe("20 mg (2.5 fiole de 8 mg)");
  });
  it("niciun medicament din catalog nu apare fără doză și fără întrebare", () => {
    for (const a of all) {
      const m = newPremed(a);
      expect(line(m).length, a.name).toBeGreaterThan(0);
      expect(line(m), a.name).not.toMatch(/NaN|undefined|null/);
      if (/necompletată/.test(line(m))) expect(premedMissing(m, P), a.name).toBe(true);
    }
  });
});
