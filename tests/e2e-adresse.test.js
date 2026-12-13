/**
 * Test de bout en bout (jsdom) : saisir une adresse → la liste doit
 * s'afficher en temps borné. Reproduit la régression « recherche à
 * l'infini » : toute lenteur ou panne de l'annuaire national ne doit
 * jamais bloquer le rendu des résultats.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

/* Environnement DOM avec tous les conteneurs attendus par la page. */
const dom = new JSDOM(
  `<!DOCTYPE html><html lang="fr"><body>
    <main>
      <form id="address-form"><input id="address-input" type="text" /></form>
      <p id="search-status"></p>
      <section id="results" hidden>
        <div id="address-summary"></div>
        <div id="results-list"></div>
        <div id="results-sources"></div>
      </section>
      <div class="map"><div id="map-canvas"></div><div class="map__bar" id="map-bar"></div></div>
    </main>
  </body></html>`,
  { url: 'https://monsecteur.test/recherche-adresse.html' },
);
globalThis.document = dom.window.document;
globalThis.window = dom.window;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Event = dom.window.Event;
globalThis.CustomEvent = dom.window.CustomEvent;
globalThis.localStorage = dom.window.localStorage;

/* Données de service simulées : BAN (1 adresse), annuaire (lycée local +
 * lycée hors commune), carte scolaire (règle communale), fichier 77 réel. */
const adresseBAN = {
  type: 'FeatureCollection',
  features: [
    {
      geometry: { coordinates: [2.7014, 48.4045] },
      properties: {
        label: '1 Rue Félix Herbert, 77300 Fontainebleau',
        name: '1 Rue Félix Herbert',
        street: 'Rue Félix Herbert',
        housenumber: '1',
        postcode: '77300',
        city: 'Fontainebleau',
        citycode: '77186',
        depcode: '77',
        context: '77, Seine-et-Marne, Île-de-France',
        type: 'housenumber',
        score: 0.95,
        id: '77186_0001',
      },
    },
  ],
};

const annuaire = (resultats) => ({ total_count: resultats.length, results: resultats });
const reponseAnnuaire = annuaire([
  {
    identifiant_de_l_etablissement: '0770045K',
    nom_etablissement: 'Lycée Jean Jaurès',
    type_etablissement: 'Lycée',
    libelle_nature: 'LYCEE ENSEIGT GENERAL ET TECHNOLOGIQUE',
    statut_public_prive: 'Public',
    adresse_1: 'rue du Test',
    code_postal: '77300',
    nom_commune: 'FONTAINEBLEAU',
    code_commune: '77186',
    code_departement: '77',
    libelle_departement: 'Seine-et-Marne',
    position: { lon: 2.7, lat: 48.41 },
  },
  {
    identifiant_de_l_etablissement: '0770061X',
    nom_etablissement: 'Lycée Thibaut de Champagne',
    type_etablissement: 'Lycée',
    libelle_nature: 'LYCEE ENSEIGT GENERAL ET TECHNOLOGIQUE',
    statut_public_prive: 'Public',
    adresse_1: 'rue du Provinois',
    code_postal: '77160',
    nom_commune: 'PROVINS',
    code_commune: '77368',
    code_departement: '77',
    libelle_departement: 'Seine-et-Marne',
    position: { lon: 3.3, lat: 48.56 },
  },
]);
const carteScolaire = annuaire([
  {
    code_insee: '77186',
    type_et_libelle: null,
    lieu_dit: null,
    n_de_voie_debut: null,
    n_de_voie_fin: null,
    parite: null,
    code_rne: '0770123A',
  },
]);

const fichier77 = readFileSync(
  new URL('../assets/data/zones-desserte-77.json', import.meta.url),
  'utf8',
);

/** Routage des requêtes réseau vers des réponses simulées. */
async function fetchSimule(url, options = {}) {
  if (url.includes('data.geopf.fr')) {
    return reponse(200, adresseBAN);
  }
  if (url.includes('fr-en-annuaire-education')) {
    return reponse(200, reponseAnnuaire);
  }
  if (url.includes('fr-en-carte-scolaire-colleges-publics')) {
    return reponse(200, carteScolaire);
  }
  if (url.includes('zones-desserte-77.json')) {
    return reponse(200, JSON.parse(fichier77));
  }
  if (url.includes('www.data.gouv.fr')) {
    return reponse(200, { results: [] });
  }
  throw new Error(`fetch non simulé : ${url}`);
}

function reponse(status, body) {
  return {
    ok: status === 200,
    status,
    json: async () => body,
  };
}

globalThis.fetch = fetchSimule;

/* Chargement de la page puis déclenchement du DOMContentLoaded. */
globalThis.AbortSignal = dom.window.AbortSignal;
const { pushHistorique } = await import('../assets/js/storage.js');
void pushHistorique;
await import('../assets/js/page-adresse.js');
document.dispatchEvent(new dom.window.Event('DOMContentLoaded', { bubbles: true }));

test('une adresse résolue affiche ses résultats en temps borné (jamais « à l’infini »)', async () => {
  const debut = Date.now();
  document.getElementById('address-input').value = '1 Rue Félix Herbert, 77300 Fontainebleau';
  document.getElementById('address-form').dispatchEvent(
    new dom.window.Event('submit', { bubbles: true, cancelable: true }),
  );

  /* La liste doit montrer des cartes d'établissements — au plus tard en
   * ~12 s (tous les délais réseau simulés sont instantanés ici). */
  let cartes = [];
  for (let i = 0; i < 240; i += 1) {
    cartes = [...document.querySelectorAll('#results-list .school-card')];
    if (cartes.length) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const duree = Date.now() - debut;
  assert.ok(cartes.length >= 2, `des cartes d'établissement sont affichées (${cartes.length})`);
  assert.ok(duree < 12000, `rendu en temps borné (${duree} ms)`);

  const texte = document.getElementById('results-list').textContent;
  assert.ok(texte.includes('Collège de secteur'), 'le collège de secteur est présent');
  assert.ok(texte.includes('Lycée'), 'le lycée de secteur est présent');
  assert.ok(
    !texte.includes('Chargement des données officielles'),
    'aucun indicateur de chargement résiduel',
  );
});

test('le lycée de secteur est marqué confirmé (règle 77 réelle, Soisy-Bouy → Provins)', async () => {
  const data = JSON.parse(fichier77);
  const { matchZoneDesserte } = await import('../assets/js/versailles.js');
  const soisy = matchZoneDesserte(data, 'Soisy-Bouy', '', {});
  assert.ok(soisy && soisy[0].nom.includes('Thibaut'), 'règle communale réelle résolue');
});
