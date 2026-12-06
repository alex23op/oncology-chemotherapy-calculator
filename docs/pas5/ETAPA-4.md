# Etapa 4 – Seiful și fișierul de date

Data: 06.12.2026. Ramura `pas5-rescriere`.

## Ce s-a făcut

| Parte | Unde | Cum s-a verificat |
|---|---|---|
| Referințele care lipseau, luate din versiunea actuală prin interfață: V1 blocarea după inactivitate (și „oc_lock_minutes”), V2 blocarea în toate ferestrele, V3 schimbarea parolei, V4 „Am uitat parola” (și fișierul salvat cu parola veche), V5 formularul după blocare | `tests/oracle/gen-golden-stage4.mjs`, `tests/golden/stage4` | rulate pe aplicația nouă cu `tests/app/stage4-compare.mjs` |
| Seiful mutat din `src/legacy` în `src/vault/vault.js`, cu verificare de tipuri (`// @ts-check`, `tsconfig.vault.json`). Codul de criptare nu s-a schimbat. `src/legacy` și `scripts/extract-legacy.mjs` s-au șters. | `src/vault/vault.js`, `scripts/build-single.mjs`, `npm run typecheck` | toate referințele seifului (V1–V5), compatibilitatea (33 de scenarii) |

## Modificările de comportament

Documentele inițiale numesc doar scopul lui M1, M3 și M7. Mai jos e felul în care au fost înțelese și făcute.

| Decizie | Ce s-a schimbat | Test |
|---|---|---|
| M1 | După blocare (butonul „Blochează” sau inactivitatea), formularul neterminat se reia singur după deblocare, în aceeași fereastră, cu mesajul „Formularul a fost reluat după deblocare.”. Versiunea actuală pierdea formularul dacă fusese modificat în ultimele 5 minute (O7). Formularul rămâne criptat în seif, ca până acum; semnalul de reluare e doar în fereastra blocată (`sessionStorage`) și se consumă la deblocare. O fereastră nouă se poartă ca până acum („Reia datele” după 5 minute). | `stage4-compare.mjs` (V5), `vault-stage4.mjs` (M1) |
| M3 | Un fișier importat (sau o modificare din altă fereastră) cu istoric stricat nu mai strică programatorul: istoricul se curăță la încărcare, la import și la sincronizare (doar intrări cu moment, id, pacient și text; restul câmpurilor se scot). Versiunea actuală rămânea cu panoul „Istoric modificări” și cardurile stricate, și după reîncărcare. Un import care eșuează la jumătate lasă datele de dinainte. | `functions.test.ts`, `vault-stage4.mjs` (M3) |
| M7 | Fiecare programare are un număr de versiune („v”), care crește la fiecare modificare; marcajele de ștergere țin versiunea ștearsă. La combinare câștigă versiunea mai mare; la versiuni egale sau la datele vechi, fără versiune, decide momentul modificării, ca până acum. Așa, modificarea făcută pe un calculator cu ceasul în urmă nu se mai pierde. Înainte de scriere, programatorul compară conținutul fișierului cu cel citit ultima dată (nu doar data modificării): o schimbare făcută de alt calculator cu aceeași dată de modificare nu mai e suprascrisă, ci combinată. Versiunea veche ignoră câmpul „v”, deci citește tot ce scrie cea nouă (regula 6). | `functions.test.ts`, comparația diferențială (propunerile: v = 1, +1 la actualizare), `vault-stage4.mjs` (M7) |
| Import cu cod HTML în istoric | Câmpurile necunoscute din istoric (de exemplu „c” cu cod HTML, scenariul `import-evil-xss`) nu se mai păstrează (consecință M3). | `compat-decided.json` |

Testele noi au fost rulate și pe versiunea actuală: acolo eșuează exact verificările M1, M3 și M7 (formularul pierdut, panoul de istoric care aruncă erori, modificarea de pe calculatorul cu ceasul în urmă pierdută, programarea celuilalt calculator suprascrisă).

## Atacurile și cazurile seifului

| Caz | Test |
|---|---|
| H5: date necriptate puse din afară (inclusiv peste limite și pacienți) | `run-compat.mjs` (`profile-vault-v2-injected-plaintext`), `vault-stage4.mjs` (H5_plain_injection) |
| H5: o intrare criptată mutată sub alt nume (istoricul pus în locul limitelor): pusă deoparte, nefolosită | `vault-stage4.mjs` (H5_moved_key) |
| H6: o intrare coruptă: pusă deoparte, restul datelor se deschid | `run-compat.mjs` (`profile-vault-v2-corrupt-entry`) |
| H7: export cu altă parolă (parola veche sau codul de recuperare); fișierul salvat înainte de „Am uitat parola” | `run-compat.mjs` (`import-*-otherpw-*`), `stage4-compare.mjs` (V4) |
| H8: fișier de date necriptat deschis; fișierul conectat înlocuit în timpul lucrului cu unul necriptat: nu se încarcă, nu se suprascrie, apare mesaj | `run-compat.mjs` (`open-datafile-plain`, `open-datafile-original`), `vault-stage4.mjs` (H8_plain_swap) |
| Seif vechi (v1 → v2), profil necriptat, profilul original | `run-compat.mjs` (`profile-vault-v1-*`, `profile-plain-migrate`, `profile-original-migrate`) |
| Mai multe ferestre: blocarea, schimbarea parolei | `stage4-compare.mjs` (V2, V3) |
| Fișierele de test din etapa 0b | `tests/fixtures`, folosite de `run-compat.mjs` |

## Rezultate

- `npm run typecheck`: aplicația și seiful, fără erori.
- `npm run test:core`: 174 de teste.
- Comparația diferențială (3000 de cazuri): fără diferențe neexplicate.
- `npm run test:vault`: fluxurile V1–V5 identice cu versiunea actuală (V5 cu diferența decisă M1; la V3 lipsesc cheile `i18nextLng` și `pdfOrientation`, scoase prin decizii anterioare); toate verificările M1, M3, M7, H5, H8.
- `npm run test:compat`: 33 de scenarii; diferențele rămase sunt în `tests/golden/compat-decided.json` (O2, O4, O8 și câmpurile necunoscute din istoric, M3); câmpul „v” e acceptat doar ca număr întreg pozitiv.
- `npm run test:scheduler`, `test:app`, `test:sheets`, `test:dom`, U01–U11: neschimbate (câmpul „v” verificat separat).
- `test:compat` rula, din greșeală, implicit pe versiunea veche; acum rulează pe `dist-single/oncologie.html`.
