# Pasul 5 – Planul de lucru

Data: 2026-12-04. Inventarul de pornire este în [INVENTAR.md](INVENTAR.md).

## Decizii (4 decembrie 2026)

| Subiect | Decizie |
| --- | --- |
| Programatorul | Rămâne în TypeScript, nu în React, cu aceleași module de date și de calcul ca restul aplicației |
| Limba | Doar română |
| Fișierele nefolosite | Se șterg cele fără utilitate |
| Dozele anterioare | Legate de CNP |
| M1 | Formularul se păstrează criptat la blocare |
| M2 | Se elimină alarmele false (niraparib 300 mg, paclitaxel 200 mg/m², carboplatin) |
| Textele riscului emetogen (tabelul 1c) | Verificate (05.12.2026): „emeză” în loc de „vărsături” |
| Numele medicamentelor în mesaje | În română și în mesajele alarmelor, în notele renale și în notele de pe fișă (05.12.2026) |
| Limita paclitaxel la 3 săptămâni (M2) | Crește de la 175 la 200 mg/m², pentru toate schemele cu paclitaxel (decizia medicului, 05.12.2026). Niraparib: la doza aleasă din interval nu mai apare „diferă de doza din protocol”. Carboplatin: nicio alarmă falsă găsită în versiunea actuală. Schimbările de valori clinice sunt înregistrate în `tests/original/limit-changes.json`. |
| M5 | Exportul Word rămâne cu CNP și nume |
| M8 | Greutate reală, cu avertisment la IMC > 30 |
| Premedicația | Nu se adaugă automat pe fișă; medicul o alege de fiecare dată la „Îngrijiri suportive” (confirmat 04.12.2026) |
| Bleomicina în dozele cumulative | Se numără peste tot în unități absolute, inclusiv în proiecția de la „Calcul doze” (O14 → D4, confirmat 04.12.2026) |
| Ecranele în etapa 2 | Rămân la fel ca acum (aceiași pași, butoane, texte); îmbunătățirile de aspect după rescriere (04.12.2026) |
| Volumul de solvent (O15) | Se alege la „Calcul doze”; fișa și verificarea concentrației folosesc volumul ales (04.12.2026) |
| Numele medicamentelor (O16) | Afișate în română pe ecran și pe fișă; numele în engleză rămân cheie internă; lista se verifică de medic (04.12.2026) |
| Numărul ciclului (O17) | Se salvează ca număr (04.12.2026) |
| Alarma din rotunjire (O1) | Alarmă doar când depășirea e mai mare decât pasul de rotunjire (0,05 mg); depășirile reale rămân semnalate (04.12.2026) |
| „Toate ciclurile” (O3) | Primul ciclu propus e cel mai devreme azi, următoarele se calculează de la el, iar întârzierea se afișează (04.12.2026) |
| Fișă cu alt nume (O2) | Dozele ei nu se adună la cumulative; se afișează avertisment (04.12.2026) |
| Verificatorul independent | Verificare completă după fiecare parte a etapei (2a, 2b, 2c); la 2c verifică și etapa 2 în ansamblu (04.12.2026) |
| Lista numelor în română (O16) | Verificată de utilizator (04.12.2026): 25 de nume schimbate, restul rămân la fel. Etoposide → Etopozid, Leucovorin → Calciu folinat (leucovorin), nab-Paclitaxel rămâne. Fișier: `src/core/data/drug-display-names.ro.json` |
| Ciclul din legătura programatorului (O19) | Se completează din programare; medicul îl poate modifica (04.12.2026) |
| Textele clinice în engleză din datele schemelor | Se traduc, doar la afișare; lista o verifică utilizatorul, ca la medicamente (04.12.2026). Partea 1 verificată (04.12.2026, 0,9% adăugat la NaCl fără concentrație) și completarea 1b verificată (05.12.2026: categoriile, linia de tratament, biomarkerii), în `src/core/data/clinical-text.ro.json`: tipurile și subtipurile de cancer, ziua administrării, durata, diluția. Partea 2 în etapa 5: descrierile schemelor, schemele de administrare, avertismentele din limitele de doză. Numele schemelor (AC-T, FOLFOX6 etc.) rămân neschimbate. |
| Limba din cod și din GitHub | Comentariile, testele, mesajele de commit și documentele se scriu în română; comentariile vechi se traduc pe măsură ce se lucrează la fiecare fișier, restul în etapa 5 (04.12.2026). Numele variabilelor rămân în engleză. |
| Câmpurile pacientului (O23) | Aplicația nu mai rescrie ce tastează utilizatorul: formularul e singura sursă; greutatea pentru calcul se citește din el (05.12.2026) |
| Unitățile greutății și înălțimii (O25) | Doar kg și cm; alegerea lbs și inch se scoate. Datele salvate în lbs/inch se convertesc o dată, la încărcare. Creatinina păstrează mg/dL și μmol/L (05.12.2026) |
| Confirmarea valorilor unui pacient salvat (O24) | Fereastră de confirmare la încărcare: greutatea, înălțimea și creatinina salvate, cu data salvării; „Sunt actuale” / „Le modific”; schema nu se poate alege până la răspuns (05.12.2026) |
| Saltul automat din pasul 5 (O20) | Eliminat: pasul 5 nu mai trece singur la pasul 6; „salt automat” rămâne la ceilalți pași (04.12.2026) |
| Id-urile grupelor PEV (O18) | Unice, independente de ceas (fără schimbare vizibilă) |
| Lovable | Nu se mai folosește |
| GitHub | Branch `pas5-rescriere`, cu pull request la fiecare etapă |

