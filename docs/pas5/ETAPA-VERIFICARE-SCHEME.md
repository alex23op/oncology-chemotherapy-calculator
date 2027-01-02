# Verificarea schemelor – release 1 (07.12.2026)

Deciziile medicului din tabelul „Verificare scheme” (7 foi: Sân, Plămân, Cap-gât, Ginecologic,
Genito-urinar, Colorectal, Digestiv – altele). Ramura `pas5-rescriere`. Release 1 cuprinde toate
corecturile care nu schimbă structura schemelor; release 2 (structural) urmează separat.

**Principiu, neschimbat:** medicul are decizia finală. Aplicația sugerează și avertizează; nu
blochează și nu modifică singură nicio doză. Dozele nu se păstrează pe pacientul salvat.

## Reguli generale

- **Carboplatina în 60 de minute** în toate schemele (inclusiv `00589a` și `00332a`; foaia Cap-gât
  propunea 30 min la o schemă, s-a aplicat regula generală).
- **5-FU în perfuzie de 46 h**: pe fișă „46 h (doza totală, infuzor)”, ca doza să nu fie citită pe zi.
- **Dozele pe zi** (5-FU, cisplatină, carboplatină în zilele 1–4, în schemele decise): unitatea
  „mg/m²/zi”. La 08.12.2026 și cisplatina 20 mg/m² din BEP, EP și VeIP, 5-FU și leucovorinul din
  schema Mayo.
- **Ordinea pe fișă** (unde a decis medicul: schemele ginecologice, carboplatină + paclitaxel la sân,
  TCPH, ramucirumab + docetaxel): imunoterapia și anticorpii întâi, paclitaxel înaintea carboplatinei,
  bevacizumab ultimul. La plămân (`nccn-lung-neo-001`, `nccn-lung-met-002`) paclitaxelul a trecut
  înaintea carboplatinei la 08.12.2026.
- **Codurile NCCP** (id-urile `00xxxa`) sunt chei interne ale datelor salvate și nu se afișează;
  schemele locale sunt marcate în descriere („schemă locală”), nu prin schimbarea id-ului.

## Avertismente noi (doar avertisment, ca toate limitele)

| Ce | Unde |
|---|---|
| Doza maximă din RCP pe medicamentul din schemă (`maxDoseMg`): tisotumab 200 mg, enfortumab 125 mg, dactinomicină 2 mg, trifluridină/tipiracil 80 mg pe priză | `src/core/dose.ts` (`limitAlert`), datele în `regimens.json` |
| Capecitabina de două ori pe zi: doza pe priză × 2 se compară cu 2500 mg/m²/zi (1250 × 2 nu depășește; 1300 × 2 da) | `src/core/dose.ts` |

| Bolusul zilnic în zilele 1–5 (Mayo, `gi-colorectal-025`): 5-FU se compară cu limita de bolus, nu cu cea de perfuzie continuă (zilele „1-5” însemnau până acum perfuzie continuă; cu „bolus”/„push” în administrare, nu) | `src/core/dose.ts` (`isContinuousAdministration`) |

Avertismentul apare la „Calcul doze”, iar depășirea dozei finale cere confirmare la generarea fișei
(ca la celelalte limite). Toleranța de rotunjire de 0,05 mg rămâne.

## Funcții noi în interfață

1. **„Fișă nouă”** (sus, deasupra pașilor, și la pasul 6 lângă Export/Print): după confirmare se șterg
   datele pacientului, schema, premedicația și dozele fișei curente, iar aplicația revine la pasul 1.
   Pacienții salvați, fișele salvate și programările rămân.
2. **„Nu se administrează”** pe fiecare medicament la „Calcul doze”: bifarea cere confirmare;
   medicamentul omis nu apare deloc pe fișă (tipărită, Word, fișele zilelor 8/15, fișa salvată),
   nu intră în dozele cumulative și nu oprește generarea (nici doza 0, nici o doză de ales).
   Bifa se păstrează separat de doze (ca volumul ales): rămâne după „Recalculează” și după reîncărcarea
   paginii, nu face dozele „salvate” și se șterge la alt pacient, altă schemă sau alt ciclu.
   Debifarea îl readuce fără confirmare. Cu toate medicamentele omise fișa nu se poate genera.
   Riscul emetogen de la pasul 3 se calculează în continuare pe toată schema (se alege înaintea dozelor).

