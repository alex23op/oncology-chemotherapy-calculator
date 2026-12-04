# Golden files (etapa 0b)

These files capture the behaviour of the current `oncologie.html` (the **oracle**,
`tests/oracle/oncologie-oracle.html`, sha256 in `oncologie-oracle.sha256`). The rewrite must
reproduce them. Any difference is either a change the user asked for (M2, M8, prior doses by
CNP, see `docs/pas5/PLAN.md`) or a bug.

All files are generated with a frozen clock (2026-12-04 09:00 Europe/Bucharest), a seeded
`Math.random`, the `ro-RO` locale, and a throw-away browser profile.

| Folder | Content | Generator |
| --- | --- | --- |
| `inputs/` | test patients (12) | written by hand |
| `engine/reference-data.json` | regimens (194), limits (33), cumulative-dose drugs, renal thresholds, validation limits | `gen-golden-engine.mjs` |
| `engine/P*.json` | per patient: BSA, CrCl, validation; for **every regimen** and choice scenario (none / option 1 / option 2 / invalid; cycle 1 and 2 for loading doses): calculated and final dose, renal and limit alerts, checks (oral fixed dose, paclitaxel concentration, final-dose limit), sheet notes, edited final doses (×1.25, ×0.8, ×1.1), every available volume, generate-sheet gates | `gen-golden-engine.mjs` |
| `engine/patient-functions.json` | BSA/CrCl with unit conversions and edge values, patient validation, CNP validation (valid and corrupted numbers), name sanitising, patient identity key | `gen-golden-engine.mjs` |
| `engine/limits-renal-schedule-catalog.json` | max-dose check for every limit drug × values × schedules × administration details; renal adjustment and notes for 16 clearance values; cycle-interval parser for every regimen; the catalog sent to the scheduler | `gen-golden-engine.mjs` |
| `scheduler/scheduler-functions.json` | scheduler pure functions on a realistic dataset: due list, analyses alerts, lanes, slot finding (12 queries), series planning, appointment normalisation, toxicity, merges, sheet matching, pharmacy list, cumulative doses (10 queries), cleaners. Inputs are stored next to results. | `gen-golden-scheduler.mjs` |
| `ui/U*.json` | 10 end-to-end cases through the real UI: dose screen text, saved doses, toasts, printed sheet text, Word export (file name and paragraphs), storage records written (sheet, patient, proposed appointment, history, form). Each run also checks that the UI doses are identical to `engine/` (fidelity of the harness). | `gen-golden-ui.mjs` |
| `compat/*.json` | outcome of 17 data-compatibility scenarios on the fixtures in `tests/fixtures/` | `run-compat.mjs --write-golden` |

Regenerate (only from the oracle, never from a new build):

```
npm run oracle:golden
npm run oracle:fixtures          # only if fixtures must be recreated; changes compat goldens
node tests/oracle/run-compat.mjs --write-golden
```

Check a build against the compatibility goldens:

```
node tests/oracle/run-compat.mjs path/to/oncologie.html
```

Engine, scheduler and UI goldens are compared by the new code's own tests (from etapa 1):
numbers with a tolerance of 1e-9, texts exactly.
