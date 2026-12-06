# Etapa 5 – Punctele minore rămase

Data: 06.12.2026. Ramura `pas5-rescriere`.

## Punctele din audit

| Punct | Ce era | Ce s-a schimbat | Test |
|---|---|---|---|
| L2 | Doza finală putea fi negativă și reducerea peste 100%. | Doza finală nu scade sub 0 (și nici nu trece de 1.000.000 mg, o valoare absurdă pe care câmpul numeric o lăsa să treacă); reducerea rămâne între -100% (majorare, ca până acum) și 100%. O majorare mai mare se poate scrie direct în doza finală. Câmpurile au și limitele în pagină. Dozele zilelor 8/15 erau deja ≥ 0. | `dose-step.test.ts` |
| L4 | Formularul se salva la 500 ms după ultima tastă; la închiderea ferestrei în acest interval, ultima modificare se pierdea. | Salvarea care așteaptă se face imediat când fereastra se ascunde sau se închide. Blocarea aștepta deja salvarea (etapa 4). Criptarea e asincronă, deci la o închidere bruscă a calculatorului ultimele milisecunde nu pot fi garantate. Marcajul ferestrei pentru M1 se pune doar după ce scrierea criptată a ajuns în stocare, altfel o tastă apăsată în timpul blocării făcea formularul să dispară după deblocare. | `stage5.mjs` (L4) |
| L5 | Erori neprinse la citirea permisiunii fișierului/folderului asociat, la restaurarea unei copii și la lista copiilor. | Erorile sunt prinse: apare butonul „Reconectează” sau mesajul „Copia nu a putut fi citită.”. | cod (cazuri greu de provocat în test) |
| L6 | Link mort „calculator.html” și deschiderea adresei calculatorului din setări, care putea veni dintr-un fișier importat (inclusiv un link spre alt site). | Linkul și câmpul cu adresa au fost scoase; butonul „Calculator” deschide calculatorul din aplicație. Valoarea veche rămâne în fișierul de date (ascunsă), ca versiunea veche să o găsească. | `stage5.mjs` (L6) |
| L7 | Texte clinice în engleză. | Vezi „Traducerile, partea 2”. | — |
| L9 | La prima pornire în două ferestre deodată, al doilea seif îl suprascria pe primul, iar datele criptate de prima fereastră nu se mai puteau citi. | Înainte de scriere se verifică dacă seiful a fost creat între timp; dacă da, fereastra spune asta și trece la deblocare. Dreptul de a crea seiful se ia printr-o tranzacție în baza de date internă a browserului (IndexedDB), pe care browserul o aplică pe rând între ferestre: doar o fereastră poate crea seiful, iar cealaltă spune asta și trece la deblocare. (O verificare doar în localStorage nu ajungea: browserul anunță scrierile celorlalte ferestre cu întârziere, iar testul cu două ferestre apăsate deodată a arătat două seifuri create într-una din trei rulări.) Un drept luat de o creare care n-a reușit expiră după un minut. O fereastră care doar arată „Creează parola” trece singură la deblocare; cheile fereastrei care a pierdut se șterg, iar reîncărcarea ei nu întrerupe o deblocare făcută între timp. | `stage5.mjs` (L9) |
| L11 | Copia zilnică din folder se rescria la fiecare salvare: o greșeală la prânz ștergea și copia bună de dimineață. | Pe lângă copia zilei (rescrisă ca până acum), prima copie a zilei se păstrează separat: `programari-AAAA-LL-ZZ-prima.json`, scrisă o singură dată. O primă copie goală (scriere întreruptă: Chrome creează fișierul gol înainte de conținut) se rescrie; o eroare la ea nu oprește copia zilei. | `stage5.mjs` (L11) |

Testele din `stage5.mjs` au fost rulate și pe versiunea actuală: eșuează la L4, L6, L9 și L11. Testul L4 rulează cu ceasul care curge (cu ceasul înghețat al testelor, problema de mai sus nu apărea).

## Verificarea independentă

- **Medie, corectată:** salvarea imediată (L4) strica reluarea formularului după blocare (M1, etapa 4): o tastă apăsată în timpul blocării făcea formularul să dispară. Test nou, care eșuează fără corectură.
- **Minore, corectate:** prima copie a zilei putea rămâne goală toată ziua (L11, test nou); reîncărcarea ferestrei care a pierdut (L9) putea întrerupe o deblocare rapidă; o valoare uriașă în doza finală (L2); două erori neprinse rămase (L5); testul L4 nu verifica salvarea reală (refăcut).
- **A doua verificare (traducerile și dreptul de creare a seifului):** fără probleme grave sau medii. Corectate: o creare eșuată în aceeași fereastră poate fi reluată imediat (dreptul e legat de fereastră); dreptul expiră și dacă ceasul a fost dat înapoi; IndexedDB fără răspuns în 3 s nu mai blochează ecranul; fereastra care a pierdut nu mai șterge cheile unei deblocări făcute între timp. Cele 363 de traduceri au fost citite una câte una: niciun medicament, număr, zi, interval sau negație schimbată. Două observații pentru utilizator: o descriere în care „metastatic” se aplică acum doar cazului cu mutație BRCA, și numele studiului „MARIPOSA-2” la schema EGFR exon 20, linia 1, care pare greșit chiar în datele originale (studiul de linia 1 pentru exon 20 este PAPILLON).
- **Notă:** `npx eslint src` raporta deja ~330 de probleme înainte de etapa 5 (din codul preluat); rămân pentru curățenia finală.

