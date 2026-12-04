# src/legacy – copied unchanged from the current app

These files are extracted byte for byte from `tests/oracle/oncologie-oracle.html` by
`node scripts/extract-legacy.mjs`; `SHA256.json` records their hashes.

| File | What it is | Replaced in |
|---|---|---|
| `vault.js` | Password vault (encryption of localStorage), classic script loaded before the app | stage 4 |
| `scheduler/scheduler.{css,html,js}` | The scheduler page, embedded by the app in an iframe (`srcdoc`) | stage 3 |

Do not edit them by hand. Checked on 04.12.2026: the scheduler page rebuilt from these files,
with the catalog from `src/core/catalog.ts`, is identical to the one the current app renders,
and `vault.js` is identical to the script the current app runs.
