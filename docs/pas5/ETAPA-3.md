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
| O3 | „Toate ciclurile” nu mai propune date din trecut: primul ciclu cel mai devreme azi (la o oră care n-a trecut; după program, din ziua următoare), următoarele de la el; întârzierea apare în listă („întârziere 43 zile (scadența 22.10.2026)”). | `functions.test.ts`, `scheduler-stage3.mjs` |
| O2 | O fișă legată de programare, dar pe alt nume, e semnalată și dozele ei nu se adună la cumulative (nici efectuate, nici planificate); apare un avertisment, în programator și în calculator. Excepție: fișa are același CNP ca pacientul (același om, numele scris altfel) – se adună. Versiunea actuală nu semnala fișa pe alt nume când numele nu avea cifre și fișa nu avea CNP; corectat. | `functions.test.ts`, `scheduler-stage3.mjs` |
| O4 | Dozele anterioare (din afara aplicației) se leagă de CNP: fiecare pacient are intrarea lui, „cnp:<CNP>”. **Intrarea pe nume rămâne**, ca oglindă pentru versiunea veche (care citește doar după nume): pentru fiecare medicament, cea mai mare doză dintre pacienții cu acest nume – o întoarcere la versiunea veche nu pierde dozele (regula 6). La pornirea programatorului, dozele introduse pe nume ale unui pacient cu un singur CNP valid cunoscut se leagă singure (cu un mesaj); la omonimi medicul alege, o singură dată pentru fiecare nume; fără CNP cunoscut rămân pe nume. Un nume legat folosește doar intrările pe CNP: omonimul fără intrare nu primește dozele altuia, ci un avertisment („există doze anterioare pentru alt pacient cu același nume”). Dozele rămase doar pe nume se folosesc, cu avertisment când pacientul are CNP. Dacă oglinda pe nume a fost schimbată pe un calculator cu versiunea veche, se folosește valoarea mai mare, cu avertisment. O doză nouă se salvează pe CNP (scris direct și verificat, singurul cunoscut pentru nume sau ales la omonimi) și reface oglinda. | `cumulative-o4.test.ts`, `scheduler-stage3.mjs` (inclusiv versiunea veche care citește fișierul) |
| H9 (consecință) | Calculatorul curăță acum programările ca programatorul: tipul și tratamentul doar din listele cunoscute. | `functions.test.ts` |

## Zilele 8/15 în programator (din `ETAPA-CLINIC.md`)

- Editarea unei vizite din ziua 8/15 o păstrează vizită a zilei (`zi`), fără intervalul schemei.
- Vizita din ziua 8/15 nu mai are butoanele „Calculator”, „Propune următoarea”, „Toate ciclurile” și „Copiază”; cardul și calendarul arată ziua.
- Alerta spune „ziua 8 a ciclului 2 propusă din calculator”, nu „ciclul 2 propus”.
- Scadența ciclului următor se socotește de la ziua 1 a ciclului, nu de la vizitele din zilele 8/15.
- Fișa potrivită unei vizite ține cont de zi (`matchSheet` comun), deci lista pentru farmacie primește fișa zilei.
- Fișele salvate ale zilelor 8/15 au data zilei lor.
- Pembrolizumab 400 mg: propunerea are intervalul de 42 de zile pe programare (`iv`), iar programatorul folosește intervalul programării.

## Rezultate

- `npm run test:core`: 171 de teste (inclusiv `src/scheduler/__tests__`).
- `npm run test:scheduler`: fluxurile etapei 3 identice cu versiunea actuală, în afara diferențelor decise (O8 la id-uri, O3 la seria din trecut); verificările O2, O3, O4, O8, zilele 8/15 și sincronizarea cu fișierul (o scriere pe salvare, fără suprascriere).
- Comparația diferențială: fără diferențe neexplicate (O2 și O4 se compară cu regulile vechi prin `{ legacy: true }` și se verifică separat).
- Compatibilitatea: 33 de scenarii; diferențele rămase sunt fixate și revizuite în `tests/golden/compat-decided.json` (O2, O4, O8); versiunea actuală citește tot ce scrie cea nouă.
- `test:dom`, U01–U11, `test:app`, `test:sheets`: neschimbate.

## Verificarea independentă (06.12.2026, commit 8299c48)

Împărțirea în module și înlocuirea cu modulele comune (H9) păstrează comportamentul (verificat prin
compilarea și compararea scripturilor la fiecare pas). Constatări rezolvate:
- **HIGH (regula 6):** după legarea de CNP, versiunea veche nu mai găsea dozele anterioare (le
  caută doar după nume). Acum intrarea pe nume rămâne ca oglindă; testat: versiunea veche deschide
  fișierul scris de cea nouă și arată doza anterioară.
- O valoare veche pe nume, venită dintr-un fișier al versiunii vechi, putea înlocui fără întrebare
  doza pe CNP: legarea nu mai atinge un nume deja legat; diferența se semnalează și se folosește
  valoarea mai mare.
- Întrebarea la omonimi revenea după fiecare deschidere de fișier: numele întrebate nu se mai șterg.
- CNP-urile folosite la legare sunt verificate (`validateCnp`); un omonim fără doze proprii primește
  avertisment, nu dozele altuia; renunțarea la alegere spune că doza nu a fost salvată.
- O2: o fișă cu același CNP ca pacientul se adună (numele scris altfel).
- „Copiază” lipsește la vizitele din zilele 8/15; seria nu propune azi o oră care a trecut.
- Comparația diferențială verifică acum și calea folosită de aplicație, acolo unde O2 și O4 nu intră
  în joc.

## Rămâne

- Codul programatorului (`main.ts`) rămâne JavaScript fără tipuri (`@ts-nocheck`); tipurile și curățarea textelor vin în etapa 5.