## Reguli valabile în toate etapele

1. **Oracolul.** Versiunea actuală `oncologie.html` este referința. Orice diferență de doză sau de alertă față de ea trebuie fie să fie o modificare cerută (M2, M8, dozele anterioare pe CNP), fie să fie corectată.
2. **Datele reale nu se ating.** Versiunile de test rulează numai într-un profil de browser separat, creat de teste. Formatele de date (INVENTAR §7.1) nu se schimbă.
3. **Nicio valoare clinică nu se modifică** fără confirmarea medicului. Valorile din „Pas 3” se mută ca atare în fișiere de date.
4. **Verificatorul independent la finalul fiecărei etape.** Un agent nou, care nu a văzut lucrul, primește planul, inventarul, codul și oracolul. Rulează testele, compară cu oracolul și încearcă să strice aplicația. O etapă se închide doar fără probleme CRITICAL/HIGH deschise, iar raportul lui intră în pull request.
5. **Fiecare etapă se încheie cu:**
   - testele automate trecute;
   - un pull request cu descrierea modificărilor.

   Nu se livrează versiuni intermediare de folosit: aplicația veche rămâne în uz până la final, iar utilizatorul testează o singură dată, în etapa 6. Fișierele intermediare sunt doar pentru testele automate și poartă mențiunea „versiune de test”.
6. **Revenirea la versiunea veche trebuie să fie posibilă.** Tot ce scrie versiunea nouă (pacienți, fișe, formular, programări, fișierul de date, exporturile) trebuie să poată fi citit de versiunea actuală. Un test verifică asta.
7. **Referințele se iau înaintea codului.** Orice comportament fără referință din versiunea actuală primește una înainte să fie rescris.
8. **Schimbările de comportament se fac în etapa care rescrie acel cod,** ca referințele să fie refăcute o singură dată.

## Etape

### Etapa 0b – Teste de compatibilitate și oracolul automat

Etapa se face înainte de orice rescriere.

- **Fișiere de test reale**, create cu versiunea actuală:
  - un seif v1 vechi și un seif v2;
  - copii în IndexedDB;
  - fișierul de date `onco_enc:2`;
  - exporturi vechi necriptate, inclusiv formatul cu listă simplă;
  - programări fără `pid` sau cu etichete vechi de protocol;
  - pacienți și fișe salvate;
  - `doseWork`.
