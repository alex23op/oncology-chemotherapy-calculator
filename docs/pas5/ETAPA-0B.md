# Etapa 0b – Testele de compatibilitate și oracolul automat

Data: 2026-12-04. Etapa face parte din [planul de lucru](PLAN.md).

## Ce s-a făcut

1. **Oracolul.** Versiunea actuală a fost copiată neschimbată în `tests/oracle/oncologie-oracle.html`, cu amprenta sha256 alături. Pe baza ei, `build-harness.mjs` construiește un „harness”: aceeași aplicație, la care se adaugă cod în două locuri. Codul adăugat **doar expune** funcțiile interne, fără să înlocuiască nimic.
   - Trei funcții sunt definite în interiorul ecranelor: BSA, clearance-ul și calculul pe medicament. Acestea se copiază textual din fișier.
   - **Copierea a fost verificată:** în 11 cazuri parcurse prin interfața reală, dozele afișate de aplicație sunt identice cu cele calculate de harness.
2. **Mediul de test:**
   - Chrome cu un profil temporar, nou la fiecare rulare, care nu atinge datele reale;
   - ceas fix: 04.12.2026, 09:00;
   - generator de numere aleatoare cu sămânță fixă;
   - limba română.

   Fiecare generator a fost rulat de două ori și a dat de fiecare dată rezultate identice.
3. **Fișierele de referință** (`tests/golden/`):

   | Fișier | Ce conține |
   | --- | --- |
   | `engine/` | 12 pacienți de test × 194 de regimuri × scenariile de alegere a dozei (2.880 de cazuri). Pentru fiecare: doze, alerte renale și de limită, verificări, mențiunile de pe fișă, doze finale modificate, toate volumele, condițiile de generare a fișei. Separat: BSA și clearance cu unități; validarea pacientului; CNP; limitele (33 de medicamente); regulile renale; intervalul ciclului pentru toate regimurile; catalogul trimis programatorului; catalogul de îngrijiri suportive (44 de medicamente, 17 „de verificat”); solvenții PEV |
   | `scheduler/` | funcțiile programatorului pe un set realist de programări (scadențe, alerte, loc liber, „Toate ciclurile”, normalizare, toxicitate, combinare, asocierea fișelor, lista pentru farmacie, doze cumulative, ștergerea fișelor vechi). Plus **copiile din calculator**: dozele cumulative pe CNP, construirea, deduplicarea și asocierea fișelor. În etapa 1 aceste copii se unifică cu cele din programator |
   | `ui/` | 11 fluxuri complete: ecranul de doze, fișa tipărită, exportul Word, dialogurile (inclusiv refuzul confirmării la depășirea limitei), înregistrările salvate |
   | `sheets/` | fișa tipărită, exportul Word și înregistrarea fișei pentru **toate cele 194 de regimuri** |
   | `compat/` | rezultatul celor 33 de scenarii de compatibilitate (punctul 5) |
4. **Fișierele de compatibilitate** (`tests/fixtures/`), create cu **patru** versiuni reale ale aplicației:
   - **originalul** primit înainte de audit, adică versiunea cea mai probabil folosită cu date reale;
   - versiunea dinainte de criptare;
   - versiunea cu seif v1;
   - versiunea actuală (seif v2).

   Pentru fiecare există:
   - profilul de browser așa cum e pe disc;
   - fișierul de Export;
   - fișierul de date;
   - valorile pe care le vede aplicația.

   În fiecare versiune, câteva programări au fost create prin formularul acelei versiuni, iar fișa prin interfața ei. Restul setului de test e adăugat prin stocarea aplicației; acest lucru e marcat în fișiere.

   Mai există fișiere vechi sau greșite pentru import:
   - listă simplă;
   - etichete vechi, fără `pid`;
   - fișier cu cod XSS;
   - JSON invalid;
   - date invalide;
   - formă greșită.
