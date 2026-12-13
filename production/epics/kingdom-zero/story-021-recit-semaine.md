# Story 021: Le récit de la semaine sans redites

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: S
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-13

## Context

**GDD**: `design/gdd/quetes-en-cartes.md`, § v1.6 « Le récit de la semaine sans redites ». Cette section a été ajoutée
le 13/12/2026 sur l'autorisation de Stéphane de décider seul ; elle reste à relire par lui.
**Requirement**: « Corrigé l'article et le jeu est toujours trop monotone », puis « Développe encore jusqu'à la
limite » (Stéphane, 13/12/2026). Mesuré après la story 020, le récit de « Vivre une semaine » redisait la
satisfaction du patron dans 25 à 29 récits sur 62 à 69, et la prime de contremaître 20 à 22 fois, en 2 ans. Le
découpage prévoyait sous ce numéro les chapitres et les initiatives des PNJ : ils passent à la story 022.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/gdd/quetes-en-cartes.md` § v1.6:*

- [x] La satisfaction du patron ne se dit dans le récit qu'à la première bonne semaine d'une place et à la première
  après un avertissement, en tutoyant le joueur et avec l'accord du patron (« se dit satisfaite de ton travail »,
  « est de nouveau satisfait »). Les autres semaines, elle n'est ni dans le récit ni en notification.
- [x] La prime de contremaître rejoint la ligne du travail (« 48 h de travail (…), et 7 d de prime. ») et n'est plus
  un fait marquant. La part d'un butin reste un fait. Une prime d'une ancienne sauvegarde se lit dans son texte.
- [x] Les tournois annoncés ensemble tiennent en une phrase qui nomme chaque ville et sa bourse, avec les jours qui
  restent au jour du récit. Un tournoi annoncé seul garde sa phrase.
- [x] Les autres faits gardent leur texte : les trois derniers, une fois chacun. Une place qui vient de changer n'est
  nommée qu'une fois.
- [x] Le journal des faits et la simulation ne changent pas : le récit ne tire aucun dé et ne touche ni bourse ni
  relation.
- [x] Mesures (fiche § v1.6), 2 ans au pilote, graines 42, 7 et 11 : « satisfaite » 1 / 1 / 1 (29 / 25 / 25 avant) ;
  phrase de prime parmi les faits 0 (22 / 21 / 20 avant) ; phrases de faits relues 10 / 20 / 21 (65 / 69 / 66
  avant) ; faits d'importance 3 ou plus montrés 13 / 12 / 14 (9 / 9 / 12 avant) ; bourse finale, hasard et nombre de
  faits du monde identiques.
- [x] Playtest sur téléphone (390 × 844), dans le jeu construit, avec captures.

---

## Files

- src/engine/playerPower.ts
- src/engine/contracts.ts
- src/engine/career.ts
- src/engine/tourney.ts
- tests/recit.test.ts (nouveau)
- design/gdd/quetes-en-cartes.md
- README.md
- production/qa/evidence/story-021-prime-dans-la-ligne.png
- production/qa/evidence/story-021-tournois-en-une-phrase.png
- production/qa/evidence/story-021-semaine-ordinaire.png

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic

- `tests/recit.test.ts` : 13 tests. Les 12 premiers ont été écrits avant le code et échouaient tous alors
  (`weekFacts` n'existait pas ; le test de douze semaines comptait 0 louange tutoyée au lieu de 1).
- Le test « une place nommée une fois » a été vu en échec avant sa correction : le récit contenait
  « 1 h de travail (apprenti au Fournil de Perrine). Nouvelle place : apprenti au Fournil de Perrine ».
- 17 mutations du code (louange toujours ou jamais dite, accord, « de nouveau » inversé, pas de marque « told »,
  prime non comptée, butin avalé, tournois non groupés ou tournoi seul groupé, bourse oubliée, jours faux, quatre
  faits au lieu de trois, doublons, rang, avertissement ou montant non consignés, prime hors de la ligne) : toutes
  font échouer au moins un test. Deux survivaient à la première série (jours faux, prime hors de la ligne) : deux
  tests ont été ajoutés, puis les ont tuées.
- Captures dans `production/qa/evidence/story-021-*.png` : une semaine ordinaire sans louange, la promotion avec la
  prime dans la ligne du travail (après la retouche), les tournois en une phrase à la fête de l'Hiver.
