import { describe, expect, it } from "vitest";
import { loadPatients, patientRecord, removePatient, savePatients, searchPatients, upsertPatient, PATIENTS_KEY } from "../patients";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe("Pacienții salvați", () => {
  it("cheia e CNP-ul, altfel numele normalizat", () => {
    expect(patientRecord({ firstName: "Ion", lastName: "Popescu", cnp: "196-0515-400012" }, undefined, 1)!.id).toBe("1960515400012");
    expect(patientRecord({ firstName: "Ștefan", lastName: "  Ionescu " }, undefined, 1)!.id).toBe("ionescu stefan");
    expect(patientRecord({ fullName: "Popa Maria Ana" }, undefined, 1)).toMatchObject({ lastName: "Popa", firstName: "Maria Ana", id: "popa maria ana" });
    expect(patientRecord({}, undefined, 1)).toBeNull();
  });
  it("ultimul ciclu, data și unitățile implicite", () => {
    const r = patientRecord({ firstName: "A", lastName: "B", cycleNumber: "2.7", treatmentDate: "2026-12-04", weight: 80 }, { id: "x", name: "X" }, 5)!;
    expect(r).toMatchObject({ lastCycle: 2, lastTreatmentDate: "2026-12-04", weight: "80", weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL", lastRegimenId: "x", savedAt: 5 });
    expect(patientRecord({ firstName: "A", cycleNumber: 0, treatmentDate: "04.12.2026" }, undefined, 1)).toMatchObject({ lastCycle: undefined, lastTreatmentDate: undefined });
  });
  it("cu CNP înlocuiește înregistrarea fără CNP cu același nume", () => {
    const fara = patientRecord({ firstName: "Ion", lastName: "Popescu" }, undefined, 1)!;
    const alt = patientRecord({ firstName: "Ion", lastName: "Popescu", cnp: "1960515400012" }, undefined, 2)!;
    const omonim = patientRecord({ firstName: "Ion", lastName: "Popescu", cnp: "1700101400017" }, undefined, 3)!;
    let l = upsertPatient([], fara);
    l = upsertPatient(l, alt);
    expect(l.map((p) => p.id)).toEqual(["1960515400012"]);
    l = upsertPatient(l, omonim);
    expect(l.map((p) => p.id)).toEqual(["1960515400012", "1700101400017"]);
    expect(removePatient(l, "1960515400012").map((p) => p.id)).toEqual(["1700101400017"]);
  });
  it("salvează cel mult 2000, cei mai noi; citește doar înregistrări valide", () => {
    const s = mem();
    const list = Array.from({ length: 2005 }, (_, i) => patientRecord({ firstName: "P", lastName: "N" + i }, undefined, 10000 - i)!);
    savePatients(list, s);
    const back = loadPatients(s);
    expect(back.length).toBe(2000);
    expect(back[0].savedAt).toBe(10000 - 1999);
    s.setItem(PATIENTS_KEY, JSON.stringify([null, 1, { id: "" }, { id: "a" }]));
    expect(loadPatients(s)).toEqual([{ id: "a" }]);
    s.setItem(PATIENTS_KEY, "{stricat");
    expect(loadPatients(s)).toEqual([]);
  });
  it("caută după nume (toate cuvintele, fără diacritice) sau după CNP", () => {
    const l = [
      patientRecord({ firstName: "Ion", lastName: "Popescu", cnp: "1960515400012" }, undefined, 1)!,
      patientRecord({ firstName: "Maria", lastName: "Ionescu", cnp: "2700101400019" }, undefined, 2)!,
      patientRecord({ firstName: "Ștefan", lastName: "Popa" }, undefined, 3)!,
    ];
    expect(searchPatients(l, "pop").map((p) => p.lastName)).toEqual(["Popa", "Popescu"]);
    expect(searchPatients(l, "ion").map((p) => p.lastName)).toEqual(["Ionescu", "Popescu"]);
    expect(searchPatients(l, "stefan popa").map((p) => p.lastName)).toEqual(["Popa"]);
    expect(searchPatients(l, "1960515").map((p) => p.lastName)).toEqual(["Popescu"]);
    expect(searchPatients(l, "   ")).toEqual([]);
    expect(searchPatients(l, "zzz")).toEqual([]);
  });
});
