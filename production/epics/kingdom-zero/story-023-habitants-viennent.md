# Story 023: Les habitants viennent te trouver

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-19

## Context

**GDD**: `design/gdd/quetes-en-cartes.md`, § v1.8 « Les habitants viennent te trouver ». Les règles et les chiffres
ont été décidés le 19/12/2026 sur l'autorisation de Stéphane de décider seul ; ils restent à relire par lui.
**Requirement**: « Oui fais la fiche et continue le développement » (Stéphane, 19/12/2026), en réponse à « Je fais
une fiche pour que les habitants viennent te trouver plus souvent, en cartes ? ». Au pilote, les initiatives de la
phase 6 ne se déclenchent jamais (0 en 2 ans), et toutes les cartes naissent d'un ennui.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/gdd/quetes-en-cartes.md` § v1.8:*

- [x] Une invitation naît d'un habitant de ta localité qui t'apprécie (affinité ≥ 25), ni de ta famille ni ton
  conjoint, quand l'auberge a de la bière ; elle vient à 18 h et se répond jusqu'à 22 h.
- [x] « Trinquer » prend une heure à l'auberge : ta chope au prix du comptoir, la sienne payée par lui s'il le peut,
  +4 / +2 de part et d'autre, compagnie +20. « Payer les deux chopes » : lui +7 / +3. « Pas ce soir » ne change rien.
- [x] Un tour de main naît d'un habitant qui t'apprécie (≥ 25) et te dépasse d'au moins 25 points dans une
  compétence ; « Apprendre » (2 h, 16 points d'expérience), « Échanger » (3 h, si tu le dépasses de 15 points
  ailleurs ; sinon le choix dit pourquoi), « Décliner ».
- [x] Rien n'est créé de rien : bière comptée comme bue, deniers transférés, expérience par `gainXp`.
- [x] Les deux sortes passent par le cadre des petites affaires (plafond de la semaine, délais de retour 10 et 14
  jours, une personne pas plus d'une fois en 14 jours) ; leurs textes tournent.
- [x] Mesure au pilote, 2 ans, graines 42, 7 et 11 : au moins 3 invitations et 1 tour de main par graine ;
  décisions par semaine entre 1,2 et 1,8 ; pire semaine ≤ 4 ; intégrité exacte ; < 40 ms par jour simulé.
- [x] Playtest sur téléphone (390 × 844) dans le jeu construit, avec captures.

---

## Files

- src/engine/moments.ts
- src/engine/types.ts
- src/engine/npc.ts (`keepCompany` : l'habitant qui trinque reste à l'auberge l'heure dite)
- tests/habitants-viennent.test.ts (nouveau)
- tests/aleas.test.ts, tests/echos.test.ts, tests/fete.test.ts, tests/moments.test.ts, tests/racket.test.ts
  (liste des sortes complétée, pour que `only()` isole toujours une sorte)
- design/gdd/quetes-en-cartes.md
- production/epics/kingdom-zero/EPIC.md
- README.md

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic

- `tests/habitants-viennent.test.ts` : 8 tests, tous vus en échec avant le code (dont « l'habitant est à l'auberge
  pendant l'heure », vu en échec « expected 'manor' to be 'tavern' » avant `keepCompany`). Suite complète :
  515 tests, verts ; `tsc` propre.
- Mesure au pilote, 2 ans (`measure2`), graines 42 / 7 / 11 : invitations 3 / 4 / 3, tours de main 3 / 4 / 3 ;
  décisions par semaine 1,47 / 1,41 / 1,44 (avant : 1,34 / 1,53 / 1,47) ; semaines sans décision 16 / 13 / 13 % ;
  pire semaine 4 / 3 / 4 ; intégrité 0 ; graine 7 seule : 33,0 ms par jour simulé.
- 16 ans simulés : graine 42, intégrité, argent et objets exacts, mêmes 330 775 échanges et 3 800 865 actions ;
  `generations 1792 7` : 23,1 ms par jour.
- Playtest dans le jeu construit : `production/qa/evidence/story-023-invitation-mobile.png` (la carte au téléphone),
  `story-023-invitation-auberge-mobile.png` (après « Trinquer », Hugues est à l'auberge : « Trinque avec Aélis »),
  `story-023-lecon-mobile.png` et `story-023-lecon-echange-mobile.png` (« Échanger vos savoirs », 3 h),
  `story-023-payer-desktop.png` (« Payer les deux chopes », sur ordinateur).
