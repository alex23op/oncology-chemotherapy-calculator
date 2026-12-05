# Etapa 2b – Pașii 3–5 și efectele generării fișei

Data: 05.12.2026. Ramura `pas5-rescriere`.

## Ce s-a făcut

| Parte | Unde | Cum s-a verificat |
|---|---|---|
| Pasul 3 „Îngrijiri suportive”: riscul emetogen, lista de medicamente, grupele PEV | `src/app/steps/support/`, `src/core/emetogenic.ts` | Ecrane identice; clasificarea riscului identică pe 776 de cazuri (`tests/oracle/diff/check-emesis.mjs`). |
| Pasul 4 „Calcul doze”: dozele, alegerea dozei, editarea, cumulativele, „Salvează dozele”, „Recalculează”, generarea fișei | `src/app/steps/doses/DoseCalculator.tsx`, `src/core/doseStep.ts` | Ecrane identice (5 ecrane), U01–U11, F3. |
| Căsuța „Propune ciclul următor în programator” | `src/app/steps/doses/SchedulerBox.tsx` | Ecrane identice (pașii 4 și 5). |
| Efectele generării: fișa salvată local (legată de programare), pacientul salvat, ciclul următor propus sau retras | `src/app/pages/Calculator.tsx`, `src/core/proposal.ts`, `src/core/sheets.ts` | U01–U11 (stocarea), F6, F7; `proposeNextCycle`/`withdrawProposal` identice pe 3000 de cazuri aleatoare fiecare. |
| Pasul 5 „Detalii tratament” | `src/app/steps/TreatmentDetails.tsx` | Ecran identic; `tests/app/doses-treatment.mjs`. |
| Un pas cu eroare nu oprește aplicația: fiecare dintre cei 6 pași are protecția lui, ca acum | `src/app/components/StepBoundary.tsx` | — |

## Deciziile aplicate în această etapă

| Decizie | Ce s-a schimbat | Test |
|---|---|---|
| O1 | Fără alarmă când doza depășește limita cu cel mult 0,05 mg (rotunjire, de exemplu din BSA-ul rotunjit), atât pe doza calculată, cât și pe doza finală. Exemplu: pemetrexed 500 mg/m², 820 mg la 51 kg/178 cm. | `engine.test.ts` (diferențele față de regulile vechi sunt doar cele decise), `doses-treatment.mjs` (pemetrexed 820 mg fără alarmă, 821 mg cu alarmă) |
| M2 paclitaxel | Limita la 3 săptămâni: 175 → 200 mg/m², pentru toate schemele (05.12.2026). Înregistrată în `src/core/data/limit-changes.json`. La U05/U11 (pacient obez, AC-T) alarma de paclitaxel „175.0 depășește 175” nu mai apare (limita nouă, și O1), deci nici confirmarea; U11 generează acum fișa. | `engine.test.ts`, `data-patient.test.ts`, `doses-treatment.mjs` |
| M2 niraparib | La doza aleasă din interval nu mai apare „diferă de doza din protocol”. | `engine.test.ts`, ecranul `step4_niraparib_300` |
| O12 | Eticheta câmpului „Doză finală” are numele medicamentului (era `{drug}`). | ecranul `step4_act_edit` |
| O15 | Volumul de solvent se alege la „Calcul doze”; verificarea concentrației și fișa folosesc volumul ales. Fără alegere, ca acum. | `doses-treatment.mjs` |
| O16 și textele clinice | Numele medicamentelor, zilele și duratele apar în română. | ecranele pașilor 4–5 |
| O17 | Numărul ciclului se salvează ca număr (și pe fișă). | `targeted.test.ts`, `doses-treatment.mjs` |
| O19 | Ciclul din legătura programatorului completează numărul ciclului, și după „Reia datele”. Formularul pacientului și pasul 5 nu mai rescriu ciclul cu o valoare veche. | `doses-treatment.mjs`, F6 |
| O20 | Pasul 5 nu mai trece singur la pasul 6. | `doses-treatment.mjs`, ecranul `step5_act` |

Regulile vechi rămân în cod doar pentru teste (`{ legacy: true }`, `withOriginalLimits`): comparația exactă cu versiunea actuală se face pe ele, iar diferențele decise sunt verificate separat.

