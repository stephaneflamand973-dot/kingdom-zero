# Le guérisseur

> **Version** : 1.0 (20/12/2026) · **Story** : `production/epics/kingdom-zero/story-029-guerisseur.md`
> **Code** : `src/engine/medecine.ts` · **Tests** : `tests/medecine.test.ts`

## 1. Overview

La médecine devient une compétence du joueur. Il cueille des simples aux champs et au bois et en tire des remèdes.
Un remède et une heure soignent un malade ou un blessé de la localité, ou le joueur lui-même : la fièvre tombe, la
santé remonte. Le patient et sa famille s'en souviennent, et le bruit court. On peut aussi demander un prix, contre
moins de gratitude. Avec la pratique viennent les grades : rebouteux (10), guérisseur (30), médecin (60). Dès le
premier grade, les habitants dont un proche a la fièvre viennent chercher le joueur. Un médecin peut entrer au service
d'un seigneur, contre 40 d chaque lundi pris sur le trésor de sa maison.

## 2. Player Fantasy

« Quand la fièvre prend quelqu'un au village, c'est moi qu'on vient chercher. » Le joueur n'a ni atelier ni terre,
mais il a un savoir que les autres n'ont pas. C'est une carrière de réputation plus que d'argent : chaque soin vaut
de l'estime, chaque grade se lit dans la chronique, et le sommet est une place au château, près des puissants.

## 3. Detailed Rules

1. **La compétence.** `medecine` est une compétence comme les autres (0 à 100), qui monte par l'expérience
   (`gainXp`). Elle n'est pas tirée au hasard pour les habitants : tout le monde, joueur compris, commence à 0. Les
   habitants ne soignent pas : la médecine est une voie du joueur.
2. **Cueillir.** Aux champs (`farm`) et au bois (`woodlot`), de 6 h à 20 h, avec au moins 15 d'énergie : « Cueillir
   des simples (2 h) ». Chaque heure rapporte `herbRate` remèdes (formule 1). La part entamée (`herbProgress`) est
   gardée pour la cueillette suivante. Cueillir donne `gatherXp` (0,8) de médecine par heure.
3. **Qui soigner.** Un habitant vivant qui a la fièvre (`sick > 0`) ou dont la santé est sous `wounded` (70).
   L'onglet Actions liste ceux de la localité (« Malades et blessés ici »), fiévreux d'abord, puis par santé, avec un
   bouton « Y aller ». Le soin se donne dans la fenêtre de l'habitant, section « Soins », même s'il dort. Il faut être
   au même endroit et avoir un remède. Le joueur peut se soigner lui-même (« Te soigner »).
4. **Le soin.** Il consomme un remède et dure `treatMinutes` (60). Il réussit avec la probabilité `careChance`
   (formule 2).
   - **Réussite** : la fièvre restante est multipliée par `feverLeft` (0,3) et la santé gagne `healBase + médecine ×
     healPerSkill` (formule 3). Le soin donne `xpSuccess` (3) de médecine.
   - **Échec** : la santé gagne `failHeal` (3) et le soin donne `xpFail` (1,5) de médecine.
5. **La gratitude.** Elle ne compte qu'une fois par patient et par `gratitudeHours` (24 h). Au-delà, on peut soigner
   de nouveau, mais sans nouvelle gratitude ni nouvelle rumeur.
   - Soin gratuit réussi : le patient gagne +6 d'affinité et +4 de confiance envers le joueur. Sa famille proche qui
     vit dans la même localité (enfants, parents, frères et sœurs, conjoint) gagne +3 d'affinité.
   - Soin gratuit manqué : le patient gagne la moitié (+3 / +2), la famille rien.
   - Un événement « aide » est consigné avec le patient et sa famille pour témoins : il se répand en rumeur comme les
     autres services rendus.
6. **Le prix.** « Soigner contre N d » demande `careFee` (formule 4), payé seulement si le soin réussit. La gratitude
   est alors divisée par deux. L'argent passe de la bourse du patient à celle du joueur (`transferMoney`).
7. **La contagion.** Au chevet d'un fiévreux, si le joueur n'est pas déjà malade, il peut prendre la fièvre
   (formule 5) : `sick` de 12 à 30 heures.
