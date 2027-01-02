# Versiunea veche, pentru teste

Datele și regulile de dinaintea deciziilor medicului. Testele le folosesc pentru comparația exactă cu versiunea veche;
nu ajung în `oncologie.html`.

- `regimen-changes.json`: fiecare schemă schimbată, cu data, motivul și forma veche (`from`).
- `limit-changes.json`: fiecare limită de doză schimbată.
- `renal-rules.json`: regulile renale vechi; cele de acum sunt în `src/core/data/renal-decisions.json`.
- `removed-fields.json`: texte în engleză scoase din aplicație pe 02.01.2027 (criterii de eligibilitate, rate de răspuns,
  mecanism de acțiune, monitorizare, premedicația veche a schemelor, interacțiunile la adagrasib); nu se afișau și nu fuseseră verificate. La schemele schimbate, sunt în `from`.
- `rules.ts`: le leagă de nucleu (`setOriginalRules`).

O schemă sau o limită schimbată se adaugă aici, cu motivul și data.
