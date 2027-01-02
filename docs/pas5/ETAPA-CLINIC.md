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

Fiecare schemă schimbată are forma veche, motivul și data în `tests/original/regimen-changes.json`.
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

## De făcut în etapa 3 (programatorul) – obligatoriu înainte de livrare

Programatorul vechi (`src/legacy/scheduler`, neschimbat până la etapa 3) nu știe de câmpul `zi`.
Riscul principal e lista pentru farmacie: o vizită din ziua 8/15 trebuie să primească fișa ei,
nu fișa zilei 1. Acum fișele zilelor 8/15 sunt legate direct de vizitele lor (și rămân legate la
regenerare și la debifare), iar fișa zilei 1 nu se mai leagă de o vizită din ziua 8/15. Rămân:

- **Editarea unei vizite din ziua 8/15** în programator o rescrie fără `zi` (și cu `iv` al schemei):
  devine un ciclu obișnuit; calculatorul ar propune apoi încă o vizită pentru aceeași zi, iar
  ciclul următor ar putea lua ora și durata ei.
- **Butonul „Calculator”** de pe o vizită din ziua 8/15 deschide calculatorul pentru ciclul întreg
  (fișa zilei 1 nu se mai leagă de vizită, cu un avertisment, dar butonul nu ar trebui să existe acolo).
- **Potrivirea fișelor după nume** (`matchSheet`, fără legătură directă) nu ține cont de zi;
  calculatorul salvează fișele zilelor 8/15 cu ora înaintea fișei zilei 1, ca potrivirea veche să
  aleagă fișa zilei 1.
- **`dueList`** calculează scadența de la ultima cură efectuată: dacă aceea e ziua 15, alerta
  „următoarea cură de programat” vine cu ~14 zile mai târziu.
- **„Toate ciclurile”** pornit dintr-o vizită din ziua 8 copiază `zi`, durata de 60 de minute și
  nota, decalat cu 7 zile.
- Alerta „ciclul X propus din calculator” apare și pentru vizitele din zilele 8/15.
- **Pembrolizumab 400 mg:** propunerea ciclului următor are acum intervalul de 42 de zile, dar
  logica programatorului (alerte, serii) folosește intervalul schemei din catalog (21).
- Schema „Topotecan oral” în catalogul și seriile programatorului.

## Verificarea independentă (05.12.2026)

Constatări rezolvate:
- **Critică:** fișa zilei 1 putea ajunge legată de vizita din ziua 8 (legătura fișelor 8/15 se
  pierdea la regenerare și la debifare; butonul „Calculator” din vizita zilei 8). Acum legătura se
  păstrează, vizitele confirmate rămân legate, iar fișa zilei 1 nu se leagă de o vizită din ziua 8/15.
- Vizitele și fișele zilelor 8/15 rămase dintr-o generare anterioară (de exemplu după trecerea la
  500 mg/m² la 2 săptămâni): propunerile neconfirmate se retrag, fișele se scot; o vizită deja
  confirmată rămâne, cu un avertisment.
- Pembrolizumab 400 mg: intervalul de 42 de zile ajunge și în programarea propusă (`iv`).
- Bleomicină: reducerea renală în „unități”, nu în mg. Ciclofosfamidă: „10–50” include 50.
- Comutatorul de zile ține cont de varianta aleasă; premedicația zilelor 8/15 nu trece la altă schemă.
- `withOriginalLimits` desface schimbările în ordine inversă și pe copii.
- Testele: diferențele de limită se verifică față de limitele decise scrise independent de cod;
  U03/U06/U10 verifică toate notele renale; teste noi pentru regenerare și schimbarea variantei.

Rămase la decizia medicului: vezi mesajul din 05.12.2026 (dozele zilelor 8/15 după o modificare a
dozei din ziua 1; metotrexat sub 100 mg/m² și pemetrexed la 45–49 mL/min fără avertisment;
ziua 15 a schemei paclitaxel + cetuximab).

Comparația DOM scoate cardurile schemelor schimbate după nume; „Pembrolizumab Monotherapy” are
două scheme cu același nume, dar lista pulmonară nu e printre ecranele comparate.

## Rezultate (05.12.2026, după corecturile verificării)

- Teste core: 146/146.
- Comparația diferențială (3000 de cazuri): fără diferențe neexplicate.
- Comparația DOM: 17/17 ecrane identice.
- U01–U11: toate verificările au trecut (notele renale verificate pentru toate medicamentele din U03, U06, U10).
- Teste aplicație (formular, doze, zilele 8/15, regenerare, schimbarea variantei): toate au trecut.
- Compatibilitate: 33/33 scenarii (13 identice, 20 cu diferențe explicate de deciziile clinice).
