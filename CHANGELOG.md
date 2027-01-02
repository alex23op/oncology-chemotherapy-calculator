# Istoricul modificărilor

Cele mai noi sunt primele. Versiunile rescrise se identifică după dată; aplicația nu are încă numere de versiune.
Descrierea pentru utilizatori este în [`distrib/CITESTE-MA.txt`](distrib/CITESTE-MA.txt), iar deciziile medicale, cu sursele lor,
în [`docs/pas5/DECIZII-CLINICE.md`](docs/pas5/DECIZII-CLINICE.md). La fiecare modificare a aplicației se adaugă un rând aici.

## 02.01.2027

- **Interfața și fișa** (deciziile medicului; B-16 – B-20, P-09, P-14 din audit):
  - „Număr F.O.” nu mai are steluță: nu a fost niciodată cerut;
  - „Diagnostic (opțional)”, câmp nou la „Date pacient”: apare pe fișă și în Word și se salvează la pacient. Necompletat, rândul rămâne pentru scris de mână;
  - lângă butonul inactiv „Generează fișa tratament” scrie ce lipsește, de exemplu „Lipsește: CNP”;
  - după tipărire, aplicația întreabă „S-a tipărit fișa?”. La „Nu”, formularul și fișa rămân. Înainte, formularul se golea și când dialogul de tipărire era închis;
  - data tratamentului din trecut, și cea de ieri: întrebare la alegerea datei și la generarea fișei;
  - numele schemelor în română: „săptămânal”, „întreținere”, „monoterapie”, „cu RT”, „/zi”, „la 21 de zile”. „Dose-Dense” rămâne. Dozele, zilele și programul nu se schimbă. Căutarea găsește și numele vechi, iar programările vechi rămân recunoscute;
  - Word: „Document editabil: verificați cu fișa din aplicație.”, în subsolul fiecărei pagini;
  - numele fișierului Word nu mai pierde literele cu diacritice.
- **5-FU 22 de ore pe zi, 4 zile** (cele două scheme cu carboplatină AUC5): durata se scrie „4 zile, perfuzie continuă” (înainte „22 de ore pe zi, 4 zile”). O singură pompă, aceeași doză.
- **Alergii** (decizia medicului): câmp nou, opțional, la „Date pacient”. Apare îngroșat pe fișă și în Word; necompletat, rândul rămâne liber. Se salvează la pacient și nu se pierde dacă pacientul este scris din nou fără alergii: aplicația le amintește sub câmp. Aplicația nu compară alergiile cu medicamentele.
- **Câte o căsuță „Adm.” pentru fiecare zi** (deciziile medicului), la tipărire și în Word, la cele 17 scheme cu medicamente date mai multe zile la rând (BEP, EP, VeIP, VIP, TIP, etopozid în zilele 1–3, EMA-CO, topotecan, Mayo, carboplatină sau cisplatină în zilele 1–4):
  - la chimioterapie, „Z1 ☐”, „Z2 ☐”…, fiecare cu ora ei; la premedicație, câte o coloană pentru fiecare zi;
  - 5-FU în pompă și medicamentele luate acasă rămân cu o singură căsuță.
- **Ciclul și ziua pe fiecare pagină:** „C1 Z8”, „C1 Z1–5” (înainte „Ziua 8”, respectiv „Ziua 1”).
- **Actinomycin D (monoterapie):** programul este „La 14 zile (puls)”, deci se completează și data ciclului următor (înainte rămânea goală). Avertismentul peste 2 mg spune „doza maximă a schemei”, nu „din RCP”.
- „Fără verificare de doză maximă în aplicație” nu mai apare la medicamentele care au doză maximă în schemă: enfortumab vedotin, tisotumab vedotin, trifluridină + tipiracil, dactinomicină în puls.
- **Limitele de doză, verificate în RCP** (deciziile medicului). Dozele schemelor nu se schimbă:
  - metotrexat 1 mg/kg i.m. (boala trofoblastică): avertisment peste 60 mg pe administrare, pe ecran și pe fișă. Nu întreabă nimic la generare;
  - limite ridicate: atezolizumab 1680 mg (era 1200), ciclofosfamidă 800 mg/m² (era 600), ifosfamidă 12000 mg/m² pe ciclu (era 6000), metotrexat în doze mari 12000 mg/m² (era 8000).
- **Curățenie** (nu schimbă dozele, ecranele sau fișele; cele 296 de fișe de referință sunt identice):
  - formele vechi ale schemelor, limitelor și regulilor renale s-au mutat la teste (`tests/original`) și nu se mai livrează;
  - s-au scos textele în engleză care nu se afișau și nu fuseseră verificate: criterii de eligibilitate, rate de răspuns, mecanism de acțiune, monitorizare. „Biomarkeri necesari” se afișează la descrierea schemei și rămâne;
  - unelte de dezvoltare actualizate (Vite 6, Vitest 4, Playwright, ESLint): de la 32 la 5 avertismente `npm audit`.
  - s-au scos și premedicația veche a schemelor și interacțiunile de la adagrasib, care nu se afișau și nu se foloseau;
  - „data de azi” se calculează într-un singur loc (`localDay` din `src/core/text.ts`), în calculator și în programator.

## 01.01.2027

