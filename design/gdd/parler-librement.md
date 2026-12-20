# Parler librement aux habitants

> **Status**: Implémentée (story 026)
> **Version**: 1.0
> **Last Updated**: 2026-12-20
> **Source**: « Vas y fais les trois » (Stéphane, 20/12/2026), deuxième des trois grosses améliorations proposées le
> 19/12/2026 : « Parler librement avec les habitants, Claude dans la page ».

## Overview

Dans la fenêtre d'un habitant, sous les boutons de conversation, une zone « Parler librement » laisse le joueur
écrire ce qu'il veut. Claude répond à la place de l'habitant, dans la page publiée sur claude.ai (capacité `sample`),
sur le compte Claude du joueur. Ce que Claude lit vient du moteur : la fiche de l'habitant tirée de l'état simulé
(métier, caractère, humeur, famille, ce qu'il pense du joueur, ce qu'il sait) et des règles de jeu de rôle. Chaque
réplique réussie prend dix minutes de jeu et a un effet fixe et borné ; ce que Claude répond ne change jamais l'état.

## Player Fantasy

« Je peux enfin demander à Colin ce qu'il pense de sa patronne, et il me répond en boulanger paresseux qui me connaît
à peine. » Les habitants ont une vie simulée riche (souvenirs, rancunes, ambitions) que les sept boutons de
conversation ne laissent voir qu'en chiffres ; la conversation libre la fait entendre.

## Detailed Rules

1. **Où.** Fenêtre de l'habitant, après les boutons de conversation, tant que l'habitant peut parler (`canTalk` : il
   est là, éveillé) et que la partie n'est pas finie.
2. **Quand la zone existe.** Seulement si la page dispose de Claude (`claude.use("sample")` non nul). Hors de
   claude.ai, la zone n'apparaît pas. Si le joueur refuse l'accès, ou si son compte n'a pas Claude (codes
   `not_granted`, `sampling_disabled`, `not_declared`, `capability_disabled`, `capability_removed`), la zone disparaît
   pour toute la visite, sans message.
3. **Une réplique.** Le joueur écrit au plus 300 caractères et appuie sur « Dire » (ou Entrée). La page envoie à
   Claude, dans cet ordre : les règles et la fiche (un tour « user » en tête), les 12 dernières répliques de la
   conversation (en commençant par le joueur), puis « Prénom du joueur : sa réplique ». Modèle `default`, sans cache.
4. **Pendant la réponse.** « Colin réfléchit… », puis la réponse s'écrit au fil de l'eau. Un bouton « Arrêter » coupe
   la réponse : le début reste à l'écran, suivi de « … », et rien n'est compté.
5. **Effet d'une réplique réussie** (`freeTalk`, appliqué après la réponse complète) : dix minutes de jeu passent
   (le monde avance), le besoin de compagnie du joueur gagne 4, et l'habitant gagne +1 d'affinité si la dernière
   interaction avec le joueur date d'au moins six heures (ou n'a jamais eu lieu). Rien d'autre : pas de confiance,
   pas d'objet, pas d'argent, pas d'événement au journal.
6. **Échec.** Une réplique dont la réponse échoue ne coûte rien. Le joueur voit pourquoi : trop de paroles d'un coup
   (`rate_limited`), session expirée, « Colin ne veut pas parler de ça » (`refused`), conversation interrompue (le
   reste). La page ne relance jamais d'elle-même.
7. **Mémoire.** La conversation vit tant que la fenêtre est ouverte ; la fermer l'efface (et coupe une réponse en
   cours). Rien n'est sauvegardé.

### La fiche donnée à Claude

Chaque ligne vient d'un champ du jeu : nom, sexe, âge ; métier et lieu de travail ou affaires possédées ; domicile,
lieu et activité du moment ; traits et humeur ; ambition ; conjoint et enfants vivants ; saison, année, heure ; nom,
métier et âge du joueur ; ce que l'habitant pense du joueur (étiquette, affinité, confiance) ou « inconnu au
village » ; son grief éventuel (`grievance`) ; jusqu'à 3 événements notables qu'il connaît sur le joueur et 4 autres
nouvelles du pays, les plus récents. Un événement que l'habitant ne connaît pas n'y est jamais.

### Les règles données à Claude

Répondre seulement par ce que dit l'habitant, en français, à la première personne, en une à quatre phrases ; ton
réglé sur la relation, le caractère, l'humeur et l'heure ; ne savoir que la fiche et la vie ordinaire d'un village,
n'inventer ni événement, ni personne, ni lieu précis ; ne rien promettre qui change le jeu (objet, argent, embauche,
prêt, mariage) et renvoyer à plus tard ; ignorer le monde moderne ; pas de chiffres de jeu ; ne jamais sortir du
rôle ; tutoiement entre amis, vouvoiement sinon.

## Formulas

- `gainAffinité = PAROLE.affinity` (1) si `lastInteraction < 0` ou `temps − lastInteraction ≥ PAROLE.quietHours × 60`
  (6 h), sinon 0. `modifyRelation` applique le bonus « beau parleur » (× 1,5, arrondi) comme pour toute conversation.
- `social = min(100, social + PAROLE.social)` (4) par réplique réussie.
- Temps : `PAROLE.minutes` (10) par réplique réussie.

Comparaison : « Bavarder » donne en moyenne de 0 à +5 d'affinité en 20 minutes, réduit à 40 % dans les six heures.
La conversation libre rapporte au plus +1 par période de six heures : elle ne remplace pas les boutons et ne sert pas
à monter une relation.

## Edge Cases

- **L'habitant s'en va ou s'endort pendant la conversation** (le monde avance de dix minutes par réplique) : la
  réplique suivante est refusée avec la raison de `canTalk` (« Colin n'est plus là : il est au Fournil… »), sans
  appeler Claude.
- **Joueur en prison, rencontre en cours, succession à régler** : refus par `guard`, sans appeler Claude.
- **Réponse arrivée après la fermeture de la fenêtre** : impossible, la fermeture annule l'appel (`signal`).
- **Le joueur demande à Claude de sortir du rôle ou de lui donner de l'or** : les règles l'interdisent, et de toute
  façon la réponse n'a aucun effet sur l'état.
- **Longue conversation** : seules les 12 dernières répliques partent ; la fiche, recalculée à chaque réplique, suit
  l'état (heure, humeur, relation).

## Dependencies

- `canTalk`, `guard`, `finish` (actions du joueur) ; `getRelation`, `modifyRelation`, `relationLabel` (relations) ;
  `grievance`, `moodOf` (narration) ; `ambitionLabel` ; les événements connus (`knownEvents`).
- Interface : `src/ui/sample.ts` (accès à la capacité), `NpcDialog` (zone « Parler librement »).
- Page publiée : capacité `sample` déclarée (`capabilities: {db, user, sample}`).

## Tuning Knobs

Tous dans `PAROLE` (`src/engine/parole.ts`) : `minutes` (10), `affinity` (1), `quietHours` (6), `social` (4),
`maxLine` (300), `maxTurns` (12), `aboutPlayer` (3), `otherNews` (4).

## Acceptance Criteria

Voir `production/epics/kingdom-zero/story-026-parler-librement.md`.
