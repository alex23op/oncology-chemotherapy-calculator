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
| Un pas cu eroare nu oprește aplicația | `src/app/components/StepBoundary.tsx` | — |

## Deciziile aplicate în această etapă

| Decizie | Ce s-a schimbat | Test |
|---|---|---|
| O1 | Fără alarmă când doza depășește limita cu cel mult 0,05 mg (rotunjire). La U05/U11 (pacient obez, AC-T) alarma de paclitaxel „175.0 depășește 175” nu mai apare, deci nici confirmarea; U11 generează acum fișa. | `engine.test.ts` (diferențele față de regulile vechi sunt doar cele decise), `ui-golden.mjs` |
| M2 paclitaxel | Limita la 3 săptămâni: 175 → 200 mg/m², pentru toate schemele (05.12.2026). Înregistrată în `src/core/data/limit-changes.json`. | `engine.test.ts`, `data-patient.test.ts`, `doses-treatment.mjs` |
| M2 niraparib | La doza aleasă din interval nu mai apare „diferă de doza din protocol”. | `engine.test.ts`, ecranul `step4_niraparib_300` |
| O12 | Eticheta câmpului „Doză finală” are numele medicamentului (era `{drug}`). | ecranul `step4_act_edit` |
| O15 | Volumul de solvent se alege la „Calcul doze”; verificarea concentrației și fișa folosesc volumul ales. Fără alegere, ca acum. | `doses-treatment.mjs` |
| O16 și textele clinice | Numele medicamentelor, zilele și duratele apar în română. | ecranele pașilor 4–5 |
| O17 | Numărul ciclului se salvează ca număr (și pe fișă). | `targeted.test.ts`, `doses-treatment.mjs` |
| O19 | Ciclul din legătura programatorului completează numărul ciclului. Formularul pacientului nu mai rescrie ciclul și datele tratamentului. | `doses-treatment.mjs`, F6 |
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

## De verificat de utilizator

- Tabelul „1c”: textele riscului emetogen (pasul 3). Până la verificare se afișează în engleză.

## Rămâne pentru etapa 2c

Pasul 6 (revizuirea, fișa tipărită, Word, fișele salvate), fluxurile F1, F2 și F5 pe aplicația nouă, eliminarea componentelor neutilizate.
