# Etapa 2a – Fișierul unic, pacientul și schema

Data: 04.12.2026. Ramura `pas5-rescriere`.

## Ce s-a făcut

| Parte | Unde | Cum s-a verificat |
|---|---|---|
| Fișierul unic offline: seiful primul, aplicația și stilurile incluse în pagină | `scripts/build-single.mjs`, `vite.app.config.ts` → `dist-single/oncologie.html` | Se deschide din fișier, fără alte fișiere; nicio resursă externă. |
| Seiful și programatorul, copiate neschimbate | `src/legacy/` (extrase cu `scripts/extract-legacy.mjs`) | Identice octet cu octet cu ce rulează versiunea actuală (seiful; pagina programatorului, inclusiv catalogul generat din `src/core`). |
| Antetul, navigarea, setările de navigare | `src/app/components/Header.tsx`, `src/app/smartNav.tsx` | Comparat element cu element (mai jos). |
| Starea formularului și dialogul „Reia datele” | `src/app/state/persistence.tsx` | Aceleași reguli: salvare la 500 ms, ștergere după 24 de ore, reluare după 5 minute. |
| Cadrul asistentului (pașii, secțiunile) | `src/app/wizard/Wizard.tsx` | Comparat element cu element. |
| Pasul 1 „Date pacient” | `src/app/steps/PatientForm.tsx`, `PatientSearch.tsx`, `components/SaveButton.tsx` | Comparat element cu element; calculele din `src/core/patient.ts` (testate în etapa 1). |
| Pacienții salvați | `src/core/patients.ts` | 5 teste noi (cheie, înlocuire, limită 2000, căutare). |
| Pasul 2 „Selectare regim” | `src/app/steps/RegimenSelector.tsx` | Comparat element cu element. |
| Legătura din programator (`?regimen=`) | `src/app/pages/Calculator.tsx` | Schema se alege după completarea pacientului, ca acum. Legarea fișei de programare și ciclul din legătură (O19) vin la 2b. |
| Dicționarul românesc (732 de texte) | `src/app/i18n/ro.json` | Extras din versiunea actuală; engleza scoasă. |

## Comparația ecranelor cu versiunea actuală

`npm run test:dom` deschide versiunea actuală și fișierul nou în aceleași condiții (ceas fix, aceleași date), apoi compară arborele de elemente: etichete, clase CSS, atribute de accesibilitate și texte. Toate cele 8 ecrane sunt identice:

| Ecran | Linii comparate |
|---|---|
| Antetul | 22 |
| Pasul 1 gol | 214 |
| Pasul 1 completat | 243 |
| Pasul 1 cu date greșite (CNP, greutate) | 249 |
| Căutarea pacienților, cu rezultat | 21 |
| Pasul 2, lista tipurilor de cancer | 181 |
| Pasul 2, cancer mamar deschis | 790 |
| Pasul 2, cancere gastrointestinale, subcategoria colorectal | 2403 |

Diferențele intenționate sunt aplicate explicit înainte de comparație (`tests/oracle/dom-accepted.json` și regulile din `dom-compare.mjs`):

| Cod | Diferență | Motiv |
|---|---|---|
| D5 | Selectorul de limbă scos din antet (și cheia `i18nextLng` nu se mai scrie); textele pentru cititorul de ecran („deschis”/„închis”, etichetele butoanelor din antet și din cardurile schemelor) în română | Decizia „doar română” |
| D6 | Mesajul „Niciun regim găsit…” apare o dată pentru fiecare căutare (acum se repetă la fiecare redesenare a listei goale) | Mesajul repetat nu adaugă informație |
| — | Căutarea din pasul 2 găsește și numele afișate în română („pulmonar”, „Cisplatină”), nu doar pe cele din date | Altfel căutarea nu s-ar potrivi cu ce se vede |
| M8 | Avertisment „IMC … kg/m² (peste 30). Dozele se calculează cu greutatea reală.” | Decizia M8 |
| O16 | Numele medicamentelor în română pe cardurile schemelor | Lista verificată de utilizator |
| Texte clinice, partea 1 | Ziua administrării, tipurile și subtipurile de cancer în română | Lista verificată de utilizator |
| O22 | „{term}” și „{subcategory}” se completează (acum apar ca atare) | Greșeală în dicționarul actual |
| — | „+2 more” → „+2 altele”; „Biomarkers required:” → „Biomarkeri necesari:” | Decizia „doar română” |

