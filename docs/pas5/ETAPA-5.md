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
| L9 | La prima pornire în două ferestre deodată, al doilea seif îl suprascria pe primul, iar datele criptate de prima fereastră nu se mai puteau citi. | Înainte de scriere se verifică dacă seiful a fost creat între timp; dacă da, fereastra spune asta și trece la deblocare. O fereastră care doar arată „Creează parola” trece singură la deblocare când seiful apare în altă fereastră; cheile fereastrei care a pierdut se șterg, iar reîncărcarea ei nu întrerupe o deblocare făcută între timp. Rămâne posibil, foarte rar, ca două ferestre care termină în aceeași milisecundă să treacă amândouă de verificare (browserul anunță schimbările între ferestre cu întârziere). | `stage5.mjs` (L9) |
| L11 | Copia zilnică din folder se rescria la fiecare salvare: o greșeală la prânz ștergea și copia bună de dimineață. | Pe lângă copia zilei (rescrisă ca până acum), prima copie a zilei se păstrează separat: `programari-AAAA-LL-ZZ-prima.json`, scrisă o singură dată. O primă copie goală (scriere întreruptă: Chrome creează fișierul gol înainte de conținut) se rescrie; o eroare la ea nu oprește copia zilei. | `stage5.mjs` (L11) |

Testele din `stage5.mjs` au fost rulate și pe versiunea actuală: eșuează la L4, L6, L9 și L11. Testul L4 rulează cu ceasul care curge (cu ceasul înghețat al testelor, problema de mai sus nu apărea).

## Verificarea independentă

- **Medie, corectată:** salvarea imediată (L4) strica reluarea formularului după blocare (M1, etapa 4): o tastă apăsată în timpul blocării făcea formularul să dispară. Test nou, care eșuează fără corectură.
- **Minore, corectate:** prima copie a zilei putea rămâne goală toată ziua (L11, test nou); reîncărcarea ferestrei care a pierdut (L9) putea întrerupe o deblocare rapidă; o valoare uriașă în doza finală (L2); două erori neprinse rămase (L5); testul L4 nu verifica salvarea reală (refăcut).
- **Notă:** `npx eslint src` raporta deja ~330 de probleme înainte de etapa 5 (din codul preluat); rămân pentru curățenia finală.

## Traducerile, partea 2 (L7)

În așteptarea verificării utilizatorului (tabelul „Traduceri partea 2 – de verificat”).

## Codul

- Programatorul (`src/scheduler/*.ts`) nu mai are `@ts-nocheck`: e verificat de TypeScript, cu aceleași setări ca restul aplicației (nestricte). Funcțiile cu parametri opționali sunt marcate ca atare; elementele paginii, evenimentele, IndexedDB și seiful au tipuri.
- Pachetele nefolosite au fost scoase (110 pachete, între care componentele Radix ale componentelor șterse în etapa 2c, react-query, react-hook-form, zod, recharts, bibliotecile de teste vechi). Rămân uneltele folosite prin nume (TypeScript, ESLint, PostCSS, Autoprefixer, tipurile).
- `npm run test:stage5` rulează testele noi.

## Rezultate

Pe codul de mai sus (fără traducerile partea 2):
- `npm run typecheck` fără erori; `npm run test:core`: 175 de teste; comparația diferențială (3000 de cazuri): fără diferențe neexplicate;
- `test:stage5`, `test:vault`, `test:scheduler`, `test:compat`, `test:app`, U01–U11, `test:sheets`, `test:dom`: toate trec, fără diferențe noi.

O greșeală prinsă de teste în timpul lucrului: la tiparea programatorului, o înlocuire automată a făcut ca funcția care citește elementul apăsat să se cheme pe ea însăși; apăsarea pe o programare nu mai deschidea detaliile. Testul L6 a prins-o; corectată înainte de salvare.
