# Story 020: La fête raconte la saison

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: S
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-13

## Context

**GDD**: `design/gdd/quetes-en-cartes.md`, § v1.5 « La fête raconte la saison ». Cette section a été ajoutée le
13/12/2026 sur l'autorisation de Stéphane de décider seul ; elle reste à relire par lui.
**Requirement**: « Corrigé l'article et le jeu est toujours trop monotone », puis « Développe encore jusqu'à la
limite » (Stéphane, 13/12/2026). Mesurée après la story 019, la fête de saison faisait presque toutes les redites :
3 à 4 cartes sur 7 ou 8, et 3 à 6 dénouements, relus mot pour mot en 2 ans. Le découpage prévoyait sous ce numéro les
chapitres et les initiatives des PNJ : ils passent à la story 021.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/gdd/quetes-en-cartes.md` § v1.5:*

- [x] Huit fêtes de suite (deux ans) donnent huit textes différents, chacune sous le nom de sa saison. La même saison,
  un an plus tard, ne se raconte pas avec les mêmes mots. « Rentrer tôt » ne se dit pas deux fois pareil en deux ans.
- [x] La fête dit au plus un fait de la saison écoulée dans la localité, dans cet ordre : un deuil, des noces, une
  naissance, un aléa. Un fait de plus de 27 jours, ou d'une autre localité, n'est pas dit.
- [x] Un deuil s'accorde au défunt (« morte en automne ») et nomme le lien avec le joueur (« ta mère »). On ne pleure
  ni un enfant ni qui est tombé sous les coups du joueur. Les noces du joueur et son enfant sont dits comme les siens.
- [x] Un habitant à qui le joueur a rendu service depuis la fête d'avant, qui l'apprécie encore et n'est pas de sa
  famille, lève sa chope vers lui. Un service de deux saisons, un voisin hostile ou un parent ne trinquent pas. L'hôte
  qui trinque n'est pas renommé.
- [x] Les effets ne changent pas : la tournée prend son prix dans la bourse, tire ses chopes du tonneau et réjouit la
  salle ; la danse dure deux heures sans dépenser un denier. La bière de la tournée est comptée comme bue : le bilan
  matière du monde reste juste.
- [x] Chaque fête se lit sans faute, pour un homme ou une femme, avec des prénoms en voyelle (« d'Aude »). Le récit de
  la fête ne touche pas au hasard du monde.
- [x] Mesures (fiche § v1.5), 2 ans au pilote, graines 42, 7 et 11 : cartes relues mot pour mot 0 / 0 / 1 (3 / 3 / 5
  avant), dont la fête 0 ; dénouements relus 1 / 2 / 1 (6 / 5 / 7 avant), dont la fête 0 ; bourse finale identique au
  denier près ; bilan matière juste (la bière perdait 48 à 60 chopes avant).
- [x] Playtest sur téléphone (390 × 844) de deux fêtes, dans le jeu construit, avec captures.

---

## Files

- src/engine/moments.ts
- src/engine/society.ts
- tests/fete.test.ts (nouveau)
- design/gdd/quetes-en-cartes.md
- README.md
- production/qa/evidence/story-020-fete-ete-deuil.png
- production/qa/evidence/story-020-danser-autour-du-feu.png
- production/qa/evidence/story-020-journal-affaires.png
- production/qa/evidence/story-020-rechargement.png
- production/qa/evidence/story-020-fete-printemps-grand-froid.png
- production/qa/evidence/story-020-tournee-aux-semailles.png

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic

- `tests/fete.test.ts` : 14 tests. Les 12 premiers ont été écrits avant le code, et 11 échouaient alors. Celui qui
  passait (le récit ne touche pas au hasard du monde) garde une propriété qui tenait déjà.
- Les tests qui figent les effets (tournée, danse) passaient avant le code, comme il se doit. Ils ont été vus en
  échec sous mutation : prix de la tournée −1, salle à +2 au lieu de +3, une chope de moins tirée, danse de 20 minutes.
- Le test du bilan matière a été vu en échec avant la correction : la tournée faisait perdre 3 chopes au bilan
  (`{ ale: -3 }`).
- 26 mutations du code de la fête (fenêtre, localité, ordre des faits, accords, lien de parenté, voisin hostile,
  ancien ou de la famille, hôte renommé, tour de l'année, aléa en cours…) : toutes font échouer au moins un test.
- Les titres des fêtes prennent l'apostrophe typographique (« Fête de l’Été »), comme le reste du jeu.
- Captures dans `production/qa/evidence/story-020-*.png` : la fête de l'été (deuil, l'aubergiste qui trinque), la
  danse « autour du feu », le Journal → Affaires, le rechargement sans retour de la carte, la fête du printemps (grand
  froid, Bertrand qui trinque) et la tournée « aux semailles ».
