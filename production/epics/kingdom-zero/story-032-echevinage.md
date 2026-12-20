# Story 032: L'échevinage (échevin et maire)

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Commence le développement ok commence par le 3 et on va jusqu'au 10 » (Stéphane, 20/12/2026).
Idée 5 des dix, « guilde et ville », seconde moitié : la ville. Les notables élisent les échevins et le maire ; le
joueur fait campagne, puis gouverne sa localité. La première moitié, les guildes de métier, est la story 031.
**Design**: `design/gdd/echevinage.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Un notable de sa localité (atelier ou commerce, ou maître d'une guilde) brigue l'échevinage depuis la place ;
  l'élection a lieu un lundi, au moins 7 jours plus tard, puis chaque année ; rien ne change sans le joueur
  (simulation identique).
- [x] Chaque notable vote pour celui qu'il estime le plus, jamais pour lui-même ; les 3 premiers sont échevins, le
  premier est maire ; à égalité, le sortant reste.
- [x] Le joueur fait campagne en recevant les notables à l'auberge (3 d par convive, une fois par semaine).
- [x] Maire, il distribue le pain aux pauvres affamés et paie la corvée des chemins, une fois par semaine chacun ;
  l'intendance garde toujours 300 d, et au-delà le maire paie de sa poche.
- [x] Le maire touche 5 d de gages par semaine si l'intendance garde 300 d ; un échevin qui n'est plus notable perd son
  siège.
- [x] L'argent total ne change jamais.
- [x] Mesuré avant livraison : 224 jours sur 45 graines, avec et sans maire (voir la fiche, section 8).
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/echevinage.ts (nouveau)
- src/engine/types.ts
- src/engine/sim.ts
- src/engine/index.ts
- src/ui/ActionPanel.tsx
- src/ui/SidePanels.tsx
- tests/echevinage.test.ts (nouveau)
- design/gdd/echevinage.md (nouveau)
- README.md

---

## Measurements

Voir `design/gdd/echevinage.md`, section 8. En bref : `simulate.ts 1792 42` identique. Sur 45 graines et 224 jours,
le maire est élu au 7e jour et réélu au 119e. Avec lui, les chemins de Valcendre passent de 56 à 90, la prospérité
de 75 à 79,5 et la grogne de 29,2 à 27,5. La faim et les défauts de paiement ne changent pas, et les crimes ne
montent pas (11,6 contre 13,9).

Retiré avant livraison, mesure à l'appui : la supplique au seigneur. Sous ses deux formes, une baisse d'impôt puis
une aide versée à l'intendance, elle appauvrissait l'intendance ou la maison seigneuriale, et les vols de l'héritier
Gaucher s'emballaient dans deux fois plus de graines.

## Evidence

`production/qa/evidence/story-032-maire.png`, `-pain.png`, `-mobile.png`.