- **Oracolul automat:**
  - funcțiile de calcul se extrag direct din `oncologie.html` actual;
  - deblocarea de test folosește un seif pregătit dinainte, ca să nu coste 600.000 de iterații la fiecare test;
  - data e fixă, iar ID-urile și orele sunt deterministe;
  - Word-ul se compară după textul din XML, nu octet cu octet.
- **Setul de pacienți de test:**
  - BSA mic și mare;
  - IMC peste 30;
  - vârstnici;
  - clearance sub 30, sub 50 și necunoscut;
  - creatinină lipsă;
  - ambele sexe.

  Fiecare se rulează pe toate cele 194 de regimuri.

**Rezultat:** testele care descriu comportamentul actual. Toate etapele următoare se verifică pe ele.

### Etapa 1 – Datele și motorul de calcul

- **Fișiere JSON separate** pentru:
  - protocoale, cu modificările din pasul 3;
  - limite (33 de medicamente, valorile din `oncologie.html`);
  - reguli renale;
  - medicamentele suportive în română;
  - catalogul de analize și tipurile de tratament.

  Numele medicamentelor în engleză rămân cheie. Numele afișat în română e un câmp separat.
- **Un singur modul de calcul**, folosit de calculator și de programator:
  - BSA, Cockcroft-Gault, Calvert;
  - ajustări;
  - verificările de limită (inclusiv pe doza finală);
  - regulile renale;
  - doza orală fixă;
  - concentrația de paclitaxel;
  - validarea pacientului;
  - validarea completă a CNP-ului.
- **Un singur modul pentru dozele cumulative,** pe CNP, folosit de ambele părți.
- **Testele:** comparația cu oracolul pe toate regimurile și pacienții de test, plus teste unitare pentru formule și CNP.

### Etapa 2 – Ecranele calculatorului

Revizuită pe 04.12.2026, după recenzia independentă a planului: [RECENZIE-PLAN.md](RECENZIE-PLAN.md).

**Surse.** Versiunea actuală e specificația pentru fiecare ecran. Sursa veche de pe GitHub servește doar pentru structura de bază (asistentul în pași, componentele de interfață). Textele se iau din dicționarul versiunii actuale (732 de chei).

**2.0 – Referințele lipsă, din versiunea actuală (fără cod nou):**
- legătura din programator (`#/?regimen=&appt=`);
- retragerea propunerii de ciclu;
- o fișă cu mai multe grupe PEV;
- textul complet al fiecăruia dintre cei 6 pași (etichete, butoane, mesaje);
- salvarea, căutarea, ștergerea și încărcarea pacienților;
- „Recalculează” după schimbarea datelor;
- butonul „Salvează” / „Salvat ✓ hh:mm”.

**2a – Fișierul complet și primele ecrane:**
- Build într-un singur fișier, care merge din `file://`:
  - seiful actual, copiat neschimbat, ca script clasic înaintea aplicației;
  - aplicația pornește după deblocare;
  - HashRouter;
  - programatorul actual, copiat neschimbat, în `srcdoc`, cu catalogul `__CAT__` din codul nou.
- Ecranele „Date pacient” și „Selectare regim”, plus antetul, dialogul „Reia datele” și blocarea.
- **M8:** greutatea reală, cu avertisment la IMC > 30; un pacient salvat cu valori vechi cere confirmare.
- Se șterg fișierele nefolosite și traducerile în engleză.
- **Gata când:**
  - fișierul nou se deschide corect din `file://`;
  - în cele 33 de scenarii de compatibilitate trec seiful, programatorul, securitatea și căutarea pacienților;
  - ecranele „Date pacient” și „Selectare regim” au aceeași structură (elemente, clase, texte) ca acum.
  - Restul părții stricte (datele scrise la pornire: formularul reluat, propunerea ciclului) depinde de logica de la 2b și trece la sfârșitul etapei 2b.

