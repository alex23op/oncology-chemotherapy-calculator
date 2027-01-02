# Decizii clinice – „Pas 3” (05.12.2026)

Sursa: tabelul „Pas 3 – valori clinice de confirmat”, completat de medic, și discuția din 05.12.2026.
Se aplică într-o etapă separată, înaintea etapei 2c. Fiecare valoare schimbată se trece în fișierele
de date cu data deciziei (`tests/original/limit-changes.json` pentru limite).

**Principiu:** aplicația nu blochează nicio doză și nu modifică singură nicio doză. Reducerile de mai
jos apar ca recomandări în avertismente; peste o limită apare avertismentul și confirmarea la
generarea fișei, ca acum.

## Reguli renale (clearance Cockcroft-Gault)

| Medicament | Regula |
|---|---|
| Cisplatină | Contraindicată sub 60 mL/min (înlocuiește regula de acum). De la ciclul 2, când creatinina ≥ 1,5 mg/dL: „Pentru repetarea curei: creatinina < 1,5 mg/dL și BUN < 25 mg/dL. Verificați.” Fără câmp pentru BUN. |
| Capecitabină | Contraindicată sub 30. La 30–50: schemele cu 1250 mg/m² – avertisment cu recomandarea de 75%; CAPEOX (1000 mg/m²) – avertisment de verificare, fără reducere recomandată. 51–80: fără ajustare. |
| Pemetrexed | Sub 45: „nerecomandat”, fără doză sugerată 0. |
| Topotecan i.v. | 20–39: 0,75 mg/m²/zi, 5 zile; sub 20: nerecomandat; de la 40 în sus: niciun avertisment renal. |
| Topotecan oral | 30–49: 1,9 mg/m²/zi, 5 zile; sub 30: fără doză stabilită. |
| Etopozid | Peste 50: 100%; 15–50: 75%; sub 15: verifică RCP. |
| Metotrexat | Sub 100 mg/m² (inclusiv monoterapia în mg/kg): contraindicat sub 30. 100 mg/m² și peste: contraindicat sub 60. |
| Bleomicină | 10–50: 75%; sub 10: 50%, la intervalele obișnuite. |
| Ciclofosfamidă | Sub 10: 50%; 10–50: avertismentul general. |
| Oxaliplatină | Contraindicată sub 30; 30–60: nimic (doza rămâne cea din schemă, de ex. 130 mg/m²). |
| Carboplatină | Plafonul GFR rămâne 125 mL/min. Sub 60: „risc crescut de mielosupresie severă”; sub 30: „contraindicată, cu excepția cazului în care beneficiul depășește riscul”. |
| Ifosfamidă, gemcitabină | Avertismentul general sub 50 mL/min. |
| Avertismentul general | Rămâne la 50 mL/min, cu excepțiile „-mab/-cept” de acum. |

## Limite de doză

- Limitele de acum rămân praguri de avertisment pentru toate medicamentele (inclusiv cele 22 de
  citostatice notate „fără limite impuse” și cele 61 fără limită, ca acum).
- Paclitaxel 200 mg/m² la 3 săptămâni (decis anterior); irinotecan, pembrolizumab, gemcitabină: neschimbate.
- Metotrexat: limita = plafonul categoriei dozei din schemă (monoterapia în mg/kg → 100 mg/m²;
  EMA-CO, EMA/EP 300 mg/m² → 1000 mg/m²).
- Ciclofosfamidă: 800 mg/m² (600 până pe 02.01.2027).
- Topotecan: avertisment peste 4 mg/m², la ambele căi.
- Cetuximab: 400 mg/m² (varianta săptămânală); 500 mg/m² pentru varianta la 2 săptămâni.
- Carboplatină: avertisment și peste 1000 mg doză totală.
- Bevacizumab: avertisment peste 15 mg/kg și peste 1500 mg doză totală.
- Dozele cumulative și concentrația maximă de paclitaxel: neschimbate.

## Scheme

- **Topotecan:** două scheme separate, i.v. (1,5 mg/m², zilele 1–5, la 21 de zile; păstrează
  identificatorul de acum) și oral (2,3 mg/m², zilele 1–5, la 21 de zile; identificator nou).
- **Pembrolizumab:** la schema „200 mg la 21 de zile sau 400 mg la 42 de zile”, alegerea dozei la
  „Calcul doze”; la 400 mg, ciclul următor se propune la 42 de zile.
- **Trastuzumab:** la toate schemele, 8 mg/kg la ciclul 1, 6 mg/kg de la ciclul 2; medicul poate alege
  altfel (de ex. încărcare făcută în alt centru).
- **Cetuximab:** alegerea variantei la „Calcul doze”.
  - Varianta săptămânală: ziua 1 – 400 mg/m² la ciclul 1, 250 mg/m² de la ciclul 2; zilele 8 (și 15 la
    schemele de 21 de zile) – 250 mg/m². Schemele săptămânale (cetuximab singur, encorafenib, sotorasib,
    adagrasib): 400 la ciclul 1, 250 de la ciclul 2.
  - Varianta la 2 săptămâni (schemele la 14 zile): 500 mg/m² în ziua 1, fără zilele 8/15.
  - Medicul poate schimba oricând încărcarea cu întreținerea; doza recomandată se confirmă cu un
    clic, ca până acum.
  - Schemele EXTREME (ORL, 21 de zile, cu carboplatină sau cisplatină): și zilele 8 și 15, 250 mg/m².
  - „Paclitaxel d1,8,15 + Cetuximab d1,15” (28 de zile): cetuximab 500 mg/m² în zilele 1 și 15
    (echivalentul administrării la 14 zile), fără încărcare.

## Zilele 8 și 15 de cetuximab

- **Fișa zilei 1** cuprinde doar dozele zilei 1.
- **Fișele zilelor 8 și 15** se generează odată cu fișa zilei 1, fiecare pe pagina ei, în același Word.
  Fiecare conține: antetul obișnuit (pacient, CNP, schema, „Ciclul X, ziua 8”, BSA, greutate),
  cetuximab 250 mg/m² cu doza în mg, solventul și durata, premedicația zilei și semnăturile.
- **Programatorul** propune vizitele din zilele 8 și 15, „de confirmat”, cu durata cetuximabului
  (nu a ciclului). Lista pentru farmacie primește cetuximab 250 mg/m² (în mg) la aceste vizite.
- **Premedicația** se alege la pasul 3, separat pentru ziua 1, ziua 8 și ziua 15:
  - comutator „Ziua 1 · Ziua 8 · Ziua 15”, doar la schemele cu cetuximab săptămânal; ziua 15 doar la
    schemele de 21 de zile;
  - zilele 8 și 15 pornesc goale; butoane „Copiază de la ziua 1” și „Copiază de la ziua 8”;
    nimic precompletat; ziua 15 se completează separat;
  - riscul emetogen se calculează pe zi;
  - o zi fără premedicație cere confirmare la generare.

Varianta de generare (toate fișele odată, cu datele din ziua 1) e cea pentru versiunea alpha; se poate
schimba după testare.

## Completări (05.12.2026, seara)

1. **Dozele de cetuximab din zilele 8/15** se pot modifica (butonul „Editează”), ca orice doză.
   Precompletat: 250 mg/m² × suprafața corporală. Dacă doza din ziua 1 e redusă, iar o zi 8/15 a
   rămas la doza calculată, apare un avertisment. Creșterea peste doza calculată dă avertisment.
   Fișa zilei arată doza calculată și doza modificată; farmacia primește doza modificată.
2. **Clearance sub 50 mL/min:** metotrexat sub 100 mg/m² (și monoterapia în mg/kg) la 30–49 și
   pemetrexed la 45–49 primesc „clearance sub 50 mL/min: verifică RCP/protocolul pentru ajustarea
   dozei”.
3. **Pragurile:** orice valoare sub prag intră în bandă (de exemplu 29,6 mL/min este „sub 30”).
   Se compară valoarea exactă; benzile „până la 50” includ 50 (50,6 nu mai intră). Mesajele arată
   clearance-ul trunchiat la o zecimală (49,96 apare 49,9). Avertismentul pentru zilele 8/15 apare
   de la o reducere de 1% a dozei din ziua 1; o doză 8/15 lipsă oprește generarea, iar o doză 8/15
   peste limită cere confirmare, ca la ziua 1.
