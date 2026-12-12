// Playtest du 12/12, constat C122 : choisir « Femme » laissait le prénom par défaut « Aymeric ».
import { describe, expect, it } from 'vitest';
import { nameForSex } from '../src/ui/CharacterCreation';

describe('Création : le prénom proposé suit le sexe choisi', () => {
  it('le prénom par défaut devient un prénom féminin quand on choisit Femme', () => {
    expect(nameForSex('Aymeric', 'F')).toBe('Aélis');
  });
  it('revenir à Homme rend le prénom masculin', () => {
    expect(nameForSex(nameForSex('Aymeric', 'F'), 'M')).toBe('Aymeric');
  });
  it('un prénom tapé par le joueur ne change pas', () => {
    expect(nameForSex('Stéphane', 'F')).toBe('Stéphane');
    expect(nameForSex('Aymeric', 'M')).toBe('Aymeric');
  });
});
