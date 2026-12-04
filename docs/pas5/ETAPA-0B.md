# Etapa 0b – Testele de compatibilitate și oracolul automat

Data: 2026-12-04. Etapa face parte din [planul de lucru](PLAN.md).

## Ce s-a făcut

1. **Oracolul.** Versiunea actuală a fost copiată neschimbată în `tests/oracle/oncologie-oracle.html`, cu amprenta sha256 alături. Pe baza ei, `build-harness.mjs` construiește un „harness”: aceeași aplicație, la care se adaugă la final cod care **doar expune** funcțiile interne, fără să modifice nimic.
   - Trei funcții sunt definite în interiorul ecranelor: BSA, clearance-ul și calculul pe medicament. Acestea se copiază textual din fișier.
   - **Copierea a fost verificată:** în 10 cazuri parcurse prin interfața reală, dozele afișate de aplicație sunt identice cu cele calculate de harness.
2. **Mediul de test:**
   - Chrome cu un profil temporar, nou la fiecare rulare, care nu atinge datele reale;
   - ceas fix: 04.12.2026, 09:00;
   - generator de numere aleatoare cu sămânță fixă;
   - limba română.

   Fiecare generator a fost rulat de două ori și a dat de fiecare dată fișiere identice.
3. **Fișierele de referință** (`tests/golden/`):

   | Fișier | Ce conține |
   | --- | --- |
   | `engine/` | 12 pacienți de test × 194 de regimuri × scenariile de alegere a dozei (2.868 de cazuri), cu doze, alerte renale, limite, verificări, mențiunile de pe fișă, doze finale modificate, volume și condițiile de generare a fișei. Separat: BSA și clearance cu unități, validarea pacientului, CNP, limitele pentru 33 de medicamente, regulile renale, intervalul ciclului pentru toate regimurile, catalogul trimis programatorului. |
   | `scheduler/` | funcțiile programatorului pe un set realist de 16 programări: scadențe, alerte, găsirea locului liber, „Toate ciclurile”, normalizare, toxicitate, combinare, asocierea fișelor, lista pentru farmacie, doze cumulative |
   | `ui/` | 10 fluxuri complete: ecranul de doze, fișa tipărită, exportul Word și înregistrările salvate |
4. **Fișierele de compatibilitate** (`tests/fixtures/`), create cu trei versiuni reale ale aplicației:
   - versiunea actuală (seif v2);
   - versiunea dinainte de H5–H8 (seif v1);
   - versiunea dinainte de criptare (date necriptate).

   Pentru fiecare există:
   - profilul de browser așa cum e pe disc;
   - fișierul de Export;
   - fișierul de date;
   - valorile pe care le vede aplicația.

   Mai există două formate vechi de import.
5. **17 scenarii de compatibilitate** (`run-compat.mjs`):
   - deschiderea profilelor (v2; parolă greșită; v1 cu activarea recuperării și cu „Mai târziu”; trecerea datelor necriptate la criptate);
   - importul fiecărui fișier;
   - importul cu altă parolă, cu parola veche sau codul de recuperare;
   - deschiderea fișierului de date.

   Pe versiunea actuală trec toate. Pe versiunea veche (v1) pică, cum era de așteptat. Asta arată că testul chiar prinde o versiune incompatibilă.

## Comportamente ale versiunii actuale observate la generare

Sunt înregistrate în oracol așa cum sunt. **Nu le corectez fără decizie:**

| # | Observație | Unde | Propunere |
| --- | --- | --- | --- |
| O1 | **Alarmă falsă din rotunjire.** Când doza din schemă este chiar limita (paclitaxel 175, docetaxel 100, cisplatin 100, cetuximab 400, irinotecan 350, cabazitaxel 25), doza finală rotunjită împărțită la BSA iese puțin peste limită. Apare „Doza finală … (175.0 mg/m²) depășește limita de 175 mg/m²”, iar la generarea fișei se cere confirmare. Sunt 122 de cazuri în setul de test. | `__ocFinalAlert` | Se corectează în etapa 5, împreună cu M2 (alarme false). |
| O2 | **Doze planificate dintr-o fișă cu alt nume.** Pentru o programare legată de o fișă cu **alt nume** de pacient (`mismatch`), dozele cumulative planificate se iau totuși din acea fișă. | `cumulativeFor` (programator) | Se corectează în etapa 3: nu se iau doze dintr-o fișă cu alt nume. |
| O3 | **Date în trecut la „Toate ciclurile”.** Poate propune date în trecut, de exemplu ciclul 3 scadent pe 27.11, când azi e 04.12. | `planSeries` | De discutat în etapa 3. |
| O4 | **Dozele anterioare sunt legate de nume.** Era deja cunoscut (INVENTAR §3.4). | `_prior` | Decis: se leagă de CNP în etapa 3. |
| O5 | **Exporturile v1 nu se deschid cu codul de recuperare.** Se deschid doar cu parola cu care au fost salvate. | seif | Comportament prevăzut; rămâne așa. |

## Cum se folosesc în etapele următoare

- **Etapa 1:** testele motorului nou compară rezultatele cu `golden/engine/` (numere cu toleranță 1e-9, texte exact).
- **Etapa 2:** testele end-to-end compară cu `golden/ui/`.
- **Etapa 3:** testele programatorului compară cu `golden/scheduler/`.
- **De la etapa 4:** `node tests/oracle/run-compat.mjs dist/oncologie.html` trebuie să treacă.
- Orice diferență intenționată (M2, M8, O1, O2, CNP) se notează explicit în test, cu motivul.