**2b – Îngrijiri suportive, Calcul doze, Detalii tratament:**
- Grupele PEV, alegerea dozei, „Salvează dozele”, invalidarea la schimbarea datelor, propunerea ciclului următor.
- **O15:** volumul se alege la „Calcul doze”. Implicit rămâne primul volum, ca acum; doar alegerea altui volum schimbă ceva.
- **O17:** numărul ciclului se salvează ca număr.
- **O18:** id-uri unice pentru grupele PEV.
- **O20:** pasul 5 nu mai sare singur la pasul 6 (nici la deschidere, nici la modificări).
- **Textele clinice traduse (partea 1):** doar la afișare. Verificarea limitei de doză citește durata și ziua din date (în engleză) ca să deosebească perfuzia continuă de bolus; dacă medicul modifică durata, verificarea trebuie să recunoască și forma în română. Fișele salvate păstrează textele ca acum (compatibilitate cu versiunea actuală). Etichetele din programator (`[Breast Cancer]`) rămân în engleză până la etapa 3, pentru că leagă programările existente de schemă.
- **O19:** la deschiderea din programator (`&cycle=`), numărul ciclului se completează din programare și rămâne modificabil.
- **M2 și O1:** se elimină alarmele false (niraparib 300 mg, paclitaxel 200 mg/m², carboplatin, depășirea din rotunjire).
- **O12:** textul `{drug}` netradus.
- **Gata când:** fluxurile U01–U11 și referințele de la 2.0 trec, cu diferențele decise marcate explicit.

**2c – Revizuire, fișa tipărită, Word, fișele salvate:**
- **O16:** numele în română doar la afișare (ecran, fișă, Word; în programator la etapa 3), din `drug-display-names.ro.json` (lista verificată pe 04.12.2026). Un test verifică că datele salvate rămân identice cu cele de acum (numele în engleză ca cheie).
- **Gata când:**
  - fișa și Word-ul pentru toate cele 194 de regimuri sunt identice cu versiunea actuală, în afara diferențelor decise;
  - versiunea actuală citește tot ce scrie cea nouă (regula 6);
  - testele `test:core:diff` și `mutants.mjs` trec, adică ecranele nu fac calcule proprii.
- Verificatorul independent rulează după 2a, după 2b și după 2c. La 2c verifică și etapa 2 în ansamblu. Urmează pull request-ul.

### Etapa 3 – Programatorul

**Constrângere:** se păstrează ID-urile din HTML-ul programatorului (`#sc .ev`, `#ls`, `#prt`, `#gd`, `#q`, `#qr`, `#al`, `#fl`, `#fopen`, `#ex` etc.). Testele de compatibilitate (`tests/oracle/probes.mjs`) le folosesc pentru a verifica ce afișează aplicația.

- **Întâi referințele lipsă:**
  - combinarea la conflict (Combină / Folosește fișierul / datele din browser);
  - ștergerile marcate după 400 de zile;
  - avertismentul la fișier necriptat;
  - sincronizarea între ferestre;
  - copiile în folder;
  - introducerea toxicității, seriile, blocarea zilelor, „Revino”.
- **Codul:** programatorul se împarte în modulele lui originale (`logic`, `patients`, `sheets`, `cumulative`, `main`), care se păstrează în codul compilat. Copiile de calcul se înlocuiesc cu modulele comune din `src/core` (H9), apoi codul se curăță. Nu se rescrie de la zero.
- **Modificări de comportament:**
  - dozele anterioare se leagă de CNP; cele existente se asociază la prima pornire, cu confirmare la omonimi;
  - **O2:** nu se iau doze dintr-o fișă cu alt nume;
  - **O3:** „Toate ciclurile” nu mai propune date din trecut;
  - **O8:** ID-urile programărilor primesc un sufix aleator.
- **Testele:**
  - găsirea locului liber, alertele, seriile, combinarea fișierelor;
  - scenariile auditului (pașii 1–2, C1–C3, H1–H4);
  - cele 33 de scenarii de compatibilitate.

### Etapa 4 – Seiful și fișierul de date

