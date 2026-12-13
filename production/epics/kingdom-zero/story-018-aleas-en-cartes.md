# Story 018: Les aléas du monde en cartes

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-13

## Context

**GDD**: `design/gdd/quetes-en-cartes.md`, § v1.3 « Les aléas du monde en cartes ». Cette section a été ajoutée le
13/12/2026 sur l'autorisation de Stéphane de décider seul ; elle reste à relire par lui.
**Requirement**: « Corrigé l'article et le jeu est toujours trop monotone », puis « Développe encore jusqu'à la
limite » (Stéphane, 13/12/2026). Les aléas du monde (grand froid, incendie, sécheresse, belle récolte) n'étaient
qu'une ligne du Journal, sans rien à décider. « Le fils perdu », prévu d'abord sous ce numéro, attend une source
assez fréquente (fiche § v1.2).

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/gdd/quetes-en-cartes.md` § v1.3:*

- [x] « Un foyer sans feu » naît en hiver ou par grand froid. Il faut un habitant adulte de la localité qui a
  grelotté depuis la veille, n'a plus de bois, n'est pas de la famille du joueur et ne lui est pas hostile
  (affinité ≥ −10). Au printemps sans grand froid, ou s'il a du bois, la carte ne naît pas. Elle se retire si le
  voisin trouve du bois entre-temps.
- [x] Lui porter deux fagots les fait passer du sac du joueur à celui du voisin. Sans bois, le joueur les achète :
  son argent va au vendeur ouvert le moins cher, et deux fagots du stock de ce vendeur vont au voisin. Lui donner
  10 d les fait passer de bourse à bourse. Tout se vérifie au denier et au fagot près, avec l'intégrité à 0.
- [x] « Un incendie » naît sans tirage quand l'atelier d'un habitant de la localité a brûlé la veille ou le jour
  même. Il reste sous le plafond de 2 cartes sur 7 jours. Un feu plus ancien, ou dans l'atelier du joueur, ne fait
  pas de carte.
- [x] Aider à déblayer emmène le joueur sur place, prend 3 heures et 18 d'énergie. Le dénouement dit qui l'a vu :
  le patron seul, un voisin nommé, ou le nombre de voisins (C1). Donner verse 15 d dans la caisse de l'atelier.
- [x] « Les travaux des champs » naissent pendant une sécheresse ou une belle récolte, d'une ferme d'un habitant qui
  peut payer un journalier de plus ; sans aléa, non. Travailler est une vraie journée de travail, payée par la
  caisse de la ferme au salaire annoncé. Le fermier, nommé, remercie le joueur (C2). En belle récolte, deux
  boisseaux de grain s'ajoutent, pris au grenier.
- [x] Trop épuisé, l'option « Travailler aux champs » reste visible, grisée, avec la raison, et la carte attend.
  Quand l'aléa prend fin, la carte se retire sans reproche.
- [x] Les cinq aides (bois, pièces, déblayer, donner, travailler) laissent une trace favorable que les échos
  (story 017) peuvent faire revenir. Le souvenir s'accorde au sexe du joueur et de la personne.
- [x] Chaque carte se lit sans faute, pour un homme ou une femme, sur ses deux textes : ni « undefined », ni « NaN »,
  ni double espace. La naissance d'une carte ne touche pas au hasard du monde.
- [x] Mesure de la source avant d'écrire, sur 2 ans et 3 graines (fiche § v1.3). Puis mesure du rythme, 2 ans de
  « Vivre une semaine » (graines 42, 7 et 11) :
  - décisions par semaine : 1,28 à 1,51 ;
  - semaines sans décision : 12 à 19 % ;
  - au plus 4 décisions en une semaine ;
  - intégrité : 0 ;
  - un jour simulé prend moins de 40 ms (25,0 à 27,4 ms, graine 42).
- [x] Playtest sur téléphone (390 × 844) des trois cartes, dans le jeu construit, avec captures. Les constats C1 et
  C2 sont corrigés, chacun avec un test vu en échec avant la correction, et revus en jeu.

---

## Files

- src/engine/moments.ts
- src/engine/echos.ts
- src/engine/types.ts
- tests/aleas.test.ts (nouveau)
- tests/moments.test.ts
- tests/echos.test.ts
- design/gdd/quetes-en-cartes.md
- README.md
- production/qa/evidence/story-018-froid-carte-mobile.png
- production/qa/evidence/story-018-froid-achat-mobile.png
- production/qa/evidence/story-018-froid-journal-mobile.png
- production/qa/evidence/story-018-incendie-carte-mobile.png
- production/qa/evidence/story-018-incendie-deblayer-mobile.png
- production/qa/evidence/story-018-champs-carte-mobile.png
- production/qa/evidence/story-018-champs-travail-mobile.png

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic

- `tests/aleas.test.ts` : 18 tests. Les 17 premiers ont été écrits avant le moteur, et 15 échouaient alors. Les
  deux qui passaient déjà (un feu trop ancien ou chez le joueur ; le hasard du monde) ont été vus en échec sous
  mutation. Quatre mutations du moteur ont chacune fait échouer exactement un test :
  - la fraîcheur du feu élargie ;
  - l'atelier du joueur accepté ;
  - l'incendie hors plafond ;
  - le hasard du monde consommé par l'incendie.

  Le 18e test, « l'incendie dit vrai », a été ajouté après le playtest (C1). Il a été vu en échec sur l'ancien
  texte : des « poutres » dans un bois, et « tout le quartier » pour un patron seul.
- C2 : le test « travailler aux champs » vérifie que le fermier est nommé dans son remerciement. Cette vérification
  a été vue en échec avant la correction.
- `tests/echos.test.ts` : le test de la langue des souvenirs couvre les cinq nouvelles aides, dont « tu l'as aidée à
  se chauffer quand elle grelottait sans feu » et « tu es venue lui prêter tes bras aux champs ».
- Captures dans `production/qa/evidence/story-018-*.png`. Chaque partie a vécu au pilote jusqu'à ce que la carte
  attende, puis a été chargée dans le jeu construit et jouée au doigt :
  - la carte « Gaucher grelotte », l'achat des fagots, et l'affaire au Journal ;
  - la carte de l'incendie du Bois de la Combe, puis le déblaiement ;
  - la carte des champs pendant une sécheresse, puis la journée de travail payée 12 d.