4. **Paclitaxel + cetuximab (00696a, 28 de zile):** ciclul 2 începe în ziua 29. Ziua 8 (paclitaxel
   80 mg/m²) și ziua 15 (paclitaxel 80 mg/m² + cetuximab 500 mg/m²) au fișe separate, pe pagini
   diferite, și vizite propuse „de confirmat” în programator. Fișa zilei 1 are doar ziua 1.
   Durata vizitei: suma administrărilor zilei (ziua 8: 60 de minute; ziua 15: 60 + 60 = 120).
   Premedicația zilelor 8/15 pornește goală, ca la celelalte scheme.

## Etapa 3 (06.12.2026)

1. **O2:** dozele dintr-o fișă legată de programare, dar pe alt nume, nu se adună (nici la curele
   efectuate, nici la cele planificate). Excepție confirmată: dacă fișa are același CNP ca
   pacientul, se adună („probabil e greșeală la scrierea numelui”).
2. **O4 și versiunea actuală:** fișierele versiunii actuale nu se vor combina cu cele ale versiunii
   noi. Copia dozelor anterioare pe nume rămâne totuși, doar pentru o eventuală întoarcere la
   versiunea actuală (regula 6); versiunea nouă nu o folosește la calcul.

## Etapa 5 (06.12.2026)

1. **Traducerile, partea 2:** verificate de utilizator (14 corecturi), aceeași regulă aplicată la 11
   descrieri asemănătoare; „În cancerul mamar metastatic triplu negativ sau cu mutație BRCA”
   (observația verificării independente, aprobată). Detalii în ETAPA-5.md.
2. **Studiile citate în descrierile schemelor** (verificate toate cele 34, în surse):
   - `esmo-lung-001` (amivantamab + carboplatin + pemetrexed): MARIPOSA-2 → **PAPILLON**;
   - `gi-006` (nivolumab + mFOLFOX6): CheckMate 648 → **CheckMate 649** (adenocarcinom gastric, de
     joncțiune eso-gastrică sau esofagian);
   - `nccn-gu-001` (enfortumab vedotin + pembrolizumab): EV-302 a inclus pacienți **indiferent de
     eligibilitatea pentru cisplatin**;
   - `nccn-lung-met-003` (pembrolizumab, PD-L1 ≥50%): **KEYNOTE-024/042**;
   - `nccn-gu-201` (darolutamidă + docetaxel + ADT): ARASENS, **fără „risc înalt”**.
3. **Amivantamab după PAPILLON și prospectul Rybrevant** (`esmo-lung-001`): doza „1050-1400 mg”
   (monoterapie/MARIPOSA-2, la 2 săptămâni) înlocuită cu variante alese de medic:
   - ciclul 1: **350 mg în ziua 1**, restul în **ziua 2, pe fișă separată** (1050 mg sub 80 kg,
     1400 mg de la 80 kg), apoi 1400 mg (1750 mg de la 80 kg) în zilele 8 și 15, fiecare cu fișa ei;
   - ciclul 2: 1400 mg (1750 mg) în ziua 1;
   - din ciclul 3: 1750 mg (2100 mg) la 3 săptămâni.
   **Durata pe zile**, din ritmurile prospectului pentru o pungă de 250 mL: ziua 1 – 240 min, ziua 2 –
   340 min (sub 80 kg) / 360 min (de la 80 kg), ziua 8 – 230 min, ziua 15 – 175 min, apoi 120 min.
   **Diluare 250 mL** (era 500 mL). **Avertisment** (pe ecran și confirmare la generarea fișei) când
   varianta aleasă nu se potrivește cu greutatea (pragul de 80 kg intră în varianta „de la 80 kg”)
   sau cu ciclul. Programul: carboplatin 4 cicluri, apoi întreținere cu amivantamab + pemetrexed.
   Calculul zilelor suplimentare ține acum cont de unitate (pe m², pe kg sau fixă) și de doza
   proprie a fiecărei zile. Forma veche e păstrată în `regimen-changes.json`.
   Rămân de decis de medic (semnalate de verificare): premedicația pentru amivantamab (prospectul
   cere antihistaminic și paracetamol înainte de fiecare doză, glucocorticoid la prima) – aplicația
   o lasă la alegerea medicului, ca pentru toate schemele (decizia din 04.12.2026).
   **Ordinea ca în RCP** (corectată la cererea utilizatorului, 06.12.2026, seara): pemetrexed,
   carboplatin, apoi amivantamab, ultimul pe listă și pe fișă.

## Etapa 6 (06.12.2026, auditul final)

1. **Dozele cumulative numără fiecare administrare din ciclu**: bleomicina din BEP (`gu-101`, 30 de
   unități în zilele 2, 9 și 16) se adună de 3 ori pe ciclu (90 de unități; 4 cicluri = 360, nu 120,
   față de limita de 400). Singura schemă cu un medicament cumulativ pe mai multe zile.
2. **Unitățile pe fișă (tipărită și Word)**: bleomicina în „unități” (era „30 mg”); dozele pe zi
   (5-FU în mg/m²/zi, 7 scheme) apar ca „mg/m²/zi” și „mg/zi”.
3. **Avertismentele** „variantă nepotrivită cu greutatea sau ciclul” și „ziua 1 redusă, zilele 8/15
   nu” rămân doar pe ecran și în confirmarea de la generare (nu și pe fișă).

## Auditul terț (06.12.2026)

Principiul utilizatorului: medicul are decizia finală și controlul asupra dozelor; aplicația doar
sugerează și avertizează (avertismente și confirmări, nu blocări). Fiecare punct a fost decis separat.

1. **C1 – fișele curelor efectuate nu se mai șterg**: nici prin limita de 500 de fișe, nici prin
   butoanele „Șterge fișele mai vechi de 30 de zile” și „Șterge toate celelalte fișe”, nici la
   import, nici la regenerarea unui ciclu (fișele zilelor 8/15). Din ele se adună dozele cumulative.
   Versiunea veche, dacă e folosită la întoarcere, păstrează doar ultimele 500 de fișe (regula ei).
   O cură efectuată fără fișă apare marcat: „⚠ Total incomplet” (în calculator și în programator).
   Istoricul crește: la 70% din spațiul browserului aplicația afișează un avertisment, o dată pe
   sesiune (Export și curățenie planificată, estimat peste 1–3 ani).
2. **H1 – unitatea creatininei**: peste 20 mg/dL (probabil µmol/L) sau sub 15 µmol/L (probabil
   mg/dL): avertisment roșu în „Date pacient” (și la deschiderea unui pacient salvat) și confirmare
   la generarea fișei.
3. **H2 – mai multe antracicline diferite** la același pacient: mesaj („toxicitatea cardiacă se
   adună; evaluați doza cumulată totală”); mitoxantrona e numărată în grup. Limitele rămân
   separate, fără factori de echivalență.
4. **H3 – suprafața corporală**: nu mai e tăiată la 0,3–3,5 m² (tăierea schimba doza fără să se
   vadă). În afara intervalului: avertisment roșu și confirmare la generare. Plafonul este 2,0 m²
   peste tot: comutatorul, mesajele (înainte spuneau 2,2) și fișa, care arată și suprafața calculată
   („2.00 m² (plafon 2.0 m²; calculată 2.30 m²)”).
5. **H4 – stocarea în localStorage**: rămâne; se revine dacă apare avertismentul de spațiu sau dacă
   aplicația devine lentă.
6. **H5 – erorile neașteptate nu mai sunt ascunse**: lista „De programat / de verificat” din
   programator arată un mesaj roșu dacă nu poate fi afișată; o eroare la verificarea datelor
   pacientului apare ca mesaj în română (înlocuiește „Validation error occurred”, L4) și cere
   confirmare la generare, fără blocare.
7. **Rămân neschimbate** (decizia utilizatorului): M1, M2, M3, M4, M6 (fișa are deja semnăturile
   medicului, asistentului și farmacistului; fără versiune pe fișă), L1, L3 (CNP-ul complet în
   numele fișierului Word), L5. M5 și L2: doar documentate (ETAPA-6.md).

## Verificarea schemelor, release 1 (07.12.2026)

Detaliile, schemă cu schemă: [ETAPA-VERIFICARE-SCHEME.md](ETAPA-VERIFICARE-SCHEME.md).

