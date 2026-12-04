# Etapa 1 – Datele și motorul de calcul

Data: 2026-12-04. Etapa face parte din [planul de lucru](PLAN.md).

## Ce s-a făcut

Partea clinică a aplicației se află acum în cod sursă lizibil, în `src/core/` (descriere în [src/core/README.md](../../src/core/README.md)):

| Ce | Unde | Înainte (în `oncologie.html`) |
| --- | --- | --- |
| Datele de referință: 194 de regimuri, limitele pentru 33 de medicamente, regulile renale, medicamentele cu doză cumulativă, limitele și mesajele de validare, catalogul de îngrijiri suportive, solvenții PEV, toxicitățile, catalogul de analize | `src/core/data/*.json` | amestecate în cod |
| BSA, clearance, validarea pacientului, CNP | `patient.ts` | în ecranul Date pacient |
| Calculul dozelor, alertele renale, limitele, alegerea dozei, verificările dozei finale, mențiunea de pe fișă | `dose.ts` | în ecranul Calcul doze, plus funcțiile adăugate în audit |
| Intervalul ciclului, tipul de tratament, analizele, eticheta de protocol | `catalog.ts` | în calculator |
| Fișele salvate: construire, salvare, asociere cu programarea, ștergere | `sheets.ts` | **două copii**: calculator și programator |
| Dozele cumulative | `cumulative.ts` | **două copii**: calculator și programator |

Pentru fișele salvate și dozele cumulative a rămas **o singură implementare**, folosită de ambele părți (H9). În etapele 2 și 3, ecranele vor folosi aceste module.

**Regulile renale sunt acum date, nu cod:** `renal-rules.json` conține pragurile pentru cisplatin, capecitabină, pemetrexed și topotecan. Tabelul de reguli renale pe care îl completează medicul se va trece direct în acest fișier.

## Cum s-a verificat

Testele automate (`npm run test:core`, 36 de teste, aproximativ 2 secunde) compară codul nou cu versiunea actuală:

| Ce se compară | Cazuri |
| --- | --- |
| Datele din fișierele JSON, cu cele din aplicație | toate |
| Dozele, alertele, verificările, mențiunile, dozele modificate, volumele, condițiile de generare | 2.880 de cazuri (12 pacienți × 194 de regimuri × scenarii de alegere a dozei) |
| Limita maximă | 33 de medicamente × valori × scheme × moduri de administrare |
| Regulile renale | 16 valori de clearance × toate medicamentele cu limită, plus câteva fără regulă renală |
| BSA, clearance, validare, CNP, nume | inclusiv valorile de la granița fiecărui prag |
| Alegerea dozei și verificările dozei finale | cazuri sintetice la granițe (de exemplu, concentrația exact la limită) |
| Dozele cumulative, asocierea fișelor, ștergerea, construirea înregistrării | ambele copii vechi: din calculator și din programator |

**Toate trec.** Numerele se compară cu toleranță 1e-9, textele exact.

**Control că testele prind greșelile.** Am modificat intenționat codul nou în 22 de locuri: praguri (`<` în loc de `<=`), plafonul Calvert, vârsta de la care pacientul e vârstnic, volumul implicit, rotunjirea etc.
- 3 modificări nu au fost prinse inițial. Am adăugat cazuri la granițe în referințe, iar acum sunt prinse.
- Alte 3 modificări nu schimbă nimic: cu pragurile actuale din date, rezultatul e același oricum (de exemplu, banda renală pentru cisplatin începe chiar la pragul de 60).

## Diferențe intenționate față de versiunea actuală

| # | Ce | De ce |
| --- | --- | --- |
| D1 (O6) | La salvarea unei fișe, fișa unui **omonim cu alt CNP** nu mai este ștearsă. Înlocuirea fișei se face doar dacă numele e același **și** CNP-urile coincid sau unul lipsește. | Ștergerea afecta lista pentru farmacie și dozele cumulative ale omonimului. Testul verifică explicit noul comportament. |
| D2 | Calculul pentru carboplatin nu mai scrie în consola browserului (doze, greutate, vârstă). | Date personale în consolă (punct LOW din audit); nu schimbă nimic clinic. |
| D3 | Dozele cumulative: când nu se dă CNP-ul, dar există programarea, CNP-ul se ia din fișa acelei programări, ca în programator. | O singură regulă pentru ambele părți. Calculatorul trimite mereu CNP-ul, așa că pentru el nu se schimbă nimic. Pe datele de test, rezultatele sunt identice cu ambele copii vechi. |

Comportamentele O1–O4, O7 și O8 din etapa 0b **nu** sunt schimbate aici, ci în etapele indicate acolo.

## Ce urmează

Etapa 2: ecranele calculatorului, construite pe aceste module.
