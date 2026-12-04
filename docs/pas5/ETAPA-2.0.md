# Etapa 2.0 – Referințele lipsă, din versiunea actuală

Data: 04.12.2026. Fără cod nou în aplicație: doar înregistrări ale comportamentului actual, folosite ca referință în etapele 2a–2c.

## Ce s-a făcut

Scriptul `tests/oracle/gen-golden-stage2.mjs` parcurge versiunea actuală (oracolul) în Chrome, cu ceasul fixat pe 04.12.2026 09:00 și numere aleatoare cu sămânță fixă, și scrie rezultatele în `tests/golden/ui-stage2/`.

| Flux | Ce înregistrează |
|---|---|
| F1_step_texts | Textul celor 6 pași, gol și completat, plus câmpurile (etichete, valori, texte de ajutor din câmpuri, stare activ/inactiv); mesajele de validare la date greșite; lista schemelor; pasul 5 înainte de generare; pasul 6 cu fișa generată. |
| F2_saved_patients | Salvarea a doi pacienți, căutarea, încărcarea (cu mesajul „Verifică greutatea…”), ștergerea. |
| F3_recalculate | Mesajul de date schimbate după salvarea dozelor, butonul „Recalculează”, generarea blocată cât timp dozele sunt vechi și deblocată după recalculare. |
| F4_save_button | Butonul „Salvează” → „Salvat ✓ 09:00”. |
| F5_multi_pev | Două grupe PEV cu solvenți diferiți (NaCl 0,9% 100 ml; glucoză 5% 250 ml), pe ecran, în fișă și în Word. |
| F6_deep_link | Butonul „Calculator” de pe cardul unei programări (ciclul 2 din 8), legătura deschisă (`#/?regimen=ac-t-neoadj&appt=<id>&cycle=2`), fișa asociată programării și cardul după generare. |
| F7_withdraw_proposal | Propunerea ciclului următor la generare și retragerea ei prin debifare. |

Pentru fiecare flux se păstrează: textul ecranelor, mesajele (toast) în ordinea apariției, dialogurile, fișa tipărită, documentul Word și datele salvate.

## Cum s-a verificat

- Toate cele 7 fluxuri rulează fără erori pe pagină.
- Două rulări complete consecutive dau fișiere identice (`diff -r` fără diferențe).
- Mesajele se colectează pe măsură ce apar, din ambele sisteme de notificări ale aplicației (sonner și Radix), ca să nu depindă de cât timp rămân pe ecran.
- **Verificarea independentă** (agent separat, 04.12.2026): două rulări identice cu fișierele salvate. A găsit șase lipsuri, toate corectate în aceeași zi:
  1. Pasul 5 nu era înregistrat: clicul pe „5. Detalii tratament” duce direct la pasul 6 (vezi O20). Acum se înregistrează ambele.
  2. Legătura din F6 era construită de mână, pe o programare fără schemă recunoscută. Acum programarea are eticheta exactă din catalog, iar legătura se deschide cu butonul „Calculator” de pe card.
  3. Descrierea O19 spunea mai mult decât arătau înregistrările (vezi mai jos).
  4. Lipseau lista schemelor, textele din câmpuri și mesajele de validare.
  5. F3 nu arăta că generarea se deblochează după recalculare.
  6. În F5, ceasul era mutat cu un minut pentru tot restul fluxului. Acum e mutat cu 1 ms.

## Observații noi despre versiunea actuală

| Nr. | Ce se întâmplă | Propunere |
|---|---|---|
| O18 | Grupele PEV primesc id-ul `group-<ora curentă în ms>`. Două grupe create în aceeași milisecundă ar avea același id și s-ar modifica împreună. În practică nu se întâmplă (clicurile sunt mai rare), dar apare în teste cu ceasul fixat; în F5 ceasul e mutat cu 1 ms între cele două grupe. | Etapa 2b: id-uri unice, independente de ceas. Nu schimbă nimic vizibil. |
| O19 | **Ciclul din legătura programatorului este ignorat.** Programatorul trimite `&cycle=2`, dar calculatorul citește doar schema și programarea. Fișa se salvează cu ciclul 1 și se leagă de programarea pentru ciclul 2; cardul arată „ciclul 2 din 8” și „Fișă salvată: …, ciclul 1”. Ciclul 3 nu mai este propus: calculatorul caută ciclul 2 ca „următorul” și găsește chiar programarea curentă. | **Decis (04.12.2026):** la deschiderea din programator, ciclul se completează din programare și rămâne modificabil. Se face în etapa 2b. |
| O20 | **Pasul 5 sare singur la pasul 6.** Cu „salt automat” activ (implicit, în setările din antet), orice schimbare din pasul 5 mută asistentul la „Revizuire & Print”: la prima deschidere (pasul completează singur data ciclului următor) și la fiecare modificare (de exemplu numărul ciclului). | **Decis (04.12.2026):** pasul 5 nu mai sare singur la pasul 6, nici la deschidere, nici la modificări. Se trece la pasul 6 prin clic pe el sau la generarea fișei. „Salt automat” rămâne la ceilalți pași. Se face în etapa 2b. |

## Observație găsită la traducerea textelor clinice

| Nr. | Ce se întâmplă | Propunere |
|---|---|---|
| O21 | Pentru 5-Fluorouracil, limita diferă la perfuzie continuă (2600 mg/m²) față de bolus (600 mg/m²). Aplicația alege după textele administrării. „24 hours CI” sau „96 hours” singure nu sunt recunoscute ca perfuzie continuă; în toate schemele actuale apar însă cu „Days 1-4”, care este recunoscut, deci nu are efect azi. | Durata tradusă în română („24 de ore, perfuzie continuă”) e recunoscută corect. Pentru toate combinațiile din scheme, rezultatul e identic cu cel de acum (test pe fiecare medicament). |

## Ce urmează

- Lista numelor în română a fost verificată (04.12.2026) și salvată în `src/core/data/drug-display-names.ro.json`, cu test.
- Etapa 2a, urmată de verificarea independentă.
