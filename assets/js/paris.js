/**
 * MonSecteur — sectorisation scolaire de la Ville de Paris.
 *
 * La Direction des Affaires Scolaires (DASCO) publie sur opendata.paris.fr
 * les secteurs scolaires parisiens sous licence ODbL : collèges, écoles
 * élémentaires et écoles maternelles, avec leur périmètre géographique
 * (geo_shape). La sectorisation parisienne est zonale (polygones), pas
 * voie par voie : on localise l'adresse par un point-dans-polygone.
 *
 * Méthode : pré-filtre serveur `within_distance` (peu d'enregistrements),
 * puis décision exacte côté client par point-dans-polygone — l'adresse
 * n'est jamais envoyée au serveur qu'en coordonnées arrondies du point
 * géocodé (aucune donnée personnelle).
 */

import { parisSecteursProches } from './api.js';

/** Code INSEE de la commune de Paris. */
export const PARIS_INSEE = '75056';

/** L'adresse est-elle à Paris ? */
export function isParis(address) {
  return String(address?.citycode || '') === PARIS_INSEE;
}

/**
 * Point dans un anneau fermé [[lon, lat], …] — lancer de rayon.
 */
export function pointInRing(lon, lat, ring) {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi === yj) continue;
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function polygonContains(coordinates, lon, lat) {
  const [exterior, ...holes] = coordinates || [];
  if (!Array.isArray(exterior) || exterior.length < 4) return false;
  if (!pointInRing(lon, lat, exterior)) return false;
  return !holes.some((hole) => pointInRing(lon, lat, hole));
}

/** GeoJSON Polygon/MultiPolygon/Feature contient-il le point ? */
export function geometryContainsPoint(geometry, lon, lat) {
  if (!geometry) return false;
  const geo = geometry.type === 'Feature' ? geometry.geometry : geometry;
  if (!geo) return false;
  if (geo.type === 'Polygon') return polygonContains(geo.coordinates, lon, lat);
  if (geo.type === 'MultiPolygon') {
    return (geo.coordinates || []).some((poly) => polygonContains(poly, lon, lat));
  }
  return false;
}

/** Anneaux extérieurs d'une géométrie GeoJSON (pour le tracé carte). */
export function ringsOfGeometry(geometry) {
  const geo = geometry?.type === 'Feature' ? geometry.geometry : geometry;
  if (!geo) return [];
  const polygons =
    geo.type === 'MultiPolygon' ? geo.coordinates : geo.type === 'Polygon' ? [geo.coordinates] : [];
  return polygons
    .map((poly) => poly?.[0])
    .filter((ring) => Array.isArray(ring) && ring.length >= 3);
}

/** Dernière année scolaire présente parmi les enregistrements. */
export function latestYearRecords(records) {
  const years = (records || [])
    .map((r) => String(r.annee_scol || ''))
    .filter(Boolean)
    .sort();
  const latest = years[years.length - 1] || '';
  return latest ? (records || []).filter((r) => String(r.annee_scol) === latest) : [];
}

/** Normalise un nom d'établissement Paris ↔ Annuaire pour l'appariement. */
export function normaliseNomParis(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(
      /\b(ECOLES?|ELEMENTAIRES?|MATERNELLES?|ELEM|MAT|PRIMAIRES?|PUBLIQUES?|PRIVEES?|COLLEGE|LYCEE|GROUPE|SCOLAIRE)\b/g,
      ' ',
    )
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

/** Retrouve la carte de l'Annuaire correspondant à un libellé DASCO. */
export function matchEcoleCard(list, etabNom) {
  const target = normaliseNomParis(etabNom);
  if (!target) return null;
  return (
    (list || []).find((school) => {
      const nom = normaliseNomParis(school.nom);
      return nom && (nom === target || nom.includes(target) || target.includes(nom));
    }) || null
  );
}

/**
 * Décision exacte : quels secteurs (avec forme géographique) contiennent
 * le point ? Renvoie les secteurs retenus et la liste d'établissements.
 */
export function matchParisRecords(records, lon, lat) {
  const matches = (records || []).filter((r) => geometryContainsPoint(r.geo_shape, lon, lat));
  const etablissements = [];
  for (const record of matches) {
    for (const key of ['lib_etab_1', 'lib_etab_2', 'lib_etab_3', 'lib_etab_4']) {
      const nom = record[key];
      if (nom && !etablissements.some((e) => e.nom === nom)) {
        etablissements.push({ nom, adresse: record.adr_etab_1 || '' });
      }
    }
  }
  return { matches, etablissements };
}

/**
 * Secteur parisien d'un type donné pour l'adresse (point).
 *
 * @param {'college'|'elementaire'|'maternelle'} type
 * @returns {Promise<{disponible: boolean, motif?: string,
 *   status?: 'confirmed'|'ambiguous'|'not_found',
 *   etablissements?: Array<{nom: string, adresse: string}>,
 *   shapes?: Array, annee?: string}>}
 */
export async function secteurParis(type, address, { signal } = {}) {
  const lon = address?.lon;
  const lat = address?.lat;
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return { disponible: false };

  const rows = await parisSecteursProches(type, lon, lat, { signal, shapes: false });
  if (!rows.length) return { disponible: false, motif: 'aucune_donnee' };

  const latest = latestYearRecords(rows);
  const annee = latest[0]?.annee_scol || '';
  if (!annee) return { disponible: false, motif: 'annee_inconnue' };

  const shaped = await parisSecteursProches(type, lon, lat, { signal, shapes: true, year: annee });
  const { matches, etablissements } = matchParisRecords(shaped, lon, lat);
  const shapes = [];
  matches.forEach((record) => {
    ringsOfGeometry(record.geo_shape).forEach((ring) => shapes.push(ring));
  });
  const status =
    etablissements.length === 1
      ? 'confirmed'
      : etablissements.length > 1
        ? 'ambiguous'
        : 'not_found';
  return { disponible: true, status, etablissements, shapes, annee };
}
