# Pasul 5 – Etapa 0: inventarul diferențelor

Data: 2026-12-04

Documentul compară sursa de pe GitHub cu aplicația folosită acum:
- **Sursa:** `main`, commit `93a7818`, din 2025-10-10.
- **Aplicația folosită acum:** `oncologie.html`.

Pentru `oncologie.html` există trei repere:
- **originalul** primit, înainte de audit;
- **versiunea actuală**, cu corecturile din pașii 1–4 și H1–H8;
- **oracolul**: versiunea actuală servește drept referință pentru testele comparative.

## 1. Rezumat

Aplicația folosită acum provine din sursa de pe GitHub. Cea mai mare parte a sursei se regăsește neschimbată:

| Zonă | Situație |
| --- | --- |
| Datele protocoalelor (194 de regimuri, 6 tipuri de cancer) | **identice** între GitHub și originalul `oncologie.html`. Comparație automată câmp cu câmp: 0 diferențe. |
| Traducerile (ro/en) | 597 din 604 texte românești din sursă se regăsesc în aplicație. Aplicația are însă 732 de chei: 130 de chei noi, 9 valori schimbate, limba implicită română (sursa: engleză + detectare din browser). Engleza e actualizată și pentru funcțiile noi. |
| Pașii asistentului | aceiași 6: Date pacient, Selectare regim, Îngrijiri suportive, Calcul doze, Detalii tratament, Revizuire & Print. |
| Limitele de doză | aceleași 33 de medicamente, cu 3 valori diferite (vezi 3.1). |

Diferențele țin de patru grupe:
1. funcțiile adăugate după octombrie 2025 (secțiunea 2);
2. modificările la ecranele existente (secțiunea 3);
3. corecturile din audit (secțiunea 4);
4. codul rămas nefolosit (secțiunea 5).

## 2. Funcții care lipsesc din sursa de pe GitHub

### 2.1 Programări (programatorul)

Programatorul a fost scris separat, în TypeScript. Bundle-ul păstrează numele fișierelor-sursă:
- `src/scheduler/logic.ts`
- `src/scheduler/patients.ts`
- `src/scheduler/sheets.ts`
- `src/scheduler/cumulative.ts`
- `src/scheduler/main.ts`
- o copie a fișierului `src/data/drugLimits.ts`

Aceste fișiere nu există pe GitHub. Codul a fost compilat cu esbuild, fără minificare, deci se citește ușor: aproximativ 2.400 de rânduri, plus 100 de HTML și 80 de CSS. În aplicație e lipit ca text și rulează într-un iframe.

Funcții:
- **Calendarul:**
  - vizualizare pe zi și pe săptămână;
  - programări pe paturi, cu numărul de paturi configurabil;
  - programare nouă cu pacient, protocol, tip tratament, ciclu, durată, interval până la următoarea cură și analize/markeri de verificat;
  - stare de confirmare și motiv (amânare, reducere de doză);
  - ultima cură / tratament încheiat;
  - reevaluare imagistică (8/10/12 săptămâni, 6 luni);
  - notițe clinice;
  - blocarea unei zile sau a unui interval;
  - „+7 zile”;
  - tipărirea zilei.
- **Fișierul de date** (File System Access API):
  - Fișier nou / Deschide fișier / Reconectează fișierul;
  - salvare automată;
  - combinare la diferențe: Combină / Folosește fișierul / Folosește datele din browser;
  - ștergeri marcate (tombstones);
  - sincronizare între ferestre prin evenimentele `storage`, pe care seiful le decriptează și le retransmite ferestrei și iframe-urilor. BroadcastChannel `oncocal-vault` servește doar pentru blocare și schimbarea parolei.
- **Copiile de siguranță:**
  - folder pentru copii zilnice;
  - copii automate în browser (ultimele 40);
  - Export și Import;
  - istoricul modificărilor;
  - „↶ Revino”.
- **Lista pentru farmacie**, calculată din fișele salvate.
- **Dozele cumulative pe pacient:**
  - antracicline, oxaliplatin, bleomicină, mitomicină;
  - doze anterioare introduse manual;
  - limite configurabile.
