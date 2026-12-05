# Etapa 2c – Pasul 6: fișa tipărită, Word, fișele salvate

Data: 05.12.2026. Ramura `pas5-rescriere`.

## Ce s-a făcut

| Parte | Unde | Cum s-a verificat |
|---|---|---|
| Textul fișei (fișa tipărită și Word-ul folosesc același model) | `src/core/sheetView.ts` | `sheet-view.test.ts`; fișa și Word-ul pentru toate cele 194 de scheme (`npm run test:sheets`) |
| Fișa tipărită, cu stilurile versiunii actuale (`medical-print.css`) | `src/app/steps/review/TreatmentSheet.tsx`, `src/styles/medical-print.css` | `test:sheets`; fișa tipărită ca PDF (3 pagini pentru CAPEOX + cetuximab) |
| Exportul Word | `src/app/export/treatmentDocx.ts` (biblioteca `docx`) | `test:sheets` (textul fiecărui paragraf, numele fișierului, câte o secțiune pe fișă) |
| Pasul 6: fișa, orientarea Word-ului, „Exportă DOCX”, „Printează”; după export sau tipărire sesiunea se încheie și aplicația revine la pasul 1, ca acum | `src/app/steps/review/ReviewStep.tsx` | F1, F5 |
| Fișele salvate (`onco_sheets_v1`, citite de programator) | `src/core/sheets.ts` (etapa 2b) | `test:sheets`: fișa salvată identică pentru toate schemele; compatibilitate 33/33 |
| Componentele de interfață nefolosite (28) și `use-mobile` | șterse din `src/components/ui`, `src/hooks` | tipurile și compilarea |

## Diferențele decise față de fișa actuală

| Decizie | Pe fișă și în Word |
|---|---|
| O16 | Numele medicamentelor în română (Doxorubicină, Ciclofosfamidă). Numele schemelor și numele fișierului rămân ca acum. |
| Textele clinice (partea 1) | Ziua și durata traduse („3 ore”, „30–60 de minute”, „Ziua 1, ciclul 1”), cu „–” între cifre ca pe fișa actuală. Ce nu e în listă rămâne cu regula de acum. |
| Limitele schimbate (M2, 05.12.2026) | Nota „depășește limita recomandată” dispare unde limita nouă nu mai e depășită (de exemplu paclitaxel 200 mg/m²). |
| Schemele schimbate (05.12.2026, 18 scheme) | Ziua și dozele din schemele noi (de exemplu cetuximab „Ziua 1” în loc de „Ziua 1 cycle 1”). |
| Zilele 8/15 | După fișa zilei 1 urmează câte o fișă pentru fiecare zi 8/15, pe pagină nouă la tipărire și ca secțiune separată (pagină nouă) în Word. Titlul are ziua („CAPEOX + Cetuximab · Ziua 8”), data tratamentului e data zilei respective, iar fișa conține medicamentele și premedicația zilei, observațiile și semnăturile. |

## Rezultate

- `npm run test:sheets`: 194 de scheme; fișa tipărită, Word-ul, numele fișierului și fișa salvată sunt identice cu versiunea actuală în afara diferențelor decise. La schemele schimbate prin decizie și la cele cu zilele 8/15, toate diferențele și textul fișelor zilelor 8/15 (fișa, Word-ul, fișa salvată) sunt fixate în `tests/app/sheets-changed.json`, revizuit rând cu rând: ziua „Ziua 1”, notele „Doză inițială, apoi…” scoase din date, cetuximab 500 mg/m² la 00696a.
- Fluxurile F1, F2, F5 (`TARGET=dist-single/oncologie.html OUT=/tmp/s2new ONLY=F1,F2,F5 node tests/oracle/gen-golden-stage2.mjs`): diferă doar prin deciziile anterioare (traduceri, „deschis/închis”, O15 alegerea volumului, O24 fereastra de confirmare la încărcarea pacientului în locul mesajului, O25 fără alegerea unităților) și prin validarea pacientului, care în versiunea actuală nu pornește cu ceasul înghețat al testelor (vezi ETAPA-2A).
- `tests/oracle/mutants.mjs`: 93 de mutanți, 90 prinși, 3 echivalenți (inclusiv cei noi pentru regulile renale, zilele 8/15 și fișă).
- `npm run test:core`: 157 de teste trec (după corecturile verificării). Comparația diferențială (3000 de cazuri): fără diferențe neexplicate. `npm run test:dom`: 17 ecrane identice. U01–U11 și `npm run test:app`: trec. Compatibilitatea: 33/33 scenarii.

## Verificarea independentă (05.12.2026, commit 7a15c93)

Constatări rezolvate:
- **HIGH:** pe fișa zilei 8/15, o doză modificată de medic apărea fără doza calculată și fără
  alarma de limită. Acum nota arată „Doză modificată de medic; doza calculată: 495 mg (250 mg/m²)”,
  iar alarma de limită și celelalte note se calculează pentru doza zilei, ca la ziua 1.
- Testul fișelor nu verifica schemele schimbate decât până la prima diferență, iar fișele zilelor
  8/15 doar după titlu. Acum toate diferențele și textul întreg al fișelor 8/15 sunt comparate cu
  lista verificată `tests/app/sheets-changed.json`.
- Durata pe fișa zilei 8/15 era copiată din ziua 1 (la FOLFOX + cetuximab „2 ore”, iar vizita de
  120 de minute). Acum: durata de întreținere din text, iar la cetuximab 60 de minute (decizia:
  120 de minute la încărcare, 60 de la a doua administrare); paclitaxel păstrează durata lui.
- Exportul Word care eșuează arată acum un mesaj de eroare (versiunea actuală nu spunea nimic).
- Caracterele de control din textele libere nu mai strică fișierul Word.
- Starea de orientare dublată din `Calculator.tsx` a fost scoasă.

Rămase, cu risc mic: data zilelor 8/15 se calculează doar dintr-o dată de tratament în format
AAAA-LL-ZZ (câmpul de dată o dă mereu așa); pachetele Radix ale componentelor șterse rămân în
`package.json` până la etapa 5. Testele aplicației (`mutants.mjs`) verifică doar codul din
`src/core`; fișa tipărită și Word-ul sunt acoperite de `test:sheets`.

## Rămâne pentru etapa 3

- Fișele salvate ale zilelor 8/15 au data zilei 1 (`treatmentDate`); programatorul trebuie să
  folosească data vizitei.
- Programatorul vechi tipărește fișele salvate cu formatul lui; vizitele din zilele 8/15 trebuie să primească fișa zilei lor (vezi `ETAPA-CLINIC.md`).
