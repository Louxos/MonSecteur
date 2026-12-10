/**
 * MonSecteur — appariement d'une adresse avec la carte scolaire.
 *
 * Principe : la carte scolaire des collèges publics (ministère de
 * l'Éducation nationale) décrit, commune par commune, les tronçons de voies
 * rattachés à un collège. On ne présente jamais l'établissement le plus
 * proche comme un établissement de secteur : c'est la donnée officielle qui
 * fait foi, et le résultat indique toujours son niveau de fiabilité.
 */

/** Types de voies rencontrés en tête du libellé de la carte scolaire. */
const VOIE_TYPES = [
  'PETITE RUE', 'GRANDE RUE', 'ROND POINT', 'LIEU DIT', 'RUE', 'AVENUE', 'AV', 'BOULEVARD',
  'BLVD', 'PLACE', 'ALLEE', 'ALL', 'CHEMIN', 'CH', 'IMPASSE', 'IMP', 'ROUTE', 'RTE', 'QUAI',
  'COURS', 'SENTIER', 'PASSAGE', 'VOIE', 'ESPLANADE', 'PROMENADE', 'FAUBOURG', 'FBG', 'PARC',
  'VILLA', 'CITE', 'TRAVERSE', 'MONTE', 'DESCENTE', 'LEVALLEE', 'PORT', 'ZONE', 'HAMEAU',
  'LOTISSEMENT', 'RESIDENCE', 'CLAIRIERE', 'SQUARE', 'MIRANDE', 'PONT', 'PASSEAGE', 'ESCALIER',
  'RUE DU', 'ROUTE DU', 'CHEMIN DU', 'AVENUE DU', 'ALLEE DU', 'QUAI DU', 'BOULEVARD DU',
];

/** Normalise un libellé de voie pour comparer deux référentiels. */
export function normalizeStreet(name) {
  if (!name) return '';
  let value = String(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
  if (!value) return '';

  // Retire le type de voie en tête, présent dans la carte scolaire mais
  // généralement absent du libellé renvoyé par le géocodeur.
  let changed = true;
  while (changed) {
    changed = false;
    for (const type of VOIE_TYPES) {
      if (value === type) return '';
      if (value.startsWith(`${type} `)) {
        value = value.slice(type.length).trim();
        changed = true;
        break;
      }
    }
  }
  return value;
}

/** Repli si la comparaison stricte échoue (préfixe commun). */
function streetScore(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.startsWith(b) || b.startsWith(a)) return 0.75;
  const setA = new Set(a.split(' '));
  const setB = new Set(b.split(' '));
  let common = 0;
  for (const word of setA) if (setB.has(word)) common += 1;
  if (!common) return 0;
  return 0.6 * (common / Math.max(setA.size, setB.size));
}

const REPETITIONS = {
  B: 'B', BIS: 'B', B1: 'B', B2: 'B', B3: 'B', BA: 'B',
  T: 'T', TER: 'T', T1: 'T', T2: 'T', TA: 'T',
  Q: 'Q', QUATER: 'Q', Q1: 'Q',
  C: 'C', QUINQUIES: 'C',
  D: 'D', QUINTE: 'D',
  E: 'E', SEXTE: 'E',
  A: 'A',
};

/**
 * Analyse un numéro de voie BAN : « 10 », « 10 bis », « 12B »…
 * @returns {{num: number|null, rep: string|null, raw: string}}
 */
export function parseHousenumber(raw) {
  const text = String(raw || '').trim().toUpperCase();
  if (!text) return { num: null, rep: null, raw: '' };
  const match = text.match(/^(\d+)\s*([A-Z0-9]*)$/);
  if (!match) {
    const num = parseInt(text.replace(/\D+/g, ''), 10);
    return { num: Number.isFinite(num) ? num : null, rep: null, raw: text };
  }
  const num = parseInt(match[1], 10);
  const suffix = match[2] || '';
  const rep = suffix ? (REPETITIONS[suffix] || suffix) : null;
  return { num: Number.isFinite(num) ? num : null, rep, raw: text };
}

/** Normalise un indice de répétition issu de la carte scolaire. */
function normalizeRepetition(value) {
  if (!value) return null;
  const key = String(value).trim().toUpperCase();
  return REPETITIONS[key] || key || null;
}

/**
 * Un tronçon de voie contient-il le numéro recherché ?
 */
