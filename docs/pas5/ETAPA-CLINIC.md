# Etapa deciziilor clinice (05.12.2026)

Deciziile medicului din tabelul „Pas 3 – valori clinice de confirmat”, cu lămuririle din discuție:
[DECIZII-CLINICE.md](DECIZII-CLINICE.md). Ramura `pas5-rescriere`. Etapa vine înaintea etapei 2c.

**Principiu, neschimbat:** aplicația nu blochează și nu modifică singură nicio doză. Regulile renale
și limitele dau avertismente; doar depășirea limitei de doză cere confirmare la generarea fișei
(decizia din 05.12.2026: „contraindicat” și „nerecomandat” nu cer confirmare).

## Partea 1 – Regulile renale și limitele

| Ce | Unde |
|---|---|
| Regulile renale decise (cisplatină, capecitabină, pemetrexed, topotecan i.v./oral, etopozid, metotrexat, bleomicină, ciclofosfamidă, oxaliplatină, carboplatină), creatinina pentru repetarea curei de cisplatină, avertismentul general | `src/core/data/renal-decisions.json`, `src/core/renal.ts` |
| Limitele: ciclofosfamidă 600 mg/m², topotecan 4 mg/m², metotrexat după doza din schemă, cetuximab 400 / 500 mg/m², doza totală maximă la carboplatină (1000 mg) și bevacizumab (1500 mg) | `src/core/data/drug-limits.json`, înregistrate în `limit-changes.json` |

Clearance-ul se compară rotunjit la mL/min întregi, ca în mesaje. Regulile vechi (`renal-rules.json`,
`renalSuggestedDose`, `renalNotes`) rămân doar pentru comparația exactă cu versiunea veche.

## Partea 2 – Schemele

| Schemă | Schimbare |
|---|---|
| Topotecan | Schema i.v. (păstrează id-ul și numele „Topotecan”) și „Topotecan oral” (nouă, `nccn-sclc-2l-001-po`) |
| Pembrolizumab Monotherapy (`nccn-lung-met-003`) | Alegere la „Calcul doze”: 200 mg / 21 de zile sau 400 mg / 42 de zile; intervalul ales trece în pașii 4–5 și în propunerea ciclului următor |
| Trastuzumab (3 scheme) | 8 mg/kg încărcare, apoi 6 mg/kg |
| Cetuximab săptămânal (4 scheme) | 400 mg/m² încărcare, apoi 250 |
| Cetuximab la 21 de zile (CAPEOX, irinotecan, EXTREME cu carboplatină și cu cisplatină) | Ziua 1 + zilele 8 și 15 cu 250 mg/m² |
| Cetuximab la 14 zile (FOLFOX, FOLFIRI, encorafenib + FOLFOX) | Alegere: săptămânal (zilele 1 și 8) sau 500 mg/m² la 2 săptămâni |
| Paclitaxel + Cetuximab d1,15 (ORL, 28 de zile) | Cetuximab 500 mg/m² în zilele 1 și 15, fără încărcare |

Fiecare schemă schimbată are forma veche, motivul și data în `src/core/data/regimen-changes.json`.
Alegerea variantei se păstrează în `doseWork.choices` sub cheia `<schemă>|<medicament>|v`.

## Partea 3 – Zilele 8 și 15 de cetuximab

- **Pasul 3:** comutator „Ziua 1 · Ziua 8 · Ziua 15” la schemele cu zile 8/15; zilele 8/15 pornesc
  goale, cu „Copiază de la ziua 1/8”; riscul emetogen pe zi. Datele: `supportiveData.extraDays`
  (doar când există).
- **Pasul 4:** zilele 8/15 afișate pe cardul medicamentului, cu doza în mg.
- **Generarea:** fișa zilei 1 are doar ziua 1; `extraSheets` (o fișă pe zi: cetuximab 250 mg/m²,
  premedicația zilei); o zi fără premedicație cere confirmare.
- **Fișele salvate:** fiecare zi are fișa ei (`day: 8`), care nu o mai înlocuiește pe a zilei 1.
  Fișele zilelor 8/15 se salvează cu ora înaintea fișei zilei 1, ca programatorul vechi (neschimbat
  până la etapa 3) să lege tot fișa zilei 1 de programarea zilei 1.
- **Programatorul:** vizitele din zilele 8/15 se propun „de confirmat” (`zi: 8`), cu ora zilei 1,
  durata de întreținere a cetuximabului (implicit 60 de minute) și fișa lor legată; debifarea
  le retrage. Propunerea ciclului următor nu ia ora și durata de la aceste vizite.
- **Fișa tipărită și Word-ul** pentru zilele 8/15 se fac în etapa 2c, pe pasul 6 rescris.

## De făcut în etapa 3 (programatorul)

- Programatorul vechi nu știe de câmpul `zi`: seriile, „Toate ciclurile” și alertele lui trebuie să
  trateze vizitele din zilele 8/15 separat de cicluri.
- Intervalul de 42 de zile la pembrolizumab 400 mg și schema „Topotecan oral” în logica programatorului.

## Rezultate

Vezi mesajul de închidere a etapei și verificarea independentă (mai jos, după rulare).
