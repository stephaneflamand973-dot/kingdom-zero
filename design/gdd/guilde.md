# Les guildes de métier

> **Version** : 1.0 (20/12/2026) · **Story** : `production/epics/kingdom-zero/story-031-guilde.md`
> **Code** : `src/engine/guilde.ts` · **Tests** : `tests/guilde.test.ts`

## 1. Overview

Chaque métier d'atelier a sa guilde : boulangers, forgerons, aubergistes, et les confréries des laboureurs, des
bûcherons et des mineurs. Le joueur qui travaille dans un de ces ateliers, ou qui en tient un, y entre comme
compagnon. Il devient maître juré par un chef-d'œuvre que jugent les maîtres. Chaque année, les membres élisent le
maître de la guilde, qui fixe la cotisation et touche des gages. La guilde n'existe pas tant que le joueur n'y entre
pas. Quand elle naît, les patrons du métier en sont les maîtres, et le plus habile la mène.

## 2. Player Fantasy

« Je ne suis plus un ouvrier du fournil, je suis maître boulanger, et l'an prochain, c'est moi qu'ils éliront. » Le
métier devient une échelle sociale. Le chef-d'œuvre est un examen : le savoir compte, mais aussi l'estime des
maîtres, qu'il faut cultiver. L'élection se gagne par les relations. Une fois maître de la guilde, on tient la caisse
qui secourt les ateliers des membres. On la remplit ou on allège la cotisation, et les membres s'en souviennent.

## 3. Detailed Rules

1. **Le métier du joueur.** C'est l'atelier où il travaille, si son métier a une guilde ; sinon, le premier atelier à
   guilde qu'il possède (`craftOf`). Les métiers à guilde sont ceux de `GUILDE.names`.
2. **Entrer.** À son atelier, avec au moins le savoir d'un compagnon de ce métier (`journeymanSkill`, 17 pour un
   fournil), et `entryFee` (10 d) : « Entrer dans la guilde ». Le droit va à la caisse de la guilde. Le joueur y est
   `membre` (compagnon). On n'est que d'une guilde de métier à la fois.
3. **Naissance de la guilde.** Si elle n'existe pas encore, la guilde naît à ce moment (`g_<métier>`). Ses maîtres
   sont les patrons vivants (hors joueur) des ateliers de ce métier, et le plus habile en est le maître (`chef`).
   À égalité d'habileté, c'est l'identifiant qui départage. La caisse est vide et la cotisation vaut `dues` (2 d).
