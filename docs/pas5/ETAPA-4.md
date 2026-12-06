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
| M1 | După blocare (butonul „Blochează” sau inactivitatea), formularul neterminat se reia singur după deblocare, în aceeași fereastră, cu mesajul „Formularul a fost reluat după deblocare.”. Versiunea actuală pierdea formularul dacă fusese modificat în ultimele 5 minute (O7). Formularul rămâne criptat în seif, ca până acum; semnalul de reluare e doar în fereastra blocată (`sessionStorage`) și se consumă la orice deschidere. Se reia doar formularul salvat ultima dată **de acea fereastră**: dacă erau mai multe ferestre deschise, cealaltă fereastră nu primește pacientul altei ferestre (se poartă ca până acum: „Reia datele” după 5 minute). Formularul celeilalte ferestre se pierde, ca în versiunea actuală (o singură copie salvată pentru toate ferestrele). O fereastră nouă se poartă ca până acum. | `stage4-compare.mjs` (V5), `vault-stage4.mjs` (M1, inclusiv două ferestre deschise) |
| M3 | Un fișier importat (sau o modificare din altă fereastră) cu istoric stricat nu mai strică programatorul: istoricul se curăță la încărcare, la import și la sincronizare (rămân doar intrările cu moment; id-ul, pacientul și textul lipsă devin text gol, restul câmpurilor se scot). Versiunea actuală rămânea cu panoul „Istoric modificări” și cardurile stricate, și după reîncărcare. Numărul de paturi din fișier se acceptă doar între 1 și 50 (o valoare uriașă bloca programatorul, și în versiunea actuală). Importul are și o întoarcere la datele de dinainte dacă eșuează la jumătate; în practică importul se oprește înainte de a schimba ceva, iar întoarcerea acoperă programările, zilele blocate, istoricul, limitele și dozele anterioare (nu și fișele și pacienții). | `functions.test.ts`, `vault-stage4.mjs` (M3) |
| M7 | Fiecare programare are un număr de versiune („v”), care crește la fiecare modificare; marcajele de ștergere țin versiunea ștearsă. La combinare câștigă versiunea mai mare; la versiuni egale sau la datele vechi, fără versiune, decide momentul modificării, ca până acum. Așa, modificarea făcută pe un calculator cu ceasul în urmă nu se mai pierde. Versiunea nu scade după un import sau o restaurare cu date mai vechi: următoarea modificare primește o versiune mai mare decât orice variantă văzută. Propunerile din calculator (ciclul următor și zilele 8/15) primesc versiunea 1, iar la înlocuire una peste cea înlocuită. Înainte de scriere, programatorul compară conținutul fișierului cu cel citit ultima dată (nu doar data modificării): o schimbare făcută de alt calculator cu aceeași dată de modificare nu mai e suprascrisă, ci combinată. Versiunea veche ignoră câmpul „v”, deci citește tot ce scrie cea nouă (regula 6). | `functions.test.ts`, `extra-days.test.ts`, comparația diferențială (propunerile: v = 1, +1 la actualizare), `vault-stage4.mjs` (M7, inclusiv modificarea după import) |
| Import cu cod HTML în istoric | Câmpurile necunoscute din istoric (de exemplu „c” cu cod HTML, scenariul `import-evil-xss`) nu se mai păstrează (consecință M3). | `compat-decided.json` |

Testele noi au fost rulate și pe versiunea actuală: acolo eșuează exact verificările M1, M3 și M7 (formularul pierdut, panoul de istoric care aruncă erori, modificarea de pe calculatorul cu ceasul în urmă pierdută, programarea celuilalt calculator suprascrisă).

**Limită cunoscută (versiuni amestecate):** dacă pe unele calculatoare rulează versiunea veche și pe altele cea nouă, iar aceeași programare e modificată în paralel pe ambele (sau ștearsă pe una și modificată pe cealaltă), cele două versiuni pot alege variante diferite, până la următoarea modificare. Versiunea veche păstrează câmpul „v”, dar nu îl crește și decide după ceas. Modificările făcute una după alta se combină corect. Folosirea în paralel a celor două versiuni nu e planificată (decizia utilizatorului, etapa 3); versiunea veche rămâne doar pentru întoarcere.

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

## Verificarea independentă

Constatări și ce s-a făcut:
- **Gravă:** M1 umplea celelalte ferestre deschise cu formularul ultimei ferestre salvate (alt pacient, altă greutate). Corectat: se reia doar formularul propriu al ferestrei; test nou, care eșuează fără corectură.
- **Medii:** versiunea scădea după import sau restaurare, iar o modificare ulterioară putea pierde în fața unei variante vechi (corectat, test nou); propunerile zilelor 8/15 nu aveau versiune (corectat, test nou); versiuni amestecate (documentat mai sus ca limită).
- **Minore:** semnalul de reluare neconsumat la formularul expirat (corectat); numărul de paturi uriaș din import (corectat); descrierea curățării istoricului și a întoarcerii importului (corectată mai sus); versiuni uriașe (se acceptă doar până la 10¹²).

## Rezultate

- `npm run typecheck`: aplicația și seiful, fără erori.
- `npm run test:core`: 174 de teste (inclusiv versiunile propunerilor zilelor 8/15).
- Comparația diferențială (3000 de cazuri): fără diferențe neexplicate.
- `npm run test:vault`: fluxurile V1–V5 identice cu versiunea actuală (V5 cu diferența decisă M1; la V3 lipsesc cheile `i18nextLng` și `pdfOrientation`, scoase prin decizii anterioare); toate verificările M1, M3, M7, H5, H8.
- `npm run test:compat`: 33 de scenarii; diferențele rămase sunt în `tests/golden/compat-decided.json` (O2, O4, O8; la `import-evil-xss`: câmpurile necunoscute din istoric și numărul de paturi invalid, M3); câmpul „v” e acceptat doar ca număr întreg pozitiv.
- `npm run test:scheduler`, `test:app`, `test:sheets`, `test:dom`, U01–U11: neschimbate (câmpul „v” verificat separat).
- `test:compat` rula, din greșeală, implicit pe versiunea veche; acum rulează pe `dist-single/oncologie.html`.
