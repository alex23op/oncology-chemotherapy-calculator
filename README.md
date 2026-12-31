# Onco-Cal – calculator de doze oncologice și programator

Aplicație offline, într-un singur fișier HTML (`oncologie.html`), în limba română. Datele
rămân pe calculatorul utilizatorului, criptate cu parolă.

> Versiunea rescrisă (pasul 5). Planul și deciziile sunt în [`docs/pas5/PLAN.md`](docs/pas5/PLAN.md)
> și în documentele etapelor din `docs/pas5`; instrucțiunile pentru utilizator în
> [`distrib/CITESTE-MA.txt`](distrib/CITESTE-MA.txt).

## Structura

| Dosar | Ce conține |
|---|---|
| `src/core` | Nucleul clinic: calculul dozelor, BSA, clearance, limite, fișe, doze cumulate, pacienți salvați. Testat față de versiunea actuală. |
| `src/core/data` | Datele clinice (scheme, limite, reguli renale, traduceri verificate) în fișiere JSON. |
| `src/app` | Interfața (React): antetul, asistentul în 6 pași, pagina programatorului. |
| `src/scheduler` | Programatorul (TypeScript, în iframe), cu aceleași module de date ca restul aplicației. |
| `src/vault` | Seiful: criptarea datelor cu parolă și cod de recuperare (JavaScript cu verificare de tipuri). |
| `distrib` | Lansatorul `Porneste Onco-Cal.bat` și `CITESTE-MA.txt` pentru pachetul utilizatorului. |
| `src/components/ui` | Componentele de bază ale interfeței (butoane, câmpuri, ferestre). |
| `tests/oracle` | Versiunea actuală (oracolul) și testele care compară aplicația nouă cu ea. |
| `docs/pas5` | Planul, deciziile și documentele fiecărei etape. |

## Comenzi

```sh
npm ci                 # instalarea dependențelor
npm run test:core      # testele nucleului clinic
npm run test:core:diff # nucleul comparat cu versiunea actuală pe cazuri aleatoare
npm run build          # construiește dist-single/oncologie.html
npm run test:dom       # ecranele comparate cu versiunea actuală (după build)
npm run test:compat    # compatibilitatea datelor (seif, import, export)
npm run test:app       # formularul, dozele, fișele (după build)
npm run test:sheets    # fișa tipărită și Word, toate schemele, față de versiunea actuală
npm run test:scheduler # programatorul (etapa 3)
npm run test:vault     # seiful și fișierul de date (etapa 4)
npm run test:stage5    # punctele minore din audit (etapa 5)
npm run test:stage6    # auditul final și politica de conținut (etapa 6)
npm run test:audit-tert # auditul terț
npm run test:audit2    # auditul 2
npm run test:schemes   # verificarea schemelor (release 1 și 2) și auditul extern
npm run test:solvent   # solventul și volumul la „Calcul doze”
npm run test:search    # lista de scheme și căutarea
npm run test:programator # ștergeri, omonimi, ritmul fazelor, copia de siguranță
npm run test:seif        # spațiu plin, modificări în două ferestre
npm run test:calendar    # calendarul pe paturi, „Șterge toate datele”
npm run test:legatura    # calculatorul fără legătura cu programatorul
npm run test:observatii  # observațiile pe fișă, doza finală a carboplatinei
npm run test:audit-scenarii # defectele găsite la auditul din 30.12.2026 (tests/audit/README.md)
npm run test:audit-fise # fișa fiecărei scheme: ecran, PDF, Word, fișa salvată
npm run test:ui        # scenariile U01–U11 față de versiunea actuală
npm run test:rollback  # versiunea actuală citește tot ce scrie versiunea nouă (regula 6)
npm run typecheck      # verificarea tipurilor (aplicația și seiful)
npm run release        # pachetul pentru utilizator: release/Onco-Cal.zip
```

Testele care deschid aplicația în browser folosesc Chrome (`/usr/bin/google-chrome` sau
variabila `CHROME`).

CI-ul (`.github/workflows/ci.yml`) rulează la fiecare push toate testele de mai sus, pe grupe paralele.
Modificările se notează în [`CHANGELOG.md`](CHANGELOG.md).