- **Fișele de tratament salvate local:** ștergerea celor mai vechi de 30 de zile, ștergerea tuturor.
- **Legătura cu calculatorul, în ambele sensuri:**
  - din programare se deschide calculatorul prin `#/?regimen=&appt=&cycle=`. Se preselectează doar schema, și doar după ce sunt completate greutatea, înălțimea, vârsta și sexul. `appt` leagă următoarea fișă generată de programare, numai pentru primul pacient care generează o fișă. Parametrul `cycle` e trimis, dar ignorat;
  - din calculator se propune ciclul următor în programator.
- **Toxicitatea:** la fiecare programare se poate înregistra gradul CTCAE 0–4 pentru 13 toxicități. Se afișează toxicitatea anterioară și intră în istoric.
- **„Toate ciclurile”:** se planifică toate ciclurile rămase (număr total, interval, rânduri selectabile, confirmare).
- **Alertele și lista de scadențe:**
  - propuneri de confirmat și programări trecute neconfirmate;
  - cura următoare scadentă (interval implicit 21 de zile, afișată cu 7 zile înainte);
  - cură amânată de reprogramat;
  - reevaluare imagistică scadentă (afișată cu 14 zile înainte);
  - fără imagistică la 56 de zile de la prima cură (roșu după 84);
  - analize nebifate în următoarele 3 zile;
  - amintire de copie de siguranță după 7 zile.
- **Regulile pentru găsirea unui loc liber:** 07:00–18:00, din 30 în 30 de minute, maximum 14 zile de decalare, fără weekend, cu respectarea zilelor și paturilor blocate, fără suprapuneri pentru același pacient.
- **Altele:**
  - istoricul pe programare (maximum 1.000 de intrări);
  - „Revino” (20 de pași);
  - căutarea pacientului;
  - lista proprie de protocoale;
  - butoane rapide +7/+14/+21/+28 de zile și 120/180/240 de minute;
  - „Copiază”;
  - setarea adresei calculatorului.

### 2.2 În calculator (aplicația React)

| Funcție | Unde e în bundle | Observații |
| --- | --- | --- |
| Pacienți salvați (`onco_patients_v1`) | căutare după nume/CNP, „Salvează pacientul”, ștergere, încărcare cu avertisment de verificare | aproximativ 300 de rânduri |
| Fișe salvate (`onco_sheets_v1`) | salvare la generarea fișei, deduplicare, asociere cu programarea | |
| Propunerea ciclului următor în programator | „Propune ciclul următor…”, căutarea unui loc liber în 14 zile, retragerea propunerii | |
| Deep link din programator | „Schemă pregătită”, selectarea automată a schemei | |
| Alegerea dozei la Calcul doze | doză recomandată / personalizată, interval permis, „Salvează dozele”, avertisment „date schimbate → Recalculează” | componenta de doză s-a schimbat mult |
| Medicamentele din „Îngrijiri suportive” | lista refăcută în română (nume, categorii, indicații, moment); 17 medicamente noi marcate „de verificat” | înlocuiește lista în engleză din `useAvailableMedications.ts` |
| Grupele PEV | selector de medicamente cu căutare, „de verificat”, „fără solvent” | |
| Fișa tipărită | aspect nou: vârstă/sex, greutate/înălțime, suprafață corporală, ciclul următor, ora de început/sfârșit, semnătură și parafă, mențiunea alpha | înlocuiește `medical-tables/*` |
| Export Word | refăcut, cu text în română scris direct în cod | înlocuiește `docxExport.ts` |
| Antetul | banda „Versiune alpha”, butonul „Programări” | fără HIPAA / „Numai pentru uz clinic” |
| Funcționarea offline | un singur fișier HTML, cu HashRouter (rute `/`, `/programari`, `*`); codul Word inclus | sursa folosește `BrowserRouter` și încarcă Word separat |
| Catalogul trimis programatorului (`window.__CAT__`) | interval din schemă, tip de tratament (imunoterapie, anti-HER2 etc.), analize recomandate pe schemă (tiroidă la imunoterapie; ecografie cardiacă la anti-HER2 și antracicline; Mg/K/PO4 la cisplatin; markeri tumorali după subtip), eticheta de protocol „Nume [subtip] (categorie, linie)” | eticheta se salvează în programări (`prot`) și servește la asocierea fișelor fără `pid` |
| Validarea completă a CNP-ului | cifra de sex, data nașterii reală, codul județului (01–46, 51, 52), cifra de control, mesaje specifice | sursa verifică doar lungimea; CNP-ul e cheia pentru dozele cumulative |
| Fișa tipărită și Word: normalizări | denumirile solvenților (NaCl 0,9% / Glucoză 5%) și momentele traduse din engleză; A4 portret; numele fișierului Word `fisa-tratament-<CNP>-<regim>-ciclul<n>-<data>.docx` | |
| Butonul „Salvează” pe fiecare pas | cu „Salvat ✓ hh:mm” | |

