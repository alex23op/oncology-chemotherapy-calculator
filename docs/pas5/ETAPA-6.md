# Etapa 6 – Final

Data: 06.12.2026. Ramura `pas5-rescriere`.

## Pachetul pentru utilizator

`npm run release` → `release/Onco-Cal.zip` (folderul `Onco-Cal`):
- `oncologie.html` – aplicația (un singur fișier, fără internet);
- `Porneste Onco-Cal.bat` – lansatorul folosit și până acum, neschimbat (același profil de browser,
  `%LOCALAPPDATA%\OncoCal\ProfilBrowser`, deci aceleași date);
- `CITESTE-MA.txt` – instrucțiunile, rescrise pentru versiunea nouă (ce e nou, întoarcerea la
  versiunea anterioară, ce nu face aplicația). Sursele sunt în `distrib/`.

## Testele

| Test | Ce verifică |
|---|---|
| `test:core` | nucleul clinic, programatorul, datele (inclusiv versiunea programărilor și curățarea datelor) |
| comparația diferențială | nucleul față de versiunea actuală pe 3000 de cazuri aleatoare |
| mutațiile (`tests/oracle/mutants.mjs`) | testele prind schimbările mici din calcul; adăugate cele pentru etapele 4–6 |
| `test:dom`, U01–U11, `test:app`, `test:sheets` | ecranele, formularul, dozele, fișa tipărită și Word pentru toate schemele |
| `test:compat` | datele versiunilor anterioare (33 de scenarii) |
| `test:scheduler`, `test:vault`, `test:stage5`, `test:stage6` | etapele 3–6 |
| `test:rollback` (nou) | regula 6: versiunea actuală, deschisă în același profil, vede tot ce a scris versiunea nouă (pacient, fișă, formular neterminat, programări, programarea ștearsă, fișierul de date, exportul), iar versiunea nouă vede o modificare făcută în cea veche |

Rezultatele pe versiunea finală (`oncologie.html` sha256 `4561bc40687aab8263d609bf5c1dc79aeb6768695126f75d77606b3a40371c1c`):
`test:core` 196 de teste; comparația diferențială fără diferențe neexplicate; mutații: 103, din care
100 prinse și 3 echivalente; `test:dom`, U01–U11, `test:app`, `test:sheets` (194 de scheme),
`test:compat` (33), `test:scheduler`, `test:vault`, `test:stage5`, `test:stage6`, `test:rollback`:
toate trec. `npm run typecheck` și ESLint fără erori.

## Auditul independent final

Constatări și ce s-a făcut:

| Constatare | Ce s-a făcut | Test |
|---|---|---|
| **Gravă (C1 redeschis):** după schimbarea datelor pacientului, „Salvează dozele” sau „Editează → Salvează” marca dozele vechi ca fiind la zi, iar fișa se putea genera cu dozele vechi și suprafața nouă (prezent și în versiunea actuală). | Cu datele schimbate, „Salvează dozele” și „Editează” sunt dezactivate; doar „Recalculează”. Mesajul de la generare nu mai spune „salvează din nou dozele”. | `stage6.mjs` (H-A), eșuează pe versiunea actuală |
| Medie: după „Gata”, alt pacient în formular rescria fișa, ciclul salvat și propunerea pacientului anterior (prezent și în versiunea actuală). | Fișa se salvează și se propune doar pentru pacientul pentru care a fost generată. | `stage6.mjs` (M-A), eșuează pe versiunea actuală |
| Medie: ciclul schimbat după generare păstra dozele și varianta ciclului vechi (amivantamab, încărcare/întreținere). | La schemele cu doze pe cicluri, fișa nu se mai salvează până nu e generată din nou (mesaj „Generați din nou fișa”); la noul ciclu varianta se alege din nou, cu avertisment la nepotrivire. | `stage6.mjs` (M-B) |
| Medie (M3 parțial): o fișă cu medicamente fără nume sau un pacient cu CNP numeric dintr-un import opreau programatorul sau căutarea. | Fișele și pacienții se curăță la citire și la import. | `final-audit.test.ts` |
| Medie: bleomicina din BEP se număra o dată pe ciclu; „30 mg” în loc de „30 unități”; dozele pe zi fără „/zi”. | Decizia utilizatorului (DECIZII-CLINICE.md, etapa 6). | `final-audit.test.ts`, `dose-step.test.ts`, `test:sheets` |
| Mică: avertismentele variantei și ale zilelor 8/15 doar pe ecran. | Rămân așa (decizia utilizatorului). | — |
| Mică: doza anterioară pe un CNP fără nume cunoscut crea un rând fără nume. | Fără oglindă pe nume gol. | `final-audit.test.ts` |
| Mică: CITESTE-MA spunea că tot ce are date de pacient e criptat. | Corectat: fișa Word (cu CNP, și în numele fișierului) și fișele tipărite nu sunt criptate. | — |
| Mică (L3): fără politică de conținut. | Adăugată (`Content-Security-Policy`: fără rețea, fără scripturi din afară, fără eval). | `stage6.mjs` (nimic blocat) |
| Mică (L10): alerta de spațiu plin o singură dată pe sesiune. | Rămâne: datele folosesc ~150 KB din ~5 MB (măsurat în audit). | — |
| Mică: ziua 2 de amivantamab propusă într-o sâmbătă se mută luni în programator, iar fișa zilei 2 rămâne cu data sâmbetei. | Rămâne; medicul vede data vizitei în programator. | — |
| Mică: versiunea veche nu cunoaște zilele 2/8/15 (le tratează ca pe cure obișnuite) | Rămâne: versiunea veche e doar pentru întoarcere. | — |

Celelalte puncte ale auditului inițial (H1–H9, M1–M8, L1–L11) sunt rezolvate sau decise; tabelul
complet e în raportul auditului final.

## ESLint

Fără erori. „var” și blocurile catch goale rămân permise doar în programator (cod preluat,
verificat de TypeScript și de testele etapei 3); `any` permis în teste. 9 avertismente rămase
privesc doar reîncărcarea în timpul dezvoltării.
