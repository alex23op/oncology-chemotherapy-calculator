# Etapa 3 – Programatorul

Data: 06.12.2026. Ramura `pas5-rescriere`.

## Ce s-a făcut

| Parte | Unde | Cum s-a verificat |
|---|---|---|
| Referințele care lipseau, luate din versiunea actuală prin interfață: blocarea zilelor și „Revino”, „Toate ciclurile”, toxicitatea, sincronizarea între ferestre, ștergerile marcate (400 de zile), combinarea la deschiderea fișierului (Combină / Folosește fișierul / datele din browser), fișierul necriptat, copiile în folder | `tests/oracle/gen-golden-stage3.mjs`, `tests/golden/stage3` | rulate pe aplicația nouă cu `tests/app/stage3-compare.mjs` |
| Programatorul împărțit în modulele lui originale (`logic`, `patients`, `sheets`, `cumulative`, `main`), refăcute din `scheduler.js`; compilate cu esbuild într-un script pentru iframe | `src/scheduler/*.ts`, `vite.app.config.ts` | scriptul refăcut e echivalent cu cel vechi (diferă doar redenumiri de variabile); referințele etapei 3, compatibilitatea |
| H9: copiile de calcul înlocuite cu modulele comune: programările (`src/core/appointments.ts`, nou), fișele, dozele cumulative, pacienții | `src/scheduler/{logic,sheets,cumulative,patients}.ts` | funcțiile programatorului comparate cu versiunea actuală (`src/scheduler/__tests__/functions.test.ts`); comparația diferențială |
| `src/legacy` păstrează doar seiful; programatorul a ieșit de acolo | `src/legacy`, `scripts/extract-legacy.mjs` | — |

## Modificările de comportament

| Decizie | Ce s-a schimbat | Test |
|---|---|---|
| O8 | Id-ul unei programări sau al unei zile blocate: ceasul + 4 caractere aleatoare. | `scheduler-stage3.mjs` |
| O3 | „Toate ciclurile” nu mai propune date din trecut: primul ciclu cel mai devreme azi, următoarele de la el; întârzierea apare în listă („întârziere 43 zile (scadența 22.10.2026)”). | `functions.test.ts`, `scheduler-stage3.mjs` |
| O2 | O fișă legată de programare, dar pe alt nume, e semnalată și dozele ei nu se adună la cumulative (nici efectuate, nici planificate); apare un avertisment, în programator și în calculator. Versiunea actuală nu semnala fișa pe alt nume când numele nu avea cifre și fișa nu avea CNP; corectat. | `functions.test.ts`, `scheduler-stage3.mjs` |
| O4 | Dozele anterioare (din afara aplicației) se leagă de CNP. La pornirea programatorului, cele introduse pe nume se mută la CNP-ul pacientului; la omonimi (mai multe CNP-uri pentru același nume) medicul alege, o singură dată pentru fiecare nume; fără CNP cunoscut rămân pe nume. O doză nouă se salvează pe CNP (scris direct, singurul cunoscut pentru nume sau ales la omonimi). Dozele rămase pe nume se folosesc în continuare, dar cu avertisment, în programator și în calculator. | `cumulative-o4.test.ts`, `scheduler-stage3.mjs` |
| H9 (consecință) | Calculatorul curăță acum programările ca programatorul: tipul și tratamentul doar din listele cunoscute. | `functions.test.ts` |

## Zilele 8/15 în programator (din `ETAPA-CLINIC.md`)

- Editarea unei vizite din ziua 8/15 o păstrează vizită a zilei (`zi`), fără intervalul schemei.
- Vizita din ziua 8/15 nu mai are butoanele „Calculator”, „Propune următoarea” și „Toate ciclurile”; cardul și calendarul arată ziua.
- Alerta spune „ziua 8 a ciclului 2 propusă din calculator”, nu „ciclul 2 propus”.
- Scadența ciclului următor se socotește de la ziua 1 a ciclului, nu de la vizitele din zilele 8/15.
- Fișa potrivită unei vizite ține cont de zi (`matchSheet` comun), deci lista pentru farmacie primește fișa zilei.
- Fișele salvate ale zilelor 8/15 au data zilei lor.
- Pembrolizumab 400 mg: propunerea are intervalul de 42 de zile pe programare (`iv`), iar programatorul folosește intervalul programării.

## Rezultate

- `npm run test:core`: 168 de teste (inclusiv `src/scheduler/__tests__`).
- `npm run test:scheduler`: fluxurile etapei 3 identice cu versiunea actuală, în afara diferențelor decise (O8 la id-uri, O3 la seria din trecut); verificările O2, O3, O4, O8, zilele 8/15 și sincronizarea cu fișierul (o scriere pe salvare, fără suprascriere).
- Comparația diferențială: fără diferențe neexplicate (O2 și O4 se compară cu regulile vechi prin `{ legacy: true }` și se verifică separat).
- Compatibilitatea: 33 de scenarii; diferențele rămase sunt fixate și revizuite în `tests/golden/compat-decided.json` (O2, O4, O8); versiunea actuală citește tot ce scrie cea nouă.
- `test:dom`, U01–U11, `test:app`, `test:sheets`: neschimbate.

## Rămâne

- Codul programatorului (`main.ts`) rămâne JavaScript fără tipuri (`@ts-nocheck`); tipurile și curățarea textelor vin în etapa 5.