O observație la comparație: în versiunea actuală, validarea câmpurilor pornește după o întârziere măsurată cu `Date.now()`, care nu se declanșează cu ceasul înghețat din teste. Ecranul cu date greșite se compară de aceea cu ceasul în mișcare.

## Compatibilitatea datelor (33 de scenarii)

`npm run test:compat dist-single/oncologie.html`: scenariul cu parola greșită trece complet. În celelalte 32, seiful se deschide și datele se decriptează. Diferențele care rămân vin aproape toate din același loc: la pornire, cu un formular reluat, versiunea actuală rulează logica pașilor 3–6:

- salvează fișa;
- propune din nou ciclul următor în programator (de aici diferențele de dată și durată ale programării și cele din vederea lunii);
- actualizează pacientul în listă;
- scrie valorile implicite ale tratamentului suportiv (de aici cheia `clinical-treatment-data` în lista cheilor criptate).

Consecințe ale acestor efecte, găsite de verificarea independentă:

- în scenariul cu o intrare coruptă în seif, versiunea actuală reface lista pacienților din formularul reluat, iar versiunea nouă încă nu („Nu există pacienți salvați încă”);
- cu un formular de mai puțin de 5 minute, versiunea actuală îl rescrie, iar versiunea nouă îl lasă neschimbat;
- formularele vechi (`doseWork`) sunt aduse la formatul nou abia la pasul 4.

Alte două chei lipsesc din alt motiv: `i18nextLng` (alegerea limbii, scoasă – D5) și `pdfOrientation` (orientarea fișei, pasul 6).

Aceste efecte se scriu în etapa 2b. Criteriul de ieșire al etapei 2b este ca partea strictă a celor 33 de scenarii să treacă integral, cu excepția cheii `i18nextLng`.

## Verificarea independentă (04.12.2026)

Agent separat, pe o copie a depozitului. A confirmat: construcția fișierului unic, fișierele copiate neschimbate, starea formularului (linie cu linie), căutarea și lista pacienților, cadrul asistentului, cele 8 ecrane identice și explicația diferențelor de compatibilitate. Sondele lui suplimentare (prag BSA, clearance, „Reia datele” acceptat și refuzat, încărcarea unui pacient, legătura `?regimen=`, alegerea schemei fără date) au dat același rezultat ca versiunea actuală.

| Constatare | Ce s-a făcut |
|---|---|
| **Câmpul de greutate poate pierde sau strica ce scrie utilizatorul** („72,5” devine 725; după trecerea la lbs, valoarea se convertește și unitatea revine la kg; greutatea salvată poate diferi de cea afișată). Se întâmplă la fel în versiunea actuală; noua versiune o reproducea. | **O23 – corectat** (vezi mai jos); plus O25: doar kg și cm. |
| Partea „un pacient salvat cu valori vechi cere confirmare” din M8 lipsea. | **O24 – făcut:** fereastră de confirmare. |
| Căutarea din pasul 2 găsea doar textele în engleză. | Corectat: caută și în română. |
| Avertismentul IMC compara valoarea rotunjită (IMC 30,01–30,04 nu avertiza). | Corectat, cu test. |
| Două etichete din antet pentru cititorul de ecran erau în engleză. | Traduse. |
| Starea „Se încarcă tipurile de cancer...” la prima afișare lipsea. | Adăugată, ca acum. |
| Mesajul „Niciun regim găsit…” apare o dată, nu la fiecare redesenare. | Păstrat; notat ca D6. |
| `src/legacy/README.md` era în engleză. | Tradus. |
| `npm run lint` dă 3 erori în fișiere neatinse (`command.tsx`, `textarea.tsx`, `tailwind.config.ts`). | Rămâne pentru etapa 5 (curățenie). |
| Comparația ecranelor nu acoperă schimbarea unităților și dialogul „Reia datele”. | Acoperite de sondele verificatorului; alegerea unităților a fost scoasă (O25); câmpurile sunt testate de `npm run test:app`. |

