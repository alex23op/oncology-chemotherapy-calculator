# Golden files (etapa 0b)

These files capture the behaviour of the current `oncologie.html` (the **oracle**,
`tests/oracle/oncologie-oracle.html`, sha256 in `oncologie-oracle.sha256`). The rewrite must
reproduce them. Any difference is either a change the user asked for (M2, M8, prior doses by
CNP, see `docs/pas5/PLAN.md`) or a bug.

All files are generated with a frozen clock (2026-12-04 09:00 Europe/Bucharest), a seeded
`Math.random`, the `ro-RO` locale, and a throw-away browser profile. Compatibility scenarios run
at 09:10 (fixtures were made at 09:00; new ids are based on `Date.now()`), each with its own seed.

| Folder | Content | Generator |
| --- | --- | --- |
| `inputs/` | test patients (12) | written by hand |
| `engine/reference-data.json` | regimens (194), limits (33), cumulative-dose drugs, renal thresholds, validation limits, supportive-care catalog (44 medicines, 17 "de verificat"), RO→EN name map, PEV solvent options, toxicity items | `gen-golden-engine.mjs` |
| `engine/P*.json` | per patient: BSA, CrCl, validation; for **every regimen** and choice scenario (none / option 1 / option 2 / invalid; cycle 1 and 2 for loading doses): calculated and final dose, renal and limit alerts, checks (oral fixed dose, paclitaxel concentration, final-dose limit), sheet notes, edited final doses (×1.25, ×0.8, ×1.1), every available volume, generate-sheet gates | `gen-golden-engine.mjs` |
| `engine/patient-functions.json` | BSA/CrCl with unit conversions and edge values, patient validation, CNP validation (valid and corrupted numbers), name sanitising, patient identity key | `gen-golden-engine.mjs` |
| `engine/limits-renal-schedule-catalog.json` | max-dose check for every limit drug × values × schedules × administration details; renal adjustment and notes for 16 clearance values; cycle-interval parser for every regimen; the catalog sent to the scheduler | `gen-golden-engine.mjs` |
| `scheduler/scheduler-functions.json` | scheduler pure functions on a realistic dataset: due list, analyses alerts, lanes, slot finding (12 queries), series planning, appointment normalisation, toxicity, merges, sheet matching, pharmacy list, cumulative doses (10 queries), cleaners, sheet pruning, catalogs (treatment types, analyses, protocol presets). `results.calculator`: the calculator's own copies (cumulative doses by CNP, sheet record builder, sheet dedupe/upsert, sheet matching). Inputs are stored next to results. | `gen-golden-scheduler.mjs` |
| `ui/U*.json` | 11 end-to-end cases (U11: over-limit confirm declined) through the real UI: dose screen text, saved doses, toasts, printed sheet text, Word export (file name and paragraphs), storage records written (sheet, patient, proposed appointment, history, form), dialogs. Each run also checks that the UI doses are identical to `engine/` (fidelity of the harness). | `gen-golden-ui.mjs` |
| `sheets/sheets-*.json` | printed sheet text, Word export and sheet record for all 194 regimens (standard patient, cycle 1, first option for choice drugs) | `gen-golden-sheets.mjs` |
| `compat/*.json` | outcome of 33 data-compatibility scenarios on the fixtures in `tests/fixtures/`. `strict`: stored data (decrypted), what the scheduler and calculator show (probes), security flags, written-back file content. `info`: dialog wording and incidental key names (reported, never fail). | `run-compat.mjs --write-golden` |

Regenerate (only from the oracle, never from a new build):

```
npm run oracle:golden
node tests/oracle/gen-golden-sheets.mjs   # about 30 minutes
npm run oracle:fixtures          # only if fixtures must be recreated; changes compat goldens
node tests/oracle/run-compat.mjs --write-golden
```

Check a build against the compatibility goldens:

```
node tests/oracle/run-compat.mjs path/to/oncologie.html
```

Engine, scheduler and UI goldens are compared by the new code's own tests (from etapa 1):
numbers with a tolerance of 1e-9, texts exactly.