5. **33 de scenarii de compatibilitate** (`run-compat.mjs`). Fiecare verifică trei lucruri:
   - **ce stochează** aplicația;
   - **ce afișează:**
     - în programator: alertele, calendarul, 6 zile cu fiecare programare deschisă, săptămâna, lista pentru farmacie, căutarea, dozele cumulative, copiile, istoricul, paturile;
     - în calculator: căutarea pacienților salvați;
   - **securitatea:** nicio cheie necriptată, intrări puse deoparte, nicio eroare, niciun cod XSS executat.

   Scenarii:

   | Grup | Ce verifică |
   | --- | --- |
   | Profiluri | v2; parolă greșită; v1 cu activarea recuperării și cu „Mai târziu”; trecerea la criptare pentru versiunea dinainte de criptare și pentru original |
   | Formularul salvat | restaurat după 3 ore (v2 și original); expirat după 25 de ore; la 2 minute |
   | Seiful | o intrare deteriorată e pusă deoparte; datele necriptate injectate sunt ignorate; restaurarea dintr-o copie automată |
   | Importuri | 11 fișiere, inclusiv cele vechi și cele greșite |
   | Altă parolă | 4 scenarii: parola veche sau codul de recuperare, v1 și v2 |
   | Fișierul de date | deschis, modificat, **scris înapoi** (conținutul decriptat e verificat), apoi **redeschis** într-un profil nou; pentru 4 versiuni |
   | Ciclu complet | Export → Import |

   Pe versiunea actuală trec toate și dau același rezultat la fiecare rulare.

## Verificarea independentă

Verificatorul a confirmat:
- oracolul e identic cu versiunea livrată;
- harness-ul doar adaugă cod;
- funcțiile copiate sunt aceleași;
- rezultatele sunt reproductibile;
- cifrele din document sunt corecte.

A găsit însă lipsuri importante, pe care **le-am corectat**:

| Problemă | Corectură |
| --- | --- |
| HIGH-1: scenariile verificau doar stocarea, nu ce afișează aplicația. O versiune care nu mai arăta programările ar fi trecut testele. | Probe de interfață în programator și calculator |
| HIGH-2: formularul salvat și dozele salvate nu erau citite niciodată (ceasul de test era la 0 minute de la salvare) | Scenarii la +3 h, +25 h, +2 min |
| HIGH-3: nu se verifica ce scrie aplicația înapoi în fișierul de date | Conținutul scris e decriptat și comparat, apoi fișierul e redeschis într-un profil nou; plus un ciclu Export → Import |
| HIGH-4: lipseau fișierele create cu versiunea originală | Adăugată ca a patra versiune; programările create și prin formularul fiecărei versiuni |
| HIGH-5: dozele cumulative din calculator, deduplicarea și construirea fișelor nu aveau referință | Adăugate în `scheduler/` |
| MEDIUM-1: testele erau stricte pe detalii neimportante (texte de dialog, nume de chei auxiliare) | Separate: `strict` (date, afișare, securitate) și `info` (raportate, fără să pice testul) |
| MEDIUM-2: niciun test cu date deteriorate, injectate sau cu restaurare din copie | 3 scenarii noi |
| MEDIUM-3: dialogurile din fluxurile UI nu erau înregistrate | Înregistrate, plus cazul de refuz |
| MEDIUM-4: lipseau catalogul de îngrijiri suportive, solvenții, analizele, tipurile de tratament | Adăugate |
| LOW | Scrierea unei excepții ca rezultat așteptat e refuzată, iar browserul se închide întotdeauna. Scenariile au sămânță și oră proprii, ca ID-urile noi să nu se suprapună cu cele din fișiere. Cifrele din O1 au fost corectate. |

**A doua verificare** a confirmat că HIGH-1, 4 și 5 și MEDIUM-1–4 sunt închise. A găsit încă două lipsuri, pe care le-am corectat și pe acestea:

