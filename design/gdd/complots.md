# Les complots de la cour : conjurés, coup de force, jugement

> **Version** : 1.0 (22/12/2026) · **Story** : `production/epics/kingdom-zero/story-039-complots.md`
> **Code** : `src/engine/complots.ts`, `src/engine/couronne.ts` (le lundi, `seizeThrone`), `src/engine/affaires.ts`
> (la carte), `src/engine/ombre.ts` (filature) · **Interface** : `src/ui/Couronne.tsx` (`Plot`, `PlotTalk`), cartes de
> décision · **Tests** : `tests/complots.test.ts`

## 1. Overview

Une fois élu, un roi ne risquait plus rien avant 16 ans. Désormais, une maison qui le hait peut **comploter** : elle
rallie d'autres maisons en secret et tente, six semaines plus tard, de le déposer par la force. Le joueur vit le
complot par des cartes à 2 ou 3 choix, une toutes les deux semaines. **Roi**, il entend des murmures, enquête, puis
juge les vaincus. **Bien vu du chef**, il reçoit une lettre sans sceau : jurer, dénoncer ou se taire. **Seigneur** d'une
maison qui tient une terre, il peut ourdir le sien et prendre la couronne sans attendre l'élection.

## 2. Player Fantasy

« Je sais une chose que le roi ignore. » Une boulangère que la dame de Roche estime brûle une lettre dans son four, et
choisit entre une bourse sûre et une charge risquée. Une reine compte ses gardes, cherche un nom, et finit devant son
ennemie à genoux : la grâce ou l'amende ? Perdre ne termine jamais la partie : un roi renversé garde sa maison, et peut
comploter à son tour.

## 3. Detailed Rules

1. **Naissance.** Le lundi, si le roi règne depuis 56 jours, que le dernier complot est fini depuis 224 jours et qu'on
   ne vote pas dans les six semaines, la maison électrice dont la **rancune** est la plus forte (40 au moins) complote
   avec 15 % de chances. Une maison menée par le joueur ne complote jamais d'elle-même.
2. **Ralliement.** Chaque lundi, une maison qui préfère le chef au roi de 10 points ou plus rejoint le complot. Elle le
   quitte si elle ne le préfère plus, sauf si le joueur l'a ralliée : elle tient parole.
3. **Renoncement.** Si la rancune du chef tombe sous 15, il renonce. Si le roi visé ne règne plus, ou si le chef meurt,
   le complot se défait.
4. **Secret.** Chaque semaine après la première, le complot peut être éventé (5 % de base) si le roi n'est pas le
   joueur. Le joueur conjuré est alors recherché.
5. **Coup de force.** Le lundi de la sixième semaine, les forces se comparent (§4). Réussi : le chef règne, les baillis
   perdent leur charge et l'on vote dans quatre ans. Manqué : le roi reste.
6. **Roi joueur, semaines 1, 3 et 5.** Sans nom : faire parler les gens (40 d), donner un festin (60 d, +15 d'estime de
   chaque seigneur) ou doubler la garde (60 d, +30 de forces). Le nom trouvé ouvre aussitôt la suite : acheter le chef
   (100 d), l'accuser devant la cour (un échec avance le coup d'une semaine) ou doubler la garde. Le trésor paie, sinon
   la bourse.
