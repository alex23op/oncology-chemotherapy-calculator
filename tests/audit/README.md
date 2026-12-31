# Testele din auditul din 30.12.2026

| Suita | Ce verifică |
| --- | --- |
| `src/core/__tests__/doze-independente.test.ts` (în `test:core`) | dozele tuturor schemelor, recalculate cu formule scrise separat de aplicație, pentru 12 pacienți fictivi |
| `src/core/__tests__/praguri-audit.test.ts` (în `test:core`) | praguri sub / la / peste, valori imposibile, date calendaristice |
| `npm run test:audit-scenarii` | defectele găsite la audit, pe aplicația exact cum e livrată (circa 2 minute) |
| `npm run test:audit-fise` | fișa fiecărei scheme: ecran = PDF = Word = fișa salvată, și textul din `tests/golden/audit/fise.json` |

Ultimele două au nevoie de `pdftotext` (pachetul `poppler-utils`).

## Defectele cunoscute

`defecte-cunoscute.json` ține defectele încă nereparate și pasul din plan la care se repară. Cât timp un defect e în
listă, testul lui trece numai dacă defectul apare exact cum a fost găsit. După reparare:

1. testul pică și cere scoaterea defectului din listă;
2. scoateți rândul lui din `defecte-cunoscute.json`;
3. de atunci, testul pică dacă defectul revine.

## Când se schimbă textul fișelor

`UPDATE=1 npm run test:audit-fise` rescrie referința. Diferențele din `fise.json` se citesc una câte una înainte de
integrare: trebuie să fie numai cele voite.
