# Onco-Cal – calculator de doze oncologice și programator

Aplicație offline, într-un singur fișier HTML (`oncologie.html`), în limba română. Datele
rămân pe calculatorul utilizatorului, criptate cu parolă.

> Rescrierea este în curs (ramura `pas5-rescriere`). Planul și deciziile sunt în
> [`docs/pas5/PLAN.md`](docs/pas5/PLAN.md). Până la etapa 6 se folosește versiunea actuală.

## Structura

| Dosar | Ce conține |
|---|---|
| `src/core` | Nucleul clinic: calculul dozelor, BSA, clearance, limite, fișe, doze cumulate, pacienți salvați. Testat față de versiunea actuală. |
| `src/core/data` | Datele clinice (scheme, limite, reguli renale, traduceri verificate) în fișiere JSON. |
| `src/app` | Interfața (React): antetul, asistentul în 6 pași, pagina programatorului. |
| `src/legacy` | Seiful și programatorul, copiate neschimbate din versiunea actuală (se rescriu în etapele 3 și 4). |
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
```

Testele care deschid aplicația în browser folosesc Chrome (`/usr/bin/google-chrome` sau
variabila `CHROME`).