- **Volumul de solvent vine dintr-un singur loc** (auditul din 30.12.2026, B-07, B-08), tabelul revăzut de medic:
  - docetaxelul și carboplatina AUC 2: 500 mL (erau 250 mL); AUC 1.5 și carboplatina în mg/m² cu radioterapie rămân la 250 mL;
  - doxorubicina lipozomală: 500 mL de la exact 90 mg (era de peste 90 mg);
  - oxaliplatina din FOLFOXIRI: mereu 500 mL; nota „250 mL dacă doza ≤ 104 mg” a fost scoasă.
- **Avertisment** la „Calcul doze” când soluția iese mai diluată decât intervalul din RCP (topotecan, ipilimumab, oxaliplatină). Nu oprește fișa, nu întreabă și nu apare pe fișă.
- **Doza premedicației este în mg** (B-09), pe ecran, pe fișă, în Word și pe lista pentru farmacie: „20 mg, 2.5 fiole de 8 mg”. Doza totală și numărul de fiole sunt legate: se scrie oricare. Cât conține o fiolă vine din `src/core/data/premed-units.json` (valorile secției, confirmate de medic) și se poate schimba pe loc. Dacă nu se știe, apare numai doza.
  - mg/m² și mg/kg se calculează: „555 mg (300 mg/m²; 2.22 flacoane de 250 mg)”;
  - unde catalogul are un interval sau fiola secției nu se potrivește cu doza din catalog, doza o scrie medicul; nescrisă, aplicația întreabă, iar fișa arată „doză necompletată”;
  - fișele și formularele vechi cu „2 fiole” arată și doza, când fiola e cunoscută;
  - furosemid comprimate (40 mg), nou în catalog.
- **Nicio premedicație aleasă** (B-10): aplicația întreabă înainte de generarea fișei, la orice schemă și la ziua 1 (înainte numai la zilele 8/15), iar fișa arată „Premedicație: NEALEASĂ” (înainte „Fără premedicație.”). Un PEV gol nu e socotit premedicație.
- **Paclitaxel:** sub medicament, pe fișă, „filtru ≤ 0.22 µm, linie fără PVC”. Nu și la nab-paclitaxel.
- **Fișa care nu se poate salva se vede** (B-13): mesaj roșu „Fișa NU a fost salvată”, în locul celui de succes, și la „Revizuire & Print”, cu „Salvează din nou”. La fel pentru fișele zilelor 8/15. O salvare nereușită nu mai marchează ca ștearsă fișa dinainte.
- **„Generat” arată ora generării** (B-15), aceeași pe ecran, la tipărire și în Word (Word avea numai data). Înainte era ora la care se privea fișa. La fișele generate cu o versiune mai veche nu se scrie nicio oră.
- **Numărul fișei** (P-08): 6 cifre, în subsolul fiecărei pagini tipărite și în Word. Fișa generată din nou, sau cu alt ciclu ori altă dată, are alt număr. Versiunea aplicației nu se scrie nicăieri.
- **Confirmările medicului** (P-06): întrebările la care s-a răspuns „da” la generare rămân în fișa salvată și nu se tipăresc.
- **„Fișele salvate ale pacientului”**, la „Date pacient”: numărul, schema, ciclul, data, ora generării și confirmările.
- **Administrarea i.v., sub medicament**, pe fișă și în Word (P-04, P-10), din RCP (`src/core/data/drug-handling.json`, cu sursa fiecărui rând):
  - vincristină și vinblastină: „NUMAI INTRAVENOS”, îngroșat;
  - filtrul cerut (anticorpi monoclonali și conjugați, cabazitaxel, aflibercept, nab-paclitaxel), „fără filtru în linie” (etopozid, doxorubicină lipozomală), punga ferită de lumină (trastuzumab deruxtecan, sacituzumab govitecan), fără aluminiu (cisplatină, carboplatină, oxaliplatină), fără PVC (cabazitaxel).
- **Vinblastina din VeIP:** bolus, 1–5 minute (era „5 min”, cu volum neales). Doza nu s-a schimbat.
- **Calculul dozelor fără rotunjiri pe parcurs** (B-14): suprafața corporală și clearance-ul intră în calcul cu valoarea exactă (erau rotunjite la 2 zecimale). Pe ecran și pe fișă suprafața rămâne cu 2 zecimale.
  - doza finală se rotunjește o singură dată: sub 10 mg cu 2 zecimale, în rest cu una. La 70 kg și 175 cm: paclitaxel 175 mg/m² 323.4 mg (era 323.8), vincristină 0.8 mg/m² 1.48 mg (era 1.5);
  - la fel dozele zilelor 8/15, reducerile și premedicația pe m² sau pe kg;
  - o depășire a limitei cumulative de cel mult 0.1%, venită din rotunjirea dozelor, nu se semnalează;
  - dozele unui formular neterminat, salvat cu versiunea dinainte, trebuie recalculate („Recalculează”); fișele salvate nu se schimbă.
- La câmpurile de doză, „1.234,5” tastat se citește 1234.5 și când nu e lipit.
- **Limitele de doză** (deciziile medicului):
  - FOLFOXIRI, cu și fără bevacizumab: 5-FU în perfuzie are limita de 3200 mg/m² și nu mai dă avertisment la doza din schemă. La celelalte scheme limita rămâne 2600;
  - doxorubicina: limita cumulativă rămâne 550 mg/m²; de la 400 mg/m² apare, în calculator și în programator, „la pacienții cu risc cardiac, limita este 400 mg/m²”. Nu întreabă nimic la generare și nu se tipărește.
  - 19 medicamente i.v. fără limită (imunoterapie, anticorpi, conjugați, doxorubicină lipozomală, lurbinectedină; `src/core/data/recommended-max.json`): avertisment peste cea mai mare doză recomandată în RCP, pe ecran și pe fișă. Nu întreabă nimic la generare, iar medicul poate alege doza mai mare. Nota „fără verificare de doză maximă în aplicație” rămâne la leucovorină, mesna și la medicamentele cu doză fixă fără limită;
  - panitumumab: 9 mg/kg numai la CAPEOX + Panitumumab, 6 mg/kg la restul; toripalimab 3 mg/kg: avertisment peste 240 mg;
  - doxorubicina lipozomală, la un pacient cu alte antracicline (sau invers): avertisment la dozele cumulative, în calculator și în programator. Totalurile nu se schimbă.

