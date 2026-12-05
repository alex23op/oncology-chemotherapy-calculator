// Numele românești în mesajele alarmelor și în notele renale (decizia din 05.12.2026).
import { describe, expect, it } from "vitest";
import { clinicalText, drugNamesInText } from "../data";

describe("numele medicamentelor în mesaje", () => {
  it("înlocuiește numele întregi din lista verificată", () => {
    expect(drugNamesInText("Doza calculată de Cyclophosphamide (1600.0 mg/m²) depășește limita")).toBe("Doza calculată de Ciclofosfamidă (1600.0 mg/m²) depășește limita");
    expect(drugNamesInText("ajustarea renală pentru Carboplatin nu a fost evaluată")).toBe("ajustarea renală pentru Carboplatină nu a fost evaluată");
    expect(drugNamesInText("Trastuzumab emtansine (T-DM1)")).toBe("Trastuzumab emtansin (T-DM1)");
  });
  it("nu atinge părți de cuvânt, alte nume sau textul fără nume", () => {
    expect(drugNamesInText("nab-Paclitaxel, Paclitaxel, Cisplatinum")).toBe("nab-Paclitaxel, Paclitaxel, Cisplatinum");
    expect(drugNamesInText("Liposomal Irinotecan și Irinotecan")).toBe("Irinotecan lipozomal și Irinotecan");
    expect(drugNamesInText("Premedication required.")).toBe("Premedication required.");
  });
});

describe("tabelul 1c (riscul emetogen)", () => {
  it("nivelurile și textele, verificate de utilizator", () => {
    expect(clinicalText("riskLevels", "HIGH")).toBe("RIDICAT");
    expect(clinicalText("riskTexts", "High likelihood of emesis without antiemetic prophylaxis")).toBe("Probabilitate mare de emeză fără profilaxie antiemetică");
    expect(clinicalText("riskTexts", "<1500 mg/m²")).toBe("<1500 mg/m²");
  });
});
