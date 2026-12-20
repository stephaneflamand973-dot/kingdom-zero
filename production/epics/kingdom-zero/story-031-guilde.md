# Story 031: Les guildes de métier

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Commence le développement ok commence par le 3 et on va jusqu'au 10 » (Stéphane, 20/12/2026).
Idée 5 des dix, « guilde et ville », première moitié : les guildes de métier (compagnon, chef-d'œuvre, maître juré,
maître de la guilde élu). La seconde moitié, l'échevin et le maire, est la story 032.
**Design**: `design/gdd/guilde.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] À son atelier, avec le savoir d'un compagnon et 10 d, le joueur entre dans la guilde de son métier ; la guilde
  naît avec les patrons du métier pour maîtres, le plus habile la mène ; rien ne change sans le joueur (simulation
  identique).
- [x] Le chef-d'œuvre (12 h, savoir 45) se présente après 28 jours de guilde, pour 30 d ; reçu, maître juré ; refusé,
  à refaire, 14 jours d'attente ; la chance suit le savoir et l'estime des maîtres.
- [x] Chaque année, un lundi, les membres élisent le maître de la guilde (le maître qu'ils estiment le plus ; le
  sortant garde la place à égalité).
- [x] Le joueur maître de la guilde touche 5 d par semaine sur la caisse et fixe la cotisation (1 à 5 d), ce qui joue
  sur l'estime des membres.
- [x] Partir ou mourir laisse la place à un maître juré.
- [x] L'argent total ne change jamais.
- [x] Mesuré avant livraison : 224 jours sur 5 graines, avec et sans la guilde (voir la fiche, section 8).
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/guilde.ts (nouveau)
- src/engine/types.ts
- src/engine/orgs.ts
- src/engine/sim.ts
- src/engine/index.ts
- src/ui/ActionPanel.tsx
- src/ui/SidePanels.tsx
- tests/guilde.test.ts (nouveau)
- design/gdd/guilde.md (nouveau)
- README.md

---

## Measurements

Voir `design/gdd/guilde.md`, section 8. En bref : `simulate.ts 1792 42` identique ; maître juré au 28e jour (42e sur
une graine) ; argent du joueur, des patrons et défauts de paiement inchangés à la marge ; deux fois plus de secours
de guilde, parce que la nouvelle guilde renfloue les fournils de ses membres.

Le joueur de la mesure s'est fait renvoyer de son fournil au 9e jour sur la graine 42 : le chef-d'œuvre est alors
refusé tant qu'il n'a pas un atelier de son métier (cas ajouté à la fiche et au code).

## Evidence

`production/qa/evidence/story-031-compagnon.png`, `-jury-refuse.png`, `-maitresse.png`, `-titre.png`, `-mobile.png`.