## A doua verificare independentă (05.12.2026), pentru O23–O25

A confirmat O23 (nicio cale nu mai rescrie câmpurile; datele salvate sunt identice octet cu octet cu cele ale versiunii actuale, iar versiunea actuală le citește corect) și O25 (conversia datelor vechi, atât din lista pacienților, cât și dintr-un formular reluat).

| Constatare | Ce s-a făcut |
|---|---|
| După „Le modific”, schema din legătura `?regimen=` (pacient salvat cu schemă) se alegea imediat, cu valorile vechi, iar asistentul trecea mai departe. | Corectat: după „Le modific”, schema așteaptă până când utilizatorul iese din pasul „Date pacient”; se alege apoi cu valorile corectate. Test pentru ambele butoane. |
| Fereastra rotunjea și greutățile în kg (72,25 apărea 72,3). | Corectat: valorile în kg/cm apar exact; doar cele convertite din lbs/inch se rotunjesc. |
| Fără data salvării apărea „Invalid Date”. | Corectat: „la o dată necunoscută”. |

## Observații noi

| Nr. | Ce se întâmplă acum | Ce face versiunea nouă |
|---|---|---|
| O22 | Câteva texte din dicționar folosesc `{term}` în loc de `{{term}}` și se afișează ca atare („Căutare în {subcategory}:”). | Textele se completează. |
| O23 | Greutatea circulă din formular în pagină convertită în kg și înapoi în formular, în timp ce utilizatorul scrie: cifre pierdute sau adăugate, unitatea lbs revine la kg, greutatea salvată poate diferi de cea afișată. Rezultatul variază de la o rulare la alta. | **Corectat (05.12.2026):** formularul e singura sursă; nimic nu se mai scrie înapoi în câmpuri. Test: `npm run test:app` (6 valori × 3 încercări, tastate cifră cu cifră). |
| O24 | La încărcarea unui pacient salvat apare doar un mesaj „Verifică greutatea, înălțimea și creatinina”. | **Făcut (05.12.2026):** fereastra „Confirmați datele pacientului” cu greutatea, înălțimea, creatinina și data salvării; „Sunt actuale” / „Le modific” (cursorul merge la greutate). Până la răspuns, schema nu se alege (nici prin legătura `?regimen=`). Test în `npm run test:app`. |
| O25 | Greutatea se poate introduce în kg sau lbs, înălțimea în cm sau inch. | **Făcut (05.12.2026):** doar kg și cm (un câmp fix în locul alegerii); datele vechi în lbs/inch se convertesc o dată, la încărcare (rotunjite la o zecimală). |

## Fișiere șterse

Codul vechi din Lovable care nu mai e folosit: paginile, contextele, utilitarele, tipurile, datele vechi (înlocuite de `src/core/data`), traducerile în engleză, spaniolă și franceză, testele vechi (Vitest și Playwright), șabloanele CSV din `public/`, configurația vechii construcții (`index.html`, `vite.config.ts`). Componentele de bază din `src/components/ui` rămân până la sfârșitul etapei 2c, când se șterg cele nefolosite.

Verificarea automată de pe GitHub (`.github/workflows/ci.yml`) rulează acum testele nucleului și construcția fișierului unic.

## Ce urmează

- Tabelul „1b” verificat de utilizator (05.12.2026) și aplicat: categoriile, liniile de tratament și biomarkerii apar în română.
- Etapa 2b.