export function recordMatchesNumber(record, { num, rep }) {
  const debut = toNumber(record.n_de_voie_debut);
  const fin = toNumber(record.n_de_voie_fin);
  if (debut === null) return false;
  if (num === null) return true; // adresse sans numéro : on garde le tronçon

  if (num < debut) return false;
  if (fin !== null && num > fin) return false;

  const parite = (record.parite || '').toUpperCase();
  if (parite === 'P' && num % 2 !== 0) return false;
  if (parite === 'I' && num % 2 === 0) return false;

  if (rep) {
    const repDebut = normalizeRepetition(record.indice_de_repetition_debut);
    const repFin = normalizeRepetition(record.indice_de_repetition_fin);
    if (repDebut && repDebut !== rep) return false;
    if (repFin && repFin !== rep) return false;
  }
  return true;
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Cherche le collège de secteur d'une adresse.
 *
 * @param {Array<object>} records  tronçons de voies de la commune
 * @param {object} address         adresse issue du géocodeur
 * @returns {{
 *   status: 'confirmed'|'ambiguous'|'not_found',
 *   detail: 'street'|'range'|'commune'|'parity'|'none',
 *   colleges: Array<string>, rnne: string[], records: Array<object>,
 *   reason: string
 * }}
 */
export function matchSector(records, address) {
  const result = {
    status: 'not_found',
    detail: 'none',
    colleges: [],
    rnne: [],
    records: [],
    reason: '',
  };
  if (!Array.isArray(records) || records.length === 0) {
    result.reason = "Aucune donnée de carte scolaire n'est disponible pour cette commune.";
    return result;
  }

  const target = normalizeStreet(address?.street || address?.name || '');
  const { num, rep } = parseHousenumber(address?.housenumber || '');

  // 1. Tronçons de voies dont le libellé correspond.
  const streetRecords = [];
  let bestScore = 0;
  for (const record of records) {
    const label = record.type_et_libelle || record.lieu_dit || '';
    if (!label) continue;
    const score = streetScore(target, normalizeStreet(label));
    if (score >= 0.75) {
      streetRecords.push({ record, score });
      if (score > bestScore) bestScore = score;
    }
  }

  // 2. Filtrage sur le numéro de voie et la parité.
  const matching = streetRecords
    .filter(({ record }) => recordMatchesNumber(record, { num, rep }))
    .map(({ record }) => record);

  if (matching.length) {
    const rnne = unique(matching.map((r) => r.code_rne).filter(Boolean));
    result.records = matching;
    result.rnne = rnne;
    result.colleges = rnne;
    result.status = rnne.length === 1 ? 'confirmed' : 'ambiguous';
    const parities = unique(matching.map((r) => r.parite).filter(Boolean));
    result.detail = parities.includes('P') || parities.includes('I') ? 'parity' : 'street';
    result.reason =
      rnne.length === 1
        ? "Le tronçon de voie est rattaché à ce collège dans la carte scolaire officielle."
        : 'Plusieurs collèges se partagent ce secteur (secteur multi-collèges).';
    return result;
  }

  // 3. La voie est connue mais aucun numéro ne correspond (souvent la
  //    parité pair/impair ou un numéro hors du tronçon déclaré).
  if (streetRecords.length) {
    result.detail = 'range';
    result.records = streetRecords.map(({ record }) => record);
    const rnne = unique(result.records.map((r) => r.code_rne).filter(Boolean));
    result.rnne = rnne;
    result.colleges = rnne;
    result.reason = num === null
      ? "La voie est connue de la carte scolaire, mais l'adresse ne comporte pas de numéro permettant de trancher."
      : "Aucun numéro de cette voie n'est rattaché à un collège dans la carte scolaire communale.";
    return result;
  }

  // 4. Secteur communal : la commune entière est rattachée à un collège.
  const communal = records.filter((r) => !r.type_et_libelle && !r.lieu_dit);
  if (communal.length) {
    const rnne = unique(communal.map((r) => r.code_rne).filter(Boolean));
    result.records = communal;
    result.rnne = rnne;
    result.colleges = rnne;
    result.detail = 'commune';
    result.status = rnne.length === 1 ? 'confirmed' : 'ambiguous';
    result.reason =
      "Dans cette commune, l'ensemble du territoire est rattaché à un seul collège public.";
    return result;
  }

  result.reason =
    "La carte scolaire officielle ne décrit pas cette voie pour la commune concernée.";
  return result;
}

/** Liste lisible d'un tronçon de voie. */
export function describeRecord(record) {
  const voie = (record.type_et_libelle || record.lieu_dit || 'voie non précisée').toLowerCase();
  const debut = toNumber(record.n_de_voie_debut);
  const fin = toNumber(record.n_de_voie_fin);
  const repDebut = normalizeRepetition(record.indice_de_repetition_debut);
  const repFin = normalizeRepetition(record.indice_de_repetition_fin);
  const parts = [];
  if (debut !== null && fin !== null && debut !== fin) {
    parts.push(`n° ${debut}${repDebut ? ` ${repDebut.toLowerCase()}` : ''} à ${fin}${repFin ? ` ${repFin.toLowerCase()}` : ''}`);
  } else if (debut !== null) {
    parts.push(`n° ${debut}${repDebut ? ` ${repDebut.toLowerCase()}` : ''}`);
  }
  const parite = (record.parite || '').toUpperCase();
  if (parite === 'P') parts.push('côtés pairs');
  else if (parite === 'I') parts.push('côtés impairs');
  return parts.length ? `${voie} (${parts.join(', ')})` : voie;
}

/** Regroupe les tronçons d'un collège par voie. */
export function groupRecordsByStreet(records) {
  const map = new Map();
  for (const record of records || []) {
    const key = (record.type_et_libelle || record.lieu_dit || '').toLowerCase();
    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(record);
  }
  return [...map.entries()]
    .map(([street, items]) => ({
      street,
      records: items,
      rnne: unique(items.map((r) => r.code_rne).filter(Boolean)),
      parts: items.map(describeRecord),
    }))
    .sort((a, b) => a.street.localeCompare(b.street, 'fr'));
}

/** Supprime les doublons. */
export function unique(list) {
  return [...new Set(list)];
}
