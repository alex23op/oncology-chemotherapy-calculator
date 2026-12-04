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
| D5 | Selectorul de limbă scos din antet; textele pentru cititorul de ecran („deschis”/„închis”, etichetele butoanelor) în română | Decizia „doar română” |
| M8 | Avertisment „IMC … kg/m² (peste 30). Dozele se calculează cu greutatea reală.” | Decizia M8 |
| O16 | Numele medicamentelor în română pe cardurile schemelor | Lista verificată de utilizator |
| Texte clinice, partea 1 | Ziua administrării, tipurile și subtipurile de cancer în română | Lista verificată de utilizator |
| O22 | „{term}” și „{subcategory}” se completează (acum apar ca atare) | Greșeală în dicționarul actual |
| — | „+2 more” → „+2 altele”; „Biomarkers required:” → „Biomarkeri necesari:” | Decizia „doar română” |

O observație la comparație: în versiunea actuală, validarea câmpurilor pornește după o întârziere măsurată cu `Date.now()`, care nu se declanșează cu ceasul înghețat din teste. Ecranul cu date greșite se compară de aceea cu ceasul în mișcare.

## Compatibilitatea datelor (33 de scenarii)

`npm run test:compat dist-single/oncologie.html`: scenariul cu parola greșită trece complet. În celelalte 32, seiful se deschide, datele se decriptează, iar programatorul și căutarea pacienților funcționează. Diferențele care rămân vin toate dintr-un singur loc: la pornire, cu un formular reluat, versiunea actuală rulează logica pașilor 3–6:

- salvează fișa;
- propune din nou ciclul următor în programator (de aici diferențele de dată și durată ale programării și cele din vederea lunii);
- actualizează pacientul în listă;
- scrie valorile implicite ale tratamentului suportiv (de aici cheia `clinical-treatment-data` în lista cheilor criptate).

Aceste efecte se scriu în etapa 2b. Criteriul de ieșire al etapei 2b este ca partea strictă a celor 33 de scenarii să treacă integral.

## Observații noi

| Nr. | Ce se întâmplă acum | Ce face versiunea nouă |
|---|---|---|
| O22 | Câteva texte din dicționar folosesc `{term}` în loc de `{{term}}` și se afișează ca atare („Căutare în {subcategory}:”). | Textele se completează. |

## Fișiere șterse

Codul vechi din Lovable care nu mai e folosit: paginile, contextele, utilitarele, tipurile, datele vechi (înlocuite de `src/core/data`), traducerile în engleză, spaniolă și franceză, testele vechi (Vitest și Playwright), șabloanele CSV din `public/`, configurația vechii construcții (`index.html`, `vite.config.ts`). Componentele de bază din `src/components/ui` rămân până la sfârșitul etapei 2c, când se șterg cele nefolosite.

Verificarea automată de pe GitHub (`.github/workflows/ci.yml`) rulează acum testele nucleului și construcția fișierului unic.

## Ce urmează

- Verificarea independentă a etapei 2a.
- Tabelul „1b” (20 de texte de pe ecranul schemelor) de verificat de utilizator.
- Etapa 2b.
