# Story 019: Le racket

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-13

## Context

**GDD**: `design/gdd/quetes-en-cartes.md`, § v1.4 « Le racket ». Cette section a été ajoutée le 13/12/2026 sur
l'autorisation de Stéphane de décider seul ; elle reste à relire par lui.
**Requirement**: « Corrigé l'article et le jeu est toujours trop monotone », puis « Développe encore jusqu'à la
limite » (Stéphane, 13/12/2026). Le découpage prévoyait sous ce numéro la pénurie disputée et la brouille. Leurs
sources, mesurées avant d'écrire, manquent dans la localité du joueur (fiche § v1.4) : elles attendent une source
suffisante. Le racket, lui, frappe la localité 7 à 15 fois par an sans que le joueur le voie.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/gdd/quetes-en-cartes.md` § v1.4:*

- [x] « Un voisin rançonné » naît d'un racket d'hier ou d'aujourd'hui chez un habitant de la localité du joueur. Cet
  habitant ne lui est pas hostile (affinité ≥ 0) et n'est pas de sa famille ; le chef de la bande est libre, et le
  joueur n'est pas de sa bande. Un racket d'avant-hier, un chef en prison, un patron hostile ou un joueur de la bande
  ne font pas de carte.
- [x] Porter plainte affiche un avis de recherche contre le chef, avec une prime de 40 d, ou fait monter sa prime
  s'il est déjà recherché. Le voisin en sait gré au joueur ; le chef perd au moins 30 points d'affinité envers lui.
  La menace est notée, et le voisin garde une trace favorable : « tu as porté plainte contre Raoul, qui le
  rançonnait ».
- [x] Rendre la somme la fait passer de la bourse du joueur à celle du voisin, au denier près. Si la bourse ne suffit
  pas, l'option reste visible, grisée, avec sa raison. Ne pas s'en mêler coûte 2 points d'affinité.
- [x] La nouvelle d'une plainte ou d'une somme rendue ne réjouit ni le chef ni sa bande, qui le prennent mal ; un
  habitant sans lien avec l'affaire en estime davantage le joueur (constat C1).
- [x] « Les représailles » naissent sans tirage, entre 3 et 28 jours après la plainte, quand le chef est libre et
  dans la localité. Elles ne naissent pas pendant qu'il est en prison, ni après 28 jours, ni au-delà du plafond de
  2 cartes sur 7 jours.
- [x] Faire front est une bagarre seul à seul, à mains nues, où la santé ne descend jamais sous 15. Gagnée, le chef
  finit au sol et la bourse du joueur ne bouge pas ; perdue, il y prend 20 d au plus, versés au trésor de la bande.
  Acheter la paix verse 20 d au trésor de la bande ; prendre la fuite ne coûte ni argent ni santé. Dans tous les
  cas, la menace s'éteint.
- [x] Si le guet arrête le chef pendant que la menace court, le joueur l'apprend le jour même dans son Journal
  (« … est en prison : ta plainte a porté. »), une seule fois, et la chronique le garde.
- [x] Chaque carte se lit sans faute, pour un homme ou une femme, sur ses deux textes. Les dénouements et les
  nouvelles qu'ils font se lisent aussi sans faute, même avec des prénoms en voyelle (« qu'Enguerran »). La
  naissance d'une carte ne touche pas au hasard du monde.
- [x] Mesures (fiche § v1.4) : les sources avant d'écrire, sur 2 ans et 3 graines ; le combat seul à seul ; puis le
  rythme, 2 ans de « Vivre une semaine » (graines 42, 7 et 11) :
  - décisions par semaine : 1,34 à 1,50 ;
  - semaines sans décision : 9 à 16 % ;
  - au plus 4 décisions en une semaine ;
  - intégrité : 0 ;
  - un jour simulé prend moins de 40 ms (27,0 à 33,4 ms, graine 42, mesures en alternance avec la v1.3).
- [x] Playtest sur téléphone (390 × 844) des deux cartes, dans le jeu construit, avec captures. Le constat C1 est
  corrigé, avec un test vu en échec avant la correction, et revu en jeu.

---

## Files

- src/engine/moments.ts
- src/engine/echos.ts
- src/engine/social.ts
- src/engine/affaires.ts
- src/engine/gangs.ts
- src/engine/types.ts
- tests/racket.test.ts (nouveau)
- tests/moments.test.ts
- tests/aleas.test.ts
- tests/echos.test.ts
- design/gdd/quetes-en-cartes.md
- README.md
- production/qa/evidence/story-019-carte-racket.png
- production/qa/evidence/story-019-plainte.png
- production/qa/evidence/story-019-carte-represailles.png
- production/qa/evidence/story-019-recit-bagarre.png
- production/qa/evidence/story-019-journal-affaires.png
- production/qa/evidence/story-019-relations-raoul-rival.png
- production/qa/evidence/story-019-rendre-40d.png
- production/qa/evidence/story-019-paix-achetee.png

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic

- `tests/racket.test.ts` : 17 tests. Les 16 premiers ont été écrits avant le moteur, et 15 échouaient alors. Celui
  qui passait déjà (un racket d'avant-hier, un joueur de la bande) a été vu en échec sous deux mutations du moteur :
  la fraîcheur du racket élargie, puis un membre de la bande accepté.
- Un échec venait de la mise en place du test, pas du moteur : la relation du chef n'existait pas encore, et elle
  naît de la réputation du joueur (+1). Le test la crée maintenant avant de la lire.
- C1 : le 17e test, « la nouvelle de la plainte ne réjouit ni le chef ni sa bande », a été ajouté après le playtest.
  Il a été vu en échec avant la correction : le chef remontait de −29 à −25 en apprenant la plainte.
- Le test de langue des dénouements a été étendu aux nouvelles et aux prénoms en voyelle. Il a été vu en échec sur
  « les 35 d que Enguerran lui avait extorqués » avant la correction.
- `tests/echos.test.ts` : le test de la langue des souvenirs couvre les deux nouveaux souvenirs. Il a été vu en échec
  sur « que Aude » avant la correction ; il vérifie « tu lui as rendu les 40 d qu'Aude lui avait extorqués ».
- Captures dans `production/qa/evidence/story-019-*.png`. Chaque partie a vécu au pilote jusqu'à ce que la carte
  attende, puis a été chargée dans le jeu construit et jouée au doigt :
  - la carte de l'Auberge du Sanglier Gris rançonnée, la plainte et sa nouvelle ;
  - trois jours plus tard, la carte des représailles, puis la bagarre gagnée dans le récit, et les deux affaires au
    Journal ;
  - Raoul « Rival » à −33 dans les relations, après la correction C1 ;
  - les 40 d rendus à Aldric (graine 7), et la paix achetée une seule fois malgré un double clic.
  - Les captures du récit et du Journal viennent de la première session, avant la correction C1 ; celle-ci ne
    change pas ces textes.
