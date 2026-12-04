# Recenzia independentă a planului (04.12.2026)

Un agent independent, care nu a scris planul, a evaluat abordarea pentru etapele 2–6.

## Concluzie

Recomandă construirea unui fișier complet de la începutul etapei 2. Fișierul conține calculatorul nou, iar programatorul și seiful actuale sunt copiate neschimbat.

Motivele:
- problemele de integrare apar imediat (rularea din `file://`, seiful înaintea aplicației, programatorul în `srcdoc`, compatibilitatea stocării);
- testele existente (cele 11 fluxuri, cele 33 de scenarii de compatibilitate) pot rula de la început;
- programatorul vechi verifică gratuit datele scrise de calculatorul nou.

Alternativele sunt mai slabe:
- **integrarea abia la final** amână problemele cele mai riscante;
- **începerea cu programatorul sau seiful** nu produce nimic ce se poate testa cap-coadă.

## Recomandări preluate în plan

1. Versiunea actuală e specificația ecranelor. Sursa veche servește doar pentru structura de bază, iar textele se iau din dicționarul actual.
2. Referințele lipsă se iau din versiunea actuală înainte de cod (etapa 2.0): textul fiecărui pas, pacienții salvați, „Recalculează”, „Salvează”.
3. Etapa 2 se împarte în 2a, 2b și 2c, fiecare cu condiții clare de încheiere.
4. Schimbările de comportament se fac în etapa care rescrie codul respectiv: M2, M8 și O1 în etapa 2; O2, O3 și O8 în etapa 3; M1, M3 și M7 în etapa 4.
5. Volumul și numele în română nu schimbă datele salvate. Implicit totul rămâne ca acum, iar testele verifică acest lucru.
6. Versiunea veche trebuie să poată citi tot ce scrie cea nouă, ca revenirea să fie posibilă.
7. Seiful rămâne JavaScript, cu teste în jurul lui. Programatorul se împarte în modulele lui originale, nu se rescrie de la zero.

**Efect estimat:** riscul pentru pacienți scade, iar lucrul total scade cu aproximativ o sesiune, pentru că se evită refacerea testelor și dispare aproape toată etapa 5.