## 31.12.2026
- **„Aplică aceleași modificări” la ciclul următor:** reducerea ajunge pe rândul pe care a fost făcută. La FOLFOX, o reducere a perfuziei de 5-FU ajungea pe bolus, iar perfuzia rămânea la doza întreagă (auditul din 30.12.2026, B-01). Dacă doza din schemă e alta la ciclul nou sau nu e aleasă încă, modificarea nu se aplică, iar un mesaj roșu spune ce a rămas de făcut. Anunțul arată și doza din schemă („5-Fluorouracil 2400 mg/m² −25%”).
- **Întrebări la valori neverosimile**, înainte de generarea fișei (auditul din 30.12.2026, B-03, P-01, P-02, P-03, P-05). Nimic nu se blochează; „Anulează” oprește fișa:
  - doza finală cu peste 50% mai mică decât cea calculată, în orice zi („1.500” scris în loc de 1500 ajungea pe fișă ca 1.5 mg, fără întrebare);
  - ziua 1 redusă, dar zilele 8/15 rămase întregi;
  - greutatea mai mare decât înălțimea (par inversate), sub 40 kg, sub 130 cm, sub 18 ani; apar și în roșu la „Date pacient”;
  - creatinina necompletată sau 0.
- **Plafonul de 2 m² nu se mai pierde:** la generarea fișei, pacientul salvat rămâne cu plafonul ales și cu ultima creatinină; înainte se ștergeau fără mesaj (auditul din 30.12.2026, B-02).
- **Creatinina se completează la fiecare ciclu:** la un pacient ales din listă câmpul e gol, cu ultima valoare și data ei alături. Aplicația rămâne la pasul 1, cu cursorul pe creatinină.
- Fereastra „Confirmați datele pacientului” arată și dacă plafonul e pornit sau oprit. „Calcul doze” arată suprafața folosită („2.00 m² (plafon 2.0 m²; calculată 2.33 m²)”).
- **Fiecare pagină a fișei are datele pacientului** (auditul din 30.12.2026, B-04), la tipărire, în PDF și în Word. Paginile următoare încep cu numele, CNP-ul, Nr. F.O., schema, ciclul, ziua și data tratamentului; jos, pe toate paginile, apar pacientul și „pagina 2 din 3”, numărate separat pentru fiecare fișă (ziua 1, 8, 15). Un medicament sau un PEV nu se mai rupe între pagini, iar capul de tabel se repetă.
- **Bleomicina este în UI peste tot** (auditul din 30.12.2026, B-05): pe ecran, pe fișă, în Word și la dozele cumulative, „30 000 UI” în loc de „30.0 mg” sau „30 unități”. La „Editează”, la dozele anterioare și la limite se scrie în UI; dacă cineva scrie „30” din obișnuință, aplicația întreabă. În fișele salvate valoarea rămâne în unități (1 unitate USP = 1000 UI), deci fișele vechi se adună corect.
- **Dozele pe zi** au „mg/zi” și la „Calcul doze”, ca pe fișă.
- **Plafonul de 125 mL/min la carboplatină se vede** (B-11), pe ecran și pe fișă: „AUC 6 × (125 + 25); clearance 181, plafonat la 125 mL/min”. Doza nu s-a schimbat.
- **Un singur fel de a scrie numerele** (B-12): punct zecimal, cel mult 3 zecimale, fără zero la final („740 mg”, nu „740.0 mg”), mii cu spațiu („30 000 UI”). „NaCl 0,9%” rămâne cu virgulă.
- **Doza pe zi și doza totală** (auditul din 30.12.2026, B-06), pe ecran, pe fișă și în Word:
  - tratamentele pe mai multe zile arată ambele: „1850 mg/zi × 4 zile = 7400 mg”; la 5-FU în perfuzie pe 4–5 zile, „7400 mg în pompă”, fiindcă pompa se pregătește pentru toate zilele, iar durata e „24 de ore pe zi, 4 zile”;
  - 5-FU cu doza întregii perfuzii (46 h, 48 h, FLOT): „doza totală”;
  - topotecanul i.v., vinblastina și dactinomicina au acum „/zi”; mesna, „444 mg × 3 pe zi”;
  - la „Editează”, câmpul spune ce se scrie: „mg/zi”, „mg, doza totală”, „mg pe administrare” sau „UI”.
- Nota „Doză modificată de medic; doza calculată” din fișele zilelor 8/15 scrie bleomicina în UI (scria „30 mg (30 units)”).
- Teste noi din audit (`tests/audit/README.md`); CNP-urile din teste sunt evident fictive (numărul de ordine 000).

