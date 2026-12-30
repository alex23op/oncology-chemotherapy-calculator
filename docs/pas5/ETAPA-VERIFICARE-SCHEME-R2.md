# Verificarea schemelor – release 2 (09.12.2026)

Modificările de structură decise în tabelul „Verificare scheme”, după release 1
([ETAPA-VERIFICARE-SCHEME.md](ETAPA-VERIFICARE-SCHEME.md)). Ramura `pas5-rescriere`.

**Principiu, neschimbat:** medicul are decizia finală; aplicația propune și avertizează, nu blochează.

## Ce s-a construit

1. **Fazele schemei** (`src/core/phases.ts`, câmpul `phases` al schemei). O schemă poate avea faze:
   AC-T (ciclurile 1–4 AC, 5–8 paclitaxel), inducție și întreținere, neoadjuvant și adjuvant.
   - Faza se **propune după numărul ciclului**; după ultima fază rămâne ultima (întreținerea continuă).
   - Medicul o poate **schimba** la pasul 2 („Faza schemei”); faza aleasă de mână e semnalată, cu
     „Revin la faza propusă”.
   - Fiecare fază are medicamentele ei (aceleași date din schemă sau doze proprii: dostarlimab 1000 mg,
     pembrolizumab 400 mg, nivolumab 480 mg, cetuximab 250 mg/m²) și, dacă e cazul, ritmul ei
     (durvalumab la 28 de zile, dostarlimab la 42): intervalul fazei ajunge în propunerea ciclului
     următor făcută din calculator (în programator, „Toate ciclurile” folosește încă un singur interval).
   - Premedicația (pasul 3), dozele (pasul 4) și fișa sunt ale fazei; fișa scrie
     „Faza 2 din 2: Paclitaxel (ciclurile 5–8)”. Dozele salvate se țin separat pe fază.
   - Id-ul schemei rămâne același în toate fazele (programările și fișele salvate continuă).
   - Schimbarea ciclului după generare cere fișa din nou (ca la dozele de încărcare); la fel la
     schemele cu ipilimumab la două cicluri și la KEYNOTE-355.
   - La altă fază, premedicația zilelor 8/15 se golește, iar pentru ziua 1 apare un avertisment la
     pasul 3 („verificați premedicația”), până la o nouă alegere.
   - Faza aleasă de mână se uită la alt pacient.
2. **Fișe separate pentru zilele 8/15** la medicamentele obișnuite (`extraDays`), nu doar la
   cetuximab: gemcitabina, carboplatina AUC (aceeași doză Calvert ca în ziua 1), paclitaxelul
   săptămânal, sacituzumabul, enfortumabul, bleomicina, nab-paclitaxelul.
3. **Medicamente doar în ziua 8** (`skipDay1`): CO din EMA-CO și EP din EMA/EP apar doar pe fișa zilei 8.
4. **„Nu se administrează” pe zi**: fiecare zi 8/15 are bifa ei, cu confirmare la omitere. O zi omisă
   nu se verifică, nu oprește generarea și nu are fișă. Zilele omise implicit (`extraDaysOff`): pembrolizumab
   din KEYNOTE-355.
5. **Un medicament la fiecare al doilea ciclu** (`everyNthCycle`): ipilimumab din CheckMate 9LA la 6
   săptămâni (ciclurile impare). În ciclurile pare apare „Nu se administrează”, iar medicul îl poate activa.
6. **Scheme ascunse** (`hidden`): nu apar în listă, rămân pentru datele salvate (programări, fișe).
7. **Doza cumulativă**: vizitele zilelor 8/15 nu se adună separat (nici ca „planificat”); fișa zilei 1 numără deja toate
   administrările ciclului din ziua schemei („Days 1, 8, 15” → 3). Limita pe totalul ciclului
   (cisplatină, etopozid, ifosfamidă) numără și zilele 8/15.

## Decizii luate la începutul release 2 (09.12.2026)

- **KEYNOTE-355** (medicul): o singură schemă cu toate medicamentele. Ciclu de 28 de zile,
  nab-paclitaxel în zilele 1, 8, 15; pembrolizumab 200 mg la 21 de zile, pe calendarul lui: e pe
  fișă în ziua 1 și, la alegere, în zilele 8, 15 și 22. În zilele 8/15/22 e **implicit „Nu se
  administrează”** (ca să nu se dea săptămânal din greșeală); medicul bifează ziua în care se dă
  (ciclul 1: zilele 1 și 22; ciclul 2: ziua 15; ciclul 3: ziua 8; ciclul 4: ziua 1). În ziua 1 a
  ciclurilor 2 și 3, medicul îl debifează.
