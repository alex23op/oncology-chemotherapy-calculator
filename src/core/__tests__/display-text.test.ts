// Numele românești în mesajele alarmelor și în notele renale (decizia din 05.12.2026).
import { describe, expect, it } from "vitest";
import { clinicalText, drugNamesInText } from "../data";
import { classifyEmetogenicRisk } from "../emetogenic";

describe("numele medicamentelor în mesaje", () => {
  it("înlocuiește numele întregi din lista verificată", () => {
    expect(drugNamesInText("Doza calculată de Cyclophosphamide (1600.0 mg/m²) depășește limita")).toBe("Doza calculată de Ciclofosfamidă (1600.0 mg/m²) depășește limita");
    expect(drugNamesInText("ajustarea renală pentru Carboplatin nu a fost evaluată")).toBe("ajustarea renală pentru Carboplatină nu a fost evaluată");
    expect(drugNamesInText("Trastuzumab emtansine (T-DM1)")).toBe("Trastuzumab emtansin (T-DM1)");
  });
  it("nu atinge părți de cuvânt, alte nume sau textul fără nume", () => {
    expect(drugNamesInText("X-Carboplatin, Carboplatinum, carboplatin")).toBe("X-Carboplatin, Carboplatinum, carboplatin");
    expect(drugNamesInText("Liposomal Irinotecan și Irinotecan")).toBe("Irinotecan lipozomal și Irinotecan");
    expect(drugNamesInText("Premedication required.")).toBe("Premedication required.");
  });
  it("aplicată de două ori dă același text (literele românești sunt limită de cuvânt)", () => {
    for (const x of ["Doza de Carboplatin și Cisplatin", "Cyclophosphamide, Doxorubicin", "Trastuzumab emtansine (T-DM1)"])
      expect(drugNamesInText(drugNamesInText(x))).toBe(drugNamesInText(x));
  });
});

describe("tabelul 1c (riscul emetogen)", () => {
  it("nivelurile și textele, verificate de utilizator", () => {
    expect(clinicalText("riskLevels", "HIGH")).toBe("RIDICAT");
    expect(clinicalText("riskTexts", "High likelihood of emesis without antiemetic prophylaxis")).toBe("Probabilitate mare de emeză fără profilaxie antiemetică");
    expect(clinicalText("riskTexts", "<1500 mg/m²")).toBe("<1500 mg/m²");
  });
});

describe("nota de risc cu pragul de doză", () => {
  it("nota de bază și pragul vin separat, pentru traducere (AC-T, doxorubicină 60 mg/m²)", () => {
    const r = classifyEmetogenicRisk([{ name: "Doxorubicin", dosage: "60" }, { name: "Cyclophosphamide", dosage: "600" }]);
    const dox = r.drugRisks[0];
    expect(dox.notes).toBe("When combined with cyclophosphamide (AC regimen) (Dose ≥60mg/m²)");
    expect(dox.baseNotes).toBe("When combined with cyclophosphamide (AC regimen)");
    expect(dox.doseThreshold).toEqual({ threshold: 60, unit: "mg/m²" });
    expect(clinicalText("riskTexts", dox.baseNotes)).toBe("În asociere cu ciclofosfamidă (schema AC)");
    // aprobate 05.12.2026
    expect(clinicalText("riskTexts", "(Dose ≥{{threshold}}{{unit}})")).toBe("(doză ≥{{threshold}} {{unit}})");
    expect(clinicalText("riskTexts", "Risk level not classified")).toBe("Nivel de risc neclasificat");
  });
});
