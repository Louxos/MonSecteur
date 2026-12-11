/**
 * MonSecteur — couche cartographique (Leaflet, sans dépendance externe).
 *
 * Leaflet est embarqué dans le dépôt (assets/vendor/leaflet) : aucune
 * requête vers un CDN, le site fonctionne sans réseau supplémentaire.
 * Le fond de carte provient d'OpenStreetMap (ODbL) avec attribution.
 */

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">Contributeurs OpenStreetMap</a>';

/**
 * Fonds de carte, par ordre de préférence. Les serveurs bénévoles
 * OpenStreetMap appliquent une politique d'usage stricte et bloquent
 * (403) des sites entiers : en cas d'échec, on bascule automatiquement
 * vers le fournisseur suivant. Tous rendent des données OpenStreetMap
 * (ODbL) avec attribution.
 */
const TILE_PROVIDERS = [
  {
    // Style clair adapté à l'identité du site ; usage web toléré avec attribution.
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>',
    maxZoom: 20,
    subdomains: 'abcd',
  },
  {
    // Serveurs standard OSM (premier choix historique du projet).
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: TILE_ATTRIBUTION,
    maxZoom: 19,
    subdomains: 'abc',
  },
  {
    // Serveur de l'association OpenStreetMap France.
    url: 'https://tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
    attribution:
      'donn&eacute;es &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, rendu <a href="https://www.openstreetmap.fr/" target="_blank" rel="noopener">OpenStreetMap France</a>',
    maxZoom: 19,
    subdomains: 'abc',
  },
];

const TILE_ERROR_THRESHOLD = 3; // erreurs avant bascule vers le suivant

export function leafletAvailable() {
  return typeof window.L !== 'undefined';
}