- **TCAP + bevacizumab** (fără răspuns; presupunere): bevacizumab **15 mg/kg în ziua 1, la 21 de
  zile** (în CALGB 40603: 10 mg/kg la 2 săptămâni; aceeași intensitate, o perfuzie pe ciclu).
- **VIP** (fără răspuns; decizia din tabel): adăugată ca schemă nouă.
- **FOLFOXIRI** (medicul, 09.12.2026): 5-FU 3200 mg/m² în 48 h (NCCP 00783) depășește limita
  aplicației pentru perfuzia continuă de 5-FU (2600 mg/m²). Limita rămâne; avertismentul apare la
  fiecare calcul, intenționat.

## Schemele schimbate și cele noi

### Head & Neck Cancer

| Schemă | Schimbare |
|---|---|
| Cetuximab + Carboplatin AUC5 + 5-FU 1000 mg/m²/day (21d) (`00418a`) | Faza de întreținere: cetuximab 250 mg/m² săptămânal după 6 cicluri (EXTREME). |
| Cetuximab + Cisplatin 100 mg/m² + 5-FU 1000 mg/m²/day (21d) (`00417a`) | Faza de întreținere: cetuximab 250 mg/m² săptămânal după 6 cicluri (EXTREME). |
| Pembrolizumab + Carboplatin (AUC5) + 5-Fluorouracil (`00705a`) | Faza de întreținere: pembrolizumab 200 mg la 21 de zile, până la 24 de luni (KEYNOTE-048). |
| Gemcitabine 1250 mg/m² monotherapy (`00514a`) | Fișă separată pentru ziua 8. |
| Gemcitabine + Cisplatin 80 mg/m² (21d) (`00517a`) | Fișă separată pentru ziua 8. |
| Pembrolizumab + Cisplatin + 5-FU (`00706a`) | Faza de întreținere: pembrolizumab 200 mg la 21 de zile, până la 24 de luni (KEYNOTE-048). |
| CAP (Cyclophosphamide + Doxorubicin + Cisplatin) q21d (`00615a-cap`) **nouă** | Schemă nouă CAP (NCCP 00615): ciclofosfamidă 500 + doxorubicină 50 + cisplatină 50 mg/m², ziua 1, la 21 de zile × 6. |

### Genitourinary Cancers

| Schemă | Schimbare |
|---|---|
| Enfortumab vedotin + Pembrolizumab (`nccn-gu-001`) | Fișă separată pentru ziua 8. |
| Gemcitabine 1000 mg/m² + Cisplatin 70 mg/m² (`gu-001`) | Fișă separată pentru ziua 8. |
| BEP (Bleomycin + Etoposide + Cisplatin) (`gu-101`) | Fișe separate pentru zilele 8 și 15 (bleomicină). |
| VeIP (Vinblastine + Ifosfamide + Cisplatin) (`nccn-gu-101`) | Nota ifosfamidei: mesna e pe rândul de deasupra. |
| Carboplatin AUC4.5 + Gemcitabine 1000 mg/m² (`gu-002`) | Fișă separată pentru ziua 8. |
| Sacituzumab govitecan (`nccn-gu-003`) | Indicația urotelială retrasă (TROPiCS-04): ascunsă din listă. |
| VIP (Etoposide + Ifosfamide + Cisplatin) (`gu-vip`) **nouă** | Schemă nouă VIP: etopozid 75 + ifosfamidă 1200 + cisplatină 20 mg/m²/zi în zilele 1–5, cu mesna, la 21 de zile × 4. |

### Breast Cancer

