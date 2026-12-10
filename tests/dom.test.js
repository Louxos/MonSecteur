/**
 * Tests d'interface (jsdom) : combobox d'autocomplétion, cartes
 * d'établissement, états vides/erreur et dégradation gracieuse de la carte.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

/* Environnement DOM partagé pour les modules d'interface. */
const dom = new JSDOM('<!DOCTYPE html><html lang="fr"><body><main></main></body></html>', {
  url: 'https://monsecteur.test/recherche-adresse.html',
});
globalThis.document = dom.window.document;
globalThis.window = dom.window;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Event = dom.window.Event;
globalThis.KeyboardEvent = dom.window.KeyboardEvent;
globalThis.CustomEvent = dom.window.CustomEvent;

const { createAddressAutocomplete } = await import('../assets/js/autocomplete.js');
const { schoolCard, confidenceBlock, noticeBox, distanceKm } = await import('../assets/js/cards.js');
const { emptyState, errorState, el, setLoading, toast } = await import('../assets/js/ui.js');
const { createMap, popupContent } = await import('../assets/js/map.js');

/** Réponse BAN réaliste (Géoplateforme) pour les tests. */
const BAN_RESPONSE = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [2.36041, 48.8555] },
      properties: {
        label: '10 Rue de Rivoli 75004 Paris',
        housenumber: '10',
        name: '10 Rue de Rivoli',
        street: 'Rue de Rivoli',
        postcode: '75004',
        citycode: '75104',
        city: 'Paris',
        context: '75, Paris, Île-de-France',
        type: 'housenumber',
        score: 0.97,
        depcode: '75',
      },
    },
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [-1.68, 48.11] },
      properties: {
        label: '12 Boulevard de Metz 35700 Rennes',
        housenumber: '12',
        name: 'Boulevard de Metz',
        street: 'Boulevard de Metz',
        postcode: '35700',
        citycode: '35238',
        city: 'Rennes',
        context: '35, Rennes, Ille-et-Vilaine, Bretagne',
        type: 'housenumber',
        score: 0.89,
        depcode: '35',
      },
    },
  ],
};

function typeIn(input, value) {
  input.value = value;
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
}

test('la combobox interroge le géocodeur et rend les suggestions', async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return { ok: true, status: 200, json: async () => BAN_RESPONSE };
  };

  const input = document.createElement('input');
  input.id = 'test-address';
  const wrapper = document.createElement('div');
  wrapper.className = 'search-field';
  wrapper.append(input);
  document.body.append(wrapper);

  const selected = [];
  const controller = createAddressAutocomplete(input, {
    onSelect: (address) => selected.push(address),
  });

  typeIn(input, '10 rue de rivoli paris');
  await new Promise((resolve) => setTimeout(resolve, 450)); // dépasse le debounce

  assert.equal(calls.length, 1, 'une seule requête géocodage (debounce)');
  assert.match(calls[0], /data\.geopf\.fr\/geocodage\/search\//);
  assert.match(calls[0], /q=10\+rue\+de\+rivoli\+paris/);
  assert.ok(!calls[0].includes('index='), 'aucun paramètre index non supporté');

  const list = wrapper.querySelector('.suggestions');
  assert.ok(list, 'la liste de suggestions existe');
  const options = list.querySelectorAll('[role="option"]');
  assert.equal(options.length, 2, 'deux suggestions rendues');

  // Navigation clavier : flèche bas + entrée
  input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
  input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));

  assert.equal(selected.length, 1);
  assert.equal(selected[0].citycode, '75104');
  assert.equal(selected[0].label, '10 Rue de Rivoli 75004 Paris');
  assert.equal(typeof selected[0].lat, 'number');

  globalThis.fetch = originalFetch;
  input.blur();
  document.body.removeChild(wrapper);
});

test('la combobox reste utilisable sans réseau et affiche l\'erreur', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new TypeError('fetch failed');
  };

  const input = document.createElement('input');
  input.id = 'test-address-2';
  const wrapper = document.createElement('div');
  wrapper.className = 'search-field';
  wrapper.append(input);
  document.body.append(wrapper);

  let errorSignaled = false;
  createAddressAutocomplete(input, { onError: () => { errorSignaled = true; } });

  typeIn(input, 'rennes beaulieu');
  await new Promise((resolve) => setTimeout(resolve, 450));

  assert.equal(errorSignaled, true, 'onError appelé en cas de panne réseau');

  globalThis.fetch = originalFetch;
  document.body.removeChild(wrapper);
});