## 30.12.2026
- **Doze cumulative, zilele 8/15:** la BEP (bleomicină) și FLOT + durvalumab (oxaliplatină) se adună doza scrisă pe fișa fiecărei zile. O zi omisă nu se mai numără, iar o doză schimbată intră cu valoarea ei.
- La regenerarea unei fișe, fișele zilelor 8/15 omise între timp nu mai rămân salvate.
- **Observații pe fișa de tratament:** la fiecare medicament și una generală, scrise la „Calcul doze”, opționale. Apar pe fișă și în Word, sub medicament și în caseta „Observații”. Nu trec la ciclul următor.
- **Carboplatina:** doza finală se poate scrie direct după „Editează”, iar procentul se calculează singur. Doza și formula Calvert rămân afișate neschimbate.
- Fișa: coloana se numește „Doză finală”, doza schemei apare „AUC 6” (nu „AUC6 AUC”), iar volumul de solvent nu se mai rupe pe două rânduri.
- La corectarea ciclului pe aceeași fișă, solventul și volumul alese nu se mai pierd când se redeschide „Calcul doze”.
- **Calendarul nou al programatorului:** paturile pe coloane (3 la pornire, „+ Adaugă pat”) și coloana „Alte” (rețetă, consultație, imagistică), 08:00–20:00, culoare după coloană. Mutare, lungire și scurtare cu mouse-ul; clic dreapta: mută sau copiază în altă dată, duplică, efectuat, șterge. Formular scurt: doar numele e obligatoriu.
- **Legătura dintre calculator și programator este oprită:** nicio propunere automată, nicio analiză, fără „De programat” și fără lista pentru farmacie. Se poate reporni (`src/core/link.ts`).
- **Dozele cumulative se adună din fișele generate**, socotite administrate; ce nu s-a dat se bifează „nu s-a administrat” la „Calcul doze”.
- Volumele de solvent se completează automat după documentul de referință al secției; la docetaxel, etopozidă și doxorubicina lipozomală, după doza finală. Medicul le poate schimba. Cisplatina la 1000 mL: 2 ore în toate schemele.
- „Șterge toate datele” (Programări → ☰): export, confirmare cu parola, apoi browserul e golit, inclusiv parola.
- Solvent și volum la „Calcul doze”, la fiecare medicament i.v.: tipul precompletat (NaCl 0,9%, glucoză 5%, bolus, pompă elastomerică, fără solvent) și volumul din listă (50–1000 mL). Apar pe fișă, în Word, pe fișele zilelor 8/15 și pe lista pentru farmacie; volumul neales apare „___ mL”. Alegerea se propune la ciclurile următoare.
- Solvent nepotrivit (de exemplu oxaliplatină în NaCl): avertisment și confirmare la generarea fișei; lista e confirmată de medic. Lurbinectedina doar în NaCl 0,9%; leucovorin: la FOLFOX și FLOT în glucoză 5%, odată cu oxaliplatina pe conector Y (cu mențiune pe fișă); la celelalte, implicit NaCl.
- Lista de scheme: fără etichetele de stadiu și linie de tratament, nici în nume. Schemele identice au fost unite: mFOLFOX6, AC-T, Dose-Dense AC-T; pacienții aflați pe o variantă ascunsă o continuă.
- Căutare de scheme în fiecare categorie și în toate odată, după nume, medicamente și descriere, fără diacritice.
- Programator: fișele și pacienții șterși nu mai revin din fișierul de date; omonimii se deosebesc după CNP; „Toate ciclurile” ține ritmul întreținerii; „Folosește fișierul” face întâi o copie; datele imposibile sunt refuzate.
- Seif: o bandă roșie rămâne pe ecran cât timp ultimele modificări nu încap în browser; o modificare făcută într-o fereastră nu mai dispare când salvează cealaltă.
- Fișa cere confirmare la un CNP invalid. Carboplatina: doza orientativă la creatinină foarte mică se calculează corect. Avertisment la doza de încărcare aleasă după primul ciclu.
- 5-FU în perfuzie de cel puțin 22 h: pompă elastomerică; textul „infuzor” a fost înlocuit.

## 29.12.2026
- MVAC la 14 zile: doxorubicina din ziua 2 intră în doza cumulativă, și la curele deja efectuate.
- Teste și CI: `test:scheduler` și `test:dom` își construiesc singure harness-ul oracolului; CI rulează și testele din browser. Aplicația nu se schimbă.
- Olaparib: avertisment renal după RCP Lynparza (31–50 mL/min: 200 mg de două ori pe zi; 30 sau mai puțin: nerecomandat). Doza nu se modifică.
- Schemă nouă, endometru pMMR: durvalumab + chimioterapie, apoi durvalumab + olaparib (DUO-E).

## 28.12.2026
- 17 scheme noi: ginecologic, urologic, cap și gât. Paclitaxel + cetuximab continuă până la progresie, nu 6 cicluri.
- Digestiv: trastuzumab + cisplatină + capecitabină (ToGA), ramucirumab + paclitaxel (RAINBOW), mFOLFIRINOX adjuvant; descrierea BREAKWATER.
- Plămân: întreținere PAPILLON din ciclul 5; scheme noi KEYNOTE-407, PACIFIC și ADRIATIC.
- Sân: docetaxel + trastuzumab + pertuzumab și pembrolizumab + chimioterapie neoadjuvantă (KEYNOTE-522).
- Cap și gât: TCF cu cisplatină 100 mg/m² (TAX 324); schema cu 75 mg/m² rămâne.
- Colorectal: capecitabină 1000 mg/m² cu bevacizumab; nivolumab 240 mg + ipilimumab trecut la linia 1.
- La schemele fără număr fix de cicluri, fișa nu mai arată „din 999”.

