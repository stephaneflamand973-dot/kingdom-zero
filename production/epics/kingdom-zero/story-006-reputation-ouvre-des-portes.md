# Story 006: Une réputation locale ouvre ou ferme des portes

> **Epic**: Kingdom Zero
> **Status**: Ready
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: (set by /dev-story)

## Context

**GDD**: `design/game-brief.md`
**Requirement**: Brief MVP feature 9

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` (Keep : « la possibilité d'évoluer » et le monde qui vit sans le joueur ; Challenge : « un bon équilibre »), scoped to this story:*

- [ ] Le nom précède le joueur : un habitant qui le rencontre pour la première fois ne part plus d'une opinion neutre, mais d'une part de la réputation du joueur dans sa localité (bonne ou mauvaise).
- [ ] Embauche : « Apprécié » ou mieux dans la localité suffit pour qu'un patron du lieu qui ne connaît pas encore le joueur accepte de l'engager ; « Mal vu » ou pire le fait refuser. Dans les deux cas, le message dit que c'est la réputation du lieu qui joue.
- [ ] Au pilote, le joueur passe de temps en temps une soirée à l'auberge de sa localité et y bavarde, pour se faire connaître (constat C121 : 1 à 2 connaissances après un mois). *(Ajouté avec l'accord de Stéphane le 12/12/2026.)*
- [ ] Un PNJ n'en profite pas plus qu'avant : ce changement ne concerne que le joueur, et le pilote automatique en profite comme le joueur le ferait.
- [ ] Tout changement d'équilibrage se mesure par simulation : sur 3 simulations de 16 ans, aucun mort de faim, argent et objets exacts, intégrité 0, temps sous 40 ms par jour simulé.
- [ ] Une partie d'avant la story se charge et continue sans erreur.

---

## Implementation Notes

- L'embauche refuse aujourd'hui « ne te connaît pas assez » (`src/engine/contracts.ts`, l. 48) : la réputation locale s'ajoute à cette condition, sans la remplacer.
- La première rencontre passe par la création d'une relation (`getRelation`, `modifyRelation`, `src/engine/social.ts`).
- Les textes s'accordent au sexe du personnage (série C107-C119).

---

## Out of Scope

- Prix différents selon la réputation : les prix suivent déjà la relation avec chaque marchand (`personalFactor`, `src/engine/economy.ts`).
- Story 005 : l'affichage.

---

## Files

- src/engine/contracts.ts
- src/engine/social.ts
- tests/reputation-locale.test.ts

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Integration
**Required evidence**: Test: waived at qa.level minimal (advisory). Prévu quand même : `tests/reputation-locale.test.ts` et un essai en jeu.

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: `production/epics/kingdom-zero/story-004-reputation-par-localite.md`
- Unlocks: None