7. **Jugement.** Après un coup manqué ou une accusation gagnée : grâce (+40 d'estime entre les deux maisons), amende
   (30 % du trésor du vaincu, 250 d au plus) ou confiscation d'une terre s'il en tient deux (il la réclamera, et les
   autres maisons s'inquiètent). Sans sentence au bout de 14 jours, il repart libre.
8. **La lettre, semaine 1 ou 3.** Elle va au joueur que le chef estime (15 au moins), qui est de sa maison, ou qui mène
   une maison électrice ; jamais à un membre de la maison du roi. Jurer, tout dire au roi (100 d au plus, estime du roi,
   charge de bailli si elle est libre, haine des conjurés), ou se taire.
9. **Conjuré.** Semaine 3 : envoyer un émissaire, louer des épées (100 d, +20) ou trahir. Semaine 5 : marcher ou rester
   chez soi. Marcher et gagner vaut 100 d, une charge et un titre (écuyer, puis conseiller). Marcher et perdre vaut une
   blessure et un avis de recherche. Rester chez soi ne rapporte presque rien et ne coûte presque rien.
10. **Ourdir le sien.** Bouton « Ourdir un complot » dans Pouvoir → La couronne, 112 jours au moins après le dernier.
    Le chef reçoit les cartes du conjuré et peut tout arrêter. S'il perd, il est recherché même s'il est resté chez lui.
11. **Rallier en personne.** Dans le dialogue d'un seigneur : une heure, une fois par semaine, 15 points de chances de
    plus qu'un émissaire.
12. **Filer un conjuré** (story 036) sans être vu livre le complot : le nom au roi, la lettre aux autres.
13. **Sans le joueur.** Un complot où il n'est pour rien ne change que la couronne et la chronique. Les tirages
    viennent de la graine et du jour, jamais du hasard du monde.

## 4. Formulas

- **Rancune** d'une maison H : `−(relation(H, maison du roi) + affinité(seigneur → roi)) + 10 × n`, où `n` compte les
  traits ambitieux, colérique et rancunier du seigneur. Exemple : relation −60, affinité 0, deux traits → **80**.
- **Forces d'une maison** : `20 + force militaire`. **Conjurés** : somme de leurs maisons + épées louées + le joueur et
  ses hommes s'il marche. **Roi** : sa maison + 15 (gardes du trône) + garde doublée + la moitié de chaque maison loyale
  (estime de 25 ou plus) + le joueur et ses hommes s'il règne.
- **Chance du coup** : `P² / (P² + R²)`, entre 5 et 95 %. Exemple : 155 contre 132 → **58 %**.
- **Enquête** : `40 % + 3 % × perception + 10 % par bailli + 15 % par enquête déjà faite`, 95 % au plus.
- **Or** : `75 % − rancune / 250`, +20 points si le chef est avare ou malhonnête ; 10 % s'il est honnête.
- **Accusation** : `25 % + diplomatie / 150 + 15 % par enquête + 10 % par complice`, 90 % au plus.
- **Ralliement** : `40 % + écart de préférence / 200 + diplomatie / 150 + affinité / 200`, +15 points en personne,
  entre 5 et 90 %. Chaque réussite ajoute 2 points au risque d'être éventé, chaque refus 6.

## 5. Edge Cases

- **Le roi n'a plus un sou** : un choix « Attendre, faute de mieux » s'ajoute.
- **Le joueur meurt conjuré** : son héritier n'en sait rien et n'est pas lié.
- **La carte est mise de côté** : elle se rouvre depuis le Journal ou l'onglet Pouvoir ; le coup n'attend pas.
- **Le vaincu n'a qu'une terre** : la confiscation est refusée, sinon sa maison ne serait plus électrice.
- **Ancienne sauvegarde** : aucun champ requis, un complot naît quand les conditions sont réunies.

## 6. Dependencies

- **Couronne** (story 038) : électeurs, préférence, règnes, baillis. **Noblesse** : terres et force militaire.
- **Affaires** (story 014) : la carte passe avant les offres du village ; le pilote s'arrête dessus.
- **Justice** : avis de recherche. **Ombre** (story 036) : filature.

## 7. Tuning Knobs

Tous dans `COMPLOT` (`src/engine/complots.ts`). Les plus sensibles :

| Réglage | Valeur | Plage sûre | Effet |
|---|---|---|---|
| `birth` / `cooldownDays` | 15 % / 224 | 5–30 % / 112–448 | fréquence des complots |
| `grudge` | 40 | 30–60 | haine nécessaire |
| `crownGuard` | 15 | 0–40 | avantage de celui qui règne |
| `guardForce` / `swordForce` | 30 / 20 | 15–45 | ce qu'achète l'argent |
| `leakFail` | 6 % | 3–12 % | prix d'un refus (à 12 %, rallier était un piège) |
| `usurperDays` | 448 | 224–896 | durée du règne d'un usurpateur avant le vote |

## 8. Acceptance Criteria (et mesure)

Critères : voir la story. Mesures du 22/12/2026 :

- **Monde sans joueur identique** : `simulate.ts 1792 42` donne 329 555 échanges et 3 782 001 actions, intégrité [] et
  bilan 0.
- **Rythme** (graines 7, 11 et 23, 12 ans chacune, sans joueur) : 14 complots, un tous les 2,6 ans ; 2 réussis,
  9 manqués, 3 éventés. Refait sur le code livré : mêmes chiffres.
- **Valeur des choix** (monde simulé, 5 ou 6 tirages par stratégie et par graine, donc des ordres de grandeur) :

  | Rôle | Choix | Chance moyenne du coup |
  |---|---|---|
  | roi (graines 42 et 11) | ne rien faire | 20 à 51 % |
  | roi | garde doublée trois fois | 7 à 27 % |
  | roi | festins | 15 à 49 % |
  | complice (graines 42 et 7) | jurer sans rien faire | 19 à 32 % |
  | complice | épées et marcher | 33 à 41 % |
  | chef (graines 42 et 7) | marcher seul | 53 à 65 % |
  | chef | rallier, épées, marcher | 65 à 81 %, mais 4 complots éventés sur 10 |

- **Premier réglage écarté** : un refus coûtait 12 points de secret, et rallier faisait éventer le complot une fois sur
  deux. Le festin (+10) ne servait à rien.
- **Choix au hasard** : 78 complots et 248 choix, aucune anomalie d'argent, d'intégrité ou de texte.
