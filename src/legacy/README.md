# src/legacy – copiate neschimbate din versiunea actuală

Fișierele sunt extrase octet cu octet din `tests/oracle/oncologie-oracle.html` cu
`node scripts/extract-legacy.mjs`; `SHA256.json` păstrează amprentele lor.

| Fișier | Ce este | Se înlocuiește în |
|---|---|---|
| `vault.js` | Seiful cu parolă (criptarea datelor din localStorage), încărcat înaintea aplicației | etapa 4 |
| `scheduler/scheduler.{css,html,js}` | Pagina programatorului, inclusă de aplicație într-un iframe (`srcdoc`) | etapa 3 |

Nu se modifică de mână. Verificat pe 04.12.2026: pagina programatorului refăcută din aceste
fișiere, cu catalogul din `src/core/catalog.ts`, este identică cu cea afișată de versiunea
actuală, iar `vault.js` este identic cu scriptul pe care îl rulează versiunea actuală.
