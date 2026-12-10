/**
 * MonSecteur — tracé indicatif des voies d'un secteur officiel.
 *
 * Géocode les voies rattachées à un collège (carte scolaire nationale) et
 * les trace sur la carte. Le tracé est une **représentation indicative** :
 * la seule donnée de référence reste le tronçon de voie officiel.
 *
 * Un couche dédiée est utilisée : retracer le secteur efface le tracé
 * précédent sans toucher aux autres marqueurs.
 */

import { searchAddresses } from './api.js';

const PAUSE_MS = 1100; // respect du débit de la Géoplateforme

/**
 * Trace les voies d'un secteur sur la carte.
 *
 * @param {object} options
 * @param {object} options.mapObj    objet renvoyé par createMap()
 * @param {Array<{street: string}>} options.groups  voies groupées (sector.js)
 * @param {string} options.city      commune des voies
 * @param {number} [options.cap]     nombre maximal de voies géocodées
 * @param {(done: number, total: number) => void} [options.onProgress]
 * @returns {Promise<Array<{lat:number, lon:number, label:string}>>} points tracés
 */
export async function traceSectorStreets({ mapObj, groups, city, cap = 12, onProgress } = {}) {
  if (!mapObj || !Array.isArray(groups) || !groups.length) return [];

  /* Couche dédiée : re-tracer efface le tracé précédent. */
  if (mapObj.sectorLayer) {
    mapObj.map.removeLayer(mapObj.sectorLayer);
  }
  const group = window.L.layerGroup().addTo(mapObj.map);
  mapObj.sectorLayer = group;

  const selected = groups.slice(0, cap);
  const points = [];

  for (let index = 0; index < selected.length; index += 1) {
    const voie = selected[index].street;
    if (onProgress) onProgress(index + 1, selected.length);
    try {
      const results = await searchAddresses(`${voie}, ${city}`, { limit: 1 });
      const hit = results.find((r) => typeof r.lat === 'number');
      if (hit) {
        points.push({ lat: hit.lat, lon: hit.lon, label: voie });
        window.L.marker([hit.lat, hit.lon], {
          icon: window.L.divIcon({
            className: 'monecteur-marker',
            html: '<span class="pin pin--street"><span>·</span></span>',
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          }),
          title: voie,
        }).addTo(group);
      }
    } catch {
      /* une voie non géocodée n'interrompt pas le tracé */
    }
    if (index < selected.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
  }

  if (points.length >= 2) {
    window.L.polyline(
      points.map((p) => [p.lat, p.lon]),
      { color: '#c8102e', weight: 3, opacity: 0.85, dashArray: '7 7' },
    ).addTo(group);
  }

  if (onProgress) onProgress(selected.length, selected.length);
  return points;
}