## 3. Diferențe de date și de calcul

### 3.1 Limitele de doză (GitHub → `oncologie.html` original)

| Medicament | GitHub | `oncologie.html` |
| --- | --- | --- |
| Gemcitabină | 1200 mg/m² | 1250 mg/m² |
| Irinotecan | 180 mg/m² | 350 mg/m² |
| Pembrolizumab | 200 mg | 400 mg |

**Propunere:** păstrăm valorile din `oncologie.html`, pentru că sunt cele folosite acum. Tabelul complet rămâne de confirmat de medic, în „Pas 3”.

### 3.2 Modificări de date din pasul 3 (audit)

Sunt făcute doar în `oncologie.html`:
- numele medicamentelor unificate;
- 5-FU: 46 h în perfuzie continuă, bolus de 2–5 min;
- paclitaxel diluat în NaCl 0,9% 500 mL, în 21 de protocoale;
- eliminarea regulii hepatice la docetaxel.

Toate se mută în fișierele de date noi.

### 3.3 Motorul de calcul

Formulele sunt aceleași (DuBois, Cockcroft-Gault, Calvert). Peste ele s-au adăugat:
- verificarea limitei pe doza finală;
- regulile renale (`__ocRenal`, cu praguri pentru capecitabină și topotecan);
- verificarea dozei orale fixe;
- verificarea concentrației de paclitaxel;
- „fără verificare de doză maximă”;
- validarea datelor pacientului;
- dozele cumulative pe CNP.

În cod, aceeași logică există acum în două locuri: o dată în calculator și o dată în programator. Asta privește limitele și dozele cumulative, dar și normalizarea programărilor, curățarea toxicităților, găsirea unui loc liber și catalogul de analize. Aceasta e problema H9.

### 3.4 Problemă nouă găsită la inventar

Dozele anterioare introduse manual în programator („Doză anterioară din afara aplicației”) sunt legate de **numele** pacientului, nu de CNP. Doi pacienți cu același nume ar avea aceleași doze anterioare la totalul cumulativ. Corectura H4 a acoperit fișele, dar nu și aceste doze. **Propunere:** în versiunea nouă le legăm de CNP, iar datele existente se asociază pe nume, cu confirmare.

## 4. Corecturile din audit, de păstrat în versiunea nouă

Toate trebuie să existe în versiunea nouă, cu test automat:

| Grup | Ce conține |
| --- | --- |
| Pasul 1 | asocierea fișă–programare; XSS la import; istoric, copii și vizualizarea păstrate; 5-FU în perfuzie continuă; clearance necunoscut |
| Pasul 2 | sincronizarea fișierului (fără suprascriere; o scriere pe salvare; ștergeri păstrate; cea mai recentă modificare câștigă; mai multe ferestre) |
| Pasul 3 | decizii clinice (vezi 3.2), avertismentele noi, dozele cumulative pentru oxaliplatin, bleomicină și mitomicină |
| Pasul 4, H5–H8 | criptarea (`vault2.js`, aproximativ 600 de rânduri): AES-GCM, parolă și cod de recuperare, fișiere criptate, carantina intrărilor deteriorate, blocarea în toate ferestrele, lansatorul `.bat` |
| Puncte mici | validarea datelor, confirmare la import, durata programării, rotunjiri, fără date personale în consolă, `lang="ro"` |
| C1–C3, H1–H4 | doze legate de pacient și invalidate la schimbare; doză 0 blocată; avertismente pe fișă/Word; limita pe doza finală cu confirmare; reguli renale monotone; asocierea programare–pacient; dozele cumulative după CNP |

Corecturile sunt aplicate prin 7 scripturi de patch: aproximativ 1.160 de rânduri modificate în bundle, plus seiful criptat.

## 5. Cod nefolosit în sursa de pe GitHub

Aceste fișiere nu sunt folosite de aplicație și lipsesc din `oncologie.html`. Propun să le eliminăm.

