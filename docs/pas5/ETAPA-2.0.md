# Etapa 2.0 – Referințele lipsă, din versiunea actuală

Data: 04.12.2026. Fără cod nou în aplicație: doar înregistrări ale comportamentului actual, folosite ca referință în etapele 2a–2c.

## Ce s-a făcut

Scriptul `tests/oracle/gen-golden-stage2.mjs` parcurge versiunea actuală (oracolul) în Chrome, cu ceasul fixat pe 04.12.2026 09:00 și numere aleatoare cu sămânță fixă, și scrie rezultatele în `tests/golden/ui-stage2/`.

| Flux | Ce înregistrează |
|---|---|
| F1_step_texts | Textul complet al celor 6 pași, gol și completat (etichete, butoane, mesaje). |
| F2_saved_patients | Salvarea a doi pacienți, căutarea, încărcarea (cu mesajul „Verifică greutatea…”), ștergerea. |
| F3_recalculate | Mesajul de date schimbate după salvarea dozelor, butonul „Recalculează”, generarea blocată până la recalculare. |
| F4_save_button | Butonul „Salvează” → „Salvat ✓ 09:00”. |
| F5_multi_pev | Două grupe PEV cu solvenți diferiți (NaCl 0,9% 100 ml; glucoză 5% 250 ml), pe ecran, în fișă și în Word. |
| F6_deep_link | Legătura din programator `#/?regimen=ac-t-neoadj&appt=<id>&cycle=2`, fișa asociată programării și cardul din programator. |
| F7_withdraw_proposal | Propunerea ciclului următor la generare și retragerea ei prin debifare. |

Pentru fiecare flux se păstrează: textul ecranelor, mesajele (toast) în ordinea apariției, dialogurile, fișa tipărită, documentul Word și datele salvate.

## Cum s-a verificat

- Toate cele 7 fluxuri rulează fără erori pe pagină.
- Două rulări complete consecutive dau fișiere identice (`diff -r` fără diferențe).
- Mesajele se colectează pe măsură ce apar, din ambele sisteme de notificări ale aplicației (sonner și Radix), ca să nu depindă de cât timp rămân pe ecran.

## Observații noi despre versiunea actuală

| Nr. | Ce se întâmplă | Propunere |
|---|---|---|
| O18 | Grupele PEV primesc id-ul `group-<ora curentă în ms>`. Două grupe create în aceeași milisecundă ar avea același id și s-ar modifica împreună. În practică nu se întâmplă (clicurile sunt mai rare), dar apare în teste cu ceasul fixat; în F5 ceasul e mutat cu un minut între cele două grupe. | Etapa 2b: id-uri unice, independente de ceas. Nu schimbă nimic vizibil. |
| O19 | **Ciclul din legătura programatorului este ignorat.** Programatorul trimite `&cycle=2`, dar calculatorul salvează fișa cu ciclul 1. Programatorul afișează apoi „Fișa e pentru ciclul 1, programarea este pentru ciclul 2”. | **Decis (04.12.2026):** la deschiderea din programator, ciclul se completează din programare și rămâne modificabil. Se face în etapa 2b. |

## Ce urmează

- Lista numelor în română a fost verificată (04.12.2026) și salvată în `src/core/data/drug-display-names.ro.json`, cu test.
- Etapa 2a, urmată de verificarea independentă.