8. **Les grades.** Rebouteux ou rebouteuse à 10, guérisseur ou guérisseuse à 30, médecin à 60. Le grade s'affiche
   dans l'onglet Personnage après le métier. Le premier passage à chaque grade est annoncé une fois et consigné dans
   la chronique (événement « titre »).
9. **On vient te chercher.** Si le joueur a un grade, un habitant qui l'apprécie au moins un peu (affinité ≥ 0) et
   dont un proche a la fièvre ailleurs dans sa localité peut l'arrêter (`healer_call`, poids 4 parmi les approches
   des habitants) : « Ma fille, Agnès, a la fièvre. Toi qui soignes, passerais-tu la voir ? Elle est à la Rue des
   Tisserands. » On ne vient pas deux fois pour le même malade avant `callCooldownHours` (24 h).
10. **Médecin d'une maison.** Avec le grade de médecin, dans la fenêtre d'un seigneur à la tête d'une maison
    noble, réveillé et présent, qui l'estime (affinité ≥ 20) : « Proposer tes services de médecin ». Le joueur
    devient médecin de cette maison. Chaque lundi, il reçoit `retainer` (40 d) du trésor de la maison. Si le trésor
    ne peut pas payer, rien n'est versé et un événement le dit (« Le trésor de la maison est vide : pas de gages de médecin cette semaine. »). Si la maison disparaît, le
    rôle prend fin, avec un mot dans le journal.

## 4. Formulas

Variables : `M` = médecine du joueur (0 à 100), `A` = son agriculture, `S` = facteur de la saison (printemps 1,
été 1,3, automne 0,9, hiver 0,25).

1. **Cueillette** : `herbRate = (0,3 + A / 300 + M / 150) × S` remèdes par heure.
   - Débutant au printemps (A 0, M 0) : 0,3/h, soit un remède toutes les 3 h 20.
   - Fermier guérisseur en été (A 40, M 30) : (0,3 + 0,133 + 0,2) × 1,3 = 0,82/h.
   - En hiver, au mieux (A 100, M 100) : (0,3 + 0,333 + 0,667) × 0,25 = 0,33/h.
2. **Réussite** : `careChance = min(0,95, 0,45 + M / 100)`. 45 % à 0 ; 75 % à 30 ; 95 % dès 50.
3. **Soin réussi** : santé `+ round(10 + 0,2 × M)` (10 à 30) ; fièvre `× 0,3`, arrondie.
   Exemple : M 28, santé 39 → 39 + round(15,6) = 55.
4. **Prix** : `careFee = min(bourse du patient, round(3 + 0,1 × M))`. 3 d à 0, 6 d à 28, 13 d à 100.
5. **Contagion** : `0,1 × (1 − M / 100)`, divisée par deux pour un joueur robuste. 10 % à 0, 5 % à 50, 0 à 100.
6. **Gages du médecin** : 40 d par lundi, soit 160 d par saison de 4 semaines (`retainer`).

## 5. Edge Cases

- **Aucun remède** : « Il te faut un remède : cueille des simples aux champs ou au bois. » Rien ne se passe.
- **Patient ailleurs** : « Hugues n'est pas là : il est à la Rue des Tisserands. » Le joueur doit y aller.
- **Patient guéri entre-temps** : « Hugues se porte bien. »
- **Patient qui dort** : on peut le soigner quand même ; la section « Soins » s'affiche hors du message « il dort ».
- **Patient sans argent** : le prix demandé ne dépasse pas sa bourse ; à 0 d, le soin payé ne rapporte rien et la
  gratitude n'est pas divisée.
- **Soins à la chaîne** sur le même patient dans la journée : la santé remonte encore, sans gratitude ni rumeur.
- **Joueur déjà malade** : il ne peut pas reprendre la fièvre en soignant ; il peut se soigner lui-même.
- **Nuit ou épuisement** à la cueillette : refus sans perte de temps.
- **Hiver** : la cueillette rend quatre fois moins, et le message le dit.
- **Prison** : les prisonniers ne sont pas listés ; le joueur en prison ne peut rien faire (`guard`).
- **Ancienne sauvegarde** : la compétence manquante est remise à 0 (`repairState`), sans remède ni grade.
- **Maison dissoute** ou trésor vide : voir la règle 10.
- **Un seul service** : le joueur est médecin d'une maison à la fois ; il quitte l'ancienne s'il en sert une autre.