- **Componente:**
  - `TabularClinicalTreatmentSheet`
  - `ClinicalTreatmentSheet`
  - `TreatmentCalendar`
  - `AntiemeticProtocolSelector`
  - `BiomarkerProfiler`
  - `SafetyAlertsPanel`
  - `PrintableProtocol`
  - `UnifiedProtocolSelectorOptimized`
  - `SolventVolumeSelector`
  - `GenerateTreatmentSheetButton`
  - `MobileActionBar`
  - `i18n/TranslatedText`
- **Date:**
  - `antiemeticProtocols`
  - `biomarkerTesting`
  - `monitoringProtocols`
  - `regimens/colorectalCancer`
  - `regimens/colorectalTargeted`
- **Utilitare:**
  - `clinicalSafetyEngine`
  - `premedProtocols`
  - `validation`
  - `safetyChecks`
  - `solventValidation`
  - `i18nUtils`
- **Altele:**
  - `hooks/use-mobile`
  - `types/enhanced`
  - `types/ui`
  - `data/regimens/gastrointestinalCancerConsolidated`
  - `components/DatePickerField`, `medical-tables/EditableDateField` (importate, dar nefolosite)
  - `hooks/usePrint`, `App.css`
  - `locales/es`, `locales/fr`, `locales/*/cancerTypes.json`

Mai sunt câteva componente folosite doar parțial. De exemplu, `useMonitoring` trimite date către un server, ceea ce e dezactivat în varianta offline.

## 6. Starea tehnică a sursei de pe GitHub

- `npm ci` și `vite build` merg.
- Verificarea de tipuri TypeScript trece.
- **Testele:** din 169, 143 trec și 26 pică. 30 de fișiere de test eșuează, unele pentru că rulează testele Playwright în Vitest. Testele care pică verifică un comportament vechi (de exemplu, doze negative sau compatibilitatea solventului) și vor fi rescrise sau eliminate.
- **Build-ul** produce mai multe fișiere și cere server. Trebuie configurat să producă un singur `oncologie.html` care merge din `file://`.

## 7. Cerințe pentru versiunea nouă

1. **Compatibilitatea datelor.** Versiunea nouă trebuie să deschidă datele existente. Formatele de mai jos rămân **neschimbate**. Seiful leagă fiecare intrare de numele cheii, așa că o cheie redenumită înseamnă date pierdute.
   - **Chei criptate:**
     - `onco_programator_v1` și sufixele `_view`, `_p`, `_lb`, `_hist`, `_del`, `_b`, `_calc`, `_lim`, `_prior`;
     - `onco_programator_cap`, `onco_patients_v1`, `onco_sheets_v1`;
     - `clinical-treatment-data` (inclusiv `doseWork`);
     - `chemo-app-favorite-regimens`.
   - **Chei necriptate:** `i18nextLng`, `pdfOrientation`, `smartNavSettings`, `theme`, `oc_vault`, `oc_lock_minutes`.
   - **Alte chei:** `ocenc:*`, `ocmeta`, `ocbad:*`.
   - **IndexedDB `onco_prog`** (v2), cu depozitele `h` (fișier/folder) și `b` (copii criptate, maximum 40).
   - **Fișierele:** formatul `onco_enc:2`, conținutul `{v,cap,P,B,U,H,L,R,S,Q,X,A}`, plus formatul vechi (listă simplă). Numele: `programari-oncologie.json` și `programari-AAAA-LL-ZZ.json`.
   - **Câmpurile programărilor**, cu nume scurte (`cod tip dur da ti nt st mo loc trat prot pid cn cyn iv rv fin tox cln pr an`), și stările `programat/efectuat/redus/amanat/anulat`.
   - **Structura fișelor și a pacienților salvați.**
   - **Cheile de date clinice:** id-urile, numele, subtipurile și categoriile regimurilor (eticheta de protocol); **numele medicamentelor în engleză**. Limitele, regulile renale și dozele cumulative caută medicamentul după nume, inclusiv în fișele deja salvate. Numele afișate pot fi traduse doar separat de cheie.
2. **Profilul browserului, nu calea fișierului.** Chrome și Edge tratează toate fișierele `file://` ca o singură origine, așa că datele țin de profilul browserului (cel din lansator), nu de calea fișierului. Versiunile de test se deschid **doar** într-un profil separat, ca să nu atingă datele reale.
3. **Același comportament clinic.** Dozele și alertele trebuie să fie identice cu oracolul pe toate cele 194 de regimuri, cu mai mulți pacienți de test. Fac excepție doar modificările cerute explicit: M2 (alarme false), M8 (avertisment la IMC > 30) și 3.4.
4. **Un singur fișier**, care merge offline:
   - seiful rămâne script clasic, înaintea aplicației, și înlocuiește `localStorage`;
   - aplicația pornește după `__ocVault.ready`;
   - programatorul rămâne într-un iframe `srcdoc`, care moștenește seiful.

   Din `file://` nu funcționează iframe-uri din fișiere separate, workeri sau importuri de module.
