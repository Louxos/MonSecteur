/**
 * MonSecteur — clients des sources de données officielles.
 *
 * Les requêtes sont faites directement depuis le navigateur vers les API
 * publiques (CORS ouvert, aucune clé requise). Aucun serveur intermédiaire.
 */

import { ANNUAIRE_FIELDS, SECTEUR_FIELDS, SOURCES } from './config.js';

const DEFAULT_TIMEOUT = 15000;

/** Erreur enrichie pour distinguer panne réseau, quota, etc. */
export class ApiError extends Error {
  constructor(message, { status = 0, kind = 'network', cause } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.kind = kind;
    this.cause = cause;
  }
}

const cache = new Map();

/**
 * Requête JSON avec délai d'attente maximal et annulation.
 */
async function fetchJSON(url, { signal, timeout = DEFAULT_TIMEOUT, useCache = true } = {}) {
  const key = useCache ? url : null;
  if (key && cache.has(key)) return cache.get(key);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      referrerPolicy: 'no-referrer',
    });
    if (!response.ok) {
      throw new ApiError(`Le service a répondu ${response.status}.`, {
        status: response.status,
        kind: response.status === 429 ? 'quota' : 'http',
      });
    }
    const data = await response.json();
    if (key) {
      cache.set(key, data);
      if (cache.size > 80) cache.delete(cache.keys().next().value);
    }
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error.name === 'AbortError') {
      throw new ApiError('La requête a été annulée.', { kind: 'abort', cause: error });
    }
    throw new ApiError(
      "Impossible de joindre le service de données. Vérifiez votre connexion internet.",
      { kind: 'network', cause: error },
    );
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

/* ------------------------------------------------------------------ */
/* Adresse — Géoplateforme (Base Adresse Nationale)                      */
/* ------------------------------------------------------------------ */

/**
 * Autocomplétion d'adresses françaises.
 * @param {string} query  saisie utilisateur
 * @param {object} options
 * @returns {Promise<Array<object>>} suggestions normalisées
 */
export async function searchAddresses(query, { limit = 8, signal } = {}) {
  const q = String(query || '').trim();
  if (q.length < 3) return [];

  const url = new URL(SOURCES.geopf.url);
  url.searchParams.set('q', q);
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('autocomplete', 'true');

  const data = await fetchJSON(url.toString(), { signal });
  const features = Array.isArray(data?.features) ? data.features : [];
  return features.map(normaliseFeature).filter(Boolean);
}

/** Normalise une réponse Géoplateforme en objet exploitable. */
function normaliseFeature(feature) {
  const p = feature?.properties || {};
  const coords = feature?.geometry?.coordinates || [];
  if (!p.label) return null;
  const [lon, lat] = coords;
  return {
    label: p.label,
    name: p.name || p.label,
    street: p.street || '',
    housenumber: p.housenumber || '',
    postcode: p.postcode || '',
    city: p.city || '',
    citycode: p.citycode || '',
    depcode: p.depcode || '',
    context: p.context || '',
    type: p.type || '',
    score: typeof p.score === 'number' ? p.score : 0,
    lon: typeof lon === 'number' ? lon : null,
    lat: typeof lat === 'number' ? lat : null,
    id: p.id || '',
    banId: p.banId || '',
  };
}

/* ------------------------------------------------------------------ */
/* Éducation nationale — API OpenDataSoft v2.1                          */
/* ------------------------------------------------------------------ */

const ODS_EDUCATION_HOST = 'https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/';

