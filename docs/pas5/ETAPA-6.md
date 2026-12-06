# Etapa 6 – Final

Data: 06.12.2026. Ramura `pas5-rescriere`.

## Pachetul pentru utilizator

`npm run release` → `release/Onco-Cal.zip` (folderul `Onco-Cal`):
- `oncologie.html` – aplicația (un singur fișier, fără internet);
- `Porneste Onco-Cal.bat` – lansatorul folosit și până acum, neschimbat (același profil de browser,
  `%LOCALAPPDATA%\OncoCal\ProfilBrowser`, deci aceleași date);
- `CITESTE-MA.txt` – instrucțiunile, rescrise pentru versiunea nouă (ce e nou, întoarcerea la
  versiunea anterioară, ce nu face aplicația). Sursele sunt în `distrib/`.

## Testele

| Test | Ce verifică |
|---|---|
| `test:core` | nucleul clinic, programatorul, datele (inclusiv versiunea programărilor și curățarea datelor) |
| comparația diferențială | nucleul față de versiunea actuală pe 3000 de cazuri aleatoare |
| mutațiile (`tests/oracle/mutants.mjs`) | testele prind schimbările mici din calcul; adăugate cele pentru etapele 4–6 |
| `test:dom`, U01–U11, `test:app`, `test:sheets` | ecranele, formularul, dozele, fișa tipărită și Word pentru toate schemele |
| `test:compat` | datele versiunilor anterioare (33 de scenarii) |
| `test:scheduler`, `test:vault`, `test:stage5`, `test:stage6` | etapele 3–6 |
| `test:rollback` (nou) | regula 6: versiunea actuală, deschisă în același profil, vede tot ce a scris versiunea nouă (pacient, fișă, formular neterminat, programări, programarea ștearsă, fișierul de date, exportul), iar versiunea nouă vede o modificare făcută în cea veche |

Rezultatele pe versiunea finală (`oncologie.html` sha256 `4561bc40687aab8263d609bf5c1dc79aeb6768695126f75d77606b3a40371c1c`):
`test:core` 196 de teste; comparația diferențială fără diferențe neexplicate; mutații: 103, din care
100 prinse și 3 echivalente; `test:dom`, U01–U11, `test:app`, `test:sheets` (194 de scheme),
`test:compat` (33), `test:scheduler`, `test:vault`, `test:stage5`, `test:stage6`, `test:rollback`:
toate trec. `npm run typecheck` și ESLint fără erori.

## Auditul independent final

Constatări și ce s-a făcut:

| Constatare | Ce s-a făcut | Test |
|---|---|---|
| **Gravă (C1 redeschis):** după schimbarea datelor pacientului, „Salvează dozele” sau „Editează → Salvează” marca dozele vechi ca fiind la zi, iar fișa se putea genera cu dozele vechi și suprafața nouă (prezent și în versiunea actuală). | Cu datele schimbate, „Salvează dozele” și „Editează” sunt dezactivate; doar „Recalculează”. Mesajul de la generare nu mai spune „salvează din nou dozele”. | `stage6.mjs` (H-A), eșuează pe versiunea actuală |
| Medie: după „Gata”, alt pacient în formular rescria fișa, ciclul salvat și propunerea pacientului anterior (prezent și în versiunea actuală). | Fișa se salvează și se propune doar pentru pacientul pentru care a fost generată. | `stage6.mjs` (M-A), eșuează pe versiunea actuală |
| Medie: ciclul schimbat după generare păstra dozele și varianta ciclului vechi (amivantamab, încărcare/întreținere). | La schemele cu doze pe cicluri, fișa nu se mai salvează până nu e generată din nou (mesaj „Generați din nou fișa”); la noul ciclu varianta se alege din nou, cu avertisment la nepotrivire. | `stage6.mjs` (M-B) |
| Medie (M3 parțial): o fișă cu medicamente fără nume sau un pacient cu CNP numeric dintr-un import opreau programatorul sau căutarea. | Fișele și pacienții se curăță la citire și la import. | `final-audit.test.ts` |
| Medie: bleomicina din BEP se număra o dată pe ciclu; „30 mg” în loc de „30 unități”; dozele pe zi fără „/zi”. | Decizia utilizatorului (DECIZII-CLINICE.md, etapa 6). | `final-audit.test.ts`, `dose-step.test.ts`, `test:sheets` |
| Mică: avertismentele variantei și ale zilelor 8/15 doar pe ecran. | Rămân așa (decizia utilizatorului). | — |
| Mică: doza anterioară pe un CNP fără nume cunoscut crea un rând fără nume. | Fără oglindă pe nume gol. | `final-audit.test.ts` |
| Mică: CITESTE-MA spunea că tot ce are date de pacient e criptat. | Corectat: fișa Word (cu CNP, și în numele fișierului) și fișele tipărite nu sunt criptate. | — |
| Mică (L3): fără politică de conținut. | Adăugată (`Content-Security-Policy`: fără rețea, fără scripturi din afară, fără eval). | `stage6.mjs` (nimic blocat) |
| Mică (L10): alerta de spațiu plin o singură dată pe sesiune. | Rămâne: datele folosesc ~150 KB din ~5 MB (măsurat în audit). | — |
| Mică: ziua 2 de amivantamab propusă într-o sâmbătă se mută luni în programator, iar fișa zilei 2 rămâne cu data sâmbetei. | Rămâne; medicul vede data vizitei în programator. | — |
| Mică: versiunea veche nu cunoaște zilele 2/8/15 (le tratează ca pe cure obișnuite) | Rămâne: versiunea veche e doar pentru întoarcere. | — |

Celelalte puncte ale auditului inițial (H1–H9, M1–M8, L1–L11) sunt rezolvate sau decise; tabelul
complet e în raportul auditului final.

## ESLint

Fără erori. „var” și blocurile catch goale rămân permise doar în programator (cod preluat,
verificat de TypeScript și de testele etapei 3); `any` permis în teste. 9 avertismente rămase
privesc doar reîncărcarea în timpul dezvoltării.

## Auditul terț (06.12.2026)

Auditul a primit doar fișierul construit. Fiecare constatare a fost discutată cu utilizatorul;
deciziile clinice sunt în DECIZII-CLINICE.md („Auditul terț”).

| Punct | Decizia | Ce s-a făcut | Test |
|---|---|---|---|
| C1 – fișele curelor efectuate se puteau șterge (limita de 500, butoanele), iar totalul cumulativ scădea fără semn | Fișele nu se mai șterg; totalul incomplet marcat; avertisment la 70% | `doneSheetIds`, `capSheets`, `pruneSheets(…, appts)`, `saveSheets(…, appts)`, `removeStaleDaySheets`; „⚠ Total incomplet”; `vault.js`: `usage()`, `checkUsage()`, bannerul `#oc-warn`; mesajul de spațiu plin revizuit | `audit-tert.test.ts`, `audit-tert.mjs` |
| H1 – creatinina în unitate greșită | Avertisment roșu + confirmare | `criticalPatientWarnings`, `ValidationResult.critical`, confirmarea în `generateSheet` | ambele |
| H2 – mai multe antracicline | Mesaj | `cumulativeFor(…).multiAnthra`, `multiAnthraText` | ambele |
| H3 – suprafața tăiată la 0,3–3,5; plafon 2,2 în mesaje | Fără tăiere; avertisment + confirmare; plafon 2,0 peste tot | `bsaDuBois` (cu `legacy` pentru comparația cu versiunea veche), `BSA_CAP`, mesajele, `calculatedBsa` pe fișă | ambele |
| H4 – localStorage | Rămâne | — | — |
| H5 – erori ascunse (`renderMore`, `validatePatientSafe`) | Mesaj vizibil, confirmare, fără blocare | `renderMoreSafe` (`#rmerr`), `validatePatientSafe` cu `failed`/`critical`, `VALIDATION_FAILED` | ambele |
| M1, M2, M3 | Rămân | — | — |
| M4 – stocarea crește | Rămâne; revenim la avertismentul de spațiu | — | — |
| M5 – codul livrat greu de verificat | Doar notă | Vezi mai jos | — |
| M6 – versiunea pe fișă, a doua semnătură | Rămâne (fișa are trei semnături) | — | — |
| L1 – `esc()` fără apostrof | Rămâne (toate atributele folosesc `"`) | — | — |
| L2 – CSP cu `unsafe-inline` | Rămâne | Vezi mai jos | — |
| L3 – CNP în numele fișierului Word | Rămâne (decizie anterioară) | — | — |
| L4 – texte în engleză | Doar ce ține de H5 | „Validation error occurred” înlocuit | — |
| L5 – `normCode` | Rămâne | — | — |