## 27.12.2026
- Confirmare la generarea fișei pentru contraindicație renală și pentru depășirea limitei cumulative.
- Dozele cumulative arată curele trecute cu fișă, nemarcate „efectuat”.
- Avertismente după RCP: talazoparib la insuficiență renală, bleomicină după vârstă, durvalumab și tremelimumab la greutate mică, darolutamidă la clearance 15–29.
- Programator: cardul arată ambele fișe ale unei programări și „Efectuat” întreabă; ciclurile viitoare confirmate nu se dublează.
- Solvent corectat pe fișă: oxaliplatina, trastuzumab deruxtecan și carboplatina în glucoză 5%. Volume corectate la metotrexat (EMA-CO, EMA/EP), topotecan și ipilimumab.
- Scheme noi: FLOT + durvalumab; nivolumab 3 mg/kg + ipilimumab (colorectal). EMA-CO cerebral: vincristină 1 mg/m².
- Nota „fără indicație în UE” la schemele la care se aplică.

## 26.12.2026
- Patru scheme noi: cisplatină 60 + etopozid 120 (SCLC limitat), EMA-CO cu metotrexat 1000 mg/m², metotrexat 8 zile cu 1 mg/kg, toripalimab 3 mg/kg.
- SCLC limitat: cisplatină 75 + etopozid 100. Ovar, prima linie: bevacizumab din ciclul 2.
- Selpercatinib sub 50 kg: avertisment cu doza sugerată de 120 mg.

## 23.12.2026
- Auditul 2: corecturi la trecerea între pacienți, la fișe, la dozele cumulative și în programator.
- Avertisment când o zi de administrare cade în weekend sau de sărbătoare.

## 13–14.12.2026
- Auditul extern: fișa nu se mai tipărește după schimbarea datelor sau a dozelor fără o nouă generare; doze pe cicluri la pertuzumab, tremelimumab și goserelin; avertisment pentru același CNP la alt pacient.
- Fișe pentru zilele lipsă ale ciclului (bevacizumab, fulvestrant, paclitaxel, metotrexat).
- Fără solvent pe fișă la administrarea orală, intramusculară și subcutanată.

## 07–10.12.2026
- Verificarea schemelor: 117 scheme corectate; scheme pe faze; fișe separate pentru zilele 8 și 15; scheme noi; dublurile ascunse.
- „Fișă nouă” și „Nu se administrează”.
- Limitele se compară pe totalul ciclului; dozele zilnice apar în mg/m²/zi.
- Auditul terț: avertismente pentru unitatea creatininei, suprafața corporală și antraciclinele asociate; „Total incomplet” la curele fără fișă.
- Vârsta și sexul se completează din CNP. O singură căsuță de observații pe PEV.

## 04–06.12.2026 – rescrierea aplicației (pasul 5)
- Aplicația a fost rescrisă ca un singur fișier offline: nucleul clinic în `src/core`, interfața în `src/app`, programatorul în `src/scheduler` și seiful în `src/vault`.
- Teste față de versiunea anterioară (oracolul), inclusiv compatibilitatea datelor și întoarcerea la versiunea veche.
- Interfața este doar în română, cu textele clinice verificate de medic.
- Fișe și vizite pentru zilele 8 și 15 la cetuximab; amivantamab după PAPILLON și prospect.
- Politică de conținut fără acces la rețea (CSP) și pachetul pentru utilizator (`npm run release`).

## 19.08–10.10.2025
- Fișa de tratament tabelară, cu exportul în Word în locul celui în PDF.
- Datele formularului se salvează local; numele și prenumele sunt în câmpuri separate.
- Premedicația grupată pe PEV.
- Corecturi la calculul carboplatinei, la valorile AUC și la dublarea dexametazonei.
- Aplicația primește numele Onco-Cal.

---

# Istoricul vechi (până la 18.08.2025, în engleză, nemodificat)

## Version 2.5.0 - Restored Dose Calculator Tabs and Patient Fields (2025-08-18)
### Enhancements
- **Restored Tabs Structure**: Added comprehensive tabs interface to DoseCalculatorEnhanced with 5 tabs: Patient Name, CNP, Calendar, Cycle Number, and Observation Number (F.O.)
- **CNP Validation**: Implemented robust Romanian CNP validation (13-digit format) with input sanitization and real-time error feedback
- **Cycle Number Validation**: Added intelligent cycle validation against regimen cycles with support for ranges (e.g., "4-6") and progressive regimens ("Until progression")
- **Calendar Integration**: Integrated date picker for administration date with automatic next cycle date calculation based on regimen schedule
- **Smart Date Calculations**: Enhanced date calculations supporting weekly, bi-weekly, tri-weekly, and monthly schedules
- **Observation Number Field**: Added F.O. (observation sheet) number field for clinical documentation without specific validation constraints
- **Accessibility Enhancements**: Implemented comprehensive ARIA labels, keyboard navigation, and screen reader support
- **Preserved Functionality**: Maintained all existing dose calculation, editing, and history features while adding new patient details interface

### Technical Improvements
- **Type Safety**: Enhanced TypeScript handling for union types in regimen cycles
- **Error Handling**: Added graceful error handling for validation failures with user-friendly toast notifications
- **Date Utilities**: Integrated date-fns for robust date manipulation and formatting
- **Component Architecture**: Maintained clean separation between patient details and dose calculations