1. **117 scheme corectate** după tabelul „Verificare scheme” (doze, unități, intervale, diluții,
   durate, note, descrieri, ordinea pe fișă). Carboplatina în 60 de minute peste tot.
2. **Doza maximă din RCP** (tisotumab 200 mg, enfortumab 125 mg, dactinomicină 2 mg,
   trifluridină/tipiracil 80 mg) și **capecitabina** (doza pe priză × 2 față de 2500 mg/m²/zi):
   avertismente, ca celelalte limite.
3. **„Fișă nouă”**: șterge tot ce ține de fișa curentă (pacient, schemă, premedicație, doze), după
   confirmare; pacienții salvați și programările rămân.
4. **„Nu se administrează”**: medicamentul omis, după confirmare, nu apare deloc pe fișă și nu
   blochează generarea.
5. **Completare (08.12.2026)**: Mayo (5-FU, leucovorin) și cisplatina din BEP/EP/VeIP în mg/m²/zi;
   paclitaxelul înaintea carboplatinei în cele două scheme de plămân cu nivolumab.
6. **Limita pe totalul ciclului (08.12.2026)** la cisplatină și etopozid: doza × administrările din
   ciclu („Days 1-5” → 5). Etopozidul din BEP/EP și ifosfamida din VeIP în mg/m²/zi (mesna rămâne pe
   priză). Unitățile apar în română și în interfață („mg/m²/zi”, „unități”).
7. **Ifosfamidă (08.12.2026)**: limita 6000 mg/m² pe ciclu (de la 5000), comparată cu totalul
   ciclului. Etopozidul din schemele SCLC (zilele 1–3) și din EMA-CO (zilele 1–2) în mg/m²/zi.

## Verificarea schemelor, release 2 (09.12.2026)

Detaliile: [ETAPA-VERIFICARE-SCHEME-R2.md](ETAPA-VERIFICARE-SCHEME-R2.md).

1. **Fazele schemelor**: 23 de scheme pe faze (cele 4 AC-T și 19 cu întreținere sau fază adjuvantă); faza se
   propune după ciclu, medicul o poate schimba.
2. **Fișe separate pentru zilele 8/15** la gemcitabină, carboplatină, paclitaxel săptămânal,
   sacituzumab, enfortumab, bleomicină, nab-paclitaxel; Roswell Park săptămânal (ciclu de 56 de zile);
   EMA-CO și EMA/EP la 14 zile, cu CO/EP doar în ziua 8.
3. **KEYNOTE-355**: o schemă la 28 de zile; pembrolizumab la 21 de zile, ales pe zile de medic.
4. **CheckMate 9LA**: ipilimumab la 6 săptămâni (ciclurile impare).
5. **Scheme noi**: TCAP + bevacizumab, lurbinectedină + atezolizumab, CAP (NCCP 00615), KEYNOTE-B96
   cu și fără bevacizumab, VIP, FOLFOXIRI cu și fără bevacizumab.
6. **Scheme ascunse**: dublurile de la plămân, sacituzumab urotelial, pembrolizumab + chimioterapie
   (ovar, înlocuită cu KEYNOTE-B96).

## Premedicația: observațiile pe PEV (09.12.2026)

Cererea medicului: la premedicație nu mai există căsuța „Note utilizator” la fiecare medicament;
rămâne o singură căsuță „Observații” pe PEV. Pe fișă (tipărită și Word), coloana „Observații” are o
singură căsuță pe PEV, întinsă pe medicamentele lui, cu ce a scris medicul; dacă nu a scris nimic,
căsuța e goală (nu mai apar texte implicite ca „30 min înainte de chimioterapie”). Premedicația din
afara PEV-urilor are o căsuță comună („Fără PEV”). Un PEV nu se rupe între pagini.
Cod: `src/core/sheetView.ts` (premedRows), `TreatmentSheet.tsx`, `treatmentDocx.ts`, `SupportiveSelection.tsx`.

## Vârsta și sexul din CNP (10.12.2026)

Cererea medicului („De acord cu ambele”): vârsta și sexul se completează din CNP.
- Doar CNP valid (cifra de control). Prima cifră 1/2 → anii 1900, 3/4 → 1800, 5/6 → 2000; impar =
  masculin. 7/8/9 (rezidenți străini) → nu se completează nimic.
- Vârsta = ani împliniți la data tratamentului (sau azi, dacă nu e aleasă). Se completează doar
  câmpurile goale; dacă medicul a scris altă valoare, rămâne a lui și apare un avertisment
  (`age-cnp-mismatch`, `sex-cnp-mismatch`). La pasul 5, dacă data tratamentului schimbă vârsta din
  CNP față de cea de la pasul 1, avertisment sub dată (`age-cnp-date-mismatch`).
- Pacient salvat ales din căutare: vârsta se recalculează din CNP la data de azi (înlocuiește vârsta
  salvată, care poate fi veche); sexul salvat rămâne, iar dacă lipsește se ia din CNP.
- Nimic nu e blocat; medicul poate modifica oricând vârsta și sexul.
Cod: `src/core/patient.ts` (cnpBirthInfo, ageOn, cnpAgeOn), `PatientForm.tsx`, `PatientSearch.tsx`,
`TreatmentDetails.tsx`. Teste: `cnp-age.test.ts`, `tests/app/release2.mjs` (CNP).

## Auditul extern (13.12.2026)

Auditul extern al ramurii `pas5-rescriere` (commitul 784c563). Toate constatările au fost verificate în
cod. Corectate:

1. **C1, medicamente doar în unele cicluri**: pertuzumab 840 mg doar în ciclul 1, apoi 420 mg
   (`gi-colorectal-036`, forma încărcare/întreținere); tremelimumab doar în ciclul 1 (`gi-018`, câmpul
   nou `onlyCycles`); goserelin 10,8 mg la 12 săptămâni = la fiecare al 4-lea ciclu de 21 de zile
   (`nccn-gu-201`, `everyNthCycle: 4`). În celelalte cicluri medicamentul apare „Nu se administrează”;
   medicul îl poate debifa.
2. **C2, fișa veche**: fișa de la pasul 6 nu se mai tipărește și nu se mai salvează dacă, după
   generare, s-au schimbat datele pacientului folosite la doze (BSA, greutate, vârstă, clearance,
   creatinină) sau dozele de la pasul 4 (alegeri, doze salvate, volume, „Nu se administrează”).
   Mesaj: „Generați din nou fișa”. Dozele altui ciclu nu contează (schimbarea ciclului are regula
   O17: doar la schemele cu doze dependente de ciclu). O fișă generată în timpul editării dozelor
   salvează ciorna ca doze salvate. Cod: `sheetBasis`, `sheetBasisChanged` în `doseStep.ts`,
   `Calculator.tsx`.
3. **M1, creatinina minimă în Calvert** (decizia medicului): sub 0,7 mg/dL, avertisment cu clearance-ul
   și doza recalculate la 0,7 mg/dL. Doza propusă rămâne cea calculată.
4. **M2, M4, limitele pe zi** (decizia medicului): 5-FU în mg/m²/zi (perfuzie pe mai multe zile, fără
   bolus) peste 1200 mg/m²/zi; topotecan i.v. zilnic (zilele 1–5) peste 1,5 mg/m²/zi. Limita de
   4 mg/m² rămâne pentru topotecanul săptămânal. FLOT (2600 mg/m² în 24 h) și 5-FU 2400 mg/m² în 46 h
   nu intră sub limita pe zi.
5. **M3, paclitaxel săptămânal**: recunoscut după zilele medicamentului (1, 8, 15…), nu după textul
   schemei; limita la 14 zile devine 200 mg/m² (era 80; dose-dense = 175 mg/m²). La fel
   nab-paclitaxelul (RCP Abraxane): în zilele 1, 8, 15 limita săptămânală de 125 mg/m², nu 260.
6. **M7, bleomicina**: rămâne regula RCP-ului european (Bleomycin, emc/CIMA): GFR 10–50 mL/min → 75%,
   sub 10 → 50%. Treptele propuse de audit (70/60/55/45/40%) sunt din eticheta americană (FDA);
   medicul a cerut „conform RCP” (13.12.2026).
