/**
 * MonSecteur — sectorisation des lycées (région académique Occitanie).
 *
 * La région académique Occitanie publie (Licence Ouverte 2.0) la carte
 * scolaire utilisée par les DSDEN des 13 départements pour déterminer
 * automatiquement le ou les lycées de secteur : voie, numéro, parité et
 * périmètre géographique. C'est la seule publication régionale officielle
 * exploitable par API connue à ce jour ; ailleurs, la référence reste
 * l'académie ou la DSDEN.
 */

import {
  isOccitanieDepartement,
  normaliseOccitanieRecords,
  occitanieLyceeRecordsForCommune,
  occitanieLyceeRecordsForUai,
  occitanieShapesForRecords,
} from './api.js';
import { matchSector } from './sector.js';

export { isOccitanieDepartement };

/**
 * Outils officiels « lycée de secteur » publiés par les départements et
 * académies d'Île-de-France (hors Paris, géré par Affelnet) : recherches
 * interactives ou sectorisations rue par rue. On y renvoie — on n'extrait
 * rien de ces documents, publiés sans licence de réutilisation ouverte.
 */
export const OUTILS_LYCEE_IDF = {
  '77': {
    url: 'https://www.dsden77.ac-creteil.fr/spip.php?article1162',
    label: 'Sectorisation des lycées de Seine-et-Marne (DSDEN 77)',
  },
  '93': {
    url: 'http://www.dsden93.ac-creteil.fr/sectolycee/',
    label: 'Application « Lycée de secteur » (DSDEN 93)',
  },
  '94': {
    url: 'https://www.dsden94.ac-creteil.fr/spip.php?article5005',
    label: 'Sectorisation des lycées du Val-de-Marne (DSDEN 94)',
  },
  '78': {
    url: 'https://bv.ac-versailles.fr/rechetab/lycees-de-secteur-proximite.html',
    label: 'Recherche « Lycées de secteur » (académie de Versailles)',
  },
  '91': {
    url: 'https://bv.ac-versailles.fr/rechetab/lycees-de-secteur-proximite.html',
    label: 'Recherche « Lycées de secteur » (académie de Versailles)',
  },
  '92': {
    url: 'https://bv.ac-versailles.fr/rechetab/lycees-de-secteur-proximite.html',
    label: 'Recherche « Lycées de secteur » (académie de Versailles)',
  },
  '95': {
    url: 'https://bv.ac-versailles.fr/rechetab/lycees-de-secteur-proximite.html',
    label: 'Recherche « Lycées de secteur » (académie de Versailles)',
  },
};

/** Outil officiel de lycée de secteur pour un département IDF (ou null). */
export function outilLyceePourDepartement(depcode) {
  const code = normaliseDepartement(depcode);
  return OUTILS_LYCEE_IDF[code] || null;
}

/** Normalise un code département (« 9 » → « 09 », « 2A » tel quel). */
export function normaliseDepartement(depcode) {
  if (!depcode) return '';
  const code = String(depcode).trim().toUpperCase();
  if (/^\d$/.test(code)) return `0${code}`;
  return code;
}

/**
 * Lycée(s) de secteur d'une adresse d'après la carte scolaire publiée.
 *
 * @returns {Promise<{
 *   disponible: boolean, motif?: string,
 *   status?: 'confirmed'|'ambiguous'|'not_found',
 *   rnne?: string[], lycees?: Array<{uai: string, nom: string, position: object}>,
 *   shapes?: Array<Array<[number, number]>>, records?: Array<object>
 * }>}
 */
export async function secteurLyceePourAdresse(address, { signal } = {}) {
  const dep = normaliseDepartement(address?.depcode);
  if (!isOccitanieDepartement(dep)) {
    return { disponible: false, motif: 'hors_zone' };
  }
  const insee = String(address?.citycode || '').trim();
  if (!insee) {
    return { disponible: false, motif: 'commune_inconnue' };
  }
  const rows = await occitanieLyceeRecordsForCommune(insee, { signal });
  const records = normaliseOccitanieRecords(rows);
  if (!records.length) {
    return { disponible: false, motif: 'aucune_donnee' };
  }
  const sector = matchSector(records, address);
  if (sector.status === 'not_found') {
    return { disponible: true, status: 'not_found', records: sector.records, shapes: [] };
  }
  const lycees = sector.rnne.map((uai) => {
    const hit = records.find((r) => r.code_rne === uai);
    return { uai, nom: hit?.appellation_officielle || `Lycée ${uai}`, position: hit?.position || null };
  });
  let shapes = [];
  try {
    shapes = await occitanieShapesForRecords(sector.records, { signal, cap: 8 });
  } catch {
    /* le périmètre est un plus : son échec n'invalide pas le secteur */
  }
  return {
    disponible: true,
    status: sector.status,
    rnne: sector.rnne,
    lycees,
    shapes,
    records: sector.records,
    detail: sector.detail,
  };
}

/**
 * Périmètre officiel du secteur d'un lycée occitan (fiche établissement).
 *
 * @returns {Promise<{disponible: boolean, shapes: Array, voies: number}>}
 */
export async function secteurLyceeParUai(uai, { signal } = {}) {
  if (!uai) return { disponible: false, shapes: [], voies: 0 };
  const rows = await occitanieLyceeRecordsForUai(uai, { signal });
  const records = normaliseOccitanieRecords(rows);
  if (!records.length) return { disponible: false, shapes: [], voies: 0 };
  let shapes = [];
  try {
    shapes = await occitanieShapesForRecords(records, { signal, cap: 15 });
  } catch {
    /* le périmètre est un plus */
  }
  return { disponible: true, shapes, voies: records.length };
}