### Testing
- **Comprehensive Test Suite**: Added full test coverage for tabs functionality, field validation, and user interactions
- **Accessibility Testing**: Implemented tests for keyboard navigation and screen reader compatibility
- **Input Validation Tests**: Added specific tests for CNP sanitization, cycle validation, and calendar integration

### Translations Enhancement
- **Bilingual Support**: Enhanced existing translations for patient details fields in English and Romanian
- **Validation Messages**: Added user-friendly error messages for CNP and cycle validation in both languages
- **Consistent Terminology**: Maintained consistency with existing medical terminology across the application

## Version 2.4.0 - Enhanced CancerTypeSelector with Error Handling (2025-08-18)
### 🔧 Bug Fixes
- **Fixed Critical Loading Error**: Resolved "can't access property 'filter', c is undefined" error in `CancerTypeSelectorOptimized.tsx`
- **Defensive Programming**: Added comprehensive null/undefined checks for `cancerTypes` data before filtering operations
- **Data Validation**: Enhanced component initialization with proper data validation using existing Zod schemas

### 🛡️ Error Handling & Robustness  
- **Error Boundary Integration**: Wrapped component with `ErrorBoundary` for graceful error handling and recovery
- **Loading States**: Added proper loading indicators during data initialization and validation
- **Error UI**: Implemented user-friendly error state with retry functionality when data loading fails
- **Enhanced Logging**: Improved error logging with structured context for better debugging

### 🔍 Data Integrity
- **Runtime Validation**: Added runtime checks to ensure all cancer type data conforms to expected schema
- **Safe localStorage**: Enhanced localStorage operations with proper error handling for favorites functionality
- **Component Resilience**: Made component robust against undefined data, import failures, and timing issues

### 🌐 Translations
- **Error Messages**: Added comprehensive error handling translations in English and Romanian
- **Loading States**: Added loading and retry button translations for both languages

## Version 2.5.0 - Contextual Search for All Subcategories (2025-08-18)
### 🔍 Advanced Search Functionality
- **Contextual Search Input**: Added sophisticated search functionality that filters regimens by name or drug within selected subcategory
- **Smart Search Activation**: Search input is intelligently disabled until a specific subcategory is selected (not "All Subcategories")
- **Multi-Parameter Search**: Enhanced search to query regimen name, description, and individual drug names for comprehensive results
- **Cross-Category Support**: Contextual search works across ALL cancer categories (Gastrointestinal, Lung, Gynaecological, Genitourinary)

### ⚡ Performance & UX Optimizations
- **Debounced Search**: Implemented 300ms debouncing to prevent excessive API calls and improve performance
- **Dynamic Feedback**: Real-time toast notifications for "no results found" with specific subcategory context
- **Automatic Cleanup**: Search terms automatically clear when changing subcategories to prevent confusion
- **Separated Search Contexts**: Distinguished global cancer search from contextual regimen search for better UX

### ♿ Accessibility & WCAG Compliance
- **WCAG 2.1 AA Compliance**: Added comprehensive aria-labels, aria-describedby, and proper form associations
- **Screen Reader Support**: Enhanced screen reader experience with descriptive help text and status announcements
- **Keyboard Navigation**: Full keyboard accessibility for search input and results navigation
- **Focus Management**: Proper focus management when search becomes available/unavailable

### 🌐 Enhanced Internationalization
- **Comprehensive Translations**: Added complete EN/RO translations for all contextual search features
- **Dynamic Placeholders**: Context-aware placeholder text that adapts to selected subcategory
- **Error Message Localization**: Localized "no results" messages with proper subcategory context
- **Search Help Text**: Translated help text and accessibility labels for all supported languages

### 🧪 Comprehensive Testing Suite
- **Vitest Unit Tests**: Complete test coverage for contextual search functionality across all subcategories
- **Accessibility Testing**: Automated tests for ARIA attributes and keyboard navigation compliance
- **Cross-Subcategory Validation**: Tests ensure search works correctly when switching between different subcategories
- **Performance Testing**: Tests validate debouncing and search performance under various conditions
- **Translation Testing**: Automated verification of proper translation key resolution

### 🔧 Technical Improvements
- **Enhanced State Management**: Improved state handling with proper cleanup and memoization
- **Type Safety**: Full TypeScript support with proper type definitions for search parameters
- **Error Handling**: Robust error handling for edge cases and malformed search queries
- **Memory Optimization**: Proper cleanup of debounced functions and event listeners

## Version 2.4.0 - Simplified Cancer Regimen Selection (2025-08-18)
### 🎯 UX Enhancement - Simplified Filtering
- **Removed Treatment Environment Filter Tabs**: Eliminated confusing neoadjuvant/adjuvant/metastatic filter tabs from cancer selector
- **Visual Treatment Badges**: Treatment environment now displayed as intuitive color-coded badges (metastatic=red, neoadjuvant=blue, adjuvant=gray)
- **Subcategory-Only Filtering**: Streamlined regimen selection to focus on cancer subcategories (Colorectal, Gastric, NSCLC, etc.)
- **Reduced Cognitive Load**: Simplified interface reduces decision fatigue for healthcare professionals

### 🌐 Enhanced Translations
- **Comprehensive Subcategory Support**: Added complete translations for all cancer subcategories (EN/RO)
- **Treatment Environment Labels**: Added proper translations for treatment environment badges
- **Improved Key Structure**: Updated translation keys to support new simplified filtering logic

### 🧪 Testing & Quality
- **Simplified Filter Tests**: Added comprehensive test suite for new subcategory-only filtering
- **Translation Validation**: Tests ensure proper translation display for all subcategories
- **UI/UX Verification**: Tests confirm removal of old filter tabs and presence of new badges