7. **M8, zilele lipsă**: bevacizumab în ziua 15 (`gi-colorectal-031`); fulvestrant în zilele 1 și 15
   doar în ciclul 1 (`breast-palbociclib-fulv`, pe faze); paclitaxel săptămânal (`paclitaxel-weekly-met`):
   ciclu de 28 de zile cu fișe pentru zilele 8 și 15; dostarlimab (`gi-colorectal-034`) pe faze:
   500 mg la 21 de zile × 4, apoi 1000 mg la 42 de zile.
   Metotrexat 50 mg i.m. (Charing Cross, `nccn-gtn-001`): fișe și vizite și pentru zilele 3, 5, 7.
8. **M9**: numele `00723a` spune AUC4, ca doza.
9. **M10**: CNP-ul salvat la alt nume – avertisment la pasul 1; „Salvează” cere confirmare; la
   generarea fișei, pacientul nu se mai înlocuiește în listă fără confirmare.
10. **Minore**: CNP-urile cu codul de județ 47 și 48 sunt valide; sexul „F” din datele vechi e feminin
    în Cockcroft-Gault; nota BEP spune că 270 de unități e totalul a 3 cicluri (limita: 400); mesaj
    când lista plină (2000) scoate pacienți.

Neimplementate (medicul nu a răspuns la întrebare): confirmarea la generare pentru contraindicațiile renale și depășirea
dozei cumulative (M5), avertismentul pentru fișele neadunate la dozele cumulative (M6), câmpurile
hepatice (M11). Rămân cum erau. Neschimbate: unitatea „mg” pe fișă (minoră), doza cumulativă de
cisplatină (doar observație).
Teste: `src/core/__tests__/audit-extern.test.ts`, `tests/app/audit-extern.mjs`.

## Solventul la administrarea orală și i.m. (14.12.2026)

Cererea medicului: „La medicație orală sau i.m. să scoatem solventul.” Pe fișele generate de acum
(fișa zilei 1, fișele zilelor 8/15…, Word, înregistrarea salvată), medicamentele cu calea PO/oral sau
IM nu mai au solvent (coloana arată „–”). La fel s.c. (SC/SQ), la cererea din aceeași zi („Da,
scoate și la subcutanate”). Calea mixtă „IM/IV” rămâne neschimbată. Fișele
salvate înainte rămân cum au fost tipărite. Cod: `NO_SOLVENT_ROUTE`, `sheetSolvent` în `doseStep.ts`.

## Auditul 2 (cerut pe 14.12.2026, corectat pe 23.12.2026)

Cererea medicului: „Vreau să refaci auditul […] Caută erori care pot apărea în utilizarea zilnică”, apoi
„Începe corecturile”. Regula rămâne: aplicația sugerează și avertizează, medicul hotărăște.

**Grave**
1. **Alt pacient în formular.** La alegerea din căutare, la „Fișă nouă” și la deschiderea din altă
   programare, schema, premedicația, dozele și fișa pacientului dinainte se golesc. La un CNP valid
   diferit tastat peste cel vechi (sau la alt nume după tipărire) aplicația întreabă dacă e alt pacient.
2. **Fișa legată de programarea altui pacient.** O legătură din programator pornește cu formular curat
   (sau cu datele aceluiași pacient); un formular început și negenerat nu se golește fără întrebare.
3. **Fișa unei cure efectuate.** Regenerarea peste ea cere confirmare; schimbarea ciclului la pasul 5
   mută fișa (cea înlocuită pe drum se pune la loc) și nu suprascrie o cură efectuată.
4. **Schema reluată.** Două fișe cu același pacient, schemă și ciclu sunt ale aceleiași cure doar la cel
   mult 10 zile distanță (`SAME_CURE_DAYS`); altfel ambele rămân și se adună la doza cumulativă.
5. **Virgula zecimală** se acceptă în toate câmpurile numerice, indiferent de limba browserului
   (`DecimalInput`, `normalizeDecimal`). Avertismentele renale apar și la pasul 1.
6. **Data ciclului următor** se recalculează când se schimbă varianta sau faza; o dată aleasă de medic
   rămâne (`nextCycleManual`).
7. **Lista pentru farmacie** nu mai arată dozele unei fișe vechi (peste 10 zile de programare): spune
   „Fișă nesalvată” și data fișei vechi.

**Importante**: spațiul în nume și F.O.; fișa învechită și la schimbarea numelui, CNP-ului, F.O. sau
premedicației; modificările dozelor de la alt ciclu se anunță și se pot aplica cu un buton; pacientul
salvat fără fișă începe la ciclul 1; cura redeschisă din programare păstrează ciclul și data ei;
fișa zilelor 8/15 are data vizitei propuse; „Revino” anulează doar modificarea proprie; dozele
anterioare, limitele și zilele blocate au momentul modificării, iar la combinare rămâne valoarea mai
nouă (câmpul `T` din fișierul de date; versiunile vechi îl ignoră); „Anulează” în formularul
programării; „Toate ciclurile” sare peste ciclurile deja programate; propunerea ștearsă nu reapare;
premedicația din PEV ajunge pe lista pentru farmacie.

**Minore**: „Majorare” la dozele crescute; F5 oferă imediat reluarea formularului; lista pentru farmacie
în română; propunerile sar peste sărbătorile legale (Paștele ortodox calculat), iar programarea manuală
într-o astfel de zi cere confirmare; „Tipărește ziua” arată propunerile „de confirmat”; editarea unei
programări cu protocol necatalogat păstrează schema.

**După verificarea independentă** (două runde, 23.12.2026): fișa unei cure efectuate și vizitele ei din
zilele 8/15 nu se mută la alt ciclu; o fișă se leagă de programare doar la ciclul programării; CNP-ul
corectat mută fișa, nu lasă la farmacie dozele vechi; la omonimi formularul pornește gol; o programare
mutată cu peste 10 zile sau o fișă mai nouă dau avertisment pe lista pentru farmacie; curele al căror
istoric a fost suprascris de versiunile vechi apar ca „Total incomplet”; formularul reluat nu mai
rescrie fișa și propunerea. „Revino” nu se mai oferă după combinarea cu fișierul (ar șterge și
programările colegilor); rămâne copia de siguranță. Schimbarea parolei nu mai blochează uneori și
fereastra în care s-a făcut.

Neschimbat: fișa arată data teoretică a ciclului următor (ex. 25.12), chiar dacă propunerea e pe prima
zi lucrătoare liberă (28.12).

Teste: `src/core/__tests__/audit2.test.ts`, `tests/app/audit2.mjs`.

## Răspunsuri ale medicului (23.12.2026, seara)

1. **Ziua 2 în weekend**: avertisment la pasul 5 pentru orice zi de administrare de după ziua 1 (fără
   medicația orală și fără infuzorul de 46–48 h) care cade în weekend sau de sărbătoare, cu data și
   medicamentul. Nu se mută nimic singur pe fișă. Cod: `src/core/offDays.ts`.
2. **Data ciclului următor** pe fișă rămâne cea teoretică, după intervalul schemei; medicul hotărăște.
3. **Selpercatinib sub 50 kg** (26.12.2026): avertisment cu doza sugerată de 120 mg de două ori pe zi
   (RCP Retsevmo, 4.2). Doza din schemă (160 mg) nu se schimbă singură; generarea cu peste 120 mg cere
   confirmare. Câmpul `weightDose` în `regimens.json`.

## Foaia „Decizii” (26.12.2026)

Deciziile medicului din foaia „Verificarea schemelor Onco-Cal”, fila „Decizii”, cu răspunsurile la
întrebările din aceeași zi. Motivul fiecărei schimbări e și în `regimen-changes.json`.

1. **SCLC limitat**: două scheme fixe, cisplatină 75 + etopozid 100 mg/m² (NCCP 00279) și 60 + 120.
2. **Ovar, prima linie** (`nccn-ovarian-001`): bevacizumab din ciclul 2; în ciclul 1 e „neprevăzut”, medicul îl poate activa.
3. **EMA/EP**: notă, G-CSF probabil necesar (NCCP 00264).
4. **EMA-CO pentru metastaze cerebrale** (nouă, `gyn-gtn-emaco-cns`): metotrexat 1000 mg/m² în 24 h; acid
   folinic varianta A: 15 mg la 8 ore × 9 doze, de la 32 h (Gynecol Oncol Rep 2017;20:97–99). Volumul
   de diluție nu apare în sursă, deci nu e completat.