## Traducerile, partea 2 (L7)

363 de texte clinice în engleză, traduse și verificate de utilizator (06.12.2026, tabelul „Traduceri partea 2 – de verificat”):
- 30 de avertismente la depășirea limitei de doză (ecranul „Calcul doze”);
- 68 de note la medicamente (fișa tipărită și Word);
- 76 de texte la „Program” (Detalii tratament);
- 189 de descrieri ale schemelor (Selectare regim; căutarea găsește și textul românesc).

Utilizatorul a corectat 14 descrieri („cu mutație BRAF V600E”, „cu dMMR/MSI-H”, „sensibil la platină”, „risc favorabil”, „rezistentă la metotrexat”, „Terapie adjuvantă standard cu…”). La cererea lui, aceeași regulă s-a aplicat și la 11 descrieri asemănătoare („cu dMMR/MSI-H”, „cu mutație KRAS G12C”, „sensibil la platină”), trecute în tabel cu litere înclinate. Un spațiu lipsă („V600E(BEACON”) a fost pus.

Traducerile sunt doar la afișare (`src/core/data/clinical-text.ro.json`, secțiunile `limitWarnings`, `schedules`, `drugNotes`, `regimenDescriptions`): textul în engleză rămâne valoarea internă, citită de verificarea limitei de doză („weekly”, „q3w”) și de intervalul ciclului, și rămâne în fișele salvate. Testele unitare verifică acoperirea exactă a textelor din date; comparațiile cu versiunea actuală (ecrane, fișe, Word) aplică aceeași listă textului vechi, așa că orice altă diferență rămâne eșec.

### Studiile citate și amivantamab (06.12.2026)

La cererea utilizatorului s-au verificat toate cele 34 de studii citate în descrierile schemelor (publicațiile studiilor, rapoartele EMA): 29 se potrivesc cu schema. Cinci au fost corectate, iar doza de amivantamab a fost refăcută după PAPILLON și prospectul Rybrevant (vezi DECIZII-CLINICE.md, „Etapa 5”). O verificare independentă a schimbării a găsit că fișa zilei 1 arăta toată doza, fără fișă pentru ziua 2, că nimic nu verifica greutatea și ciclul față de varianta aleasă și că durata și diluția nu corespundeau prospectului; toate au fost corectate cu acordul utilizatorului (ziua 2 pe fișă separată, avertisment la nepotrivire, durata pe zile, 250 mL). Fișa de referință a testului folosește intenționat prima variantă (sub 80 kg) la un pacient de 80 kg, deci trece și prin avertisment. Schemele schimbate sunt în `regimen-changes.json` (o schemă schimbată de două ori păstrează forma inițială și are motivul nou în `also`). Teste: `extra-days.test.ts` (variantele, doza fixă în zilele 8 și 15, cetuximab neschimbat), `data-patient.test.ts` (forma veche identică cu versiunea actuală).

## Codul

- Programatorul (`src/scheduler/*.ts`) nu mai are `@ts-nocheck`: e verificat de TypeScript, cu aceleași setări ca restul aplicației (nestricte). Funcțiile cu parametri opționali sunt marcate ca atare; elementele paginii, evenimentele, IndexedDB și seiful au tipuri.
- Pachetele nefolosite au fost scoase (110 pachete, între care componentele Radix ale componentelor șterse în etapa 2c, react-query, react-hook-form, zod, recharts, bibliotecile de teste vechi). Rămân uneltele folosite prin nume (TypeScript, ESLint, PostCSS, Autoprefixer, tipurile).
- `npm run test:stage5` rulează testele noi.

## Rezultate

Pe varianta finală (cu traducerile partea 2): `test:core` 184 de teste; comparația diferențială fără diferențe neexplicate; `test:stage5` (testul cu două ferestre rulat de 10 ori la rând fără eșec), `test:vault`, `test:scheduler`, `test:compat`, `test:app`, U01–U11, `test:sheets` (194 de scheme), `test:dom`: toate trec.

Înainte de traduceri:
- `npm run typecheck` fără erori; `npm run test:core`: 175 de teste; comparația diferențială (3000 de cazuri): fără diferențe neexplicate;
- `test:stage5`, `test:vault`, `test:scheduler`, `test:compat`, `test:app`, U01–U11, `test:sheets`, `test:dom`: toate trec, fără diferențe noi.

O greșeală prinsă de teste în timpul lucrului: la tiparea programatorului, o înlocuire automată a făcut ca funcția care citește elementul apăsat să se cheme pe ea însăși; apăsarea pe o programare nu mai deschidea detaliile. Testul L6 a prins-o; corectată înainte de salvare.