4. **Cotisation et secours.** Ce sont ceux de toutes les guildes du jeu (`guildWeek`, déjà là pour la guilde des
   marchands). Chaque semaine, chaque membre qui le peut verse la cotisation à la caisse. Quand la caisse a au moins
   40 d, l'atelier d'un membre dont la trésorerie est sous la moitié de sa réserve est renfloué (jusqu'à 80 d).
5. **Le chef-d'œuvre.** Le compagnon qui a le savoir d'un maître (`MASTER_SKILL`, 45) y travaille à son atelier, de
   6 h à 20 h, par séances de `workHours` (4 h) jusqu'à `masterpieceHours` (12 h). Chaque séance donne un peu de
   savoir.
6. **Le jury.** Un chef-d'œuvre fini se présente après `minDays` (28) jours de guilde, contre `masterpieceFee`
   (30 d) versés à la caisse. Reçu : le joueur devient maître juré (`conseiller`), et chaque maître l'estime un peu
   plus (+3, +3). Refusé : l'ouvrage est à refaire, et le jury ne le revoit pas avant `retryDays` (14) jours.
7. **L'élection.** Le lundi où le jour est un multiple de `electionDays` (112, une année), chaque membre vivant autre
   que le joueur vote pour le maître, autre que lui-même, qu'il estime le plus. Le maître qui a le plus de voix
   devient maître de la guilde. À égalité, le maître sortant garde sa place ; sinon, c'est l'identifiant qui
   départage. L'ancien maître redevient maître juré. L'élection est dite dans la chronique.
8. **Le joueur maître de la guilde.** Chaque lundi, il touche `chefPay` (5 d) sur la caisse, si la caisse les a. Il
   fixe la cotisation entre `duesMin` (1) et `duesMax` (5) d. Chaque membre l'estime de 2 de moins quand elle monte,
   de 2 de plus quand elle baisse.
9. **Partir, mourir.** Le joueur qui quitte la guilde perd son rang. S'il en était le maître, la place va à un maître
   juré, faute de quoi à un membre. À sa mort, la guilde ne garde pas la place pour son héritier, comme le ferait une
   maison : elle se donne un autre maître de la même façon.

## 4. Formulas

**Chance du jury**

`chance = clamp(juryBase + (savoir − MASTER_SKILL) / jurySkillDiv + estime / juryAffinityDiv, juryMin, juryMax)`

- `savoir` : la compétence de travail du métier (artisanat pour fournil, forge et auberge ; agriculture pour ferme,
  bois et mine), de 45 à 100 ;
- `estime` : la moyenne de l'affinité des autres maîtres pour le joueur, de −100 à 100 ;
- avec `juryBase` 0,3, `jurySkillDiv` 40, `juryAffinityDiv` 100, `juryMin` 0,1 et `juryMax` 0,95.

Exemples :
- savoir 45, estime 0 : 0,30 ;
- savoir 55, estime 20 : 0,3 + 0,25 + 0,2 = 0,75 ;
- savoir 52, estime moyenne de 1,5 : 0,3 + 0,175 + 0,015 ≈ 0,49 (la capture du jury refusé) ;
- savoir 45, estime −100 : borné à 0,10.

**Voix** : `voix(m)` = nombre de membres vivants (hors joueur, hors m) dont m est le maître le plus estimé. Le gagnant
est `argmax voix`. À égalité, c'est le sortant s'il est parmi les premiers.

**Jours avant l'élection** : `electionDays − (jour mod electionDays)`.

## 5. Edge Cases

- **Aucun patron vivant du métier** : la guilde naît sans maître (`leaderId` nul). Le joueur reste compagnon ; le jury
  n'a pas de maîtres, donc l'estime vaut 0 ; à l'élection, s'il est devenu maître, il est le seul candidat.
- **Le joueur patron de son atelier** : il n'est pas compté parmi les maîtres fondateurs. Il entre compagnon et passe
  le chef-d'œuvre comme les autres.
- **Renvoyé de son atelier** : il reste membre. Le chef-d'œuvre et le jury sont refusés tant qu'il n'a pas un atelier
  de ce métier (« Le chef-d'œuvre se fait dans un atelier du métier de la guilde … »).
- **Caisse sous 5 d** : pas de gages ce lundi-là (le transfert refuse un montant que la caisse n'a pas).
- **Le joueur ne vote pas** ; il ne peut pas se donner sa propre voix.
- **Un maître mort** n'est plus candidat ; un membre mort ne vote pas.
- **Égalité sans sortant parmi les premiers** : l'identifiant le plus petit l'emporte (déterministe).
- **Mort du joueur maître** : la place ne reste pas vacante pour l'héritier (`vacantFor` n'est posé que pour les
  maisons).
- **Monde sans le joueur** : aucune guilde de métier ne naît, la simulation est identique.

## 6. Dependencies

- **Carrière** (`career.ts`) : `journeymanSkill` et `MASTER_SKILL` donnent les seuils de compagnon et de maître.
- **Organisations** (`orgs.ts`, `nobility.ts`) : une guilde de métier est une organisation `guild` ; `guildWeek` lève
  la cotisation et renfloue les ateliers ; `onDeathOrgs` passe la place à un autre maître.
- **Économie** (`economy.ts`) : `transferMoney` entre le joueur et la caisse ; l'argent total ne change jamais.
- **Relations** (`social.ts`) : l'estime des maîtres pour le jury et pour l'élection ; la cotisation la fait bouger.
- **Simulation** (`sim.ts`) : `craftGuildWeek` chaque lundi à 7 h (élection, gages).
- **Interface** : `ActionPanel` (section « ⚒ La guilde … » à l'atelier), `SidePanels` (titre dans l'en-tête de la
  fiche). La liste « Guildes » de l'onglet Monde montre déjà toutes les guildes.
- **Plus tard** : l'échevinage (story 032) comptera les maîtres de guilde parmi les notables.

## 7. Tuning Knobs

| Réglage | Valeur | Plage sûre | Effet |
|---|---|---|---|
| `entryFee` | 10 d | 5–30 | Prix d'entrée ; trop haut, le compagnon pauvre attend. |
| `dues` | 2 d | 1–5 | Cotisation de départ de chaque membre, chaque semaine. |
| `workHours` / `masterpieceHours` | 4 / 12 h | 2–6 / 8–24 | Durée du chef-d'œuvre (3 séances). |
| `masterpieceFee` | 30 d | 15–60 | Coût d'un essai ; donne du poids au refus. |
| `minDays` / `retryDays` | 28 / 14 j | 14–56 / 7–28 | Rythme de l'ascension. |
| `juryBase`, `jurySkillDiv`, `juryAffinityDiv` | 0,3 ; 40 ; 100 | — | Poids du savoir et de l'estime dans le jury. |
| `juryMin` / `juryMax` | 0,1 / 0,95 | — | Jamais impossible, jamais certain. |
| `electionDays` | 112 j | 56–224 | Fréquence des élections (une année). |
| `chefPay` | 5 d/sem | 2–10 | Gages du maître de la guilde, pris sur la caisse. |
| `duesMin` / `duesMax` | 1 / 5 d | — | Bornes de la cotisation réglable. |

## 8. Acceptance Criteria

1. À son atelier, avec le savoir d'un compagnon et 10 d, le joueur entre dans la guilde de son métier ; la guilde naît
   avec les patrons du métier pour maîtres, le plus habile la mène ; le droit va à la caisse ; l'argent total est
   inchangé.
2. Sans le savoir d'un compagnon, loin de l'atelier ou sans 10 d, l'entrée est refusée et la guilde ne naît pas.
3. Le chef-d'œuvre se travaille de jour, 4 h par 4 h jusqu'à 12 h, avec le savoir d'un maître, et plus du tout une fois
   maître.
4. Il se présente fini, après 28 jours de guilde, avec 30 d ; reçu, le joueur est maître juré et estimé des maîtres ;
   refusé, il est à refaire et le jury ne revient pas avant 14 jours.
5. La chance du jury suit la formule de la section 4, bornée à 0,1.
6. L'élection a lieu un lundi tous les 112 jours, à 7 h, dans la journée du monde ; chacun vote pour le maître qu'il
   estime le plus ; à égalité, le sortant garde sa place, qu'il soit le joueur ou non.
7. Le joueur maître de la guilde touche 5 d par semaine si la caisse les a, et fixe la cotisation entre 1 et 5 d.
8. S'il quitte la guilde ou meurt, la place va à un maître juré, pas à un compagnon, et ne reste pas vacante.
9. `simulate.ts 1792 42` est identique (aucune guilde de métier sans le joueur).

**Mesure (20/12/2026)** : `.tmpmesure/guilde31.mts`, 224 jours, graines 42, 7, 11, 3 et 5. Le joueur est boulanger
à 38 de savoir ; s'il est renvoyé, il se fait réembaucher dans un fournil. On compare au même joueur qui n'entre pas
dans la guilde.

| | Avec la guilde | Sans (témoin) |
|---|---|---|
| Maître juré | jour 28 (4 graines), jour 42 (graine 7, 2 essais) | — |
| Argent du joueur sur 224 j | +2 534 à +3 304 d | +2 547 à +3 333 d |
| Secours de guilde (toutes guildes) | 18 à 31, 489 à 1 085 d | 13 à 19, 399 à 536 d |
| Argent des 7 patrons boulangers à la fin (total, 5 graines) | 7 172 d | 7 282 d |
| Faim moyenne de la localité | 22,0 | 21,1 |
| Défauts de paiement (moyenne) | 39,6 | 43,2 |
| Élection du jour 112 | maître sortant réélu, 3 à 6 voix sur 7 | — |

La faim varie d'une graine à l'autre de −1,9 à +4,2 : l'écart moyen (+0,9) reste dans le bruit des graines. Le
joueur qui ne cultive pas l'estime des maîtres n'est pas élu ; c'est voulu.