5. **FLOT + durvalumab**: adăugată pe 27.12.2026 (mai jos).
6. **Metotrexat 8 zile**: 50 mg fix (NCCP 00246, acid folinic la 24 h) și, nouă, 1 mg/kg
   (`gyn-gtn-mtx-1mgkg`, acid folinic 15 mg la 30 h).
8. **Toripalimab colorectal**: 240 mg la 21 de zile și, nouă, 3 mg/kg la 14 zile. Fără indicație colorectală în UE.
9. **CAPEOX + panitumumab**: rămâne 9 mg/kg la 21 de zile, cu notă. 10. **FOLFOXIRI**: neschimbată.
11. **TCAP + bevacizumab**: rămâne 15 mg/kg la 21 de zile, cu notă despre doza din studiu.
12. **IROX**: „doar când nu se poate administra 5-FU”. 13. **Mayo**: neschimbată.
14. **Trastuzumab + lapatinib**, 15. **sotorasib + cetuximab**, 16. **tislelizumab HCC**, 17. **cemiplimab
    colorectal**, 18. **dactinomicină puls**, 19. **docetaxel + ramucirumab**: doar note și descrieri.

Teste: `src/core/__tests__/decizii-26-12.test.ts`, `DECIZII` în `tests/app/audit2.mjs`.

**Găsite la verificarea independentă și corectate (26.12.2026):** vizitele din zilele 2–7 rămân la data
teoretică și în weekend (la metotrexat, ziua 3 mutată luni ajungea la 24 h de ziua 5), cu avertismentul
de la pasul 5; un formular salvat cu versiunea dinainte se calculează cu schema actuală; „Propune
următoarea” păstrează legătura cu schema redenumită.

## Răspunsurile din 27.12.2026

- **FLOT + durvalumab** (nouă, `gi-gastric-flot-durvalumab`; RCP Imfinzi 4.2, MATTERHORN): durvalumab 1500 mg
  în ziua 1, înaintea chimioterapiei, FLOT în zilele 1 și 15, la 28 de zile; ciclurile 1–2 înainte de operație,
  3–4 după, 5–14 durvalumab singur. Prima perfuzie 60 min, apoi 30 min. La 30 kg sau mai puțin: avertisment
  cu 20 mg/kg; doza din schemă nu se schimbă singură. Oxaliplatina în glucoză 5%. Perfuzia de 5-FU de 24 h nu intră în durata vizitei.
- **Dactinomicină puls** (`esmo-gtn-004`): rămâne descrierea actuală (rezistență la metotrexat, ESMO); nota NCCN s-a scos.
- **EMA-CO pentru metastaze cerebrale**: vincristină 1 mg/m², cu nota „Interval 0,8–1 mg/m²; maximum 2 mg”.
- **Solventul:** oxaliplatina (19 scheme) și trastuzumab deruxtecan (2 scheme) apăreau pe fișă în NaCl 0,9%, fiindcă
  schemele nu aveau `availableSolvents`. Acum toate au glucoză 5%; testul verifică toate schemele.
- **EMA-CO pentru metastaze cerebrale:** metotrexatul în 1000 mL NaCl 0,9%; nota despre hidratare, alcalinizare și
  monitorizare, confirmată de medic.

### Verificarea solvenților (27.12.2026)

52 de medicamente i.v., comparate cu tabelul BC Cancer (17.02.2026) și, la unele, cu RCP-ul. Niciun alt solvent interzis.
Deciziile medicului:

- **Carboplatină:** glucoză 5% în toate schemele.
- **Metotrexat, EMA-CO și EMA/EP** (`nccn-gtn-002`, `gyn-gtn-emaco-cns`, `nccn-gtn-003`): NaCl 0,9% 1000 mL, scris pe fișă.
- **Ipilimumab** (`nccn-lung-met-002`, `gi-colorectal-033`): 250 mL, scris pe fișă; medicul poate alege 100 sau 50 mL. RCP: 1–4 mg/mL
  (la 80 mg în 250 mL: 0,32 mg/mL), arătat medicului.
- **Topotecan i.v.:** rămâne 250 mL, scris pe fișă. **Paclitaxel:** rămâne 500 mL. **Nab-paclitaxel:** neschimbat.

### Confirmări și cure nemarcate (27.12.2026; M5 și M6 din al doilea audit)

- **Confirmare la generarea fișei:** când un medicament administrat este contraindicat renal după regulile aplicației
  sau când doza cumulativă trece de limită (și dacă trece abia cu dozele curelor nemarcate). Medicul poate continua.
- **Cure trecute nemarcate „efectuat”:** cele cu fișă care are antracicline, oxaliplatină, bleomicină sau mitomicină apar
  la dozele cumulative, în calculator și în programator, cu data și doza; nu se adună. Nu apar curele anulate,
  amânate sau mutate la o dată care nu a trecut.
- **Fișa unei cure trecute, nemarcate, cu medicamente cumulative** rămâne când se generează altă cură cu același ciclu
  (la peste 10 zile), și când calculatorul se deschide din programarea ei; se înlocuiește dacă programarea a fost
  mutată, anulată sau amânată. Nu se scoate la limita de 500 de fișe; ștergerea manuală anunță câte se pierd.
- **Schemă reluată cu cure vechi nemarcate:** programările mai vechi cu peste 10 zile nu mai blochează ciclul nou și
  vizitele din zilele 8/15; fișa zilei 8 nu mai preia data veche.
- **O programare cu două fișe la date diferite** le arată pe amândouă; „Efectuat” întreabă și adună fișa cea mai apropiată
  de data programării.
- **Funcția hepatică (M11):** medicul a decis să nu se adauge câmpuri.

### Verificarea dozelor după RCP, tranșa 1 (27.12.2026)

- **Talazoparib + enzalutamidă:** avertisment cu doza din RCP Talzenna: 0,35 mg la clearance 30–59, 0,25 mg la 15–29.
- **Bleomicină, vârsta** (RCP emc): avertisment când doza totală trece de 300 de unități la 60–69 de ani, 200 la 70–79 și
  100 de la 80 de ani; de la 80 de ani și peste 15 unități pe săptămână. Limita de 400 rămâne; fără confirmare la generare.
- (Pentru olaparib, înlocuită de decizia din 29.12.2026, vezi sfârșitul.) **Olaparib, ribociclib, vandetanib, lenvatinib, trifluridină/tipiracil** la insuficiență renală: rămâne avertismentul general,
  fără propunere de doză (decizia medicului).
- **Fără indicație în UE** (în descrierea schemei, tranșa 2): lurbinectedin singur (`nccn-sclc-2l-002`), sotorasib colorectal
  (`gi-colorectal-040`, `-061`), tucatinib colorectal (`gi-colorectal-057`).

### Verificarea dozelor după RCP, tranșele 3 și 4 (27.12.2026)

- **Durvalumab, greutate mică** (RCP Imfinzi): avertisment cu 20 mg/kg la cel mult 30 kg (`gi-018`, `nccn-sclc-ext-002`), respectiv
  cel mult 36 kg la căile biliare (`gi-014`). Doza din schemă nu se schimbă singură.
- **Tremelimumab** (`gi-018`, RCP Imjudo): avertisment cu 4 mg/kg la cel mult 40 kg.
- **Darolutamidă** (`nccn-gu-201`, RCP Nubeqa): avertisment cu 300 mg de două ori pe zi la 15–29 mL/min; sub 15, nestudiată.
- **Fără indicație colorectală în UE:** adagrasib (`gi-colorectal-039`, `-060`), retifanlimab (`gi-colorectal-053`).
- **Schemă nouă** `gi-colorectal-nivo-ipi-2l`: nivolumab 3 mg/kg + ipilimumab 1 mg/kg la 21 de zile × 4, apoi nivolumab 240 mg la
  14 zile (RCP Opdivo, după fluoropirimidină). `gi-colorectal-033` (240 mg doză fixă) rămâne neschimbată.
- **Capecitabină + bevacizumab** (`gi-colorectal-028`): capecitabină 1000 mg/m² de două ori pe zi, nu 1250 (RCP în combinații, AVEX).
  Capecitabina singură (`gi-colorectal-027`) rămâne 1250.
