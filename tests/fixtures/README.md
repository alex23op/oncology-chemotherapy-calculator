# Data-compatibility fixtures (etapa 0b)

Created by **real app versions** with `tests/oracle/gen-fixtures.mjs`. All patient data is fictional.
Test password: `parola-test-123`; each folder's `meta.json` holds the recovery code.

| Folder | Made by | Content |
| --- | --- | --- |
| `vault-v2/` | current version (oracle) | encrypted browser profile (`profile-raw.json`: localStorage + IndexedDB snapshots), Export file and shared data file (`onco_enc:2`), the decrypted values the app sees (`app-visible.json`) |
| `vault-v1/` | version before H5–H8 (`source-versions/oncologie-vault-v1.html`) | same, vault v1, files `onco_enc:1` |
| `plain/` | version before encryption (`source-versions/oncologie-plain.html`) | plaintext profile, plaintext Export and data file |
| `legacy/` | derived from `plain/` | bare-array export; appointments without `pid` and with old free-text protocol labels |
| `source-versions/` | earlier builds of `oncologie.html` | kept so the fixtures can be recreated (`SHA256SUMS`) |

Each profile contains: one patient and one generated treatment sheet (AC-T, cycle 3, with a PEV of
ondansetron and dexamethasone), the next cycle proposed in the scheduler, 16 appointments
(toxicity, proposals, postponed, imaging, analyses, homonyms), a blocked interval, limits, prior
doses, a user protocol, the calculator address, a deletion marker, week view, 3 beds, favourites,
the saved form with saved doses, history, and one automatic snapshot.

The scenarios that use these fixtures are in `tests/oracle/run-compat.mjs`; their expected
outcomes are in `tests/golden/compat/`.
