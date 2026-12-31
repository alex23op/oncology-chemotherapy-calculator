// În proiect intră numai CNP-uri evident fictive: numărul de ordine (cifrele 10–12) este 000, pe care
// CNP-urile reale nu îl folosesc. Verificarea citește toate fișierele urmărite de git (31.12.2026).
// Datele criptate (tests/fixtures/vault-v1, vault-v2) nu se pot citi aici.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../../..");
/** 13 cifre legate, sau despărțite cu spațiu ori liniuță; nu zecimalele unui număr. */
const DIGITS = /(?<![\d.])[1-9](?:[ -]?\d){12}(?!\d)/g;

/** Are forma unui CNP (dată și județ posibile, chiar cu cifra de control greșită), dar nu e marcat 000. */
function looksReal(text: string): boolean {
  // mai mult de 3 despărțiri: nu e un CNP scris pe grupe (de exemplu, conturul unei pictograme)
  if (text.replace(/\d/g, "").length > 3) return false;
  const c = text.replace(/\D/g, "");
  const month = Number(c.slice(3, 5));
  const day = Number(c.slice(5, 7));
  const county = Number(c.slice(7, 9));
  const possible = month >= 1 && month <= 12 && day >= 1 && day <= 31 && county >= 1 && county <= 52;
  return possible && c.slice(9, 12) !== "000";
}
const found = (text: string) => (text.match(DIGITS) ?? []).filter(looksReal);

describe("CNP-uri fictive în proiect", () => {
  it("recunoaște un CNP care nu e marcat ca fictiv", () => {
    const serial = "123";
    expect(found(`cnp: "196051540${serial}4"`)).toHaveLength(1);
    expect(found(`196-0515-40${serial}4`)).toHaveLength(1);
    expect(found(`1 960515 40 ${serial}4`)).toHaveLength(1);
    expect(found('cnp: "1960515400004"')).toEqual([]);
    expect(found("1796367600000 0.1960515401234")).toEqual([]);
  });

  it("niciun fișier nu conține un CNP fără numărul de ordine 000", () => {
    const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: ROOT })
      .toString()
      .split("\0")
      .filter((f) => f && fs.existsSync(path.join(ROOT, f)));
    expect(files.length).toBeGreaterThan(100);
    // se arată numai fișierul și numărul de apariții, nu și CNP-ul
    const bad = files
      .map((f) => ({ f, n: found(fs.readFileSync(path.join(ROOT, f), "utf8")).length }))
      .filter((x) => x.n > 0);
    expect(bad).toEqual([]);
  });
});