## Schemele schimbate (117)

Fiecare schimbare are motivul și data în `tests/original/regimen-changes.json` (forma veche în `from`).
Traducerile textelor noi: `src/core/data/clinical-text.ro.json`. Leucovorinul din schemele GTN
(MTX/acid folinic, EMA-CO, EMA/EP) folosește numele existent „Leucovorin” (afișat „Calciu folinat
(leucovorin)”); mesna e medicament nou în listă (VeIP).

### Gastrointestinal Cancers

| Schemă | Schimbare |
|---|---|
| Trastuzumab + Lapatinib (`gi-colorectal-056`) | HERACLES: lapatinib 1000 mg/zi. |
| Encorafenib + Cetuximab (`gi-005`) | Cetuximab: alegere între săptămânal (400/250) și 500 mg/m² la 2 săptămâni. |
| Adagrasib + Cetuximab (`gi-colorectal-039`) | Cetuximab: alegere între săptămânal (400/250) și 500 mg/m² la 2 săptămâni. Adagrasib: cu sau fără alimente. |
| Sotorasib + Cetuximab (`gi-colorectal-040`) | Cetuximab: alegere între săptămânal (400/250) și 500 mg/m² la 2 săptămâni. Sotorasib + cetuximab: notă despre perechea din studiu. |
| Cetuximab (`gi-colorectal-051`) | Cetuximab: alegere între săptămânal (400/250) și 500 mg/m² la 2 săptămâni. |
| FOLFOX + Cetuximab (`gi-colorectal-008`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| FOLFIRI + Cetuximab (`gi-colorectal-014`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| Encorafenib + FOLFOX + Cetuximab (`gi-colorectal-058`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| Nivolumab + mFOLFOX6 (`gi-006`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. Leucovorin în 2 h. CheckMate 649: 5-FU 400 mg/m² bolus adăugat. Notă: nivolumab maximum 2 ani. |
| FOLFOX (Neoadjuvant) (`gi-colorectal-001`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| FOLFOX (Adjuvant) (`gi-colorectal-002`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| mFOLFOX6 (`gi-colorectal-003`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| FOLFIRI (`gi-colorectal-004`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| mFOLFOX7 (`gi-colorectal-005`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| FOLFOX + Bevacizumab (`gi-colorectal-006`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| FOLFOX + Panitumumab (`gi-colorectal-007`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| FOLFIRI + Bevacizumab (`gi-colorectal-013`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| FOLFIRI + Panitumumab (`gi-colorectal-015`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| Zolbetuximab + mFOLFOX6 (`gi-009`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. Zolbetuximab 800 mg/m² încărcare, apoi 400 mg/m² la 14 zile (RCP). Duratele completate. SPOTLIGHT: 5-FU 400 mg/m² bolus adăugat. |
| FOLFIRINOX (`gi-010`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. Leucovorin în 2 h. |
| NALIRIFOX (`gi-011`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. NALIRIFOX: notă despre irinotecanul lipozomal. NALIRIFOX: duratele. |
| FOLFIRI + Ziv-aflibercept (`gi-colorectal-016`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| FOLFIRI + Ramucirumab (`gi-colorectal-017`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| FOLFIRINOX (`gi-colorectal-018`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| Modified FOLFIRINOX (`gi-colorectal-019`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| FOLFIRINOX + Bevacizumab (`gi-colorectal-020`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| 5-FU/Leucovorin (sLV5FU2) (`gi-colorectal-024`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| 5-FU + Bevacizumab (`gi-colorectal-026`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| Encorafenib + FOLFOX + Panitumumab (`gi-colorectal-059`) | 5-FU: pe fișă „doza totală în 46 h”, ca să nu fie citită pe zi. |
| Irinotecan + Panitumumab (`gi-colorectal-047`) | Irinotecan 180 mg/m² + panitumumab 6 mg/kg la 14 zile. Irinotecan + panitumumab la 14 zile (panitumumab se dă la 2 săptămâni). |
| CAPEOX + Panitumumab (`gi-colorectal-012`) | CAPOX + panitumumab: panitumumab 9 mg/kg la 21 de zile. |
| Irinotecan + Bevacizumab (`gi-colorectal-048`) | Bevacizumab 7,5 mg/kg la 21 de zile (RCP Avastin). |
| 5-FU/Leucovorin (Roswell Park) (`gi-colorectal-023`) | Roswell Park: 5-FU bolus la 1 h de la începerea leucovorinului. |
| 5-FU/Leucovorin (Mayo) (`gi-colorectal-025`) | Schema Mayo: zilele 1–5 la 28 de zile. Schema Mayo: zilele 1–5. |
| Trifluridine + Tipiracil (`gi-colorectal-030`) | Trifluridină/tipiracil: maximum 80 mg pe priză (RCP Lonsurf). |
| Trifluridine + Tipiracil + Bevacizumab (`gi-colorectal-031`) | Trifluridină/tipiracil: maximum 80 mg pe priză (RCP Lonsurf). |
| Nivolumab + Ipilimumab (`gi-colorectal-033`) | CheckMate 8HW: nivolumab 240 mg doză fixă. CheckMate 8HW: întreținerea în notă. CheckMate 8HW. |
| Nivolumab (`gi-colorectal-032`) | Notă nivolumab (CheckMate 8HW). |
| Fam-trastuzumab deruxtecan (`gi-colorectal-037`) | DESTINY-CRC02: 5,4 mg/kg. |
| Adagrasib + Panitumumab (`gi-colorectal-060`) | Adagrasib + panitumumab: notă despre perechea din studiu. |
| Sotorasib + Panitumumab (`gi-colorectal-061`) | Sotorasib: cu sau fără alimente. |
| Entrectinib (`gi-colorectal-042`) | Entrectinib: cu sau fără alimente. |
| Selpercatinib (`gi-colorectal-044`) | Selpercatinib: cu sau fără alimente. |
| Repotrectinib (`gi-colorectal-043`) | Repotrectinib ca la plămân (RCP). |
| Pembrolizumab + Cisplatin + 5-FU (`gi-007`) | KEYNOTE-590: 5-FU 800 mg/m²/zi × 5 zile. Duratele completate. Cisplatină 2 h în 1000 mL. |
| FLOT (`gi-008`) | FLOT: 5-FU 2600 mg/m² în 24 h din ziua 1. Leucovorin în 2 h. Docetaxel în 500 mL. |
| Durvalumab + Gemcitabine + Cisplatin (`gi-014`) | Cisplatină în 1 h. |
| Durvalumab + Tremelimumab (`gi-018`) | STRIDE: ciclu de 28 de zile. STRIDE: tremelimumab 60 min, înaintea durvalumabului. STRIDE: durvalumab 60 min. |
| Sorafenib (`gi-019`) | Sorafenib: nota ca în RCP. |

### Head & Neck Cancer

| Schemă | Schimbare |
|---|---|
| Cetuximab + Carboplatin AUC5 + 5-FU 1000 mg/m²/day (21d) (`00418a`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Carboplatin AUC1.5 weekly + RT (7 cycles) (`00332a`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Carboplatin AUC4 + 5-FU 600 mg/m² with RT (`00591a`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). 5-FU în mg/m²/zi (600 mg/m²/zi × 4 zile, 96 h; auditul C-2). |
| Carboplatin AUC5 + 5-FU 1000 mg/m²/day (28d) (`00552a`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Carboplatin 70 mg/m² + 5-FU 600 mg/m² with RT (`00589a`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). 5-FU în mg/m²/zi (600 mg/m²/zi × 4 zile, 96 h; auditul C-2). Carboplatină 70 mg/m²/zi în zilele 1–4 (GORTEC 94-01, NCCP 00589). |
| Pembrolizumab + Carboplatin (AUC5) + 5-Fluorouracil (`00705a`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Carboplatin AUC2 weekly + RT (`00419a`) | NCCP 00419: carboplatină AUC 2 săptămânal × 6 cu radioterapie (nu cisplatină). |
| Cisplatin + 5-FU (28d) (`00314a`) | NCCP 00314: cisplatină 25 mg/m²/zi în zilele 1–4, 1000 mL în 2 ore. |
| TCF Induction (Docetaxel, Cisplatin, 5-FU) → RT (`00315a`) | NCCP 00315: cisplatină în 1000 mL în 2 ore. Docetaxel în 500 mL. |
| Cisplatin monotherapy q21d (`00615a`) | Cisplatină în monoterapie: schemă locală, fără protocol NCCP. |

### Lung Cancer

| Schemă | Schimbare |
|---|---|
| Amivantamab + Carboplatin + Pemetrexed (`esmo-lung-001`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Carboplatin AUC5 + Etoposide 100 mg/m² (`00271a`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Atezolizumab + Carboplatin + Etoposide (`00689a`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Nivolumab + Carboplatin + Paclitaxel (`nccn-lung-neo-001`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Pembrolizumab + Carboplatin + Pemetrexed (`nccn-lung-met-001`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Nivolumab + Ipilimumab + Carboplatin + Paclitaxel (`nccn-lung-met-002`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). CheckMate 9LA, histologie scuamoasă: carboplatină AUC 6. |
| Atezolizumab + Carboplatin + Etoposide (`nccn-sclc-ext-001`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Durvalumab + Carboplatin + Etoposide (`nccn-sclc-ext-002`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Pembrolizumab (Adjuvant) (`nccn-lung-adj-002`) | Notă: pembrolizumab adjuvant 1 an (18 cicluri). |
| Docetaxel ± Ramucirumab (`nccn-lung-met-004`) | Ramucirumab înaintea docetaxelului (RCP Cyramza). |
| Repotrectinib (`nccn-repotrectinib`) | Repotrectinib: 160 mg/zi 14 zile, apoi de două ori pe zi; cu sau fără alimente (RCP). |
| Adagrasib (KRAS G12C) (`lung-adagrasib-kras-g12c`) | Adagrasib: cu sau fără alimente. |
| Sotorasib (KRAS G12C) (`lung-sotorasib-kras-g12c`) | Sotorasib: cu sau fără alimente. |
| Tepotinib (MET exon 14) (`lung-tepotinib-met-ex14`) | Tepotinib 450 mg (500 mg era greutatea sării). |
| Capmatinib (MET exon 14) (`lung-capmatinib-met-ex14`) | Capmatinib: cu sau fără alimente. |
| Capmatinib (MET Exon 14) (`lung-capmatinib-met`) | Capmatinib: cu sau fără alimente. |

### Genitourinary Cancers

| Schemă | Schimbare |
|---|---|
| Enfortumab vedotin + Pembrolizumab (`nccn-gu-001`) | Enfortumab vedotin: maximum 125 mg (RCP Padcev). Pembrolizumab după enfortumab; maximum 35 de cicluri. EV-302: tratament până la progresie (fără limita de 12 cicluri). |
| Darolutamide + Docetaxel + ADT (`nccn-gu-201`) | Docetaxel în 500 mL. |
| Gemcitabine 1000 mg/m² + Cisplatin 70 mg/m² (`gu-001`) | NCCP 00628: cisplatină în ziua 1, după gemcitabină. NCCP 00628: cisplatină în ziua 1. |
| Avelumab maintenance (`nccn-gu-002`) | Avelumab 800 mg doză fixă (RCP Bavencio). |
| Avelumab + Axitinib (`nccn-gu-302`) | Avelumab 800 mg doză fixă (RCP Bavencio). |
| BEP (Bleomycin + Etoposide + Cisplatin) (`gu-101`) | BEP: bleomicină în zilele 1, 8, 15; unitatea explicată (30.000 UI). Etoposid în 1000 mL (NCCP 00300). |
| EP (Etoposide + Cisplatin) (`gu-102`) | Etoposid în 1000 mL (NCCP 00300). |
| VeIP (Vinblastine + Ifosfamide + Cisplatin) (`nccn-gu-101`) | Schema e VeIP, de salvare. Mesna ca medicament în schemă; diluții. Diluția cisplatinei. Mesna 240 mg/m² (CCO VeIP). |
| Docetaxel 75 mg/m² + Prednisone (`gu-201`) | Docetaxel în 500 mL. |
| Olaparib (`nccn-gu-202`) | Olaparib: cu sau fără alimente. |
| Talazoparib + Enzalutamide (`nccn-gu-203`) | Talazoparib: indicația UE fără testare de mutații. |
| Pembrolizumab + Lenvatinib (`nccn-gu-301`) | Notă: pembrolizumab maximum 35 de cicluri. |
| Nivolumab + Cabozantinib (`nccn-gu-303`) | Notă: nivolumab maximum 2 ani. |

### Breast Cancer

| Schemă | Schimbare |
|---|---|
| Docetaxel (`docetaxel-met`) | Docetaxel în 500 mL ser fiziologic. |
| Paclitaxel Weekly (`paclitaxel-weekly-met`) | Paclitaxel săptămânal: 250 sau 500 mL, preselectat 500 mL. |
| Carboplatin/Paclitaxel (`carboplatin-paclitaxel-met`) | Paclitaxelul înaintea carboplatinei (studiul HeCOG). Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Ribociclib + AI (Adjuvant) (`breast-ribociclib-ai-adj`) | Nota ribociclibului ca în RCP. |
| Trastuzumab Deruxtecan (HER2-low) (`breast-trastuzumab-deruxtecan-her2low`) | Trastuzumab deruxtecan în 100 mL glucoză 5% (RCP). |
| TCPH (Neoadjuvant HER2+) (`breast-tcph-adj`) | Redenumită „Neoadjuvant” (NCCP 00722). Diluția trastuzumabului ca în RCP. Diluția pertuzumabului ca în RCP; notă despre continuarea anti-HER2. Pertuzumab și trastuzumab înaintea docetaxelului și carboplatinei (RCP pertuzumab). Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| T-DM1 (Metastatic HER2+) (`breast-tdm1-met`) | Diluția T-DM1 ca în RCP. |
| TCAP (Neoadjuvant) (`tcap-neoadj`) | Descrierea TCAP corectată: fără bevacizumab, urmează AC dose-dense. Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |
| Gemcitabine/Carboplatin (`gemcitabine-carboplatin-met`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). |

### Gynaecological Cancers

| Schemă | Schimbare |
|---|---|
| Atezolizumab + Bevacizumab + Chemotherapy (`nccn-cervical-004`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). Diluția carboplatinei completată (500 mL glucoză 5%). Ordinea: inhibitorul PD-1/PD-L1 primul, paclitaxelul înaintea carboplatinei, bevacizumab după chimioterapie (NCCP 00716 / 00303). BEATcc: duratele completate. |
| Pembrolizumab + Chemotherapy (`esmo-ovarian-004`) | Carboplatina în 60 de minute (decizia din 07.12.2026, la toate schemele). Diluția carboplatinei completată (500 mL glucoză 5%). Ordinea: inhibitorul PD-1/PD-L1 primul, paclitaxelul înaintea carboplatinei, bevacizumab după chimioterapie (NCCP 00716 / 00303). |
| Bevacizumab + Carboplatin (AUC5) + Paclitaxel 175 mg/m² (`00716a`) | Ordinea: inhibitorul PD-1/PD-L1 primul, paclitaxelul înaintea carboplatinei, bevacizumab după chimioterapie (NCCP 00716 / 00303). Bevacizumab în 100 sau 250 mL NaCl 0,9%. |
| Carboplatin (AUC5) + Paclitaxel 175 mg/m² (`00717a`) | Ordinea: inhibitorul PD-1/PD-L1 primul, paclitaxelul înaintea carboplatinei, bevacizumab după chimioterapie (NCCP 00716 / 00303). |
| Carboplatin (AUC5) + Paclitaxel 175 mg/m² (`00720a`) | Ordinea: inhibitorul PD-1/PD-L1 primul, paclitaxelul înaintea carboplatinei, bevacizumab după chimioterapie (NCCP 00716 / 00303). |
| Carboplatin (AUC5) + Paclitaxel 175 mg/m² (`00722a`) | Ordinea: inhibitorul PD-1/PD-L1 primul, paclitaxelul înaintea carboplatinei, bevacizumab după chimioterapie (NCCP 00716 / 00303). |
| Carboplatin + Paclitaxel + Bevacizumab (`nccn-ovarian-001`) | Ordinea: inhibitorul PD-1/PD-L1 primul, paclitaxelul înaintea carboplatinei, bevacizumab după chimioterapie (NCCP 00716 / 00303). |
| Dostarlimab + Carboplatin + Paclitaxel (`nccn-endometrial-001`) | Ordinea: inhibitorul PD-1/PD-L1 primul, paclitaxelul înaintea carboplatinei, bevacizumab după chimioterapie (NCCP 00716 / 00303). Nota dostarlimab ca în RUBY (× 6 cicluri). |
| Pembrolizumab + Carboplatin + Paclitaxel (`nccn-endometrial-002`) | Ordinea: inhibitorul PD-1/PD-L1 primul, paclitaxelul înaintea carboplatinei, bevacizumab după chimioterapie (NCCP 00716 / 00303). NRG-GY018: carboplatină AUC 5. |
| Cisplatin 50 mg/m² + Paclitaxel 175 mg/m² (`00718a`) | Cisplatină 50 mg/m² (GOG 240, NCCP 00799). Cisplatină 50 mg/m²; schemă locală. |
| Cemiplimab 350 mg (`00719a`) | Cemiplimab: indicația UE nu cere PD-L1. |
| Tisotumab vedotin (`esmo-cervical-002`) | Tisotumab vedotin: maximum 200 mg (RCP Tivdak). |
| Doxorubicin 60 mg/m² + Cisplatin 50 mg/m² (`00721a`) | Doxorubicină + cisplatină la 21 de zile (GOG 122, JGOG 2043). |
| Lenvatinib + Pembrolizumab (`esmo-endometrial-003`) | Notă: pembrolizumab maximum 35 de cicluri. |
| Methotrexate 8-day (Charing Cross) (`nccn-gtn-001`) | NCCP 00246: metotrexat 50 mg IM zilele 1, 3, 5, 7 + acid folinic 15 mg PO zilele 2, 4, 6, 8, la 14 zile. |
| EMA-CO (`nccn-gtn-002`) | NCCP 00248: vincristină 0,8 mg/m², maximum 2 mg, 50 mL în 15 min. NCCP 00248: etoposid în 1000 mL. NCCP 00248: metotrexat în 1000 mL în 12 h. Acid folinic 15 mg la 12 ore × 4 (NCCP 00248). |
| EMA/EP (`nccn-gtn-003`) | NCCP 00264: EMA într-o singură zi, EP cu etoposid 150 mg/m², durate și acid folinic. |
| Actinomycin D (single-agent) (`esmo-gtn-004`) | Dactinomicină în puls: maximum 2 mg (GOG 174). |
| Carboplatin (AUC5) + Gemcitabine 1000 mg/m² (`00723a`) | Gemcitabină + carboplatină: carboplatină AUC 4 (NCCP 00306, AGO-OVAR). |
| Niraparib maintenance (`nccn-ovarian-003`) | Niraparib: nota cu criteriile din RCP. |

## Completare (08.12.2026)

Răspunsurile medicului la întrebările de după verificarea independentă (în `regimen-changes.json`,
data 2026-12-08):

| Schemă | Schimbare |
|---|---|
| 5-FU/Leucovorin (Mayo) (`gi-colorectal-025`) | 5-FU și leucovorin în mg/m²/zi; 5-FU rămâne comparat cu limita de bolus (o doză pe zi în bolus nu e perfuzie continuă) |
| Nivolumab + Carboplatin + Paclitaxel (`nccn-lung-neo-001`) | Paclitaxelul înaintea carboplatinei |
| Nivolumab + Ipilimumab + Carboplatin + Paclitaxel (`nccn-lung-met-002`) | Paclitaxelul înaintea carboplatinei |
| BEP (`gu-101`), EP (`gu-102`), VeIP (`nccn-gu-101`) | Cisplatina 20 mg/m²/zi, zilele 1–5 |

Numărul de cicluri din Mayo (24, la 28 de zile) a rămas neschimbat.

A doua, a treia și a patra parte a răspunsurilor (08.12.2026):

| Ce | Detalii |
|---|---|
| **Limita pe totalul ciclului** la cisplatină (100 mg/m²) și etopozid (500 mg/m²) | Doza pe administrare × numărul de administrări din ziua schemei („Days 1-5” → 5, „Days 1,8” → 2). BEP/EP standard (20 × 5 = 100; 100 × 5 = 500) nu avertizează; 25 mg/m²/zi × 5 = 125 avertizează, cu totalul în mesaj. `perCycleTotal` în `drug-limits.json` și `limit-changes.json`; `src/core/dose.ts` (`limitAlert`). Celelalte limite rămân pe administrare (gemcitabină, paclitaxel săptămânal, 5-FU în 46 h etc.: valorile lor sunt pe doză). |
| Etopozidul din BEP/EP și ifosfamida din VeIP în mg/m²/zi | Ca cisplatina. **Mesna nu**: 240 mg/m² e doza pe priză (imediat înainte de ifosfamidă și la 4 și 8 ore), adică 720 mg/m² pe zi; „240 mg/m²/zi” ar fi greșit. |
| Ifosfamidă (a treia parte, 08.12.2026) | Limita ridicată de la 5000 la 6000 mg/m² pe ciclu și comparată cu totalul ciclului: VeIP 1200 × 5 = 6000 nu avertizează; 1300 × 5 = 6500 avertizează. |
| Etopozidul din schemele SCLC în mg/m²/zi (a treia parte) | `00271a`, `00280a`, `00689a`, `nccn-sclc-ext-001`, `nccn-sclc-ext-002`, `nccn-sclc-lim-001` (100 mg/m²/zi, zilele 1–3). Tot la 08.12.2026 și EMA-CO (`nccn-gtn-002`, zilele 1–2). EMA/EP are etopozidul în câte o singură zi (1 și 8), deci rămâne în mg/m². |
| Unitățile traduse în interfață | La „Calcul doze”, în lista de scheme și la riscul emetogen: „mg/m²/zi”, „unități” (ca pe fișă). |

## Teste

- `src/core/__tests__/verificare-scheme.test.ts`: doza maximă din RCP, capecitabina × 2, eșantion din
  datele corectate (doze, unități, ordinea, carboplatina 60 min, zolbetuximab încărcare/întreținere).
- `engine.test.ts`: diferențele față de regulile vechi trebuie să fie doar cele decise; regula
  release 1 e scrisă independent de cod (`release1Exceeded`).
- `dose-step.test.ts`: comparația cu versiunea veche pe forma veche a schemelor; medicamentul debifat
  nu mai apare pe fișă (decizie).
- `tests/oracle/dom-compare.mjs`: ecranul `step4_carbo` (schemă schimbată) are lista exactă a
  diferențelor decise în `tests/oracle/dom-decided.json`; butoanele noi se scot din comparație.
- `tests/app/sheets-changed.json`, `tests/golden/compat-decided.json`: refăcute și revizuite pentru
  schemele schimbate și textele noi din interfață; `ui-golden.mjs` acceptă numele noi ale schemelor.
- `tests/app/release1.mjs` (Playwright): „Nu se administrează” și „Fișă nouă”, cu renunțare și confirmare.
- Comparația pe cazuri aleatoare (`run-diff`): schemele cu intervalul schimbat prin decizie
  (ex. `00721a`, 28 → 21 de zile) nu intră în comparația exactă a propunerii ciclului următor.

## Release 2 (structural, urmează)

Fișe separate pentru zilele 8 și 15 unde lipsesc, faze de întreținere, AC-T pe faze, variante
(9LA cu ipilimumab la 6 săptămâni), scheme noi (TCAP + bevacizumab, lurbinectedină + atezolizumab,
CAP `00615a`, KEYNOTE-B96 cu și fără bevacizumab, VIP, FOLFOXIRI ± bevacizumab), scheme ascunse
(duplicate, sacituzumab urotelial), KEYNOTE-355 pe calendar 28/21, Roswell Park săptămânal,
gemcitabina în ziua 8.