### 📁 Files Modified
- `src/components/CancerTypeSelectorOptimized.tsx` - Removed treatment environment tabs, added visual badges
- `src/locales/en/common.json` - Enhanced subcategory translations
- `src/locales/ro/common.json` - Added Romanian subcategory translations
- `src/test/cancer-selector-simplified.test.tsx` - New test suite for simplified filtering

### ⚡ Performance Impact
- **Faster Selection**: Reduced filtering complexity improves selection speed
- **Cleaner UI**: Less cluttered interface improves user focus on relevant options
- **Better Mobile Experience**: Simplified interface works better on smaller screens

## Version 2.1.1 - i18n Bug Fix & Translation Enhancement (2025-08-18)

### 🔥 Critical i18n Bug Fixes
- **Missing Translation Keys**: Added all missing translation keys for `unifiedSelector.recommendations.*` and `cancerSelector.*` sections
- **Fixed Invalid Key Formats**: Corrected keys with trailing `:` (e.g., `cancerSelector.filter:` → `cancerSelector.filter`)
- **Enhanced Schema Structure**: Added proper nested structure for `recommendations`, `categories`, and `subtype` keys
- **Build Compatibility**: Fixed all translation key import errors that were causing raw keys to display in UI

### 🌐 Translation Improvements
- **Complete English Translations**: Added comprehensive translations for all missing keys including recommendations, filters, and category selections
- **Complete Romanian Translations**: Added full Romanian translations maintaining medical terminology accuracy
- **Extended Language Support**: Added initial French (`fr`) and Spanish (`es`) translation scaffolding
- **Safe Translation Utility**: Created `useSafeTranslation` hook with fallback handling and development warnings

### 🔧 Enhanced i18n Infrastructure
- **Upgraded check-i18n.js**: Enhanced script with multi-language support, invalid key detection, and automatic correction suggestions
- **Key Format Validation**: Added detection for invalid key patterns (trailing `:`, double dots, etc.)
- **Automatic Fixes**: Enhanced `--fix` flag to automatically populate missing keys with English fallbacks
- **Development Warnings**: Added console warnings and toast notifications for missing keys in development mode

### 🧪 Testing & Validation
- **E2E Translation Tests**: Added comprehensive Playwright tests for translation key validation across languages
- **Key Format Testing**: Added tests to detect invalid key formats and ensure proper translation loading
- **Multi-language Navigation**: Added tests for language switching and proper translation display
- **Missing Key Detection**: Added automated detection of missing translation keys during navigation

### 📁 Files Added
- `src/utils/i18nUtils.ts` - Safe translation utility with fallback handling
- `src/test/e2e/i18n-translation-keys.spec.ts` - Comprehensive E2E tests for translation validation
- `src/locales/fr/common.json` - French translation scaffolding
- `src/locales/es/common.json` - Spanish translation scaffolding

### 📁 Files Enhanced
- `src/locales/en/common.json` - Added missing `unifiedSelector.recommendations.*` and enhanced `cancerSelector.*` keys
- `src/locales/ro/common.json` - Added complete Romanian translations for all missing keys
- `scripts/check-i18n.js` - Complete rewrite with multi-language support and validation enhancements

### 🎯 Translation Keys Fixed
**UnifiedProtocolSelector:**
- `unifiedSelector.recommendations.title` → "Recommended Protocols"
- `unifiedSelector.recommendations.description` → "Evidence-based recommendations for {{drugs}} with {{risk}} emetogenic risk"
- `unifiedSelector.recommendations.noRecommendations` → "No specific recommendations available for this regimen"
- `unifiedSelector.recommendations.apply` → "Apply All Recommendations"
- `unifiedSelector.recommendations.clear` → "Clear All Selections"

**CancerTypeSelectorOptimized:**
- `cancerSelector.filter` → "Filter by Treatment Setting" (fixed from invalid `cancerSelector.filter:`)
- `cancerSelector.subtype` → "Subtype"
- `cancerSelector.selectSubtype` → "Select subtype"
- `cancerSelector.categories.*` → Complete category translation set

### ⚠️ Breaking Changes
- Fixed invalid key formats may require component updates if hardcoded keys were used
- Enhanced validation may catch previously ignored translation issues

### 🎯 Next Steps
1. **Complete French & Spanish**: Fully populate French and Spanish translation files
2. **Component Integration**: Update any remaining components to use `useSafeTranslation` utility
3. **CI Integration**: Add i18n validation to GitHub Actions workflow
4. **Medical Terminology Review**: Review medical translations with healthcare professionals
5. **RTL Support**: Consider adding RTL language support for Arabic, Hebrew, etc.

---

### 🔥 Critical Bug Fixes
- **Component Deduplication**: Removed duplicate components (`DoseCalculator.tsx`, `CompactClinicalTreatmentSheet.tsx`, `CancerTypeSelector.tsx`) and updated all imports to use optimized versions
- **Enhanced Validation**: Added comprehensive Zod validation for `TreatmentData` and patient data with proper error handling
- **Solvent Compatibility**: Implemented strict drug-solvent compatibility validation to prevent clinical safety issues (e.g., Oxaliplatin requires Dextrose 5%)
- **Build Errors**: Fixed all TypeScript build errors and test file imports
- **Props Interface**: Updated `DoseCalculatorEnhanced` to include missing `onGoToReview` prop

