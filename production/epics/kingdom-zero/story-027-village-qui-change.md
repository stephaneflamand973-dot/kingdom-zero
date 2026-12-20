# Story 027: Un village qui change sans toi (essai non livré)

> **Epic**: Kingdom Zero
> **Status**: Draft — essai mesuré, non livré (à décider par Stéphane)
> **Layer**: Core
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Vas y fais les trois » (Stéphane, 20/12/2026), troisième des grosses améliorations proposées le
19/12/2026 : un village qui change sans toi (aucun habitant ne fonde jamais d'atelier).

## Diagnostic (mesuré, 16 ans, graines 42 / 7 / 11)

- Aucune fondation ni presque aucun rachat en 16 ans ; les 44 affaires du départ sont les mêmes à la fin.
- L'envie de fonder (`ouvrir_commerce`) ne vient qu'au trait « ambitieux », porté surtout par des seigneurs et des
  dames sans métier : leur argent médian est de 2 à 3 d, et ils n'ont eu de quoi bâtir que 0 à 6 semaines sur
  1 059 à 1 292.
- Pendant ce temps, des boulangers, aubergistes et fermières salariés amassent 700 à 1 200 d, mais leur ambition
  reste « meilleur salaire » ou « vie paisible ».
- La pénurie locale qui déclenche la fondation existe 40 à 57 % des semaines.
- Incohérence trouvée : un maître (compétence 45) bâtit un quart moins cher, mais la règle de fondation des
  habitants comptait le prix plein.

## Essai (branche `claude/village-qui-change-essai`)

1. Un artisan de 20 à 55 ans (boulanger, aubergiste, forgeron, marchand), à 30 dans son métier, sans affaire, qui a
   de quoi bâtir l'atelier de son métier plus 100 d, se met à vouloir son commerce ; il y renonce sous la moitié.
2. Il ne fonde que dans son métier, là où la marchandise manque et où les matières premières se produisent sur
   place (pas de forge sans mine).
3. Il ne rachète que l'atelier de son métier (un vieux maître de 62 ans vend), avec ses seules économies.
4. Il ne se prive pas de bière (il a déjà sa somme).

## Mesures de l'essai (8 ans, 10 graines, contre la version d'avant)

| Version | Fondations | Ateliers neufs sains | Sans-emploi (moyenne) | Défauts de remboursement |
|---|---|---|---|---|
| Avant | 0 | — | 11,9 | 8,6 |
| Essai 1 (règles 1–2, rachat libre) | 2 | 1 | 13,6 | 14,8 |
| Essai 2 (+ règle 3) | 2 | 0 | 13,6 | 14,8 |
| Essai 3 (+ règle 4) | 3 | 2 | 12,3 | 15,1 |

Intégrité exacte et bilan monétaire nul dans tous les cas. Les deux premières forges (graine 42, essai sans la règle
des matières premières) ont été ouvertes dans des villages sans mine et n'ont jamais rien produit.

## Pourquoi ce n'est pas livré

- Le gain visible est minuscule : une fondation tous les 25 ans de jeu environ, parce que chaque village a déjà son
  fournil, son auberge, son comptoir, et que la pénurie ne dure pas.
- Les défauts de remboursement presque doublent (8 → 27 sur une graine), sans explication trouvée.

## Pistes à proposer à Stéphane

- **La transmission** : un vieux maître (62 ans et plus) cède son atelier à son meilleur compagnon, qui le rachète
  avec ses économies ; ce mécanisme existe à moitié (les propriétaires de 62 ans sont déjà vendeurs).
- **Les fermetures** : une affaire sans le sou depuis des semaines ferme ; la place libérée rend une fondation
  possible.
- **La croissance** : de nouveaux foyers s'installent quand le village prospère, ce qui ouvre de la demande.
