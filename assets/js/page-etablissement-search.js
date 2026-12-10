/**
 * MonSecteur — page « Recherche par établissement ».
 */

import { searchSchools } from './api.js';
import { createMap, popupContent } from './map.js';
import { LEVELS, SOURCES } from './config.js';
import { el, escapeHtml, toast, setLoading, emptyState, errorState, icons } from './ui.js';
import { schoolCard, sourceNote } from './cards.js';

/** Filtres ODS correspondant aux quatre niveaux proposés. */
const TYPE_FILTERS = {
  maternelle: 'ecole_maternelle = 1',
  elementaire: 'ecole_elementaire = 1',
  college: 'type_etablissement = "Collège"',
  lycee: 'type_etablissement = "Lycée"',
};

let map = null;

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('school-form');
  const nameInput = document.getElementById('school-name');
  const typeSelect = document.getElementById('school-type');
  const results = document.getElementById('school-results');
  const mapSection = document.getElementById('school-map-section');
  const mapBar = document.getElementById('school-map-bar');

  if (!form) return;

  const params = new URLSearchParams(window.location.search);
  if (params.get('nom')) nameInput.value = params.get('nom');
  if (params.get('type')) typeSelect.value = params.get('type');

  const run = () => {
    const query = nameInput.value.trim();
    const type = typeSelect.value;
    if (query.length < 2) {
      toast('Saisissez au moins deux caractères du nom de l’établissement.', { type: 'error' });
      nameInput.focus();
      return;
    }
    setLoading(results, 'Recherche dans l’Annuaire de l’Éducation nationale…', 4);
    searchSchools(query, { filter: type ? typeFilterValue(type) : '', limit: 50 })
      .then((schools) => {
        const filtered = type ? schools.filter((s) => matchesLevel(s, type)) : schools;
        renderResults(filtered, query, type);
        renderMap(filtered, mapBar);
        mapSection.hidden = false;
        window.history.replaceState(
          {},
          '',
          `recherche-etablissement.html?${new URLSearchParams({ nom: query, type }).toString()}`,
        );
        pushHistorique({
          id: 'etablissement-recherche',
          type: 'etablissement',
          label: query,
          subtitle: levelLabelForHistory(type),
          url: `recherche-etablissement.html?${new URLSearchParams({ nom: query, type }).toString()}`,
          meta: { query, type },
        });
      })
      .catch((error) => {
        results.replaceChildren(
          errorState({
            title: 'Recherche impossible',
            message: error.message,
            onRetry: run,
          }),
        );
      });
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run();
  });

  typeSelect.addEventListener('change', () => {
    if (nameInput.value.trim().length >= 2) run();
  });

  if (nameInput.value.trim().length >= 2) run();
});

/** Traduit le niveau choisi en filtre applicable aux données de l'annuaire. */
function typeFilterValue(type) {
  return TYPE_FILTERS[type] ? type : '';
}

/** Vérifie qu'un établissement correspond au niveau demandé. */
function matchesLevel(school, type) {
  return (school.levels || [school.level]).includes(type);
}

/** Libellé du niveau choisi, pour l'historique local. */
function levelLabelForHistory(type) {
  return type && LEVELS[type] ? LEVELS[type].label : '';
}

function renderResults(schools, query, type) {
  const container = el('div');
  const levelLabel = type ? LEVELS[type]?.label || '' : '';

  if (!schools.length) {
    container.append(
      emptyState({
        title: 'Aucun établissement trouvé',
        message: `Aucune correspondance pour « ${query} »${
          levelLabel ? ` dans la catégorie ${levelLabel.toLowerCase()}` : ''
        }. Essayez une autre orthographe, ou retirez le filtre de type.`,
        icon: icons.school,
      }),
    );
    document.getElementById('school-results').replaceChildren(container);
    return;
  }

  container.append(
    el('p', {
      class: 'small muted',
      text: `${schools.length} établissement${schools.length > 1 ? 's' : ''} trouvé${
        schools.length > 1 ? 's' : ''
      }${levelLabel ? ` — ${levelLabel.toLowerCase()}` : ''}.`,
    }),
  );

  const list = el('div');
  schools.forEach((school) => {
    list.append(schoolCard(school, { role: null }));
  });
  container.append(list);

  container.append(
    sourceNote([
      `${SOURCES.annuaire.name} — ${SOURCES.annuaire.provider}. Licence : ${SOURCES.annuaire.licence}.`,
    ]),
  );

  document.getElementById('school-results').replaceChildren(container);
}

function renderMap(schools, mapBar) {
  const canvas = document.getElementById('school-map');
  const points = schools.filter((s) => typeof s.lat === 'number');
  if (!canvas || !points.length) return;

  if (!map) {
    map = createMap(canvas, { center: [46.6, 2.4], zoom: 6 });
  }
  map.reset();

  points.forEach((school) => {
    map.addMarker({
      lat: school.lat,
      lon: school.lon,
      kind: 'other',
      label: '',
      title: school.nom,
      html: popupContent({
        title: school.nom,
        meta: [school.adresse, school.codePostal, school.commune].filter(Boolean).join(', '),
        tag: `<span class="tag">${escapeHtml(LEVELS[school.level]?.label || 'Établissement')}</span>`,
      }),
    });
  });
  map.fitTo(points, { padding: 40, maxZoom: 13 });

  if (mapBar) {
    mapBar.replaceChildren(
      el('span', { text: `${points.length} établissement(s) localisé(s)` }),
      el('span', { text: '© OpenStreetMap' }),
    );
  }
}
