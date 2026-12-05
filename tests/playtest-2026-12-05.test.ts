// Playtest du 5 décembre 2026 (profil Débutant, création du personnage et premières heures).
import { describe, expect, it } from 'vitest';
import { allBusinesses, createWorld, jobOffer, professionName, type GameState } from '../src/engine';

function bakery(s: GameState) { return allBusinesses(s).find(b => b.kind === 'bakery' && s.characters[b.ownerId!]?.sex === 'F')!; }

describe('C1 — atout « Fils d’artisan »', () => {
  it('entre directement comme compagnon, même chez un patron qui ne le connaît pas', () => {
    const s = createWorld(760458816, { firstName: 'Aymeric', lastName: 'de Nulle-Part', sex: 'M', age: 24, perks: ['fils_d_artisan'] });
    const p = s.characters[s.playerId];
    const b = bakery(s);
    p.locationId = b.locationId;
    const o = jobOffer(s, b, p);
    expect(o.ok).toBe(true);
    expect(o.grade).toBe('compagnon');
  });

  it('sans l’atout, un inconnu trop qualifié pour l’apprentissage doit d’abord faire ses preuves, et le texte s’accorde', () => {
    const s = createWorld(760458816, { firstName: 'Aymeric', lastName: 'de Nulle-Part', sex: 'M', age: 24, perks: [] });
    const p = s.characters[s.playerId];
    const b = bakery(s);
    p.skills.artisanat = 20;
    const o = jobOffer(s, b, p);
    expect(o.ok).toBe(false);
    expect(o.reason).toContain('pour elle');
  });
});

describe('C2 — métiers au féminin', () => {
  it('une boulangère est une boulangère', () => {
    const s = createWorld(760458816);
    const owner = s.characters[bakery(s).ownerId!];
    expect(professionName(owner)).toBe('Boulangère');
    const m = Object.values(s.characters).find(c => c.sex === 'M' && c.profession === 'forgeron')!;
    expect(professionName(m)).toBe('Forgeron');
  });
});