| Schemă | Schimbare |
|---|---|
| TCAP (Neoadjuvant) (`tcap-neoadj`) | Paclitaxel săptămânal: fișe separate pentru zilele 8 și 15 (ciclu de 21 de zile). Ciclu de 21 de zile (carboplatina în ziua 1). |
| Gemcitabine/Carboplatin (`gemcitabine-carboplatin-met`) | Fișă separată pentru ziua 8. |
| AC-T (Neoadjuvant) (`ac-t-neoadj`) | Pe faze (CALGB 9741): ciclurile 1–4 doxorubicină + ciclofosfamidă, ciclurile 5–8 paclitaxel, la 21 de zile. |
| AC-T (Adjuvant) (`ac-t-adj`) | Pe faze (CALGB 9741): ciclurile 1–4 doxorubicină + ciclofosfamidă, ciclurile 5–8 paclitaxel, la 21 de zile. |
| Dose-Dense AC-T (Neoadjuvant) (`dose-dense-ac-t-neoadj`) | Pe faze (CALGB 9741): ciclurile 1–4 doxorubicină + ciclofosfamidă, ciclurile 5–8 paclitaxel, la 14 zile, cu pegfilgrastim în ziua 2. |
| Dose-Dense AC-T (Adjuvant) (`dose-dense-ac-t-adj`) | Pe faze (CALGB 9741): ciclurile 1–4 doxorubicină + ciclofosfamidă, ciclurile 5–8 paclitaxel, la 14 zile, cu pegfilgrastim în ziua 2. |
| Sacituzumab Govitecan (TNBC) (`breast-sacituzumab-govitecan-tnbc`) | Fișă separată pentru ziua 8. |
| Pembrolizumab + Chemotherapy (TNBC) (`breast-pembrolizumab-chemo-tnbc`) | KEYNOTE-355: nab-paclitaxel zilele 1, 8, 15 la 28 de zile. Fișe separate pentru zilele 8 și 15. Pembrolizumab 200 mg la 21 de zile pe calendarul lui: pe fișă în ziua 1 și, la alegere, în zilele 8, 15, 22 (implicit „Nu se administrează”). |
| TCAP + Bevacizumab (Neoadjuvant) (`tcap-bev-neoadj`) **nouă** | Schemă nouă: TCAP + bevacizumab 15 mg/kg în ziua 1, la 21 de zile (în studiu 10 mg/kg la 2 săptămâni; aceeași intensitate a dozei). |

### Lung Cancer

| Schemă | Schimbare |
|---|---|
| Atezolizumab + Carboplatin + Etoposide (`00689a`) | Faza de întreținere: atezolizumab 1200 mg la 21 de zile (IMpower133). Dublură a schemei nccn-sclc-ext-001: ascunsă din listă (rămâne pentru datele salvate). |
| Pembrolizumab + Carboplatin + Pemetrexed (`nccn-lung-met-001`) | Faza de întreținere: pembrolizumab + pemetrexed (KEYNOTE-189). |
| Nivolumab + Ipilimumab + Carboplatin + Paclitaxel (`nccn-lung-met-002`) | Ipilimumab 1 mg/kg la 6 săptămâni (ciclurile impare), CheckMate 9LA. Faza de întreținere: nivolumab 360 mg la 21 de zile + ipilimumab la 6 săptămâni (CheckMate 9LA). |
| Atezolizumab + Carboplatin + Etoposide (`nccn-sclc-ext-001`) | Faza de întreținere: atezolizumab 1200 mg la 21 de zile (IMpower133). |
| Durvalumab + Carboplatin + Etoposide (`nccn-sclc-ext-002`) | Faza de întreținere: durvalumab 1500 mg la 28 de zile (CASPIAN). |
| Capmatinib (MET Exon 14) (`lung-capmatinib-met`) | Dublură a schemei lung-capmatinib-met-ex14: ascunsă din listă. |
| Pembrolizumab + Cisplatin + Pemetrexed (`nccn-lung-neo-002`) | Faza 2, după chirurgie: 13 cicluri de pembrolizumab 200 mg la 21 de zile (KEYNOTE-671). |
| Pembrolizumab Monotherapy (`lung-pembrolizumab-mono`) | Dublură a schemei nccn-lung-met-003: ascunsă din listă. |
| Osimertinib (EGFR-mutated) (`lung-osimertinib-egfr`) | Dublură a schemei nccn-osimertinib: ascunsă din listă. |
| Alectinib (ALK-rearranged) (`lung-alectinib-alk`) | Dublură a schemei nccn-alectinib: ascunsă din listă. |
| Sotorasib (KRAS G12C) (`lung-sotorasib-krasg12c`) | Dublură a schemei lung-sotorasib-kras-g12c: ascunsă din listă. |
| Lurbinectedin + Atezolizumab (maintenance) (`lung-lurbinectedin-atezolizumab-maint`) **nouă** | Schemă nouă: lurbinectedină 3,2 mg/m² + atezolizumab 1200 mg la 21 de zile, cu G-CSF profilactic (IMforte). |

### Gynaecological Cancers

