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
    const res = await fetch(url, {
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(5000)
        : undefined,
    });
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

/**
 * Apparie un lycée publié par une règle (nom, ville) aux candidats de
 * l'Annuaire de l'Éducation nationale. Le nom publié est dé-saccentué et
 * peut omettre le mot « Lycée » : on compare donc nom complet puis
 * sous-chaîne, ville égale prioritaire — jamais l'inverse.
 *
 * @param {string} nom         nom de la règle (ex. « JEAN JAURES »)
 * @param {string} ville       commune de la règle (ex. « Châtenay-Malabry »)
 * @param {Array<object>} candidats  établissements normalisés (annuaire)
 * @returns {object|null} l'établissement apparié, sinon `null`
 */
export function appareillerLycee(nom, ville, candidats) {
  const cible = cleZone(nom);
  if (!cible || !Array.isArray(candidats) || !candidats.length) return null;
  const villeCible = cleZone(ville);
  const candidatsLycée = candidats.filter(
    (s) => s.level === 'lycee' || String(s.nom || '').toLowerCase().includes('lyc'),
  );
  const pool = candidatsLycée.length ? candidatsLycée : candidats;
  /* Les libellés peuvent différer par les tirets (« ST-GERMAIN » /
   * « ST GERMAIN ») : comparaison souple sur les communes. */
  const cleSouple = (t) => cleZone(t).replace(/-/g, ' ');
  const pareille = (a, b) => Boolean(a) && Boolean(b) && (a === b || a.includes(b) || b.includes(a));
  if (villeCible) {
    /* La règle désigne une commune : on n'apparie QUE dans celle-ci —
     * jamais un homonyme d'une autre ville. */
    const dansLaVille = pool.filter((s) => pareille(cleSouple(s.commune), cleSouple(villeCible)));
    return (
      dansLaVille.find((s) => pareille(cleZone(s.nom), cible)) ||
      (dansLaVille.length === 1 ? dansLaVille[0] : null)
    );
  }
  return pool.find((s) => pareille(cleZone(s.nom), cible)) || null;
}

/**
 * Communes desservies par un lycée d'après un jeu de données extrait :
 * toutes les communes dont au moins une règle (voie, tranche de numéros
 * ou communale) désigne ce lycée. Sert au contour de sectorisation de la
 * fiche établissement.
 *
 * @param {object} data       contenu de zones-desserte-{dep}.json
 * @param {string} nom        nom du lycée (annuaire)
 * @param {string} ville      commune du lycée (annuaire)
 * @returns {{communes: string[], voies: number}} noms dé-saccentués (uniques)
 */
export function communesServeesPourLycee(data, nom, ville) {
  const cibleNom = cleZone(nom);
  const cibleVille = cleZone(ville);
  if (!data || !cibleNom) return { communes: [], voies: 0 };
  const estLui = (l) =>
    cleZone(l?.nom) === cibleNom || cleZone(l?.nom).includes(cibleNom) || cibleNom.includes(cleZone(l?.nom));
  const communes = new Set();
  let voies = 0;
  const note = (commune, etabs) => {
    if (commune && etabs.some((l) => estLui(l))) {
      communes.add(commune);
      voies += 1;
    }
  };
  for (const [cle, etabs] of Object.entries(data.parVoie || {})) {
    note(cle.split('||')[0], etabs);
  }
  for (const [cle, tranches] of Object.entries(data.parVoieNumeros || {})) {
    for (const tranche of tranches) note(cle.split('||')[0], tranche.lycees || []);
  }
  for (const [commune, etabs] of Object.entries(data.parCommune || {})) {
    note(commune, etabs);
  }
  return { communes: [...communes], voies };
}

/**
 * Contour officiel des communes desservies (geo.api.gouv.fr, service
 * public de géographie — Étalab, Licence Ouverte 2.0). Un contour est un
 * plus : son échec ne bloque jamais la fiche.
 *
 * @param {Array<string>} communes  noms dé-saccentués (MAJUSCULES)
 * @param {string} departement      code département (« 78 »…)
 * @param {object} options { cap, signal }
 * @returns {Promise<{shapes: Array<Array<[number, number]>>}, trouvees: number>}
 */
export async function contoursCommunes(communes, departement, { cap = 30, signal } = {}) {
  const cibles = (communes || []).slice(0, cap);
  if (!cibles.length || !departement) return { shapes: [], trouvees: 0 };
  const results = await Promise.allSettled(
    cibles.map(async (nom) => {
      const url =
        `https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(nom)}` +
        `&departement=${encodeURIComponent(departement)}&fields=nom,contour&format=json`;
      /* Délai borné : le contour est un plus, jamais un blocage. */
      const res = await fetch(url, {
        signal:
          signal ||
          (typeof AbortSignal !== 'undefined' && AbortSignal.timeout
            ? AbortSignal.timeout(8000)
            : undefined),
      });
      if (!res.ok) return null;
      const liste = await res.json();
      const cible = cleZone(nom);
      const match = (liste || []).find((c) => cleZone(c.nom) === cible) || (liste || [])[0];
      const contour = match?.contour?.coordinates?.[0];
      return Array.isArray(contour) && contour.length >= 3 ? contour : null;
    }),
  );
  const shapes = results
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value);
  return { shapes, trouvees: shapes.length };
}
