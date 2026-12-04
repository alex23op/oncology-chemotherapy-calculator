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
| M5 | Exportul Word rămâne cu CNP și nume |
| M8 | Greutate reală, cu avertisment la IMC > 30 |
| Premedicația | Nu se adaugă automat pe fișă; medicul o alege de fiecare dată la „Îngrijiri suportive” (confirmat 04.12.2026) |
| Bleomicina în dozele cumulative | Se numără peste tot în unități absolute, inclusiv în proiecția de la „Calcul doze” (O14 → D4, confirmat 04.12.2026) |
| Ecranele în etapa 2 | Rămân la fel ca acum (aceiași pași, butoane, texte); îmbunătățirile de aspect după rescriere (04.12.2026) |
| Volumul de solvent (O15) | Se alege la „Calcul doze”; fișa și verificarea concentrației folosesc volumul ales (04.12.2026) |
| Numele medicamentelor (O16) | Afișate în română pe ecran și pe fișă; numele în engleză rămân cheie internă; lista se verifică de medic (04.12.2026) |
| Numărul ciclului (O17) | Se salvează ca număr (04.12.2026) |
| Lovable | Nu se mai folosește |
| GitHub | Branch `pas5-rescriere`, cu pull request la fiecare etapă |

## Reguli valabile în toate etapele

1. **Oracolul.** Versiunea actuală `oncologie.html` este referința. Orice diferență de doză sau de alertă față de ea trebuie fie să fie o modificare cerută (M2, M8, dozele anterioare pe CNP), fie să fie corectată.
2. **Datele reale nu se ating.** Versiunile de test rulează numai într-un profil de browser separat, creat de teste. Formatele de date (INVENTAR §7.1) nu se schimbă.
3. **Nicio valoare clinică nu se modifică** fără confirmarea medicului. Valorile din „Pas 3” se mută ca atare în fișiere de date.
4. **Verificatorul independent la finalul fiecărei etape.** Un agent nou, care nu a văzut lucrul, primește planul, inventarul, codul și oracolul. Rulează testele, compară cu oracolul și încearcă să strice aplicația. O etapă se închide doar fără probleme CRITICAL/HIGH deschise, iar raportul lui intră în pull request.
5. **Fiecare etapă se încheie cu:**
   - testele automate trecute;
   - un pull request cu descrierea modificărilor;
   - o versiune de încercat, de la etapa 2 încolo.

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

- Cei 6 pași reconstruiți:
  - date pacient, cu pacienții salvați și căutarea;
  - selectarea regimului;
  - îngrijiri suportive și grupele PEV;
  - calculul dozelor, cu alegerea dozei, „Salvează dozele” și invalidarea la schimbarea datelor;
  - detalii tratament, cu propunerea ciclului următor;
  - revizuire, fișa tipărită și Word.
- Fișele salvate, catalogul `window.__CAT__` și legătura cu programatorul (`#/?regimen=&appt=`).
- HashRouter, fără server.
- Doar limba română: se elimină i18n-ul în engleză și cheile nefolosite.
- Se șterg fișierele nefolosite (INVENTAR §5) și dependențele lor.
- **Testele:**
  - teste de componente;
  - teste end-to-end (Playwright) pe fluxurile principale;
  - fișa și Word-ul comparate cu oracolul.

### Etapa 3 – Programatorul

**Constrângere:** se păstrează ID-urile din HTML-ul programatorului (`#sc .ev`, `#ls`, `#prt`, `#gd`, `#q`, `#qr`, `#al`, `#fl`, `#fopen`, `#ex` etc.). Testele de compatibilitate (`tests/oracle/probes.mjs`) le folosesc pentru a verifica ce afișează aplicația.

- Programatorul devine module TypeScript (calendar, programări, alerte, „Toate ciclurile”, toxicitate, listă farmacie, istoric, „Revino”).
- Modulele de calcul, limite, pacienți, fișe și doze cumulative sunt cele comune din etapa 1. Asta rezolvă H9: nu mai există logică duplicată.
- Rămâne într-un iframe `srcdoc`, construit automat la build.
- **Dozele anterioare se leagă de CNP.** Cele existente, legate de nume, se asociază la prima pornire. Dacă la un nume corespund mai mulți pacienți, aplicația cere confirmare.
- **Testele:**
  - găsirea locului liber;
  - alertele;
  - planificarea seriilor;
  - combinarea fișierelor;
  - scenariile auditului (pașii 1–2, C1–C3, H1–H4).

### Etapa 4 – Seiful și fișierul de date

- Seiful (`vault2.js`) devine modul TypeScript testat. Rămâne script clasic, care rulează înaintea aplicației și înlocuiește `localStorage`.
- Fișierul de date, copiile, exportul și importul primesc teste de citire și scriere pe fișierele de test din etapa 0b.
- **M7:** sincronizarea nu mai depinde de ceasul calculatorului. Folosește un număr de versiune pe intrare și verifică fișierul înainte de scriere.
- **Testele:** atacurile auditorului (H5–H8), deblocarea, recuperarea, seif vechi, mai multe ferestre.

### Etapa 5 – Punctele rămase din audit

| Punct | Ce se rezolvă |
| --- | --- |
| M1 | Formularul se păstrează criptat la blocare |
| M2 | Se elimină alarmele false |
| M3 | Un import greșit nu mai blochează aplicația |
| M8 | Greutate reală și avertisment la IMC > 30; un pacient salvat cu valori vechi cere confirmare |
| M5 | Rămâne neschimbat, prin decizie |
| L2, L4, L5, L6, L7, L9, L11 | Punctele LOW rămase |

### Etapa 6 – Build final și verificare

- Build-ul produce un singur `oncologie.html`, care merge din `file://`. Seiful rămâne inline, înaintea aplicației, iar programatorul în `srcdoc`.
- Rulez toate testele: unitare, oracolul, compatibilitatea datelor, end-to-end.
- Testez lansatorul `.bat` și actualizez `CITESTE-MA.txt`.
- Un verificator independent face auditul final pe tot codul.
- Urmează testele dumneavoastră. Apoi pull request-ul final în `main`.

## Estimare

10–13 sesiuni de lucru, plus verificarea (aproximativ +30%). În calendar, 3–4 săptămâni. Versiunea actuală rămâne în uz până la final.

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