function iconFor(kind, label) {
  const cls = `pin pin--${kind}`;
  return window.L.divIcon({
    className: 'monecteur-marker',
    html: `<span class="${cls}"><span>${label}</span></span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
  });
}

/**
 * Crée une carte et renvoie un petit objet de pilotage.
 */
export function createMap(container, { center = [46.6, 2.4], zoom = 12, scrollWheelZoom = false, onTileError } = {}) {
  if (!leafletAvailable()) {
    container.replaceChildren(
      Object.assign(document.createElement('div'), {
        className: 'notice notice--warn',
        textContent: "Le module cartographique n'a pas pu être chargé.",
      }),
    );
    return null;
  }

  const map = window.L.map(container, {
    center,
    zoom,
    scrollWheelZoom,
    zoomControl: true,
    attributionControl: true,
  });

  /* Fond de carte résilient : si un fournisseur échoue (bloc 403, panne),
   * on bascule automatiquement vers le suivant ; le message d'avertissement
   * n'est affiché qu'après épuisement de tous les fournisseurs. */
  let tileLayer = null;
  let tileProviderIndex = 0;
  let tileErrors = 0;

  const showTileWarning = () => {
    if (onTileError) onTileError();
  };

  const addTileLayer = (index) => {
    const provider = TILE_PROVIDERS[index];
    if (!provider) return;
    if (tileLayer) map.removeLayer(tileLayer);
    tileErrors = 0;
    tileLayer = window.L
      .tileLayer(provider.url, {
        attribution: provider.attribution,
        maxZoom: provider.maxZoom,
        subdomains: provider.subdomains,
        crossOrigin: true,
      })
      .on('tileload', () => {
        tileErrors = 0;
      })
      .on('tileerror', () => {
        tileErrors += 1;
        if (tileErrors >= TILE_ERROR_THRESHOLD) {
          if (tileProviderIndex < TILE_PROVIDERS.length - 1) {
            tileProviderIndex += 1;
            addTileLayer(tileProviderIndex);
          } else {
            showTileWarning();
          }
        }
      })
      .addTo(map);
  };
  addTileLayer(tileProviderIndex);

  /* Correctif du rendu grisé : recalcul de la taille après affichage du
   * conteneur (les sections sont dépliées après création). */
  const resize = () => map.invalidateSize();
  setTimeout(resize, 60);
  setTimeout(resize, 350);

  /* Molette : le défilement de la page reste prioritaire (la carte ne le
   * capture pas). Zoom avec Ctrl ou ⌘ + molette — convention des cartes
   * intégrées (Google Maps) — sans oublier double-clic, Maj+glisser, +/−. */
  if (!scrollWheelZoom) {
    let accumulation = 0;
    container.addEventListener(
      'wheel',
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        accumulation += event.deltaY;
        if (Math.abs(accumulation) < 40) return;
        const step = accumulation < 0 ? 1 : -1;
        accumulation = 0;
        const rect = container.getBoundingClientRect();
        const cible = Math.max(2, Math.min(19, map.getZoom() + step));
        map.setZoomAround(
          map.containerPointToLatLng([
            event.clientX - rect.left,
            event.clientY - rect.top,
          ]),
          cible,
        );
      },
      { passive: false },
    );

    const hint = document.createElement('div');
    hint.className = 'map__zoomhint';
    hint.textContent = 'Ctrl + molette pour zoomer';
    container.append(hint);
  }

  const layers = window.L.layerGroup().addTo(map);
  const markers = [];

  function addMarker({ lat, lon, kind = 'other', label = '', title = '', html = '' }) {
    if (typeof lat !== 'number' || typeof lon !== 'number') return null;
    const marker = window.L.marker([lat, lon], {
      icon: iconFor(kind, label),
      title: title || label,
      keyboard: true,
      alt: title || label,
    });
    if (html) marker.bindPopup(html, { maxWidth: 280 });
    marker.addTo(layers);
    markers.push(marker);
    return marker;
  }

  /**
   * Périmètres géographiques officiels (anneaux GeoJSON [lon, lat]).
   * Utilisé pour la carte scolaire publiée par la région académique
   * Occitanie (secteur de lycée réel, non indicatif).
   */
  function addPolygons(rings = []) {
    if (!Array.isArray(rings)) return;
    rings.forEach((ring) => {
      if (!Array.isArray(ring) || ring.length < 3) return;
      window.L
        .polygon(
          ring.map(([lon, lat]) => [lat, lon]),
          { color: '#c8102e', weight: 2, fillOpacity: 0.1, dashArray: '5 6' },
        )
        .addTo(layers);
    });
  }

  function addPolyline(points, { color = '#c8102e', weight = 3, opacity = 0.8, dashArray = '6 6' } = {}) {
    const valid = points.filter((p) => p && typeof p.lat === 'number' && typeof p.lon === 'number');
    if (valid.length < 2) return null;
    const line = window.L.polyline(
      valid.map((p) => [p.lat, p.lon]),
      { color, weight, opacity, dashArray },
    ).addTo(layers);
    return line;
  }

  function fitTo(points, { padding = 40, maxZoom = 17 } = {}) {
    const valid = points.filter((p) => p && typeof p.lat === 'number' && typeof p.lon === 'number');
    if (!valid.length) return;
    if (valid.length === 1) {
      map.setView([valid[0].lat, valid[0].lon], Math.min(maxZoom, 16));
      return;
    }
    map.fitBounds(window.L.latLngBounds(valid.map((p) => [p.lat, p.lon])), {
      padding: [padding, padding],
      maxZoom,
    });
  }

  function setCenter(lat, lon, zoomLevel = 15) {
    map.setView([lat, lon], zoomLevel);
  }

  function invalidateSize() {
    map.invalidateSize();
  }

  function reset() {
    layers.clearLayers();
    markers.length = 0;
  }

  return { map, addMarker, addPolyline, addPolygons, fitTo, setCenter, invalidateSize, reset, layers };
}

/** Contenu HTML d'une fenêtre d'information. */
export function popupContent({ title, meta = '', tag = '', url = '' }) {
  return `<div class="popup__title">${title}</div>${meta ? `<div class="popup__meta">${meta}</div>` : ''}${
    tag ? `<div style="margin-top:.35rem">${tag}</div>` : ''
  }${url ? `<a class="popup__link" href="${url}">Voir la fiche →</a>` : ''}`;
}