- **Nivolumab 240 mg + ipilimumab** (`gi-colorectal-033`): eticheta „Linia 1”, ca în RCP.
- **Schemă nouă** `00323a` (28.12.2026): TCF cu cisplatină 100 mg/m² (NCCP 00323, TAX 324), × 3 la 21 de zile. Carboplatina AUC 1,5 cu
  radioterapie este schema existentă `00332a`. `00315a` (cisplatină 75) rămâne. Docetaxel în 500 mL, ca la celelalte scheme (NCCP: 250 mL
  până la 185 mg).
- **Scheme noi la sân** (28.12.2026): `breast-thp-met`, docetaxel 75 + trastuzumab 8→6 mg/kg + pertuzumab 840→420 mg la 21 de zile, docetaxel
  în ciclurile 1–6, apoi trastuzumab + pertuzumab (NCCP 00204); `breast-kn522-neoadj`, pembrolizumab 200 mg + paclitaxel 80 săptămânal +
  carboplatină AUC 5 × 4, pembrolizumab + AC 60/600 × 4, apoi pembrolizumab × 9 după operație (KEYNOTE-522, NCCP 00857).
- **Plămân** (28.12.2026): `esmo-lung-001` (PAPILLON) are din ciclul 5 faza de întreținere amivantamab + pemetrexed; scheme noi `lung-kn407`
  (pembrolizumab 200 + paclitaxel 200 + carboplatină AUC 6 × 4, apoi pembrolizumab până la 35 de cicluri, NCCP 00579),
  `lung-durvalumab-pacific` (1500 mg la 28 de zile, cel mult 12 luni, PD-L1 ≥1%) și `lung-durvalumab-adriatic` (cel mult 24 de luni).
- **Digestiv** (28.12.2026): `gi-gastric-toga` (trastuzumab 8→6 mg/kg + cisplatină 80 + capecitabină 1000 de două ori pe zi × 6, apoi trastuzumab),
  `gi-gastric-rainbow` (ramucirumab 8 mg/kg zilele 1, 15 + paclitaxel 80 zilele 1, 8, 15, la 28 de zile), `gi-pancreas-mfolfirinox-adj`
  (NCCP 00515, fără bolus, 12 cicluri). `gi-colorectal-058`: descriere actualizată (BREAKWATER, aprobat în UE).
- **Cicluri fără număr fix** (999 în date): fișa, Word-ul, detaliile și programatorul nu mai arată „din 999”.
- **Ginecologic, urologic, cap și gât: 17 scheme noi** (28.12.2026): carboplatină + doxorubicină liposomală pegilată (NCCP 00624), bevacizumab +
  gemcitabină + carboplatină AUC 4 (NCCP 00499), durvalumab + carboplatină + paclitaxel la endometru dMMR (DUO-E); nivolumab + GC (CheckMate 901),
  durvalumab + GC perioperator (NIAGARA), MVAC la 14 zile (NCCP 00333), TIP (NCCP 00602), abirateronă + prednison 5 / 10 mg, enzalutamidă,
  apalutamidă, nivolumab + ipilimumab renal (CheckMate 214), pembrolizumab + axitinib (KEYNOTE-426); gemcitabină 1000 + cisplatină 80 inducție
  (NCCP 00903), pembrolizumab perioperator (KEYNOTE-689), nivolumab 240 / 480 mg (NCCP 00483 / 00484).
- `00696a` (paclitaxel + cetuximab): până la progresie, nu 6 cicluri (NCCP 00696).
- `gyn-endometrial-durva-olaparib` (29.12.2026): endometru pMMR, durvalumab + chimioterapie × 6, apoi durvalumab 1500 mg la 28 de zile +
  olaparib 300 mg de două ori pe zi (DUO-E). `hn-pembro-periop`: cisplatină 100 mg/m², confirmată de medic (29.12.2026).
- **Olaparib, avertisment renal** (29.12.2026): 31–50 mL/min: 200 mg de două ori pe zi; la 30 sau mai puțin: nerecomandat (RCP Lynparza, 4.2).
  Doar avertisment, doza nu se modifică.

## Auditul codului și modificările cerute (29.12.2026)

1. **MVAC la 14 zile (`gu-ddmvac`), doza cumulativă:** doxorubicina, dată doar în ziua 2, nu intra în total, pentru că se
   citeau doar fișele zilei 1. Acum cura zilei 1 marcată „efectuat” adună și medicamentele cumulative aflate doar pe fișele
   altor zile (30 mg/m² pe ciclu); o vizită anulată sau amânată nu se adună. Curele nemarcate apar în avertisment, iar
   fișele acestor zile nu se mai șterg la curățare. O doză trecută manual ca „anterioară” pentru aceste cure trebuie ștearsă.
2. **Solventul și volumul la „Calcul doze”** (înlocuiește O15): la fiecare medicament i.v., tipul (NaCl 0,9%, glucoză 5%, bolus,
   pompă elastomerică, fără solvent) și volumul (50/100/250/500/1000 mL). Tipul e precompletat cu cel de până acum;
   volumul, doar când schema are unul singur. Neales: „___ mL”, fără întrebare. Zilele 8/15 le iau pe cele din ziua 1.
   Ce alege medicul se propune la ciclurile următoare (de pe ultima fișă a pacientului, cu aceeași schemă).
3. **5-FU în perfuzie de cel puțin 22 h** (22–120 h): pompă elastomerică, la toate schemele; textul „infuzor” devine „pompă
   elastomerică”. Administrările „bolus”/„push” (și 5-FU în 2–5 minute) sunt precompletate „Bolus”.
4. **Solvenți nepotriviți** (`solvent-rules.json`): lista după RCP, confirmată de medic la 30.12.2026 și activă:
   avertisment și confirmare la generare, fără blocare. Lurbinectedina: doar NaCl 0,9% (decizia medicului). Leucovorin:
   ambii solvenți permiși, implicit NaCl 0,9%, și la FOLFIRINOX/FOLFOXIRI (poate merge în paralel cu irinotecanul; mențiune pe fișa FOLFOXIRI). La FOLFOX și FLOT
   se dă odată cu oxaliplatina pe conector Y: glucoză 5%, cu mențiune pe fișă; NaCl dă avertisment.
5. **Lista de scheme:** fără etichetele de stadiu (neoadjuvant, adjuvant, metastatic, avansat, întreținere) și linie de tratament;
   stadiul dispare și din numele a 13 scheme. Descrierile rămân. Schemele identice se unesc: mFOLFOX6 (12 cicluri; ascunse
   `gi-colorectal-001`, `-002`), AC-T (`ac-t-neoadj`; ascunsă `ac-t-adj`), Dose-Dense AC-T (`dose-dense-ac-t-neoadj`; ascunsă
   `dose-dense-ac-t-adj`). Cele ascunse rămân în date (`replacedBy`), pentru fișe, programări și pacienții aflați pe ele.
6. **Căutarea schemelor:** în fiecare categorie și în toate odată (nume, medicamente, descriere, subcategorie).
7. **Ștergerile** (`src/core/deletions.ts`): fișele și pacienții șterși, înlocuiți sau mutați lasă un marcaj (id-ul fișei sau amprenta
   pacientului, fără CNP, și momentul), scris și în fișierul de date (`XS`, `XQ`). La combinare nu mai revin, în afară de fișele
   curelor efectuate (C1). Importul și copiile restaurate pun la loc ce conțin. Marcajele se țin 400 de zile.
8. **Omonimii:** programările propuse din calculator țin CNP-ul (`cnp`). Două CNP-uri valide și diferite înseamnă pacienți diferiți la
   propuneri, la legarea fișei și la dozele cumulative. O programare veche, fără CNP, la un nume cu mai mulți pacienți e a
   pacientului doar dacă fișa legată de ea o spune. Lista „De programat / de verificat” grupează în continuare după nume.
9. **Ritmul fazelor:** „Toate ciclurile” și scadența ciclului următor folosesc intervalul fazei (întreținere la 14, 28 sau 42 de zile).
10. **CNP invalid** la generarea fișei: confirmare, nu blocare (decizia medicului).
11. **Carboplatina la creatinină sub 0,7 mg/dL:** când clearance-ul măsurat e plafonat la 300 mL/min, cel la 0,7 mg/dL se
    recalculează cu Cockcroft-Gault din datele pacientului. Rămâne doar orientativ.