function odsUrl(dataset, params, host = ODS_EDUCATION_HOST) {
  const url = new URL(`${host}${dataset}/records`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/** Échappe une valeur pour une clause `where` ODSQL. */
function odsString(value) {
  return String(value).replace(/["\\]/g, ' ').trim();
}

/* Pagination : l'API OpenDataSoft v2.1 plafonne `limit` à 100 résultats par
 * requête et renvoie 400 au-delà (c'est la cause des erreurs 400 observées).
 * On récupère donc les grands ensembles page par page via `offset`. */
const ODS_PAGE_SIZE = 100;
const ODS_MAX_RECORDS = 10000;

/** URL d'une page de résultats (exporté pour les tests). */
export function odsPageUrl(dataset, params, offset = 0, pageSize = ODS_PAGE_SIZE, host) {
  return odsUrl(dataset, { ...params, limit: pageSize, offset }, host);
}

/**
 * Récupère tous les résultats d'une requête ODS en paginant.
 * S'arrête quand `total_count` est atteint, au plafond `cap`, ou sur erreur.
 */
async function fetchOdsAll(dataset, params, { signal, cap = ODS_MAX_RECORDS, host } = {}) {
  const rows = [];
  let offset = 0;
  let total = Infinity;
  while (offset < Math.min(total, cap)) {
    const data = await fetchJSON(odsPageUrl(dataset, params, offset, ODS_PAGE_SIZE, host), { signal });
    const page = data?.results || [];
    rows.push(...page);
    total = Number.isFinite(data?.total_count) ? data.total_count : rows.length;
    if (page.length === 0) break; // sécurité anti-boucle
    offset += page.length;
  }
  return rows;
}

/**
 * Établissements d'une commune (Annuaire de l'Éducation nationale).
 */
export async function schoolsInCommune(communeCode, { signal } = {}) {
  if (!communeCode) return [];
  const rows = await fetchOdsAll(
    SOURCES.annuaire.dataset,
    {
      where: `code_commune="${odsString(communeCode)}"`,
      select: ANNUAIRE_FIELDS,
      order_by: 'identifiant_de_l_etablissement',
    },
    { signal, cap: ODS_MAX_RECORDS },
  );
  return rows.map(normaliseSchool);
}

/**
 * Recherche d'établissements par nom.
 *
 * @param {string} query    texte saisi
 * @param {object} options
 * @param {string} options.filter  condition ODSQL supplémentaire (ex. `ecole_maternelle = 1`)
 */
export async function searchSchools(query, { filter = '', limit = 30, signal } = {}) {
  const q = odsString(query);
  if (q.length < 2) return [];
  const filters = [`search(nom_etablissement, "${q}")`];
  if (filter) filters.push(filter);
  const url = odsUrl(SOURCES.annuaire.dataset, {
    where: filters.join(' and '),
    select: ANNUAIRE_FIELDS,
    limit,
  });
  const data = await fetchJSON(url, { signal });
  return (data?.results || []).map(normaliseSchool);
}

/** Condition ODSQL correspondant à un niveau choisi (ou '' si aucun). */
export function schoolTypeFilter(type) {
  const conditions = {
    maternelle: 'ecole_maternelle = 1',
    elementaire: 'ecole_elementaire = 1',
    college: 'type_etablissement = "Collège"',
    lycee: 'type_etablissement = "Lycée"',
  };
  return conditions[type] || '';
}

/* ------------------------------------------------------------------ */
/* Données locales de sectorisation (catalogue officiel data.gouv.fr)   */
/* ------------------------------------------------------------------ */

const DATASET_API = 'https://www.data.gouv.fr/api/1/datasets/';
const SEARCH_PAGE = 'https://www.data.gouv.fr/fr/search/';
/** Titres qui parlent réellement de sectorisation scolaire. */
const SECTOR_TITLE_RE =
  /sectoris|carte\s+scolaire|p[ée]rim[èe]tre\s+scolaire|zone.*[ée]cole|[ée]cole.*zone/i;

/**
 * Filtre les réponses du catalogue pour ne garder que les jeux de
 * sectorisation scolaire publiés (fonction pure, testée).
 */
export function filterSectorDatasets(rows, { limit = 4 } = {}) {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((d) => d && !d.deleted && d.page && SECTOR_TITLE_RE.test(d.title || ''))
    .map((d) => ({
      title: String(d.title),
      url: String(d.page),
      organisation: (d.organization && d.organization.name) || '',
      certifie: Array.isArray(d.organization?.badges)
        ? d.organization.badges.some((b) => b.kind === 'certified')
        : false,
      licence: d.license || '',
    }))
    .slice(0, limit);
}

/** URL du portail data.gouv pré-remplie pour la commune (repli officiel). */
export function localSectorSearchUrl(commune) {
  return `${SEARCH_PAGE}?q=${encodeURIComponent(`sectorisation ${commune}`)}`;
}

/**
 * Jeux de données de sectorisation publiés pour une commune sur data.gouv.fr
 * (mairies, départements…). Aucun parse du contenu : on renvoie les références
 * officielles vers lesquelles se tourner.
 */
export async function searchLocalSectorDatasets(commune, { signal, limit = 4 } = {}) {
  const name = String(commune || '').trim();
  if (!name) return { datasets: [], searchUrl: localSectorSearchUrl(name || '') };
  const url = `${DATASET_API}?q=${encodeURIComponent(
    `sectorisation ${name}`,
  )}&page_size=20`;
  try {
    const data = await fetchJSON(url, { signal });
    return {
      datasets: filterSectorDatasets(data?.data, { limit }),
      searchUrl: localSectorSearchUrl(name),
    };
  } catch (error) {
    // le catalogue est un complément : une panne ne bloque jamais la page
    return { datasets: [], searchUrl: localSectorSearchUrl(name), erreur: error.kind || 'error' };
  }
}

/**
 * Fiche d'un établissement à partir de son numéro UAI (= identifiant RNE
 * dans la carte scolaire des collèges publics).
 */
export async function schoolByUai(uai, { signal } = {}) {
  if (!uai) return null;
  const url = odsUrl(SOURCES.annuaire.dataset, {
    where: `identifiant_de_l_etablissement="${odsString(uai)}"`,
    select: ANNUAIRE_FIELDS,
    limit: 1,
  });
  const data = await fetchJSON(url, { signal });
  const results = data?.results || [];
  return results.length ? normaliseSchool(results[0]) : null;
}

/**
 * Secteurs de collège public pour une commune (carte scolaire).
 */
export async function sectorRecordsForCommune(communeCode, { signal } = {}) {
  if (!communeCode) return [];
  return fetchOdsAll(
    SOURCES.carteScolaire.dataset,
    {
      where: `code_insee="${odsString(communeCode)}"`,
      select: SECTEUR_FIELDS,
      order_by: 'type_et_libelle,n_de_voie_debut,n_de_voie_fin,parite,code_rne',
    },
    { signal, cap: ODS_MAX_RECORDS },
  );
}

/**
 * Secteurs rattachés à un collège donné (par numéro RNE).
 */
export async function sectorRecordsForCollege(rne, { signal } = {}) {
  if (!rne) return [];
  return fetchOdsAll(
    SOURCES.carteScolaire.dataset,
    {
      where: `code_rne="${odsString(rne)}"`,
      select: SECTEUR_FIELDS,
      order_by: 'type_et_libelle,n_de_voie_debut,n_de_voie_fin,parite',
    },
    { signal, cap: ODS_MAX_RECORDS },
  );
}

/**
 * Établissements les plus proches d'un point (annuaire national).
 *
 * Utilisé uniquement comme aide au repérage (« le(s) plus proche(s), à vol
 * d'oiseau »), jamais comme un secteur : l'affichage le précise toujours.
 *
 * @param {object} options { lat, lon, where, limit, radiusM, signal }
 * @returns {Promise<Array<object>>} établissements normalisés
 */
export async function nearestSchools({
  lat,
  lon,
  where = '',
  limit = 5,
  radiusM = 25000,
  timeout = 15000,
  signal,
} = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
  const conditions = [`within_distance(position, geom'POINT(${lon} ${lat})', ${radiusM}m)`];
  if (where) conditions.push(where);
  const url = odsUrl(SOURCES.annuaire.dataset, {
    where: conditions.join(' and '),
    select: ANNUAIRE_FIELDS,
    limit,
  });
  try {
    const data = await fetchJSON(url, { signal, timeout });
    return (data?.results || []).map(normaliseSchool);
  } catch {
    return []; // repli : l'aide au repérage ne bloque jamais la page
  }
}

/**
 * Recherche d'un lycée par son nom officiel publié (règle de desserte,
 * secteur communal…). Les candidats sont normalisés ; l'appariement fin
 * par commune est fait côté appelant (`appareillerLycee`).
 *
 * @param {string} nom  nom publié dans la règle (ex. « JEAN JAURES »)
 * @param {object} options { limit, signal }
 */
export async function lyceesParNom(nom, { limit = 25, timeout = 15000, signal } = {}) {
  const q = String(nom || '').trim();
  if (q.length < 2) return [];
  const url = odsUrl(SOURCES.annuaire.dataset, {
    where: `search(nom_etablissement, "${odsString(q)}")`,
    select: ANNUAIRE_FIELDS,
    limit,
  });
  try {
    const data = await fetchJSON(url, { signal, timeout });
    return (data?.results || []).map(normaliseSchool);
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* Occitanie — carte scolaire des collèges ET lycées publics             */
/* (région académique Occitanie, data.occitanie.education.gouv.fr,       */
/*  Licence Ouverte 2.0 — réutilisation légale)                          */
/* ------------------------------------------------------------------ */

const ODS_OCCITANIE_HOST = 'https://data.occitanie.education.gouv.fr/api/explore/v2.1/catalog/datasets/';
export const OCCITANIE_DATASET = 'fr-en-occitanie-carte-scolaire-des-colleges-lycees-publics';

/** Départements couverts par la carte scolaire publiée de la région académique. */
export const OCCITANIE_DEPARTEMENTS = new Set(
  ['09', '11', '12', '30', '31', '32', '34', '46', '48', '65', '66', '81', '82'],
);

/** Un département est-il couvert par la carte scolaire Occitanie ? */
export function isOccitanieDepartement(code) {
  const value = String(code || '').trim().toUpperCase();
  const padded = /^\d$/.test(value) ? `0${value}` : value;
  return OCCITANIE_DEPARTEMENTS.has(padded);
}

const OCCITANIE_FIELDS = [
  '__id',
  'type_et_libelle',
  'lieu_dit',
  'numero_voie_et_cote',
  'parite',
  'no_de_voie_debut',
  'no_de_voie_fin',
  'indice_de_repetition_debut',
  'indice_de_repetition_fin',
  'code_rne',
  'appellation_officielle',
  'code_departement',
  'code_insee',
  'libelle_commune',
  'position',
].join(',');

/**
 * Analyse la cote de numéro « N° impairs, de 001 à 045 » / « Tous les N°,
 * de 001 à 9999 » / « N° 12 ». Renvoie null si le texte est vide ou
 * illisible — dans ce cas les champs structurés font foi.
 */
export function parseOccitanieCote(cote) {
  const text = String(cote || '').toLowerCase();
  if (!text) return null;
  let parite = null;
  if (text.includes('impair')) parite = 'I';
  else if (text.includes('pair')) parite = 'P';
  const numbers = text.match(/\d+/g);
  if (!numbers && !parite) return null;
  const debut = numbers ? parseInt(numbers[0], 10) : null;
  const fin = numbers && numbers.length > 1 ? parseInt(numbers[numbers.length - 1], 10) : debut;
  return { debut, fin, parite };
}

/** Normalise une parité Occitanie vers la notation P/I du matcher national. */
function normaliseParite(value) {
  const text = String(value || '').toLowerCase();
  if (!text) return null;
  if (text === 'p') return 'P';
  if (text === 'i') return 'I';
  if (text === 'pi' || text === 'ip') return null; // les deux côtés
  if (text.includes('impair')) return 'I';
  if (text.includes('pair')) return 'P';
  return null;
}

/**
 * Traduit les enregistrements Occitanie vers la forme de la carte scolaire
 * nationale (champs `n_de_voie_*`, `code_rne` unique) pour réutiliser le
 * même appariement. Un secteur partagé (code_rne multi-valeurs) est déplié
 * en un enregistrement par établissement.
 */
export function normaliseOccitanieRecords(rows) {
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row) continue;
    const cote = parseOccitanieCote(row.numero_voie_et_cote);
    const base = {
      __id: row.__id,
      type_et_libelle: row.type_et_libelle || '',
      lieu_dit: row.lieu_dit || '',
      n_de_voie_debut: row.no_de_voie_debut ?? cote?.debut ?? null,
      n_de_voie_fin: row.no_de_voie_fin ?? cote?.fin ?? null,
      parite: normaliseParite(row.parite) || cote?.parite || null,
      indice_de_repetition_debut: row.indice_de_repetition_debut,
      indice_de_repetition_fin: row.indice_de_repetition_fin,
      appellation_officielle: row.appellation_officielle || '',
      position: row.position || null,
    };
    const rnes = (Array.isArray(row.code_rne) ? row.code_rne : String(row.code_rne || '').split(','))
      .map((value) => String(value).trim())
      .filter(Boolean);
    if (!rnes.length) continue;
    for (const rne of rnes) out.push({ ...base, code_rne: rne });
  }
  return out;
}

/** Records de la carte Occitanie (lycées publics) pour une commune. */
export async function occitanieLyceeRecordsForCommune(communeCode, { signal } = {}) {
  if (!communeCode) return [];
  return fetchOdsAll(
    OCCITANIE_DATASET,
    {
      where: `code_insee="${odsString(communeCode)}" and type_etablissement="LYCEE"`,
      select: OCCITANIE_FIELDS,
      order_by: 'type_et_libelle',
    },
    { signal, host: ODS_OCCITANIE_HOST },
  );
}

/** Records de la carte Occitanie rattachés à un lycée (par numéro UAI/RNE). */
export async function occitanieLyceeRecordsForUai(uai, { signal } = {}) {
  if (!uai) return [];
  return fetchOdsAll(
    OCCITANIE_DATASET,
    {
      where: `type_etablissement="LYCEE" and code_rne="${odsString(uai)}"`,
      select: OCCITANIE_FIELDS,
      order_by: 'type_et_libelle',
    },
    { signal, host: ODS_OCCITANIE_HOST },
  );
}

/**
 * Périmètres géographiques (geo_shape) d'une liste d'enregistrements.
 * Renvoie un tableau d'anneaux extérieurs [[lon, lat], …].
 */
export async function occitanieShapesForRecords(records, { signal, cap = 12 } = {}) {
  const ids = [...new Set((records || []).map((r) => r.__id).filter(Boolean))].slice(0, cap);
  if (!ids.length) return [];
  const where = `__id in (${ids.map((id) => `"${odsString(id)}"`).join(', ')})`;
  const url = odsUrl(
    OCCITANIE_DATASET,
    { where, select: '__id,geo_shape', limit: ids.length },
    ODS_OCCITANIE_HOST,
  );
  const data = await fetchJSON(url, { signal });
  const shapes = [];
  for (const row of data?.results || []) {
    const geometry = row?.geo_shape?.geometry || row?.geo_shape;
    if (!geometry) continue;
    const polygons =
      geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
    for (const polygon of polygons) {
      const ring = polygon?.[0];
      if (Array.isArray(ring) && ring.length >= 3) shapes.push(ring);
    }
  }
  return shapes;
}

/* ------------------------------------------------------------------ */
/* Paris — secteurs scolaires publiés par la Ville de Paris (DASCO)      */
/* (opendata.paris.fr, licence ODbL — réutilisation légale)              */
/* ------------------------------------------------------------------ */

const ODS_PARIS_HOST = 'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/';

/** Jeux de données des secteurs scolaires parisiens, par niveau. */
export const PARIS_SECTEURS_DATASETS = {
  college: 'secteurs-scolaires-colleges',
  elementaire: 'secteurs-scolaires-ecoles-elementaires',
  maternelle: 'secteurs-scolaires-maternelles',
};

/**
 * Secteurs parisiens proches d'un point (pré-filtre serveur par distance,
 * décision exacte ensuite côté client — module paris.js).
 *
 * @param {'college'|'elementaire'|'maternelle'} type
 * @param {number} lon  longitude du point géocodé
 * @param {number} lat  latitude du point géocodé
 * @param {object} options { distanceM, shapes, year, signal }
 */
export async function parisSecteursProches(
  type,
  lon,
  lat,
  { signal, distanceM = 500, shapes = false, year = '' } = {},
) {
  const dataset = PARIS_SECTEURS_DATASETS[type];
  if (!dataset || !Number.isFinite(lon) || !Number.isFinite(lat)) return [];
  const conditions = [`within_distance(geo_shape, geom'POINT(${lon} ${lat})', ${distanceM}m)`];
  if (year) conditions.push(`annee_scol="${odsString(year)}"`);
  const select = shapes
    ? 'libelle,lib_etab_1,lib_etab_2,lib_etab_3,lib_etab_4,adr_etab_1,adr_etab_2,adr_etab_3,adr_etab_4,annee_scol,type_etabl,geo_shape'
    : 'libelle,lib_etab_1,lib_etab_2,lib_etab_3,lib_etab_4,adr_etab_1,annee_scol,type_etabl';
  return fetchOdsAll(
    dataset,
    { where: conditions.join(' and '), select, order_by: 'annee_scol' },
    { signal, host: ODS_PARIS_HOST, cap: 400 },
  );
}

/* ------------------------------------------------------------------ */
/* Normalisation des établissements                                      */
/* ------------------------------------------------------------------ */

/** Comparaison sans accents ni casse. */
function stripAccents(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Détermine le niveau (maternelle / élémentaire / collège / lycée). */
export function detectLevel(school) {
  const type = stripAccents(school.type || school.type_etablissement);
  const nature = stripAccents(school.nature || school.libelle_nature);
  const natureCode = Number(school.codeNature ?? school.code_nature);

  if (type.includes('college') || nature.includes('college') || natureCode === 340) return 'college';
  if (type.includes('lycee') || nature.startsWith('lycee') ||
      (natureCode >= 300 && natureCode < 400)) return 'lycee';
  if (natureCode === 101) return 'maternelle';
  if (natureCode === 151) return 'elementaire';
  if (type.includes('ecole') || nature.includes('maternelle') || nature.includes('elementaire')) {
    if (Number(school.ecoleMaternelle) === 1 || nature.includes('maternelle')) return 'maternelle';
    if (Number(school.ecoleElementaire) === 1 || nature.includes('elementaire')) return 'elementaire';
  }
  if (nature.includes('maternelle')) return 'maternelle';
  if (nature.includes('elementaire')) return 'elementaire';
  return null;
}

/**
 * Tous les niveaux auxquels un établissement se rattache.
 * Une école primaire peut porter à la fois une classe de maternelle et une
 * classe d'élémentaire : elle apparaît alors dans les deux groupes.
 */
export function detectLevels(school) {
  const levels = [];
  const nature = stripAccents(school.nature || school.libelle_nature);
  const type = stripAccents(school.type || school.type_etablissement);
  if (Number(school.ecoleMaternelle) === 1 || nature.includes('maternelle')) levels.push('maternelle');
  if (Number(school.ecoleElementaire) === 1 || nature.includes('elementaire')) levels.push('elementaire');
  const main = detectLevel(school);
  if (main && !levels.includes(main)) levels.push(main);
  if (type.includes('ecole') && !levels.length) levels.push('elementaire');
  return levels;
}

/** Adresse complète lisible d'un établissement. */
export function schoolAddress(school) {
  return [school.adresse_1, school.adresse_2, school.adresse_3]
    .filter(Boolean)
    .join(', ');
}

/** Normalise une fiche de l'annuaire. */
function normaliseSchool(raw) {
  const position = raw.position || {};
  const lon = typeof position.lon === 'number' ? position.lon : (typeof raw.longitude === 'number' ? raw.longitude : null);
  const lat = typeof position.lat === 'number' ? position.lat : (typeof raw.latitude === 'number' ? raw.latitude : null);
  const school = {
    uai: raw.identifiant_de_l_etablissement || '',
    nom: raw.nom_etablissement || '',
    type: raw.type_etablissement || '',
    nature: raw.libelle_nature || '',
    codeNature: raw.code_nature,
    ecoleMaternelle: raw.ecole_maternelle,
    ecoleElementaire: raw.ecole_elementaire,
    statut: raw.statut_public_prive || '',
    adresse: schoolAddress(raw),
    codePostal: raw.code_postal || '',
    commune: raw.nom_commune || '',
    codeCommune: raw.code_commune || '',
    codeDepartement: raw.code_departement || '',
    departement: raw.libelle_departement || '',
    codeAcademie: raw.code_academie || '',
    academie: raw.libelle_academie || '',
    codeRegion: raw.code_region || '',
    region: raw.libelle_region || '',
    lon,
    lat,
    web: raw.web || '',
    mail: raw.mail || '',
    telephone: raw.telephone || '',
    circonscription: raw.nom_circonscription || '',
    codeCirconscription: raw.code_circonscription || '',
    etablissementMere: raw.etablissement_mere || '',
    typeRattachement: raw.type_rattachement_etablissement_mere || '',
    rpiConcentre: raw.rpi_concentre,
    rpiDisperse: raw.rpi_disperse,
    educationPrioritaire: raw.appartenance_education_prioritaire || '',
    dateOuverture: raw.date_ouverture || '',
    dateMaj: raw.date_maj_ligne || '',
    etat: raw.etat || '',
    ministere: raw.ministere_tutelle || '',
    ficheOnisep: raw.fiche_onisep || '',
  };
  school.level = detectLevel(school);
  school.levels = detectLevels(school);
  school.isPublic = /public/i.test(school.statut);
  return school;
}

export { fetchJSON, odsUrl };