5. **Testele de compatibilitate se fac înainte de rescriere.** Fixez fișiere de test reale:
   - un seif criptat (vechi v1 și v2);
   - copii IndexedDB;
   - fișiere `onco_enc:2`;
   - exporturi vechi necriptate;
   - programări fără `pid` sau cu etichete vechi.

   Versiunea nouă trebuie să le citească și să le scrie la loc corect.

## 8. Decizii luate (4 decembrie 2026)

- Nu există o sursă mai nouă decât cea de pe GitHub.
- Nu se mai lucrează în Lovable.
- Codul nou se pune pe branch-ul `pas5-rescriere`, cu pull request la fiecare etapă.
- **M1:** formularul se păstrează criptat la blocare.
- **M5:** exportul Word rămâne cu CNP și nume.
- **M2:** dozele niraparib 300 mg, paclitaxel 200 mg/m² și carboplatin sunt corecte; se elimină alarmele false.
- **M8:** greutate reală, cu avertisment la IMC > 30.
- După fiecare etapă, un verificator independent.

## 9. Întrebări deschise

1. **Programatorul.** Propun să rămână TypeScript „simplu”, nu React, ca modul separat. Ar folosi aceleași module de date și de calcul ca restul aplicației (pacienți, fișe, limite, doze cumulative), iar asta rezolvă H9. O rescriere în React ar adăuga cam 2 sesiuni și un risc mai mare, fără beneficiu pentru utilizator.
2. **Limba.** Aplicația are română și engleză, ambele actualizate, cu 732 de chei. Programatorul, fișa și exportul Word sunt doar în română. Variante:
   - **(a) Doar română:** mai simplu, mai puține locuri de greșeală. Engleza se pierde.
   - **(b) Păstrăm ambele:** fiecare text nou trebuie scris de două ori.
3. **Fișierele nefolosite** (secțiunea 5): le ștergem?
4. **Dozele anterioare legate de CNP** (3.4): de acord?

## 10. Estimare (revizuită după verificarea independentă)

| Etapă | Conținut | Sesiuni |
| --- | --- | --- |
| 0b | Fișiere de test pentru compatibilitatea datelor și oracolul automat (deblocare de test, dată fixă, ID-uri deterministe) | 1 |
| 1 | Date (JSON), motor de calcul unic, teste comparative cu oracolul | 1,5–2 |
| 2 | Ecranele calculatorului (pacienți, CNP, schemă, îngrijiri, doze, detalii, fișă, Word, catalogul pentru programator) | 2,5–3,5 |
| 3 | Programatorul ca modul TS: calendar, fișier și combinare, alerte, „Toate ciclurile”, toxicitate, doze cumulative, cu modulele comune (H9) | 2–3 |
| 4 | Seiful și fișierul de date ca module testate (inclusiv M7) | 1–1,5 |
| 5 | M1–M8, 3.4 și L-urile rămase | 1 |
| 6 | Build într-un singur fișier, testele end-to-end, verificarea finală | 1 |
| **Total** | | **10–13 sesiuni**, plus verificatorul după fiecare etapă (aproximativ +30%) |

În calendar: 3–4 săptămâni. Durata depinde mai ales de cât de repede sunt testate etapele.

## 11. Verificarea independentă a inventarului

Prima versiune a inventarului a fost verificată de un agent independent:
- **Cifrele s-au confirmat:** datele protocoalelor identice, cele 3 limite diferite, numărul testelor.
- **A găsit erori:**
  - routerul;
  - sincronizarea;
  - legătura din programator;
  - lista fișierelor nefolosite;
  - traducerile.
- **A găsit omisiuni:**
  - formatele de date;
  - toxicitatea;
  - „Toate ciclurile”;
  - alertele;
  - catalogul trimis programatorului;
  - validarea CNP;
  - cheile după numele medicamentelor;
  - problema 3.4.

Toate au fost introduse mai sus, iar estimarea a fost refăcută.