12. **Doza de încărcare după primul ciclu** al schemei sau al fazei: avertisment, fără blocare (poate fi o reluare după pauză).
13. **Legătura calculator–programator, oprită** (decizia medicului; `src/core/link.ts`): aplicația nu programează nimic, calendarul
    nu arată analize, „De programat” sau lista pentru farmacie (fișele individuale semnate ajung la farmacie). Codul și testele
    legăturii rămân, ca să poată fi repornită.
14. **Dozele cumulative fără programator:** fiecare fișă generată e socotită administrată; medicul bifează „nu s-a administrat”
    (`notGiven`). O uitare duce la un total prea mare, nu prea mic. Aceeași schemă și același ciclu, la cel mult 10 zile: o singură
    fișă; la mai mult, ambele apar în listă, cu avertisment. Fișele cu medicamente cumulative nu se șterg la curățare.
15. **Calendarul pe paturi** (`src/scheduler/board.ts`): culoarea e a coloanei, statutul se vede prin bifă sau text tăiat. Copia nu ia
    numărul ciclului, notele și statutul. Programările „efectuate” nu se trag cu mouse-ul.
16. **Volumele implicite de solvent** (`src/core/data/solvent-volumes.json`): din documentul de referință al secției (library10.eu, făcut de
    medic), tabel confirmat la 30.12.2026. Trec înaintea volumului din schemă; alegerea medicului trece înaintea tuturor. Decizii
    anume: paclitaxel săptămânal 250 mL (500 mL cobora sub 0,3 mg/mL); ipilimumab 100 mL (la 70 kg, 1 mg/kg înseamnă cca 0,6 mg/mL, sub
    minimul de 1 mg/mL din fișa medicamentului, semnalat medicului); topotecan 250 mL; 5-FU rapid rămâne „Bolus”.
17. **Cisplatina** cu volumul de 1000 mL (de la 40 mg/m²): 2 ore la toate schemele. **Nab-paclitaxel:** volum liber (suspensia nu se
    diluează), cu mențiunea spălării liniei cu NaCl 0,9% 250 mL.
18. **Observațiile medicului** pe fișă, la medicament și generale: text liber, opțional, pe fiecare fișă pe care se află medicamentul.
    Fac parte din amprenta fișei: schimbate după generare, cer fișă nouă. Rămân doar la corectarea ciclului pe aceeași fișă; după
    tipărire sau export nu trec la ciclul următor și nu se propun. Procentul reducerii nu apare pe fișă și nu se cere un motiv.
19. **Carboplatina:** doza finală se scrie direct, ca la celelalte medicamente. Doza Calvert și formula rămân afișate alături.
20. **Dozele cumulative în zilele 8/15:** fiecare administrare se adună cu doza de pe fișa ei (BEP, FLOT + durvalumab, MVAC); fișa zilei 1
    ține minte zilele neomise (`sheetDays`). Dacă lipsește fișa unei zile neomise sau zilele nu sunt notate (fișe vechi), se numără
    doza zilei 1: totalul poate ieși prea mare, nu prea mic.

## 31.12.2026, remedierea auditului din 30.12.2026

1. **Modificările preluate de la alt ciclu (B-01):** se aplică numai pe rândul cu același medicament, aceeași doză din schemă și aceeași
   zi. Fără un rând sigur nu se aplică, iar medicul vede ce a rămas de făcut (decizia medicului: „mai bine nu aplică și spune, decât
   să ghicească”).
2. **Creatinina la ciclul următor (B-02):** câmpul rămâne gol la pacientul ales din listă, ca să se introducă valoarea de azi; ultima
   valoare se arată alături, cu data la care a fost salvată (decizia medicului). La schimbarea numărului de ciclu pe aceeași fișă,
   creatinina din formular rămâne.
3. **Plafonul de 2 m²** ales la un pacient rămâne la el; la pacienții noi e oprit. Starea lui apare în fereastra de confirmare.
4. **Praguri de întrebare la generarea fișei** (decizia medicului): doza finală cu peste 50% mai mică decât cea calculată (la exact 50% nu
   întreabă); greutatea sub 40 kg; înălțimea sub 130 cm; vârsta sub 18 ani. Pentru valori prea mari nu s-a ales un prag, în afară de
   suprafața corporală de peste 3,5 m², care întreba și înainte. Doza finală cu peste 10% mai mare rămâne doar cu avertisment.
5. **Fără prag clinic:** greutatea în kg mai mare decât înălțimea în cm (par inversate); ziua 1 redusă, zilele 8/15 întregi; creatinina
   necompletată sau 0.
6. **Datele pacientului pe fiecare pagină (B-04):** numele, CNP-ul, Nr. F.O., schema, ciclul, ziua și data tratamentului, plus „pagina X din Y”
   pe fiecare fișă. Semnăturile pot rămâne singure pe ultima pagină (decizia medicului).
7. **Bleomicina în UI (B-05):** unitatea de pe ecran, fișă, Word și dozele cumulative este UI (decizia medicului). 1 unitate USP = 1000 UI
   (Ph. Eur.): RCP Bleomedac 15000 IU/30000 IU, pct. 2 (sukl.sk, SPC00466457) și ficha técnica 49313, pct. 2 (cima.aemps.es). Nota BEP nu mai
   dă echivalentul în mg: RCP-ul (emc 15505, pct. 4.2) recomandă dozarea în UI, nu în mg. Doza din schemă, limitele și pragurile după vârstă
   sunt aceleași, scrise în UI (30 → 30 000; 400 → 400 000). În date și în fișele salvate rămân unitățile.
8. **Scrierea numerelor (B-12):** punct zecimal, fără zerouri la final, mii cu spațiu la UI; „NaCl 0,9%” rămâne cu virgulă (decizia medicului).
9. **Plafonul de 125 mL/min la carboplatină (B-11)** se scrie pe ecran și pe fișă când schimbă doza. Calculul este cel dinainte.
10. **Doza pe zi și doza totală (B-06),** deciziile medicului: la 5-FU în perfuzie pe 4–5 zile, pompa se pregătește pentru toate zilele, deci
    fișa scrie și conținutul ei („× 4 zile = 7400 mg în pompă”); mesna i.v. se dă de trei ori pe zi, doza de pe fișă fiind pentru o
    administrare; la FLOT, 5-FU 2600 mg/m² este doza totală, în 24 h. Dozele calculate nu s-au schimbat. La cele două
    scheme cu „22 de ore pe zi” (00552a, 00705a), vezi punctul 25.
11. **Volumele de solvent (B-07, B-08; 01.01.2027),** revăzute de medic: ciclofosfamidă 500 mL, paclitaxel 80 mg/m² 250 mL, docetaxel 500 mL
    (și până la 190 mg), etopozid sub 200 mg 500 mL, cisplatină 20–25 mg/m² 500 mL și 40–80 mg/m² 1000 mL, irinotecan 500 mL, ipilimumab
    1 mg/kg 100 mL, carboplatină AUC 2 500 mL, oxaliplatină mereu 500 mL, doxorubicină lipozomală 500 mL de la 90 mg. Câmpul `dilution`
    din scheme nu se vede în aplicație și, la medicamentele din tabel, nu se folosește. Docetaxel: RCP-ul (emc 7206, pct. 6.6) indică punga de
    250 mL până la 190 mg și un maxim de 0.74 mg/mL, fără minim. Carboplatina AUC 1.5 și cea în mg/m² cu radioterapie au rămas la 250 mL.
12. **Concentrația sub intervalul din RCP:** volumele rămân, cu avertisment pe ecran (decizia medicului). Intervale: oxaliplatină 0.2–0.7 mg/mL
    (emc 7358, pct. 6.6), ipilimumab 1–4 mg/mL (emc 4683, pct. 4.2), topotecan 25–50 µg/mL (Topotecan Hospira, EMA, pct. 6.6).