Comparația cu versiunea veche: `bsaDuBois`, `validatePatient` și `validatePatientSafe` primesc
`{ legacy: true }` în comparația exactă (teste și comparația diferențială), ca la O2/O4; câmpul nou
`multiAnthra` e scos din comparația „nou, fără O2/O4”. Fără programări efectuate, ștergerea fișelor
e identică cu versiunea veche. Versiunea veche, la întoarcere, șterge în continuare după regulile ei.

Verificatorul independent a găsit: o cale rămasă prin care fișa zilei 8/15 a unei cure efectuate
se putea șterge (`removeStaleDaySheets`, la regenerarea ciclului) – corectată; avertismentul roșu
nu apărea la redeschiderea unui pacient salvat – corectat; teste lipsă pentru salvarea la limită și
la import, pentru 14,5 µmol/L și pentru suprafața sub 0,3 – adăugate; acordul la plural în „Total
incomplet”, separatorul zecimal pe fișă și mitoxantrona în textul H2 – corectate. Rămân: alerta de
spațiu plin și avertismentul de 70% apar o dată pe sesiune.

Rezultatele pe versiunea finală (`oncologie.html` sha256
`129598340b8e2b587af4671333d2b33eecc00c1280677ea62b67d2d7fc07aec2`): `test:core` 211 de teste;
comparația diferențială fără diferențe neexplicate; mutațiile noi: 12, toate prinse; `test:dom`
(cu diferențele H3 acceptate în `dom-accepted.json`), U01–U11, `test:app`, `test:sheets`,
`test:compat`, `test:scheduler`, `test:vault`, `test:stage5`, `test:stage6`, `test:rollback`,
`test:audit-tert` (nou): toate trec. `npm run typecheck` și ESLint fără erori.

**Pentru un audit viitor (M5).** Fișierul `oncologie.html` e construit automat și comprimat; nu e
scris de mână în acea formă. Sursele sunt pe ramura `pas5-rescriere`: nucleul clinic în
`src/core` (TypeScript), interfața în `src/app`, programatorul în `src/scheduler` (inclus în fișier
ca text, pentru cadrul lui separat; de aici repetițiile din fișierul construit), seiful în
`src/vault/vault.js`. Construire: `npm ci`, apoi `npm run build` (sau `npm run release` pentru
pachet). Teste: `npm run test:core`, `npm run typecheck`, `npm run lint` și scripturile `test:*`
din `package.json` (descrise mai sus). Auditorul ar trebui să primească și sursele.

**Politica de conținut (L2).** `script-src 'unsafe-inline'` rămâne: toată aplicația e scrisă în
fișier, inclusiv programatorul din cadrul lui și butoanele cu cod atașat; amprentele (hash) ar
putea lăsa o pagină goală la o nepotrivire, fără eroare vizibilă. Riscul e redus de restul
politicii: `connect-src 'none'`, fără scripturi din afară, `base-uri 'none'` – un cod strecurat nu
ar putea trimite date în afară.