- **Întâi referințele lipsă:** blocarea după inactivitate, blocarea în toate ferestrele, schimbarea parolei, „Am uitat parola”.
- **Seiful rămâne JavaScript** (`vault2.js`, acum `src/vault/vault.js`, deja verificat în audit), cu verificare de tipuri și cu teste în jurul lui. Nu se rescrie codul de criptare.
- **Modificări:**
  - **M7:** sincronizarea nu mai depinde de ceasul calculatorului (număr de versiune pe intrare, verificarea fișierului înainte de scriere);
  - **M1:** formularul se păstrează criptat la blocare;
  - **M3:** un import greșit nu mai blochează aplicația.
- **Testele:** atacurile auditorului (H5–H8), deblocarea, recuperarea, seif vechi, mai multe ferestre, fișierele de test din etapa 0b.
- **Stare (06.12.2026):** făcută; detalii și felul în care au fost înțelese M1, M3, M7 în [ETAPA-4.md](ETAPA-4.md).

### Etapa 5 – Punctele minore rămase

Punctele LOW rămase din audit (L2, L4, L5, L6, L7, L9, L11). M5 rămâne neschimbat, prin decizie. Restul punctelor din fosta etapă 5 sunt mutate în etapele 2–4.

### Etapa 6 – Final

- Fișierul final `oncologie.html`.
- Toate testele: unitare, diferențiale, mutații, referințe UI, compatibilitate, revenirea la versiunea veche.
- Lansatorul `.bat` și `CITESTE-MA.txt`.
- Auditul independent final pe tot codul.
- **Testele dumneavoastră, o singură dată, pe versiunea finală.** Apoi pull request-ul în `main`.
- **Stare (06.12.2026):** pachetul final, testele și auditul final sunt gata ([ETAPA-6.md](ETAPA-6.md)); urmează testul utilizatorului.
- **Stare (07.12.2026):** verificarea schemelor, release 1 ([ETAPA-VERIFICARE-SCHEME.md](ETAPA-VERIFICARE-SCHEME.md)): 117 scheme corectate, „Fișă nouă”, „Nu se administrează”; release 2 (structural) urmează.
- **Stare (09.12.2026):** verificarea schemelor, release 2 ([ETAPA-VERIFICARE-SCHEME-R2.md](ETAPA-VERIFICARE-SCHEME-R2.md)): faze, fișe pentru zilele 8/15, scheme noi și ascunse.

## Estimare

Rămase după etapa 1:

| Etapă | Sesiuni |
| --- | --- |
| 2 (2.0 + 2a + 2b + 2c) | 3–4 |
| 3 | 1,5–2,5 |
| 4 | 1 |
| 5 | 0,5 |
| 6 | 1, plus timpul de testare al utilizatorului |

Total: aproximativ 7–9 sesiuni, plus verificarea. Versiunea actuală rămâne în uz până la final.

## Recomandările verificatorului (etapa 0) și unde sunt tratate

| Recomandare | Unde |
| --- | --- |
| Formatele de date neschimbate (chei, seif, IndexedDB, fișier, programări, fișe) | Reguli 2; etapa 0b (fișiere de test); etapele 3–4 |
| Numele medicamentelor în engleză sunt chei | Etapa 1 (nume afișat separat) |
| Datele țin de profil, nu de cale; testele în profil separat | Regula 2; etapa 0b |
| Fișiere de test reale înainte de rescriere | Etapa 0b |
| Oracolul: deblocare, dată și ID-uri, Word după text | Etapa 0b |
| Seiful ca script clasic înainte de aplicație; programatorul în `srcdoc` | Etapele 4 și 6 |
| Toxicitate, „Toate ciclurile”, alerte, găsirea locului liber, istoric, „Revino” | Etapa 3 |
| Catalogul `__CAT__` și eticheta de protocol | Etapele 1–2 |
| Validarea completă a CNP-ului | Etapa 1 |
| Dozele anterioare pe nume în loc de CNP | Etapa 3 (legate de CNP, prin decizie) |
| Duplicarea H9 e mai largă decât limitele | Etapele 1 și 3 (module comune) |
| Normalizările de pe fișă, numele fișierului Word | Etapa 2 |
| Estimarea pentru programator era optimistă | Estimare revizuită: 2–3 sesiuni |
| Limba engleză se pierde | Decizie: doar română |