### ⚡ Performance Optimizations  
- **Import Consolidation**: Updated `Index.tsx` to use `DoseCalculatorEnhanced` instead of the basic version
- **Validation Performance**: Added memoized validation functions to prevent unnecessary re-calculations
- **Bundle Size**: Reduced bundle size by eliminating duplicate component code

### 🧪 Testing Improvements
- **Test Updates**: Updated all test files to use optimized components (`CompactClinicalTreatmentSheetOptimized`, `DoseCalculatorEnhanced`)
- **Validation Tests**: Added comprehensive test suite for validation utilities including solvent compatibility tests
- **Error Handling**: Enhanced error boundary testing and validation error scenarios

### 🔧 Code Quality
- **Type Safety**: Enhanced TypeScript strictness with proper Zod schema validation
- **Error Handling**: Improved error logging and user feedback for validation failures
- **Documentation**: Added inline documentation for validation functions and compatibility rules

### 📁 Files Added
- `src/utils/validation.ts` - Enhanced validation with Zod schemas and solvent compatibility
- `src/utils/solventValidation.ts` - Dedicated solvent validation utilities  
- `src/test/utils/validation.test.ts` - Comprehensive validation test suite

### 📁 Files Removed
- `src/components/DoseCalculator.tsx` - Replaced by `DoseCalculatorEnhanced.tsx`
- `src/components/CompactClinicalTreatmentSheet.tsx` - Replaced by optimized version
- `src/components/CancerTypeSelector.tsx` - Replaced by optimized version

### ⚠️ Breaking Changes
- All components now use optimized versions by default
- Enhanced validation may catch previously ignored data issues
- Stricter solvent compatibility enforcement

### 🎯 Next Steps
1. **Accessibility Improvements**: Enhance ARIA labels and keyboard navigation
2. **Performance Monitoring**: Add comprehensive performance tracking
3. **API Integration**: Prepare for dynamic data loading from xAI API
4. **FHIR Export**: Implement healthcare interoperability standards
5. **Internationalization**: Extend i18n support for additional languages

---

## Version 2.0.0 - Code Review & Enhancement (2024-01-XX)

### 🚨 Critical Fixes
- **Fixed import error** in `cancerTypes.ts` for gastrointestinal regimens
- **Enhanced TypeScript safety** with comprehensive Zod schemas for data validation
- **Added global error handling** with ErrorBoundary component
- **Performance optimizations** with React.memo and useMemo implementations

### 🏗️ Architecture Improvements
- **Modular dose calculations** - Extracted to `utils/doseCalculations.ts`
- **Enhanced state management** - Added undo/redo functionality with useReducer
- **Comprehensive validation** - Zod schemas for all data structures
- **Error boundary implementation** - Global error catching and user-friendly error displays

### 🎯 New Features
- **Calculation history** - Save and restore previous dose calculations
- **Favorites system** - Mark frequently used regimens as favorites
- **Undo/Redo functionality** - Full calculation history with rollback capability
- **Enhanced dose alerts** - Comprehensive warnings for dose limits and concentrations
- **Improved accessibility** - ARIA labels, keyboard navigation, screen reader support

### 🔧 Performance Enhancements
- **Memoized components** - Reduced unnecessary re-renders
- **Optimized filtering** - Cached search and filter operations
- **Lazy loading** - Deferred loading of heavy components
- **Local storage optimization** - Efficient caching of user preferences

### 🛡️ Safety & Validation
- **Enhanced dose validation** - Age, renal, and cumulative dose adjustments
- **Solvent compatibility checks** - Automatic validation of drug-solvent combinations
- **Concentration limits** - Real-time validation of drug concentrations
- **Data schema validation** - Runtime validation of all regimen data

### 🎨 UI/UX Improvements
- **Enhanced tooltips** - Detailed information on hover/focus
- **Better visual feedback** - Clear indication of validation states
- **Improved mobile experience** - Responsive design optimizations
- **Accessibility compliance** - WCAG 2.1 AA compliance

### 📊 Developer Experience
- **Comprehensive logging** - Structured logging with different levels
- **Better error messages** - More descriptive error states
- **Type safety** - Enhanced TypeScript definitions
- **Code organization** - Modular, reusable components

### 🧪 Testing Ready
- **Test utilities** - Helper functions for component testing
- **Mock data structures** - Consistent test data
- **Error simulation** - Testing error states and recovery

### 📱 Future-Proofing
- **API integration ready** - Structured for external data sources
- **Internationalization support** - Enhanced i18n implementation
- **Scalable architecture** - Modular design for easy expansion
- **Version tracking** - Support for regimen versioning

### 🔍 Identified Issues (Resolved)
1. ✅ Import path errors in cancer types
2. ✅ Missing dose limit validations
3. ✅ Inadequate error handling
4. ✅ Performance bottlenecks in filtering
5. ✅ Accessibility compliance issues
6. ✅ Type safety gaps
7. ✅ Data validation vulnerabilities

### 📋 Recommendations for Production
1. **Deploy ErrorBoundary** globally in the application
2. **Implement monitoring** with Sentry or similar service
3. **Add E2E tests** with Playwright for critical workflows
4. **Configure CSP headers** for security
5. **Add performance monitoring** for optimization insights
6. **Regular data validation** against NCCN/ESMO updates

### 🚀 Next Steps
- [ ] Complete test suite implementation
- [ ] Add comprehensive E2E tests
- [ ] Implement monitoring and analytics
- [ ] Add offline support with service workers
- [ ] Integrate with external APIs for real-time data updates