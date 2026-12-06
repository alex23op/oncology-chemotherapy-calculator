# Etapa 5 – Punctele minore rămase

Data: 06.12.2026. Ramura `pas5-rescriere`.

## Punctele din audit

| Punct | Ce era | Ce s-a schimbat | Test |
|---|---|---|---|
| L2 | Doza finală putea fi negativă și reducerea peste 100%. | Doza finală nu scade sub 0; reducerea rămâne între -100% (majorare, ca până acum) și 100%. Câmpurile au și limitele în pagină. Dozele zilelor 8/15 erau deja ≥ 0. | `dose-step.test.ts` |
| L4 | Formularul se salva la 500 ms după ultima tastă; la închiderea ferestrei în acest interval, ultima modificare se pierdea. | Salvarea care așteaptă se face imediat când fereastra se ascunde sau se închide. Blocarea aștepta deja salvarea (etapa 4). Criptarea e asincronă, deci la o închidere bruscă a calculatorului ultimele milisecunde nu pot fi garantate. | `stage5.mjs` (L4) |
| L5 | Erori neprinse la citirea permisiunii fișierului/folderului asociat și la restaurarea unei copii. | Erorile sunt prinse: apare butonul „Reconectează” sau mesajul „Copia nu a putut fi citită.”. | cod (cazuri greu de provocat în test) |
| L6 | Link mort „calculator.html” și deschiderea adresei calculatorului din setări, care putea veni dintr-un fișier importat (inclusiv un link spre alt site). | Linkul și câmpul cu adresa au fost scoase; butonul „Calculator” deschide calculatorul din aplicație. Valoarea veche rămâne în fișierul de date (ascunsă), ca versiunea veche să o găsească. | `stage5.mjs` (L6) |
| L7 | Texte clinice în engleză. | Vezi „Traducerile, partea 2”. | — |
| L9 | La prima pornire în două ferestre deodată, al doilea seif îl suprascria pe primul, iar datele criptate de prima fereastră nu se mai puteau citi. | Înainte de scriere se verifică dacă seiful a fost creat între timp; dacă da, fereastra spune asta și trece la deblocare. O fereastră care doar arată „Creează parola” trece singură la deblocare când seiful apare în altă fereastră. | `stage5.mjs` (L9) |
| L11 | Copia zilnică din folder se rescria la fiecare salvare: o greșeală la prânz ștergea și copia bună de dimineață. | Pe lângă copia zilei (rescrisă ca până acum), prima copie a zilei se păstrează separat: `programari-AAAA-LL-ZZ-prima.json`, scrisă o singură dată. | `stage5.mjs` (L11) |

Testele din `stage5.mjs` au fost rulate și pe versiunea actuală: eșuează la L4, L6, L9 și L11.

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