| Schemă | Schimbare |
|---|---|
| Atezolizumab + Bevacizumab + Chemotherapy (`nccn-cervical-004`) | Faza de întreținere: atezolizumab + bevacizumab (BEATcc). |
| Pembrolizumab + Chemotherapy (`esmo-ovarian-004`) | Înlocuită cu KEYNOTE-B96 (pembrolizumab + paclitaxel săptămânal ± bevacizumab): ascunsă din listă. |
| Bevacizumab + Carboplatin (AUC5) + Paclitaxel 175 mg/m² (`00716a`) | Faza de întreținere: bevacizumab 15 mg/kg la 21 de zile (NCCP 00716). |
| Carboplatin + Paclitaxel + Bevacizumab (`nccn-ovarian-001`) | Faza de întreținere: bevacizumab până la 22 de cicluri în total (GOG-218, RCP). |
| Dostarlimab + Carboplatin + Paclitaxel (`nccn-endometrial-001`) | Faza de întreținere: dostarlimab 1000 mg la 42 de zile, până la 3 ani (RUBY). |
| Pembrolizumab + Carboplatin + Paclitaxel (`nccn-endometrial-002`) | Faza de întreținere: pembrolizumab 400 mg la 42 de zile × 14 (NRG-GY018). |
| EMA-CO (`nccn-gtn-002`) | Ziua 8 pe fișă separată. Ciclu de 14 zile; fișă separată pentru ziua 8; notă: până la normalizarea hCG + 3 cicluri. |
| EMA/EP (`nccn-gtn-003`) | Ziua 8 pe fișă separată. Ciclu de 14 zile; fișă separată pentru ziua 8; notă: până la normalizarea hCG + 3 cicluri. |
| Carboplatin (AUC5) + Gemcitabine 1000 mg/m² (`00723a`) | Fișă separată pentru ziua 8. |
| Pembrolizumab + Paclitaxel + Carboplatin + Bevacizumab (`nccn-cervical-001`) | Faza de întreținere: pembrolizumab + bevacizumab, până la 35 de cicluri (KEYNOTE-826). |
| Pembrolizumab + Paclitaxel weekly (KEYNOTE-B96) (`gyn-ovarian-kn-b96`) **nouă** | Schemă nouă KEYNOTE-B96: pembrolizumab 400 mg ziua 1 + paclitaxel 80 mg/m² săptămânal, ciclu de 42 de zile. |
| Pembrolizumab + Paclitaxel weekly + Bevacizumab (KEYNOTE-B96) (`gyn-ovarian-kn-b96-bev`) **nouă** | Schemă nouă KEYNOTE-B96 cu bevacizumab 10 mg/kg în zilele 1, 15, 29. |

### Gastrointestinal Cancers

| Schemă | Schimbare |
|---|---|
| 5-FU/Leucovorin (Roswell Park) (`gi-colorectal-023`) | Ciclu de 56 de zile (6 săptămâni de tratament, 2 de pauză). Fișe săptămânale: zilele 1, 8, 15, 22, 29, 36. |
| Nivolumab + Ipilimumab (`gi-colorectal-033`) | Faza de întreținere: nivolumab 480 mg la 28 de zile (CheckMate 8HW). |
| Pembrolizumab + Cisplatin + 5-FU (`gi-007`) | Faza de întreținere: pembrolizumab + 5-FU, până la 35 de cicluri (KEYNOTE-590). |
| Durvalumab + Gemcitabine + Cisplatin (`gi-014`) | Fișă separată pentru ziua 8. Faza de întreținere: durvalumab 1500 mg la 28 de zile (TOPAZ-1). |
| FOLFOXIRI (`gi-colorectal-folfoxiri`) **nouă** | Schemă nouă FOLFOXIRI (NCCP 00783: irinotecan 165, oxaliplatină 85, leucovorin 200, 5-FU 3200 mg/m² în 48 h). |
| FOLFOXIRI + Bevacizumab (`gi-colorectal-folfoxiri-bev`) **nouă** | Schemă nouă FOLFOXIRI + bevacizumab 5 mg/kg (NCCP 00783). |
| Gemcitabine + nab-Paclitaxel (`gi-012`) | Fișe separate pentru zilele 8 și 15. |
| Gemcitabine + Cisplatin (`gi-015`) | Fișă separată pentru ziua 8. |

## De discutat

- **Doza cumulativă a bleomicinei** din BEP se socotește din fișa zilei 1 × 3 administrări: o zi 8/15
  omisă sau cu altă doză nu schimbă totalul (aproximare, ca înainte). *Rezolvat la 30.12.2026.*
- O sesiune salvată înainte de release 2 primește fazele din datele noi; celelalte schimbări
  (zilele 8/15, EMA-CO) apar la o nouă alegere a schemei.

- Programatorul (pagina separată) listează încă și schemele ascunse.

## Teste

- `src/core/__tests__/release2.test.ts`: fazele, zilele 8/15 (inclusiv AUC), ziua 8 fără ziua 1,
  omiterea pe zi, ipilimumab la 2 cicluri, doza cumulativă, schemele ascunse și cele noi.
- `tests/app/release2.mjs` (Playwright): faza AC-T la ciclul 5 și faza aleasă de mână, EMA-CO,
  KEYNOTE-355, CheckMate 9LA, schemele ascunse.
