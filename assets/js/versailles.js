/**
 * MonSecteur — zones de desserte des lycées publics de l'académie de
 * Versailles (départements 78, 91, 92, 95).
 *
 * Le rectorat de Versailles (SAIO) publie les zones de desserte des
 * lycées voie par voie dans des documents officiels mis à jour à chaque
 * rentrée. Ces documents administratifs, sans donnée personnelle, sont
 * réutilisés conformément à l'article L321-2 du CRPA (source et date
 * indiquées, contenu non altéré). L'extraction est faite par
 * `scripts/extraire-versailles.py` (à lancer en local) qui produit
 * `assets/data/zones-desserte-{dep}.json` — ce module les charge et
 * décide : voie exacte d'abord, puis commune uniquement quand TOUTES ses
 * voies renvoient exactement les mêmes lycées (aucune inférence).
 */

export const ZONES_DESERTE_DEPARTEMENTS = ['78', '91', '92', '95'];

/* Types de voie utilisés par les documents SAIO (suffixe « (TYPE) »). */
const TYPES_VOIE = new Set([
  'RUE', 'AVENUE', 'BOULEVARD', 'PLACE', 'IMPASSE', 'ALLEE', 'SQUARE',
  'RUELLE', 'CHEMIN', 'VILLA', 'PROMENADE', 'PASSAGE', 'COUR', 'QUAI',
  'ROUTE', 'TRAVERSE', 'LOTISSEMENT', 'RESIDENCE', 'HAMEAU', 'ZONE',
  'DOMAINE', 'SENTE', 'ESCALIER', 'BERGE', 'GALERIE', 'ENCLAVE', 'ACCES',
  'ROND-POINT',
]);

/** Clé normalisée : MAJUSCULES, sans accents, espaces réduits. */
export function cleZone(texte) {
  return String(texte || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

/** Sépare le type de voie (« RUE »…) du nom (« DE LA REPUBLIQUE »…). */
export function splitVoie(street) {
  const norm = cleZone(street);
  const [premier, ...reste] = norm.split(' ');
  if (TYPES_VOIE.has(premier) && reste.length) {
    return { type: premier, nom: reste.join(' ') };
  }
  return { type: '', nom: norm };
}

/**
 * Décision exacte dans un jeu de données extrait :
 * 1. voie avec type (« ANTONY||A RIOU (RUELLE) ») ;
 * 2. voie sans type si non ambiguë (« ANTONY||A RIOU ») ;
 * 3. commune à règle exacte uniquement (toutes voies identiques).
 */
export function matchZoneDesserte(data, commune, street) {
  if (!data?.parVoie || !commune) return null;
  const c = cleZone(commune);
  if (!c) return null;
  const { type, nom } = splitVoie(street || '');
  const voieCle = type ? `${c}||${nom} (${type})` : null;
  const trouve =
    (voieCle && data.parVoie[voieCle]) ||
    data.parVoie[`${c}||${nom}`] ||
    data.parCommune?.[c] ||
    null;
  return trouve && trouve.length ? trouve : null;
}

/**
 * Zone de desserte pour l'adresse recherchée : charge le JSON du
 * département si présent (sinon `null` — le site reste fonctionnel et
 * présente les liens officiels), puis décision exacte.
 */
export async function zoneDessertePourAdresse(address) {
  const dep = String(address?.depcode || '').padStart(2, '0');
  if (!ZONES_DESERTE_DEPARTEMENTS.includes(dep) || !address?.city) return null;
  try {
    const url = new URL(`assets/data/zones-desserte-${dep}.json`, document.baseURI);
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const lycees = matchZoneDesserte(data, address.city, address.street || '');
    if (!lycees) return null;
    return { disponible: true, status: 'confirmed', lycees, meta: data.meta || {} };
  } catch {
    return null; // fichier absent (extraction pas encore lancée) ou hors ligne
  }
}
