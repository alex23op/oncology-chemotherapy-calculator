# src/core – clinical core

Pure TypeScript: no React, no DOM, no storage side effects except where a function takes a storage
argument. Both the calculator and the scheduler use these modules, so each rule exists **once** (H9).

| Module | Content |
| --- | --- |
| `data/*.json` | Reference data, the editable source of truth. Change values only with the physician's confirmation. |
| `data.ts` | Typed access to the JSON files |
| `patient.ts` | BSA (DuBois), CrCl (Cockcroft-Gault), input validation, CNP, name helpers, patient identity |
| `dose.ts` | Per-drug dose, renal warnings, maximum-dose check, dose choices, regimen dose step, checks on the final dose, sheet note |
| `doseStep.ts` | Dose-step logic without UI: effective BSA, saved-dose keys, editing a dose line, planned cumulative projection, generate-sheet checks (in order) and sheet data, premedication grouping |
| `catalog.ts` | Cycle interval, treatment type, recommended analyses, protocol label (scheduler catalog) |
| `sheets.ts` | Sheet record, save with de-duplication, sheet ↔ appointment matching, pruning |
| `cumulative.ts` | Cumulative doses (done + prior + planned) against lifetime limits |
| `text.ts` | Name keys (diacritics, spaces), dates, rounding |
| `types.ts` | Shared types; field names are stored-data keys and must not change |

## Data files

| File | What it holds |
| --- | --- |
| `regimens.json` | 6 cancer types, 194 regimens (doses, units, schedule, solvents, volumes, durations). Drug `name` values are English lookup keys. |
| `drug-limits.json` | Maximum per cycle, lifetime maximum, renal rule summary, maximum concentration (33 drugs) |
| `renal-rules.json` | Renal dose bands used for warnings, thresholds for "below the rule's range", "no rule" warning under 50 mL/min |
| `cumulative-drugs.json` | Drugs with lifetime limits (anthracyclines, oxaliplatin, bleomycin, mitomycin) |
| `validation-limits.json`, `validation-messages.ro.json` | Patient input limits and messages |
| `supportive-catalog.json`, `supportive-name-map.json` | Supportive-care medicines (Romanian), with the RO→EN name map |
| `pev-solvents.json` | Solvent options for PEV groups |
| `toxicity-items.json` | Toxicities recorded per appointment (CTCAE grade 1–4) |
| `treatment-catalog.json` | Analyses per treatment type, tumour markers per subtype, patterns that classify regimens |

## Tests

- `npm run test:core` (seconds): every function against the goldens of the current `oncologie.html`
  (`tests/golden`, see `tests/golden/README.md`), plus structure and consistency checks of the data files.
- `npm run test:core:diff` (about a minute): src/core against the running oracle on random inputs
  (tens of thousands of cases), including the scheduler's copies.
- `node tests/oracle/mutants.mjs` (minutes): applies 73 small changes to src/core; each must be caught
  by one of the two tests above, or be listed as equivalent with the reason.

Intended differences are listed in `docs/pas5/ETAPA-1.md` and asserted explicitly in the tests.

API: functions take the patient values as an object (`{ bsa, weight, age, crcl }`), so BSA and weight
cannot be swapped by position. Create **one** sheet saver per app (`createSheetSaver()`).