## Rezultate

- `npm run test:core`: 106 teste trec.
- `node tests/oracle/diff/run-diff.mjs 3000 1,2`: nicio diferență neexplicată (doar D1 și D3, decise în etapa 1).
- `npm run test:dom`: 16 ecrane identice (pașii 1–5), cu diferențele decise marcate în `tests/oracle/dom-compare.mjs`.
- `node tests/oracle/run-compat.mjs dist-single/oncologie.html`: 33 de scenarii, toate trec la partea strictă. Diferențele acceptate: sufixul aleator al id-ului fișei; textul ecranului „Calcul doze” (traduceri, „deschis/închis”, alegerea volumului).
- `node tests/app/ui-golden.mjs`: U01–U11 trec (dozele salvate, butonul de generare, confirmările, mesajele, fișa salvată, pacientul, programarea propusă, istoricul, formularul). Fișa tipărită și Word-ul se compară în etapa 2c.
- Fluxurile 2.0 F3, F6, F7 (`TARGET=… OUT=/tmp/s2new node tests/oracle/gen-golden-stage2.mjs`, apoi `node tests/app/stage2-compare.mjs`): F3 și F7 diferă doar prin textele traduse; F6 diferă prin O19 (fișa și cardul din programator au ciclul 2; ciclul 3 se propune).
- `npm run test:app`: O23–O25 și deciziile pașilor 4–5.

## Consecințe ale O17/O19 (corecte, dar vizibile)

- Pasul 5 preia ciclul din stare și la alegerea unui pacient sau la „Reia datele”; versiunea actuală păstra ciclul vechi și îl rescria la prima modificare.
- Ciclul fiind mereu număr, excluderea ciclului curent din dozele cumulative funcționează și când ciclul venea ca text; totalul cumulativ afișat poate fi mai mic decât în versiunea actuală (corect clinic).

## Verificarea independentă (05.12.2026)

Constatări rezolvate: O19 după „Reia datele”; protecția la erori pe toți pașii; O1 aplicat și alarmei pe doza calculată, cu test în interfață; `withOriginalLimits` pune la loc valorile de dinainte și un test verifică `drug-limits.json` față de `limit-changes.json`; O17 și pe fișa din stare; testele volumului (implicit primul volum, volumul exact pe fișă); comentarii și teste traduse în română.

Decis de utilizator (05.12.2026) și aplicat: numele medicamentelor din mesajele alarmelor și din notele renale apar în română, pe ecran și în notele de pe fișă (`drugNamesInText`); datele salvate ale dozelor rămân neschimbate.

## De verificat de utilizator

- Tabelul „1c” (riscul emetogen, pasul 3): verificat de utilizator (05.12.2026), cu „emeză” în loc de „vărsături”; aplicat în `src/core/data/clinical-text.ro.json`.
- Rămân în engleză până la partea 2 a traducerilor (etapa 5): avertismentele din limitele de doză („Premedication required…”) și schema de administrare („Program:”).
- Pe cardul de risc emetogen rămân în engleză, până la aprobarea traducerii: sufixul pragului de doză („(Dose ≥60mg/m²)”, la AC-T, cisplatină ≥50 mg/m², metotrexat) și nota „Risk level not classified” (16 medicamente fără clasificare). Nota de bază dinaintea sufixului se afișează deja tradusă.

## A doua verificare independentă (05.12.2026, commit 84ab7a5)

Constatări rezolvate: nota de risc cu sufixul pragului de doză se traduce acum pe părți (nota de bază și sufixul separat); `drugNamesInText` recunoaște literele românești ca limită de cuvânt, deci poate fi aplicată și pe un text deja tradus (test de idempotență); un test fără efect înlocuit; comentariul din `RiskCard` actualizat. Rămân de aprobat de utilizator: traducerea sufixului și a notei „Risk level not classified”. Avertismentele din limitele de doză (de exemplu „Leucovorin rescue required for high doses.” la metotrexat) rămân pentru partea 2 a traducerilor.

## Rămâne pentru etapa 2c

Pasul 6 (revizuirea, fișa tipărită, Word, fișele salvate), fluxurile F1, F2 și F5 pe aplicația nouă, eliminarea componentelor neutilizate.
