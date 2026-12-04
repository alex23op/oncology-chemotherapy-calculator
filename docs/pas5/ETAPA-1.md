# Etapa 1 – Datele și motorul de calcul

Data: 2026-12-04. Etapa face parte din [planul de lucru](PLAN.md).

## Ce s-a făcut

Partea clinică a aplicației se află acum în cod sursă lizibil, în `src/core/` (descriere în [src/core/README.md](../../src/core/README.md)):

| Ce | Unde | Înainte (în `oncologie.html`) |
| --- | --- | --- |
| Datele de referință: 194 de regimuri, limitele pentru 33 de medicamente, regulile renale, medicamentele cu doză cumulativă, limitele și mesajele de validare, catalogul de îngrijiri suportive, solvenții PEV, toxicitățile, catalogul de analize | `src/core/data/*.json` | amestecate în cod |
| BSA, clearance, validarea pacientului, CNP | `patient.ts` | în ecranul Date pacient |
| Calculul dozelor, alertele renale, limitele, alegerea dozei, verificările dozei finale, mențiunea de pe fișă | `dose.ts` | în ecranul Calcul doze și în funcțiile adăugate în audit |
| Pasul „Calcul doze” fără interfață: legarea dozelor salvate de pacient, editarea dozei, proiecția dozelor cumulative, verificările la generarea fișei (în ordine), datele fișei | `doseStep.ts` | în interiorul ecranului |
| Intervalul ciclului, tipul de tratament, analizele, eticheta de protocol | `catalog.ts` | în calculator |
| Fișele salvate: construire, salvare, asociere cu programarea, ștergere | `sheets.ts` | **două copii**: calculator și programator |
| Dozele cumulative | `cumulative.ts` | **două copii**: calculator și programator |

Pentru fișele salvate și dozele cumulative există acum **o singură implementare**. Ecranele vor începe să o folosească în etapele 2 și 3. Până atunci, `oncologie.html` funcționează neschimbat, cu copiile lui vechi.

**Regulile renale sunt acum date, nu cod:** `renal-rules.json` conține pragurile pentru cisplatin, capecitabină, pemetrexed și topotecan. Tabelul completat de medic se trece direct în acest fișier. Un test verifică la fiecare modificare că datele sunt coerente:
- valorile sunt numere;
- fiecare medicament cu praguri are regulă renală în `drug-limits.json`;
- pragurile nu depășesc limita de clearance;
- factorii sunt între 0 și 1.

## Cum s-a verificat

Sunt trei niveluri de teste:

| Test | Ce face | Durată |
| --- | --- | --- |
| `npm run test:core` (86 de teste) | Compară codul nou cu fișierele de referință generate din versiunea actuală: 2.880 de cazuri de doze, toate limitele și regulile renale, valorile de la granița fiecărui prag, 800 de editări de doză, 1.347 de proiecții cumulative, 24 de scenarii de generare a fișei, fișele salvate, dozele cumulative (ambele copii vechi). Plus structura și coerența fișierelor de date. | câteva secunde |
| `npm run test:core:diff` | Rulează codul nou și versiunea actuală în același browser, pe date generate aleator: peste 100.000 de cazuri, inclusiv valori absurde, unități diferite și text în loc de numere. Compară și cu copiile din programator. Pică la orice diferență neprevăzută. Scris de verificatorul independent și preluat în proiect. | aproximativ 1 minut |
| `node tests/oracle/mutants.mjs` | Strică intenționat codul nou în 74 de locuri (cele propuse de verificator plus ale mele) și verifică dacă testele de mai sus prind fiecare greșeală. | câteva minute |

**Rezultat:**
- toate cele 86 de teste trec;
- testul diferențial nu găsește nicio diferență neprevăzută;
- din cele 74 de greșeli introduse intenționat, 71 sunt prinse, iar 3 nu schimbă nimic.

Cele 3 sunt modificări care, cu datele actuale, dau oricum același rezultat. Motivul e scris în `mutants.mjs` pentru fiecare.

## Verificarea independentă

Verificatorul a confirmat:
- datele din fișierele JSON sunt identice cu cele din aplicație;
- fiecare funcție corespunde originalului, linie cu linie;
- nicio diferență de doză sau de alertă pe peste 100.000 de cazuri aleatoare.

