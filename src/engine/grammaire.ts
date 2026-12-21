// Articles devant les noms de lieux, d'établissements, de routes et de maisons (playtest du 13 décembre, C2) :
// « à la Halle du Marché », « au Fournil de Perrine », « à l’Auberge du Sanglier Gris », « aux Essarts »,
// mais « à Valcendre ». Le genre et le nombre se lisent sur le premier mot du nom ; un nom propre (localité,
// personne) n'est pas dans la table et reste sans article, comme avant.

/** Genre et nombre : masculin, féminin, masculin pluriel, féminin pluriel. */
export type Genre = 'm' | 'f' | 'mp' | 'fp';

/**
 * Premier mot d'un nom → genre et nombre. Un nom dont le premier mot n'est pas ici est traité comme un nom propre.
 * Les mots à h aspiré (Halle, Hutte) ne s'élident pas ; ceux à h muet sont dans `H_MUET`.
 */
export const NOM_TETE: Readonly<Record<string, Genre>> = {
  Abbaye: 'f', Atelier: 'm', Auberge: 'f', Bois: 'm', Bosquet: 'm', Boulangerie: 'f', Brasserie: 'f', Cabaret: 'm',
  Chambre: 'f', Chapelle: 'f', Chaumière: 'f', Chaumières: 'fp', Château: 'm', Chemin: 'm', Clairière: 'f',
  Comptoir: 'm', Coron: 'm', Corons: 'mp', Coupe: 'f', Échevinage: 'm', Église: 'f', Essarts: 'mp', Faubourg: 'm',
  Ferme: 'f', Forêt: 'f', Forge: 'f', Four: 'm', Fournil: 'm', Futaie: 'f', Grand: 'm', 'Grand-Place': 'f',
  Grande: 'f', Guilde: 'f', Halle: 'f', Hostellerie: 'f', Hôtel: 'm', Hutte: 'f', Huttes: 'fp', Intendance: 'f',
  Jardins: 'mp', Maison: 'f', Mine: 'f', Mines: 'fp', Moulin: 'm', 'Moulin-Fournil': 'm', Oseraie: 'f', Place: 'f',
  Prés: 'mp', Prévôté: 'f', Quai: 'm', Route: 'f', Rue: 'f', Ruelle: 'f', Saulaie: 'f', Sentier: 'm', Soupente: 'f',
  Taverne: 'f', Terrasses: 'fp', Verderie: 'f',
};

/** Mots à h muet : ils s'élident comme devant une voyelle (« l’Hostellerie », « l’Hôtel de Clairval »). */
const H_MUET = new Set(['Hostellerie', 'Hôtel', 'Hospice', 'Hôpital']);

/** Un nom découpé : son article (vide pour un nom propre), le reste du nom, son genre s'il est connu. */
export interface FormeDuNom { article: '' | 'le' | 'la' | 'l’' | 'les'; reste: string; genre?: Genre }

/** Article, reste et genre d'un nom, y compris quand l'article fait partie du nom (« Le Chêne Creux »). */
export function formeDuNom(name: string): FormeDuNom {
  const withArticle = /^(Le|La|Les) (.+)$/.exec(name);
  if (withArticle) {
    const a = withArticle[1].toLowerCase() as 'le' | 'la' | 'les';
    return { article: a, reste: withArticle[2], genre: a === 'le' ? 'm' : a === 'la' ? 'f' : 'mp' };
  }
  const elided = /^L[’'](.+)$/.exec(name);
  if (elided) return { article: 'l’', reste: elided[1] };
  const head = name.split(' ')[0];
  const genre = NOM_TETE[head];
  if (!genre) return { article: '', reste: name };
  if (genre === 'mp' || genre === 'fp') return { article: 'les', reste: name, genre };
  if (/^[AEIOUYÀÂÄÉÈÊËÎÏÔÖÛÜ]/.test(head) || H_MUET.has(head)) return { article: 'l’', reste: name, genre };
  return { article: genre === 'm' ? 'le' : 'la', reste: name, genre };
}

/** « la Halle du Marché », « l’Auberge du Sanglier Gris », « le Chêne Creux », « Valcendre » (dans une phrase). */
export function leLieu(name: string): string {
  const f = formeDuNom(name);
  if (!f.article) return name;
  return f.article === 'l’' ? `l’${f.reste}` : `${f.article} ${f.reste}`;
}

/** Comme `leLieu`, avec une majuscule, pour commencer une phrase : « La Halle du Marché ferme ses portes. » */
export function LeLieu(name: string): string {
  const s = leLieu(name);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** « à la Halle du Marché », « au Fournil de Perrine », « à l’Auberge », « aux Essarts », « à Valcendre ». */
export function aLieu(name: string): string {
  const f = formeDuNom(name);
  switch (f.article) {
    case 'le': return `au ${f.reste}`;
    case 'les': return `aux ${f.reste}`;
    case 'la': return `à la ${f.reste}`;
    case 'l’': return `à l’${f.reste}`;
    default: return `à ${name}`;
  }
}

/** « de la Halle du Marché », « du Fournil de Perrine », « de l’Auberge », « des Essarts », « de Valcendre ». */
export function deLieu(name: string): string {
  const f = formeDuNom(name);
  switch (f.article) {
    case 'le': return `du ${f.reste}`;
    case 'les': return `des ${f.reste}`;
    case 'la': return `de la ${f.reste}`;
    case 'l’': return `de l’${f.reste}`;
    default: return /^[AEIOUYÀÂÄÉÈÊËÎÏÔÖÛÜ]/.test(name) ? `d’${name}` : `de ${name}`;
  }
}

/**
 * Où se trouve quelqu'un : « sur le Grand Chemin » pour une route, « à la Halle du Marché » ailleurs,
 * `fallback` (« quelque part ») si le lieu est inconnu.
 */
export function ouLieu(loc: { name: string; kind: string } | undefined, fallback = 'quelque part'): string {
  if (!loc) return fallback;
  return loc.kind === 'road' ? `sur ${leLieu(loc.name)}` : aLieu(loc.name);
}

/** Terminaison d'accord avec ce nom : « fermé » + '' | 'e' | 's' | 'es' (« la Halle du Marché est fermée »). */
export function accord(name: string): '' | 'e' | 's' | 'es' {
  const g = formeDuNom(name).genre;
  return g === 'f' ? 'e' : g === 'mp' ? 's' : g === 'fp' ? 'es' : '';
}

/** Espaces insécables de la typographie française : « » ? ! : ; ne finissent jamais seuls sur une ligne (story 022). */
export function insecables(t: string): string {
  return t.replace(/« /g, '«\u00a0').replace(/ ([»?!:;])/g, '\u00a0$1');
}

/** Le nom d'un rang dans une maison ou une compagnie, accordé au sexe de la personne (« dame », « héritière »…). */
export function rangMot(role: string, sex: 'M' | 'F'): string {
  const m: Record<string, [string, string]> = {
    seigneur: ['seigneur', 'dame'], heritier: ['héritier', 'héritière'], soldat: ['soldat', 'soldat'],
    vassal: ['vassal', 'vassale'], conseiller: ['conseiller', 'conseillère'], chef: ['chef', 'cheffe'], membre: ['membre', 'membre'],
  };
  const w = m[role];
  return w ? w[sex === 'F' ? 1 : 0] : role;
}