## 6. Dependencies

- **Santé et maladies** (`sim.ts`, besoins horaires) : `sick` baisse d'une heure par heure et coûte 0,5 de santé
  par heure. Le guérisseur abrège la fièvre ; il ne change pas la façon dont on tombe malade.
- **Compétences et maîtrise** (`skills.ts`, `mastery.ts`) : `medecine` est une compétence ; l'onglet Biens et le
  repère d'entraînement (« Étudier les simples » aux champs et au bois) la montrent comme les autres.
- **Relations et rumeurs** (`social.ts`) : affinité, confiance, et l'événement « aide » qui se répand.
- **Approches des habitants** (`approaches.ts`, story 023) : la demande de soin est une approche de plus.
- **Noblesse** (`nobility.ts`, maisons et trésors) : le service de médecin paie sur le trésor d'une maison.
- **Économie** (`economy.ts`) : tout paiement passe par `transferMoney`, l'argent ne se crée pas.
- **Sauvegarde** (`save.ts`) : `remedies`, `herbProgress`, `physicianOf`, `healerCalls` et `caredAt` sont
  enregistrés avec la partie.

## 7. Tuning Knobs

Tous dans `MEDECINE` (`src/engine/medecine.ts`).

| Réglage | Valeur | Plage sûre | Effet |
|---|---|---|---|
| `gatherBase`, `gatherAgriDiv`, `gatherMedDiv` | 0,3 ; 300 ; 150 | 0,2–0,5 | Remèdes par heure de cueillette |
| `gatherSeason` | 1 ; 1,3 ; 0,9 ; 0,25 | — | L'hiver rare, l'été généreux |
| `successBase`, `successMax` | 0,45 ; 0,95 | 0,3–0,6 ; ≤ 0,95 | Part des soins réussis |
| `healBase`, `healPerSkill` | 10 ; 0,2 | 5–15 ; 0,1–0,3 | Santé rendue |
| `feverLeft` | 0,3 | 0–0,6 | Fièvre restante après un soin réussi |
| `affinity`, `trust`, `kinAffinity` | 6 ; 4 ; 3 | 2–10 | Réputation gagnée par soin |
| `feeBase`, `feePerSkill` | 3 ; 0,1 | 1–6 ; 0–0,2 | Prix d'un soin |
| `contagion` | 0,1 | 0–0,2 | Risque de prendre la fièvre |
| `ranks` | 10 ; 30 ; 60 | — | Seuils des grades |
| `physicianAffinity`, `retainer` | 20 ; 40 | 10–40 ; 20–60 | Accès au service et gages |
| `gratitudeHours`, `callCooldownHours` | 24 ; 24 | 12–72 | Contre les soins à la chaîne et les appels répétés |

## 8. Acceptance Criteria

Voir la story 029. Mesures faites avant livraison :

- **Monde inchangé** : la compétence n'est pas tirée au hasard et rien ne se passe sans le joueur. `simulate.ts 1792 42`
  donne exactement les mêmes échanges (329 555) et actions (3 782 001) qu'avant, intégrité vide, bilan d'argent 0.
- **Malades à soigner** : environ 2,3 malades à la fois dans tout le royaume, dont 1,2 à Valcendre, et 83 maladies
  par an ; presque aucun mort de maladie. Les blessés (santé sous 70) s'y ajoutent.
- **Une année de guérisseur** (script qui cueille et soigne tous les malades de sa localité, graines 42, 7 et 11) :
  33 à 53 soins, dont deux tiers réussis ; 81 à 136 d gagnés ; rebouteux vers le 15e jour, guérisseur au 65e jour
  sur la graine 7 ; réputation locale de 0 à 12, 24 et 47. Les remèdes s'accumulent (17 à 79 restants) : ils n'ont
  pas d'autre usage. Le revenu est modeste ; d'où les gages de médecin, pour le sommet de la carrière.