A găsit însă probleme, toate corectate:

| Problemă | Corectură |
| --- | --- |
| HIGH: testele nu prindeau 25 de greșeli reale. De exemplu: se lua cea mai veche fișă a unei programări, în loc de cea mai nouă; la 500 de fișe, fișa nouă se pierdea fără avertisment; fișele fără CNP nu se mai adunau la dozele cumulative. | Testul diferențial a fost preluat în proiect. Am adăugat cazuri de referință pentru fiecare greșeală. Rularea cu greșeli introduse intenționat face parte din proiect și se poate repeta oricând. |
| MEDIUM: lipsea din `src/core` o parte din logica pasului „Calcul doze” (verificările la generarea fișei, editarea dozei, proiecția cumulativă, datele fișei) | Mutată în `doseStep.ts`, cu referințe din versiunea actuală |
| MEDIUM: salvarea fișei putea șterge totuși fișa omonimului, printr-un ID refolosit | Corectat (D1b) |
| MEDIUM: fișierele de date nu erau validate | Test de structură și coerență |
| LOW: la clearance contraindicat, cu o doză infinită, ieșea NaN în loc de 0 | Corectat, identic cu originalul |
| LOW: funcțiile primeau 5–7 numere pe poziție (BSA și greutatea se puteau inversa) | Acum primesc un obiect `{ bsa, weight, age, crcl }` |

## Diferențe intenționate față de versiunea actuală

| # | Ce | De ce |
| --- | --- | --- |
| D1 (O6) | La salvarea unei fișe, fișa unui **omonim cu alt CNP** nu mai este ștearsă. Înlocuirea se face doar dacă numele e același **și** CNP-urile coincid sau unul lipsește. | Ștergerea afecta lista pentru farmacie și dozele cumulative ale omonimului. Testat explicit. |
| D1b | La regenerarea fișei, ID-ul refolosit ține cont de CNP, nu doar de nume. | Altfel, fișa omonimului ar fi fost suprascrisă pe altă cale. |
| D2 | Calculul pentru carboplatin nu mai scrie în consola browserului (doze, greutate, vârstă). | Date personale în consolă (punct LOW din audit). Nu schimbă nimic clinic. |
| D4 (O14) | În proiecția dozelor cumulative de la „Calcul doze”, bleomicina se numără în unități absolute, nu împărțită la suprafața corporală. | Decizie medicală (04.12.2026): aceeași unitate ca în programator și în dozele efectuate. Testat explicit (30 de unități rămân 30). |
| D3 | Dozele cumulative: când nu se dă CNP-ul, dar se dă programarea, CNP-ul se ia din fișa acelei programări, ca în programator. | O singură regulă pentru ambele părți. Calculatorul nu trimite niciodată programarea, deci pentru el nu se schimbă nimic. Comportamentul e verificat față de copia din programator. |

## Observații noi despre versiunea actuală (păstrate deocamdată)

| # | Observație | Propunere |
| --- | --- | --- |
| O14 | **Bleomicină în proiecția din calculator.** În proiecția dozelor cumulative afișată la „Calcul doze”, bleomicina e împărțită la suprafața corporală. De exemplu, la regimul `gu-101`, 30 unități apar ca aproximativ 15 „unități” planificate. Peste tot în rest, bleomicina se numără în unități absolute: în programator, în dozele efectuate și în cele anterioare. | **Decis (04.12.2026): unități absolute**, ca peste tot în aplicație. Corectat (D4). |
| O15 | **Volumul de solvent nu se poate schimba.** La regimurile cu mai multe volume posibile, verificarea concentrației folosește mereu primul volum, iar pe fișă volumul nu apare deloc. | De decis în etapa 2, la ecranul de doze. |
| O16 | **Numele medicamentelor.** Medicamentele apar pe ecran în engleză (cheile din date). Planul prevedea un nume afișat în română, separat de cheie. Nu e încă făcut. | Etapa 2. |
| O17 | **Numărul ciclului poate fi text** (de exemplu „2”). La excluderea ciclului curent din dozele cumulative, „2” nu este egal cu 2. | Etapa 2: numărul ciclului se salvează ca număr. |

## Ce urmează

Etapa 2: ecranele calculatorului, construite pe aceste module.