13. **Premedicația (B-09, B-10; 01.01.2027),** deciziile medicului: întrebare la orice schemă fără premedicație, fără excepții; modul de administrare
    nu se tipărește separat (medicul îl scrie la observațiile PEV-ului); la paclitaxel, „filtru ≤ 0.22 µm, linie fără PVC” (RCP Paxene, EMA, pct. 4.2).
    Doza se scrie în mg, cu fiolele alături. Cât conține o fiolă (`premed-units.json`): confirmate de medic dexametazonă 8 mg, ondansetron 8 mg,
    granisetron 1 mg, hidrocortizon 100 mg, furosemid 20 mg/2 ml și comprimate de 40 mg, vitamina C 750 mg, dexrazoxan 250 mg, rasburicază 1.5 mg,
    difenhidramină 30 mg, gluconat de calciu 940 mg, metilprednisolon 125 mg, atropină 1 mg, clemastină 2 mg, clorură de potasiu 74.56 mg/ml și
    bicarbonat 84 mg/ml (ambele 1 mEq/ml), vitamina B6 250 mg, manitol 150 mg/ml și sulfat de magneziu 100 mg/ml (fiola de
    10 ml = 1 g); propuse și necontestate: metoclopramid 10 mg, famotidină 20 mg, palonosetron 0.25 mg, fosaprepitant 150 mg, pantoprazol și esomeprazol 40 mg, mesna 400 mg, vitamina B1 100 mg, vitamina B12 1000 µg.
14. **Urmele fișei (B-13, B-15, P-06, P-08; 01.01.2027),** deciziile medicului: confirmările date la generare se păstrează numai în aplicație, nu pe fișa
    tipărită și nici în Word; fiecare pagină are un număr scurt al fișei; versiunea aplicației nu apare nicăieri, nici în fișa salvată.
15. **Administrarea i.v. (P-04, P-10; 01.01.2027),** deciziile medicului: vincristină și vinblastină, „NUMAI INTRAVENOS”; la celelalte, filtrul, lumina și
    materialul pungii sau al liniei, numai după RCP (sursele în `drug-handling.json`), fără materialul filtrului. Cetuximab, docetaxel (emc 7206) și
    irinotecan lipozomal: RCP-ul nu cere nimic, deci nu apare nimic. Etopozid: RCP-ul (emc 9070, pct. 4.4) cere să nu se folosească filtru în
    linie. Flacoanele, reconstituirea și stabilitatea nu se trec pe fișă. Vinblastina din VeIP: bolus, 1–5 minute.
16. **Rotunjirea (B-14, V-11; 01.01.2027),** decizia medicului: calculul folosește suprafața corporală și clearance-ul nerotunjite; doza finală se
    rotunjește la 0.01 mg sub 10 mg și la 0.1 mg în rest; suprafața corporală se scrie cu 2 zecimale. Cine reface calculul cu 1.85 m² poate obține
    o diferență, de obicei sub 0.3%.
17. **Limitele de doză (01.01.2027),** deciziile medicului: 5-FU în perfuzie continuă are limita de 3200 mg/m² numai la FOLFOXIRI, cu și fără
    bevacizumab; la restul schemelor rămâne 2600. Doxorubicina: limita cumulativă rămâne 550 mg/m², iar de la 400 apare avertismentul „la pacienții
    cu risc cardiac, limita este 400 mg/m²”, fără întrebare la generare. Antraciclinele se numără separat, cu avertismentul existent când sunt mai
    multe. Medicamentele orale cu doză fixă rămân fără limită.
18. **Doza recomandată din RCP (01.01.2027),** decizia medicului: la 19 medicamente i.v. fără limită, numai avertisment peste cea mai mare doză
    recomandată în RCP („medicul poate alege doza mai mare dacă așa consideră”); fără întrebare la generare. Unde RCP-ul are două doze, se ia cea
    mare (cemiplimab 700 mg, dostarlimab 1000 mg, tislelizumab 400 mg, trastuzumab deruxtecan 6.4 mg/kg, pertuzumab 840 mg). Valorile și
    sursele: `recommended-max.json`. Panitumumab 9 mg/kg numai la CAPEOX + Panitumumab: RCP-ul recomandă 6 mg/kg la 2 săptămâni și spune că în
    studii s-a ajuns la 9. Toripalimab 3 mg/kg la 14 zile: avertisment peste 240 mg. Doxorubicina lipozomală nu intră în totalul cumulativ, dar
    se semnalează lângă alte antracicline (RCP Caelyx pegylated liposomal, pct. 4.4). Leucovorina și mesna rămân fără verificare.
19. **Interfața și fișa (02.01.2027),** deciziile medicului: F.O. fără steluță; diagnosticul, câmp opțional; explicație lângă butonul inactiv;
    „S-a tipărit fișa?” înainte de golirea formularului; întrebare la o dată a tratamentului din trecut, de la o zi în urmă; Word cu textul
    „Document editabil: verificați cu fișa din aplicație.”; întrebarea „Generezi totuși fișa?” rămâne la medicamentele cu limită. Numele
    schemelor sunt în română, „Dose-Dense” rămâne; numele vechi e în `formerName`.
20. **Textele neafișate (02.01.2027),** decizia medicului: criteriile de eligibilitate, ratele de răspuns, mecanismul de acțiune și monitorizarea
    ies din aplicație; rămân la teste (`tests/original`). Legătura calculator–programator rămâne oprită. La fel, premedicația veche a
    schemelor și interacțiunile de la adagrasib. „Biomarkeri necesari” rămân la descrierea schemei. Împărțirea fișierelor mari din cod se
    face după pașii auditului.
21. **Limitele verificate în RCP (02.01.2027),** deciziile medicului. Cele 24 de limite confirmate înainte fără sursă s-au comparat cu RCP-ul,
    pct. 4.2. Schimbate: atezolizumab 1680 mg (era 1200; RCP Tecentriq: 1680 mg la 4 săptămâni), ciclofosfamidă 800 mg/m² (era 600),
    ifosfamidă 12000 mg/m² pe ciclu (era 6000; emc 1834: 8–12 g/m², împărțite în 3–5 zile), metotrexat în doze mari 12000 mg/m² (era 8000;
    emc 8504: 6–12 g/m²). Dozele schemelor nu s-au schimbat. Metotrexat 1 mg/kg i.m. în boala trofoblastică: avertisment peste 60 mg pe
    administrare (maximul din RCP, emc 8504), fără întrebare la generare; doza nu se schimbă. Tisotumab vedotin 200 mg: confirmat (RCP Tivdak).
    Daunorubicina și vinorelbina nu sunt în nicio schemă și nu au fost verificate.
22. **Căsuțe pe zile (02.01.2027),** deciziile medicului: un ciclu dat mai multe zile la rând are o singură fișă, cu o căsuță „Adm.” și o oră
    pentru fiecare zi, la fiecare medicament (17 scheme). Mesna: o căsuță pe zi, deși se dă de 3 ori. Premedicația se dă în fiecare zi: căsuțe
    pentru toate zilele, cele nefolosite rămân goale. O singură căsuță rămâne la 5-FU în pompă (se pregătește o dată pentru toate zilele) și la
    medicamentele luate acasă. Pe fiecare pagină: „C1 Z8”, „C1 Z1–5”, în loc de „Ziua 8”.
23. **Actinomycin D în monoterapie (02.01.2027),** deciziile medicului: numai pulsul, 1.25 mg/m² la 14 zile (programul spunea și „schemă de 5
    zile”, dar doza era a pulsului). Maximul de 2 mg rămâne ca avertisment și este al schemei (Cancer Care Ontario, DCTN), nu din RCP, care nu
    descrie pulsul în boala trofoblastică (emc 5360).
24. **Alergiile (02.01.2027),** decizia medicului: câmp opțional, text liber, la „Date pacient”; pe fișă, numai la datele pacientului. Necompletat,
    rămâne rândul liber, pentru scris de mână, fără „NECOMPLETAT” și fără bifă „fără alergii cunoscute”. Aplicația nu compară alergiile cu
    medicamentele din schemă.
25. **5-FU 22 de ore pe zi, 4 zile (02.01.2027),** decizia medicului, la cele două scheme de cap și gât (00552a, 00705a): o singură pompă, fără
    pauze; 4 × 22 = 88 de ore, deci în ziua 4 merge 16 ore. Pe ecran și pe fișă: „4 zile, perfuzie continuă”, fără ore. Doza nu se schimbă.
26. **Hotărâri fără schimbări în aplicație (02.01.2027):** data creatininei nu se adaugă pe fișă. Numărul diferit de cicluri la aceeași schemă
    este corect (1 an sau 2 ani, după indicație).
