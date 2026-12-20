# Story 033: Le comptoir de prêt (banquier)

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Commence le développement ok commence par le 3 et on va jusqu'au 10 » (Stéphane, 20/12/2026).
Idée 6 des dix, « banquier », première moitié : le comptoir de prêt. Le joueur ouvre un comptoir dans sa localité,
affiche un taux et une réserve ; les patrons des environs qui doivent renflouer leur atelier y empruntent. La seconde
moitié, prêter à une maison en guerre pour un titre, est la story 034. Les lettres de change sont remises à plus tard
(le monde ne simule pas de marchands qui voyagent avec de l'argent).
**Design**: `design/gdd/banque.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Ouvrir le comptoir se fait sur la place de sa localité, avec au moins 200 d, contre 30 d de licence versés à
  l'intendance ; un seul comptoir.
- [x] Le joueur choisit un taux (2 à 10 % par semaine) et une réserve (0 à 400 d) dans une liste ; il peut fermer.
- [x] Les patrons à une route au plus qui doivent renflouer leur atelier empruntent au comptoir quand son taux vaut au
  plus celui du meilleur autre prêteur, ou quand personne d'autre ne veut d'eux ; le comptoir refuse les mauvais
  payeurs connus, ceux qui lui doivent déjà, la dette trop lourde et tout prêt qui entame la réserve.
- [x] Un défaut se règle comme tout défaut (argent, biens, marchandises, atelier) au profit du joueur.
- [x] Sans comptoir, rien ne change (simulation identique) ; l'argent total ne change jamais.
- [x] Mesuré avant livraison : 20 graines × 224 jours, trois taux (voir la fiche, section 8).
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/banque.ts (nouveau)
- src/engine/finance.ts
- src/engine/types.ts
- src/engine/index.ts
- src/ui/ActionPanel.tsx
- tests/banque.test.ts (nouveau)
- design/gdd/banque.md (nouveau)
- README.md

---

## Measurements

Voir `design/gdd/banque.md`, section 8. En bref : `simulate.ts 1792 42` identique. Avec 3 000 d de capital, le
comptoir fait 20 à 30 prêts en 32 semaines ; environ un sur cinq finit en défaut, mais la saisie couvre presque tout,
surtout en marchandises : en pièces le joueur perd 200 à 400 d, en fortune il gagne environ +260 (5 %) à +320 d
(10 %), 1 à 2 graines sur 8 en légère perte. Faim, grogne et ateliers en difficulté ne bougent pas.

## Evidence

- production/qa/evidence/story-033-comptoir.png (ordinateur, comptoir ouvert)
- production/qa/evidence/story-033-ouvrir-mobile.png
- production/qa/evidence/story-033-ouvert-mobile.png
