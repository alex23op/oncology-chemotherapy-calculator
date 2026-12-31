# Data-compatibility fixtures (etapa 0b)

Created by **real app versions** with `tests/oracle/gen-fixtures.mjs`. All patient data is fictional.
Test password: `parola-test-123`; each folder's `meta.json` holds the recovery code.

| Folder | Made by | Content |
| --- | --- | --- |
| `vault-v2/` | current version (oracle) | encrypted browser profile (`profile-raw.json`: localStorage + IndexedDB snapshots), Export file and shared data file (`onco_enc:2`), the decrypted values the app sees (`app-visible.json`) |
| `vault-v1/` | version before H5–H8 (`source-versions/oncologie-vault-v1.html`) | same, vault v1, files `onco_enc:1` |
| `plain/` | version before encryption (`source-versions/oncologie-plain.html`) | plaintext profile, plaintext Export and data file |
| `original/` | **the original version as received, before the audit** (`source-versions/oncologie-original.html`) – the version most likely used with real data | plaintext profile, plaintext Export and data file |
| `legacy/` | derived from `original/`, plus hand-written bad files | bare-array export; appointments without `pid` and with old free-text protocol labels; XSS payloads in every field (`evil-xss.json`); invalid JSON; invalid dates; wrong shape; all appointments invalid |
| `source-versions/` | earlier builds of `oncologie.html` | kept so the fixtures can be recreated (`SHA256SUMS`) |

Versions given to the user: the original (used before the audit), then each step of the audit for
testing (steps 1–4 and later). `plain` and `vault-v1` are two of those intermediate versions.

How the data was made, in each version: the treatment sheet and patient through that version's UI;
five appointments through that version's scheduler form (`tests/oracle/sched-ui.mjs`); the rest of
the dataset (the scheduler golden dataset: 16 appointments and 7 sheets) written through the app's own
storage API in the current shape.

Each profile contains: one patient and one generated treatment sheet (AC-T, cycle 3, with a PEV of
ondansetron and dexamethasone), the next cycle proposed in the scheduler, 22 appointments in total (16 injected, 5 through the form, 1 proposed by the calculator)
with toxicity, proposals, postponed, imaging, analyses and homonyms; 8 sheets; a blocked interval, limits, prior
doses, a user protocol, the calculator address, a deletion marker, week view, 3 beds, favourites,
the saved form with saved doses, history, and one automatic snapshot.

The fixture CNPs have valid checksums (the app requires valid CNPs), but the serial number (digits 10-12) is
always `000`, which real CNPs do not use. `src/core/__tests__/cnp-fictive.test.ts` rejects any other CNP in the
project. On 31.12.2026 the older test CNPs were replaced; the encrypted files were re-encrypted with the same keys.

The scenarios that use these fixtures are in `tests/oracle/run-compat.mjs`; their expected
outcomes are in `tests/golden/compat/`.
