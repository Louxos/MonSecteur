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
