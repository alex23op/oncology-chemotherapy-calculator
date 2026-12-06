// M7 (etapa 4): versiunea programării și a marcajului de ștergere (src/core/appointments.ts).
import { describe, expect, it } from "vitest";
import { isDeleted, isNewer } from "../appointments";

describe("isNewer: câștigă versiunea mai mare; la egalitate sau fără versiune, momentul modificării", () => {
  it("versiuni diferite: decide versiunea, oricare ar fi ceasul", () => {
    expect(isNewer({ v: 3, upd: 1 }, { v: 2, upd: 9 })).toBe(true);
    expect(isNewer({ v: 2, upd: 9 }, { v: 3, upd: 1 })).toBe(false);
  });
  it("versiuni egale: decide momentul (egalitatea păstrează varianta a)", () => {
    expect(isNewer({ v: 2, upd: 5 }, { v: 2, upd: 4 })).toBe(true);
    expect(isNewer({ v: 2, upd: 4 }, { v: 2, upd: 5 })).toBe(false);
    expect(isNewer({ v: 2, upd: 5 }, { v: 2, upd: 5 })).toBe(true);
  });
  it("una fără versiune (scrisă de versiunea veche): decide momentul", () => {
    expect(isNewer({ upd: 9 }, { v: 5, upd: 1 })).toBe(true);
    expect(isNewer({ v: 5, upd: 1 }, { upd: 9 })).toBe(false);
  });
});

describe("isDeleted: marcajul de ștergere", () => {
  it("cu versiune: ștearsă până la versiunea marcată inclusiv; modificată după ștergere rămâne", () => {
    expect(isDeleted({ v: 2, upd: 100 }, { t: 1, v: 2 })).toBe(true);
    expect(isDeleted({ v: 1, upd: 100 }, { t: 1, v: 2 })).toBe(true);
    expect(isDeleted({ v: 3, upd: 1 }, { t: 100, v: 2 })).toBe(false);
  });
  it("marcaj vechi (doar momentul): ștearsă dacă marcajul nu e mai vechi decât modificarea", () => {
    expect(isDeleted({ upd: 5 }, 5)).toBe(true);
    expect(isDeleted({ upd: 5 }, 6)).toBe(true);
    expect(isDeleted({ upd: 5 }, 4)).toBe(false);
    expect(isDeleted({ v: 2, upd: 5 }, { t: 5 })).toBe(true);
    expect(isDeleted({ upd: 5 }, undefined)).toBe(false);
  });
});
