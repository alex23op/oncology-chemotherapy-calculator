// O4 (etapa 3): dozele anterioare (administrate în afara aplicației) se leagă de CNP, ca un omonim
// cu alt CNP să nu le primească. Intrarea pe nume rămâne ca oglindă pentru versiunea veche, care
// citește doar după nume (regula 6: o întoarcere la versiunea veche nu pierde dozele).
import { describe, expect, it } from "vitest";
import { cnpsByName, cumulativeFor, migratePrior, priorCnpKey, priorMirror, setPrior } from "../cumulative";

const POP = "1960515400012";
const POP2 = "2851231123454";
const STAN = "2700101400011";
const ctx = (prior: Record<string, Record<string, number>>, patientCnps?: Record<string, string[]>) => ({ appts: [], sheets: [], limits: {}, prior, ...(patientCnps ? { patientCnps } : {}) });
const priorOf = (r: ReturnType<typeof cumulativeFor>) => r.rows.find((x) => x.key === "Doxorubicin")?.prior ?? 0;

describe("O4: dozele anterioare pe CNP", () => {
  it("CNP-urile cunoscute pentru fiecare nume: doar CNP-uri valide", () => {
    expect(cnpsByName([{ fullName: "Popescu Ion", cnp: POP }, { lastName: "Popescu", firstName: "Ion", cnp: POP2 }, { fullName: "Fără CNP" }, { fullName: "Greșit", cnp: "1234567890123" }], [{ fullName: "Ionescu Maria", cnp: "123" }])).toEqual({ "popescu ion": [POP, POP2].sort() });
  });
  it("legarea: un singur CNP se leagă singur; la omonimi alege medicul; numele rămâne (oglindă)", () => {
    const prior = { "popescu ion": { Doxorubicin: 120 }, "stan elena": { Epirubicin: 90 }, "fara cnp": { Doxorubicin: 50 } };
    const cnps = { "popescu ion": [POP, POP2].sort(), "stan elena": [STAN] };
    const asked: string[] = [];
    const r = migratePrior(prior, cnps, (n, l) => (asked.push(n + ":" + l.join("/")), POP));
    expect(asked).toEqual([`popescu ion:${[POP, POP2].sort().join("/")}`]);
    expect(r.prior).toEqual({ ...prior, [priorCnpKey(POP)]: { Doxorubicin: 120 }, [priorCnpKey(STAN)]: { Epirubicin: 90 } });
    expect(r.moved.sort()).toEqual(["popescu ion", "stan elena"]);
    // un nume deja legat nu se mai leagă (și nu se mai întreabă)
    const again = migratePrior(r.prior, cnps, () => {
      throw new Error("nu trebuia întrebat");
    });
    expect(again.prior).toEqual(r.prior);
    // fără alegere: omonimii rămân doar pe nume
    expect(migratePrior(prior, cnps).prior[priorCnpKey(POP)]).toBeUndefined();
  });
  it("o doză nouă: pe CNP, iar oglinda pe nume = cea mai mare doză dintre omonimi", () => {
    let P = setPrior({}, "Popescu Ion", [POP, POP2], POP, "Doxorubicin", 120);
    P = setPrior(P, "Popescu Ion", [POP, POP2], POP2, "Doxorubicin", 300);
    expect(P).toEqual({ [priorCnpKey(POP)]: { Doxorubicin: 120 }, [priorCnpKey(POP2)]: { Doxorubicin: 300 }, "popescu ion": { Doxorubicin: 300 } });
    P = setPrior(P, "Popescu Ion", [POP, POP2], POP2, "Doxorubicin", 0);
    expect(P).toEqual({ [priorCnpKey(POP)]: { Doxorubicin: 120 }, "popescu ion": { Doxorubicin: 120 } });
    expect(priorMirror(P, [POP, POP2])).toEqual({ Doxorubicin: 120 });
  });
  it("cumulativele: dozele CNP-ului, nu ale omonimului; omonimul primește avertisment", () => {
    const P = setPrior({}, "Popescu Ion", [POP, POP2], POP, "Doxorubicin", 120);
    const pc = { "popescu ion": [POP, POP2] };
    expect(priorOf(cumulativeFor(ctx(P, pc), "Popescu Ion", { cnp: POP }))).toBe(120);
    const other = cumulativeFor(ctx(P, pc), "Popescu Ion", { cnp: POP2 });
    expect(priorOf(other)).toBe(0);
    expect(other.priorOtherCnp).toBe(true);
    // nu se știe care dintre omonimi (programare fără fișă cu CNP): nimic adunat, cu avertisment
    const unknown = cumulativeFor(ctx(P, pc), "Popescu Ion");
    expect(priorOf(unknown)).toBe(0);
    expect(unknown.priorOtherCnp).toBe(true);
    // un singur CNP cunoscut pentru nume: folosit
    expect(priorOf(cumulativeFor(ctx(setPrior({}, "Stan Elena", [STAN], STAN, "Doxorubicin", 90), { "stan elena": [STAN] }), "Stan Elena"))).toBe(90);
  });
  it("dozele rămase doar pe nume (nume nelegat) se folosesc, cu avertisment când pacientul are CNP", () => {
    const P = { "popescu ion": { Doxorubicin: 120 } };
    const r = cumulativeFor(ctx(P), "Popescu Ion", { cnp: POP2 });
    expect(priorOf(r)).toBe(120);
    expect(r.priorByName).toBe(true);
    expect(cumulativeFor(ctx(P), "Popescu Ion").priorByName).toBeUndefined();
  });
  it("oglinda schimbată pe un calculator cu versiunea veche: se folosește valoarea mai mare, cu avertisment", () => {
    const P = { ...setPrior({}, "Popescu Ion", [POP], POP, "Doxorubicin", 300), "popescu ion": { Doxorubicin: 100 } };
    const r = cumulativeFor(ctx(P, { "popescu ion": [POP] }), "Popescu Ion", { cnp: POP });
    expect(priorOf(r)).toBe(300);
    expect(r.priorDiffers).toBe(true);
    const up = { ...P, "popescu ion": { Doxorubicin: 400 } };
    expect(priorOf(cumulativeFor(ctx(up, { "popescu ion": [POP] }), "Popescu Ion", { cnp: POP }))).toBe(400);
  });
});
