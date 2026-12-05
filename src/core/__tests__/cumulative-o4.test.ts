// O4 (etapa 3): dozele anterioare (administrate în afara aplicației) se leagă de CNP, nu de nume,
// ca un omonim cu alt CNP să nu le primească. Cele introduse pe nume se mută la CNP; la omonimi
// medicul alege.
import { describe, expect, it } from "vitest";
import { cnpsByName, cumulativeFor, migratePrior, priorCnpKey } from "../cumulative";

const POP = "1960515400012";
const POP2 = "2851231123454";
const ctx = (prior: Record<string, Record<string, number>>, patientCnps?: Record<string, string[]>) => ({ appts: [], sheets: [], limits: {}, prior, ...(patientCnps ? { patientCnps } : {}) });

describe("O4: dozele anterioare pe CNP", () => {
  it("CNP-urile cunoscute pentru fiecare nume, din pacienți și fișe", () => {
    expect(cnpsByName([{ fullName: "Popescu Ion", cnp: POP }, { lastName: "Popescu", firstName: "Ion", cnp: POP2 }, { fullName: "Fără CNP" }], [{ fullName: "Ionescu Maria", cnp: "123" }])).toEqual({ "popescu ion": [POP, POP2].sort() });
  });
  it("mutarea: un singur CNP se mută singur; la omonimi alege medicul; fără CNP rămâne pe nume", () => {
    const prior = { "popescu ion": { Doxorubicin: 120 }, "stan elena": { Epirubicin: 90 }, "fara cnp": { Doxorubicin: 50 }, [priorCnpKey(POP2)]: { Bleomycin: 30 } };
    const cnps = { "popescu ion": [POP, POP2], "stan elena": ["2700101400014"] };
    const asked: string[] = [];
    const r = migratePrior(prior, cnps, (n, l) => (asked.push(n + ":" + l.join("/")), POP));
    expect(asked).toEqual([`popescu ion:${POP}/${POP2}`]);
    expect(r.prior).toEqual({ [priorCnpKey(POP)]: { Doxorubicin: 120 }, [priorCnpKey(POP2)]: { Bleomycin: 30 }, [priorCnpKey("2700101400014")]: { Epirubicin: 90 }, "fara cnp": { Doxorubicin: 50 } });
    expect(r.moved.sort()).toEqual(["popescu ion", "stan elena"]);
    expect(r.kept).toEqual(["fara cnp"]);
    // fără alegere: omonimii rămân pe nume
    expect(migratePrior(prior, cnps).prior["popescu ion"]).toEqual({ Doxorubicin: 120 });
  });
  it("cumulativele: dozele anterioare ale CNP-ului, nu ale omonimului", () => {
    const P = { [priorCnpKey(POP)]: { Doxorubicin: 120 } };
    expect(cumulativeFor(ctx(P), "Popescu Ion", { cnp: POP }).rows[0].prior).toBe(120);
    expect(cumulativeFor(ctx(P), "Popescu Ion", { cnp: POP2 }).rows).toEqual([]);
    // fără CNP dat: singurul CNP cunoscut pentru nume
    expect(cumulativeFor(ctx(P, { "popescu ion": [POP] }), "Popescu Ion").rows[0].prior).toBe(120);
    // omonimi fără CNP dat: nu se ghicește
    expect(cumulativeFor(ctx(P, { "popescu ion": [POP, POP2] }), "Popescu Ion").rows).toEqual([]);
  });
  it("dozele rămase pe nume (omonimi nealocați) se folosesc, dar sunt semnalate", () => {
    const P = { "popescu ion": { Doxorubicin: 120 } };
    const r = cumulativeFor(ctx(P), "Popescu Ion", { cnp: POP2 });
    expect(r.rows[0].prior).toBe(120);
    expect(r.priorByName).toBe(true);
    expect(cumulativeFor(ctx(P), "Popescu Ion").priorByName).toBeUndefined();
  });
});