| Problemă | Corectură |
| --- | --- |
| HIGH-3 (rămas): fișierul scris de o versiune era verificat doar de aceeași versiune. O versiune nouă ar fi putut scrie fișiere pe care **versiunea actuală nu le poate deschide** (de exemplu, alt format de criptare) și tot ar fi trecut testele. Ar fi blocat calculatoarele neactualizate și revenirea la versiunea veche. | Fișierul de date scris și exportul sunt deschise acum cu **versiunea actuală (oracolul)**, într-un profil nou. Rezultatul face parte din verificarea strictă (`oracleReadsWritten`, `oracleReadsExport`). |
| MEDIUM (formularul): dozele salvate erau egale cu cele recalculate, deci un formular restaurat greșit nu se putea deosebi. | Fișierele de test au acum doze modificate de mână: doxorubicină redusă cu 20%, ciclofosfamidă 1100 mg introdusă manual, timp de administrare schimbat. |

**Verificare că testele prind erorile.** Am rulat scenariile pe versiunile modificate intenționat de verificator:
- programatorul nu încarcă programările;
- formularul nu se citește;
- fișierul de date e scris gol;
- numărul de paturi nu se citește;

și pe versiunea veche (v1). Rezultatele sunt în secțiunea [Control negativ](#control-negativ).

## Comportamente ale versiunii actuale observate la generare

Sunt înregistrate în oracol așa cum sunt. **Nu le corectez fără decizie.**

| # | Observație | Unde | Propunere |
| --- | --- | --- | --- |
| O1 | **Alarmă falsă din rotunjire.** Când doza din schemă este chiar limita, doza finală rotunjită împărțită la BSA iese puțin peste limită. Apare „Doza finală … depășește limita”, iar la generarea fișei se cere confirmare. Medicamente afectate: paclitaxel 175 și 80 (săptămânal), docetaxel 100, cisplatin 100, cetuximab 400, irinotecan 350, cabazitaxel 25. Sunt 122 de înregistrări (medicament × caz) în setul de test. | `__ocFinalAlert` | Etapa 5, împreună cu M2 |
| O2 | **Doze planificate dintr-o fișă cu alt nume.** Pentru o programare legată de o fișă pe **alt nume**, dozele cumulative planificate se iau totuși din acea fișă. | `cumulativeFor`, `j$` | Etapa 3: nu se iau doze dintr-o fișă cu alt nume |
| O3 | **Date în trecut la „Toate ciclurile”.** Poate propune date în trecut. | `planSeries` | De discutat în etapa 3 |
| O4 | **Dozele anterioare sunt legate de nume.** Un omonim cu alt CNP primește aceleași doze anterioare, atât în programator, cât și în calculator. | `_prior` | Decis: CNP, etapa 3 |
| O5 | **Exporturile v1 nu se deschid cu codul de recuperare.** Se deschid doar cu parola. | seif | Comportament prevăzut |
| O6 | **Salvarea unei fișe șterge fișa omonimului.** Fișele se deduplică după nume, schemă și ciclu, fără CNP. Salvarea fișei unui pacient șterge fișa unui **omonim cu alt CNP** pentru aceeași schemă și același ciclu. Afectează lista pentru farmacie și dozele cumulative ale omonimului. | `A$` | **Etapa 1**: deduplicare care ține cont de CNP |
| O7 | **Formularul salvat cu mai puțin de 5 minute înainte nu se restaurează.** După reîncărcare sau blocare, formularul apare gol. | stare formular | Este M1, etapa 5 |
| O8 | **ID-urile programărilor noi se bazează pe ora exactă.** Două programări create în aceeași milisecundă pe două calculatoare ar avea același ID. Riscul e teoretic. | programator | Etapa 3: sufix aleator |
| O9 | **Regimuri fără interval cunoscut.** După generarea fișei, aplicația merge la „Detalii tratament” (cere data ciclului următor), nu la fișă. | calculator | Comportament păstrat |
| O10 | **Premedicația din regim nu apare automat pe fișă.** Apare doar dacă e aleasă la „Îngrijiri suportive”; altfel fișa scrie „Fără premedicație”. | calculator | **Confirmat (04.12.2026): rămâne așa.** Premedicația nu se adaugă automat; medicul o alege de fiecare dată. |
| O11 | **Pacientul revine după o intrare deteriorată.** Lista de pacienți e deteriorată și pusă deoparte, dar pacientul reapare, pentru că e salvat din nou la restaurarea formularului. | calculator | Comportament păstrat |
| O13 | **Dozele editate în versiunea originală nu se reiau după actualizare.** Versiunea originală salva dozele fără identitatea pacientului. Din C1, dozele sunt legate de pacient, așa că versiunea actuală nu le mai folosește și le recalculează. E intenționat: dozele nu se pot transfera la alt pacient. | calculator | Comportament păstrat |
| O12 | **Text netradus pentru cititorul de ecran.** Eticheta câmpului „Doză finală” conține textul `{drug}`, neînlocuit. | calculator | Etapa 2 |

## Ce nu acoperă încă etapa 0b

Aceste puncte trebuie acoperite **înainte de etapa indicată**, tot pe oracol, ca să existe o referință la rescriere:

| Ce | Înainte de |
| --- | --- |
| Legătura din programator (`#/?regimen=&appt=`), retragerea propunerii de ciclu, mai multe grupe PEV pe aceeași fișă | etapa 2 |
| Combinarea la conflict (Combină / Folosește fișierul / datele din browser), ștergerile marcate după 400 de zile, avertismentul la înlocuirea fișierului cu unul necriptat, sincronizarea între ferestre, copiile zilnice în folder | etapa 3 |
| Fluxurile din interfața programatorului: introducerea toxicității, confirmarea seriilor, blocarea zilelor, „Revino”, plafonul istoricului | etapa 3 |
| Seiful: blocarea după inactivitate, blocarea în toate ferestrele, schimbarea parolei, „Am uitat parola” | etapa 4 |

## Cum se folosesc în etapele următoare

- **Etapa 1:** testele motorului nou compară cu `golden/engine/` (numere cu toleranță 1e-9, texte exact) și cu `golden/scheduler/`.
- **Etapa 2:** testele end-to-end compară cu `golden/ui/` și `golden/sheets/`.
- **Etapa 3:** programatorul compară cu `golden/scheduler/`.
- **De la etapa 4:** `node tests/oracle/run-compat.mjs dist/oncologie.html` trebuie să treacă (partea `strict`).
- Orice diferență intenționată (M2, M8, O1, O2, O4, O6, O7) se notează explicit în test, cu motivul.

## Control negativ

Scenariile au fost rulate pe versiuni stricate intenționat. Fiecare versiune stricată trebuie să pice cel puțin un scenariu, iar asta s-a întâmplat la toate:

| Versiune stricată | Scenarii rulate | Rezultat |
| --- | --- | --- |
| programatorul nu încarcă programările | profile-vault-v2, import-original-export | ambele PICĂ ✔ |
| formularul salvat nu se citește | form-restore-3h-vault-v2, form-restore-3h-original | ambele PICĂ ✔ |
| fișierul de date / exportul se scrie gol | open-datafile-vault-v2, export-roundtrip-vault-v2 | ambele PICĂ ✔ |
| numărul de paturi din fișier nu se citește | open-datafile-original (pică ✔); profile-vault-v2 trece, corect, pentru că acolo nu se citește niciun fișier | ✔ |
| versiunea veche (seif v1) | profile-vault-v2, import-v2-export, import-plain-export | toate PICĂ ✔ |
| `aadfile` (al doilea verificator): fișierele se scriu într-un format de criptare pe care versiunea actuală nu îl poate deschide | open-datafile-vault-v2, export-roundtrip-vault-v2 | ambele PICĂ ✔ |
| `nodosework` (al doilea verificator): formularul restaurat ignoră dozele salvate | form-restore-3h-vault-v2 PICĂ ✔; form-restore-3h-original trece, corect: dozele din versiunea originală oricum nu se reiau (O13) | ✔ |