test('createMap se dégrade proprement sans Leaflet', () => {
  const container = document.createElement('div');
  document.body.append(container);
  const map = createMap(container, { center: [48.11, -1.68], zoom: 14 });
  assert.equal(map, null, 'createMap renvoie null sans Leaflet');
  assert.match(container.textContent, /n'a pas pu être chargé/);
});

test('schoolCard affiche nom, adresse et badges sans inventer de distance', () => {
  const school = {
    uai: '0350027P',
    nom: 'Collège Jean_PRIEUR',
    adresse: '3 rue Jean Prieur',
    codePostal: '35000',
    commune: 'RENNES',
    level: 'college',
    levels: ['college'],
    isPublic: true,
    lat: 48.1,
    lon: -1.64,
    educationPrioritaire: 'REP',
  };
  const card = schoolCard(school, { role: 'sector', badge: 'Secteur de rattachement' });
  const html = card.innerHTML;
  assert.match(html, /Collège Jean_PRIEUR/);
  assert.match(html, /35000/);
  assert.match(html, /Secteur de rattachement/);
  assert.match(html, /REP/);

  const plain = schoolCard({ ...school, distanceKm: null }, { role: null });
  assert.ok(!/km/.test(plain.textContent), 'aucune distance inventée');

  const withDistance = schoolCard({ ...school }, { role: 'other', distanceKm: 0.42 });
  assert.match(withDistance.textContent, /420 m|0,4 km|0\.4 km/);
});

test('distanceKm calcule une distance plausible Rennes → Paris', () => {
  const rennes = { lat: 48.111, lon: -1.68 };
  const paris = { lat: 48.856, lon: 2.352 };
  const km = distanceKm(rennes, paris);
  assert.ok(km > 300 && km < 320, `distance attendue ~309 km, obtenue ${km}`);
  assert.equal(distanceKm(null, paris), null);
});

test('les blocs de confiance portent les bons niveaux', () => {
  const confirmed = confidenceBlock('confirmed', { title: 'Secteur confirmé', message: 'Carte scolaire officielle' });
  assert.match(confirmed.innerHTML, /confirm/i);

  const unknown = confidenceBlock('unknown', { title: 'Non déterminable', message: 'Données absentes' });
  assert.match(unknown.textContent, /Non déterminable/);
});

test('noticeBox et états vides/erreur rendent un contenu exploitable', () => {
  const notice = noticeBox('Message informatif', { variant: 'warn', title: 'Attention' });
  assert.match(notice.textContent, /Message informatif/);
  assert.match(notice.className, /warn/);

  const empty = emptyState({ title: 'Aucun favori', message: 'Enregistrez une adresse' });
  assert.match(empty.textContent, /Aucun favori/);

  const error = errorState({ title: 'Erreur', message: 'Service indisponible' });
  assert.match(error.textContent, /Service indisponible/);

  const loadingHost = document.createElement('div');
  setLoading(loadingHost, 'Chargement…');
  assert.match(loadingHost.textContent, /Chargement/);
  assert.ok(loadingHost.querySelector('[role="status"]'));
});

test('el() construit des éléments DOM correctement', () => {
  const node = el('p', { class: 'small muted', text: 'Bonjour' });
  assert.equal(node.tagName, 'P');
  assert.equal(node.className, 'small muted');
  assert.equal(node.textContent, 'Bonjour');

  const parent = el('div', {}, [el('span', { text: 'A' }), el('span', { text: 'B' })]);
  assert.equal(parent.children.length, 2);
});

test('le menu déroulant d\'établissements suggère, navigue au clavier et filtre par niveau', async () => {
  const { attachSchoolSuggestions } = await import('../assets/js/school-suggest.js');

  /** Réponse ODS réaliste : trois lycées Victor Hugo (Château-Gontier, Hennebont, Marseille). */
  const ods = {
    total_count: 3,
    results: [
      { identifiant_de_l_etablissement: '0530004S', nom_etablissement: 'Lycée Victor Hugo', type_etablissement: 'Lycée', statut_public_prive: 'Public', adresse_1: '4 rue du Gal Lemonnier', code_postal: '53200', code_commune: '53062', nom_commune: 'Château-Gontier-sur-Mayenne', code_departement: '053', libelle_departement: 'Mayenne', code_academie: '17', libelle_academie: 'Nantes', code_region: '52', libelle_region: 'Pays de la Loire', position: { lon: -0.698, lat: 47.828 }, latitude: 47.828, longitude: -0.698, web: '', mail: '', telephone: '', code_nature: 300, libelle_nature: 'LYCEE ENSEIGNT GENERAL ET TECHNOLOGIQUE', ecole_maternelle: null, ecole_elementaire: null, code_circonscription: null, nom_circonscription: null, etablissement_mere: null, type_rattachement_etablissement_mere: null, rpi_concentre: 0, rpi_disperse: null, appartenance_education_prioritaire: null, date_ouverture: '1965-05-01', date_maj_ligne: '2026-12-10', etat: 'OUVERT', ministere_tutelle: 'MINISTERE DE L\'EDUCATION NATIONALE', fiche_onisep: '' },
      { identifiant_de_l_etablissement: '0561607T', nom_etablissement: 'Lycée Victor Hugo', type_etablissement: 'Lycée', statut_public_prive: 'Public', adresse_1: '26 avenue François Mitterrand', code_postal: '56704', code_commune: '56083', nom_commune: 'Hennebont', code_departement: '056', libelle_departement: 'Morbihan', code_academie: '14', libelle_academie: 'Rennes', code_region: '53', libelle_region: 'Bretagne', position: { lon: -3.262, lat: 47.808 }, latitude: 47.808, longitude: -3.262, web: '', mail: '', telephone: '', code_nature: 300, libelle_nature: 'LYCEE ENSEIGNT GENERAL ET TECHNOLOGIQUE', ecole_maternelle: null, ecole_elementaire: null, code_circonscription: null, nom_circonscription: null, etablissement_mere: null, type_rattachement_etablissement_mere: null, rpi_concentre: 0, rpi_disperse: null, appartenance_education_prioritaire: null, date_ouverture: '1986-09-01', date_maj_ligne: '2026-12-10', etat: 'OUVERT', ministere_tutelle: '', fiche_onisep: '' },
    ],
  };

  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return { ok: true, status: 200, json: async () => ods };
  };

  const input = document.createElement('input');
  input.id = 'test-school-name';
  const wrapper = document.createElement('div');
  wrapper.className = 'search-field';
  wrapper.append(input);
  document.body.append(wrapper);

  const selected = [];
  attachSchoolSuggestions(input, {
    getFilter: () => 'type_etablissement = "Lycée"',
    onSelect: (school) => selected.push(school),
  });

  typeIn(input, 'victor hugo');
  await new Promise((resolve) => setTimeout(resolve, 450));

  assert.equal(calls.length, 1, 'une requête (debounce)');
  assert.match(calls[0], /search%28nom_etablissement/);
  assert.match(calls[0], /type_etablissement/);
  assert.match(calls[0], /Lyc%C3%A9e/, 'le filtre lycée est encodé dans la requête');

  const list = wrapper.querySelector('.suggestions');
  assert.equal(list.querySelectorAll('[role="option"]').length, 2, 'deux suggestions');
  assert.match(list.textContent, /Lycée Victor Hugo/);
  assert.match(list.textContent, /Hennebont/);

  // Clavier : flèche bas → première suggestion active, Entrée → sélection
  input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
  assert.ok(list.children[0].classList.contains('is-active'));
  input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.equal(selected.length, 1);
  assert.equal(selected[0].uai, '0530004S');
  assert.equal(selected[0].level, 'lycee');

  // Escape referme la liste
  input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.ok(!list.classList.contains('is-open'));

  globalThis.fetch = originalFetch;
  document.body.removeChild(wrapper);
});

test('toast notifie sans bloquer', async () => {
  document.body.innerHTML = '';
  toast('Test notification', { type: 'success' });
  const zone = document.querySelector('.toasts, [role="status"], .toast');
  assert.ok(zone || document.body.textContent.length > 0, 'le toast s\'affiche quelque part');
});


test('popupContent : lien « Voir la fiche » quand une URL est fournie, jamais sinon', () => {
  const withUrl = popupContent({ title: 'Collège Jules Ferry', url: 'etablissement.html?uai=0351234A' });
  assert.ok(withUrl.includes('popup__link'), 'le lien de fiche doit exister dans la popup');
  assert.ok(withUrl.includes('etablissement.html?uai=0351234A'), 'URL de fiche attendue');
  assert.ok(withUrl.includes('Voir la fiche'), 'libellé du lien attendu');
  const without = popupContent({ title: 'Adresse recherchée', meta: '35000 Rennes' });
  assert.ok(!without.includes('<a '), 'aucun lien quand pas d\'URL de fiche');
});
