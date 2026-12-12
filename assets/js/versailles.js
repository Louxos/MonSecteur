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

export const ZONES_DESERTE_DEPARTEMENTS = ['77', '78', '91', '92', '93', '94', '95'];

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
export function matchZoneDesserte(data, commune, street, { number } = {}) {
  if (!commune) return null;
  const c = cleZone(commune);
  if (!c) return null;
  const { type, nom } = splitVoie(street || '');
  const voieCle = type ? `${c}||${nom} (${type})` : null;

  /* Voie exacte (règle unique pour toute la voie). */
  const voie =
    (voieCle && data?.parVoie?.[voieCle]) || data?.parVoie?.[`${c}||${nom}`] || null;
  if (voie && voie.length) return voie;

  /* Rue découpée par tranches de numéros (DSDEN 77) : décision seulement
   * si le numéro de la maison est connu et tombe dans une tranche. */
  const tranches =
    (voieCle && data?.parVoieNumeros?.[voieCle]) || data?.parVoieNumeros?.[`${c}||${nom}`] || null;
  if (tranches) {
    const numero = Number(number);
    if (Number.isInteger(numero) && numero > 0) {
      const candidates = tranches.filter(
        (t) =>
          numero >= t.min &&
          numero <= t.max &&
          (!t.parite || (t.parite === 'pair' ? numero % 2 === 0 : numero % 2 === 1)),
      );
      // la tranche la plus resserrée est la plus spécifique
      candidates.sort((a, b) => a.max - a.min - (b.max - b.min));
      if (candidates[0]) return candidates[0].lycees;
    }
    return null; // numéro inconnu : on n'infère rien
  }

  /* Commune à règle par défaut (sectorisation communale). */
  const communeRule = data?.parCommune?.[c] || null;
  return communeRule && communeRule.length ? communeRule : null;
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
    const lycees = matchZoneDesserte(data, address.city, address.street || '', {
      number: address.housenumber,
    });
    if (!lycees) return null;
    return { disponible: true, status: 'confirmed', lycees, meta: data.meta || {} };
  } catch {
    return null; // fichier absent (extraction pas encore lancée) ou hors ligne
  }
}
