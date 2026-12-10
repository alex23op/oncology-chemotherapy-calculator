// Vârsta și sexul din CNP (10.12.2026): vârsta la data tratamentului, sexul din prima cifră.
import { describe, expect, it } from "vitest";
import { ageOn, cnpAgeOn, cnpBirthInfo } from "../patient";

describe("vârsta și sexul din CNP", () => {
  it("data nașterii și sexul, după prima cifră", () => {
    expect(cnpBirthInfo("1960515400012")).toEqual({ birthDate: "1996-05-15", sex: "male" });
    expect(cnpBirthInfo("2960515400014")).toEqual({ birthDate: "1996-05-15", sex: "female" });
    expect(cnpBirthInfo("5010101400010")).toEqual({ birthDate: "2001-01-01", sex: "male" });
  });
  it("CNP invalid sau cu secolul necunoscut (7, 8, 9): fără date", () => {
    expect(cnpBirthInfo("1960515400013")).toBeNull();
    expect(cnpBirthInfo("123")).toBeNull();
    expect(cnpBirthInfo("")).toBeNull();
    expect(cnpBirthInfo("7960515400013")).toBeNull();
  });
  it("vârsta în ani împliniți la data tratamentului", () => {
    expect(ageOn("1996-05-15", "2026-05-14")).toBe(29);
    expect(ageOn("1996-05-15", "2026-05-15")).toBe(30);
    expect(ageOn("1996-05-15", "2026-12-10")).toBe(30);
    expect(ageOn("2000-02-29", "2026-02-28")).toBe(25);
    expect(ageOn("2000-02-29", "2026-03-01")).toBe(26);
    expect(ageOn("2026-12-11", "2026-12-10")).toBeNull();
    expect(cnpAgeOn("1960515400012", "2026-12-10")).toBe(30);
    expect(cnpAgeOn("7960515400013", "2026-12-10")).toBeNull();
  });
});
