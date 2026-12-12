# Story 011: Les escortes des habitants, mesurées et racontées

> **Epic**: Kingdom Zero
> **Status**: Ready
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: S
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: (set by /dev-story)

## Context

**GDD**: `design/game-brief.md`
**Requirement**: Brief MVP feature 11

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` (Challenge : « un bon équilibre » ; Keep : « le monde qui vit sans le joueur »), scoped to this story:*

- [ ] Sur 3 simulations de 16 ans : aucun mort de faim, argent et objets exacts, intégrité 0, temps sous 40 ms par jour simulé ; la part de convois pillés et le chômage sont mesurés avant et après, et l'écart est écrit dans le README.
- [ ] Les bandes de brigands ne disparaissent pas faute de butin : leur nombre en fin de simulation reste du même ordre qu'avant.
- [ ] La limite connue « aucun PNJ ne s'engage de lui-même comme escorte » est retirée du README.
- [ ] Une partie d'avant la story se charge et continue sans erreur.

---

## Implementation Notes

- Mesure avec la simulation de 16 ans habituelle (graines 42, 7 et 11).

---

## Out of Scope

- Story 010 : la règle.

---

## Files

- README.md

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Integration
**Required evidence**: Integration — mesure documentée dans le README.

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: story 010
- Unlocks: None
