/**
 * Tests de la couche données (api.js) et de la configuration (config.js).
 *
 * Les fixtures d'établissements reprennent la structure réelle des jeux
 * « fr-en-annuaire-education » et « fr-en-carte-scolaire-colleges-publics ».
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { detectLevel, detectLevels, ApiError, odsUrl, schoolTypeFilter, odsPageUrl, filterSectorDatasets, localSectorSearchUrl } from '../assets/js/api.js';
import { SOURCES, LEVELS, RELIABILITY, STORAGE_KEYS, MAX_HISTORIQUE, SECTEUR_FIELDS } from '../assets/js/config.js';

test('detectLevel identifie les quatre niveaux', () => {
  assert.equal(detectLevel({ type: 'Collège', nature: 'COLLEGE' }), 'college');
  assert.equal(detectLevel({ type: 'Lycée', nature: 'LYCEE POLYVALENT' }), 'lycee');
  assert.equal(detectLevel({ type: 'École', nature: 'ECOLE MATERNELLE', ecoleMaternelle: 1 }), 'maternelle');
  assert.equal(detectLevel({ type: 'École', nature: 'ECOLE DE NIVEAU ELEMENTAIRE', ecoleElementaire: 1 }), 'elementaire');
});

test('detectLevel utilise le code nature en secours', () => {
  assert.equal(detectLevel({ type: '', nature: '', codeNature: 340 }), 'college');
  assert.equal(detectLevel({ type: '', nature: '', codeNature: 101 }), 'maternelle');
  assert.equal(detectLevel({ type: '', nature: '', codeNature: 151 }), 'elementaire');
});

test('detectLevels renvoie les deux niveaux d\'une école primaire', () => {
  const levels = detectLevels({ type: 'École', nature: 'ECOLE PRIMAIRE', ecoleMaternelle: 1, ecoleElementaire: 1 });
  assert.deepEqual(levels, ['maternelle', 'elementaire']);
});

test('detectLevel ne confond pas un établissement inconnu', () => {
  assert.equal(detectLevel({ type: '', nature: '', codeNature: null }), null);
});

test('odsUrl construit une URL d\'API valide', () => {
  const url = new URL(odsUrl('fr-en-annuaire-education', { where: 'code_commune="35238"', limit: 20 }));
  assert.equal(url.origin + url.pathname, 'https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-annuaire-education/records');
  assert.equal(url.searchParams.get('where'), 'code_commune="35238"');
  assert.equal(url.searchParams.get('limit'), '20');
});

test('odsUrl ignore les paramètres vides', () => {
  const url = new URL(odsUrl('x', { where: '', limit: null, facet: 'statut' }));
  assert.ok(url.searchParams.has('facet'));
  assert.ok(!url.searchParams.has('where'));
  assert.ok(!url.searchParams.has('limit'));
});

test('l\'URL de la carte scolaire cible le code INSEE de la commune', () => {
  // reproduit la requête de sectorRecordsForCommune()
  const url = new URL(odsUrl(SOURCES.carteScolaire.dataset, {
    where: 'code_insee="35238"',
    select: SECTEUR_FIELDS,
    limit: 1000,
  }));
  assert.equal(url.pathname.endsWith('fr-en-carte-scolaire-colleges-publics/records'), true);
  assert.equal(url.searchParams.get('where'), 'code_insee="35238"');
  assert.match(url.searchParams.get('select'), /code_rne/);
  assert.match(url.searchParams.get('select'), /type_et_libelle/);
});

test('schoolTypeFilter produit les conditions ODSQL des quatre niveaux', () => {
  assert.equal(schoolTypeFilter('maternelle'), 'ecole_maternelle = 1');
  assert.equal(schoolTypeFilter('elementaire'), 'ecole_elementaire = 1');
  assert.equal(schoolTypeFilter('college'), 'type_etablissement = "Collège"');
  assert.equal(schoolTypeFilter('lycee'), 'type_etablissement = "Lycée"');
  assert.equal(schoolTypeFilter(''), '');
  assert.equal(schoolTypeFilter('inexistant'), '');
});

test('odsPageUrl respecte le plafond de 100 résultats et pagine par offset', () => {
  const url = new URL(odsPageUrl('fr-en-carte-scolaire-colleges-publics', { where: 'code_insee="35238"' }, 2300));
  assert.equal(url.searchParams.get('limit'), '100');
  assert.equal(url.searchParams.get('offset'), '2300');
});

test('filterSectorDatasets ne garde que les jeux de sectorisation scolaire', () => {
  const rows = [
    { title: 'Sectorisation scolaire - maternelles et élémentaires Anglet', page: 'https://www.data.gouv.fr/datasets/x', organization: { name: 'Mairie d\'Anglet', badges: [{ kind: 'certified' }] }, license: 'lov2' },
    { title: 'Pistes cyclables 2024', page: 'https://www.data.gouv.fr/datasets/y', organization: { name: 'Autre' } },
    { title: 'Carte scolaire des collèges publics', page: 'https://www.data.gouv.fr/datasets/z' },
    { title: 'Sectorisation (archive supprimée)', page: 'https://www.data.gouv.fr/datasets/k', deleted: '2026-01-01' },
    { title: null },
    { title: 'Sectorisation périmètre scolaire — Ville de Meudon', page: 'https://www.data.gouv.fr/datasets/m', deleted: '2026-01-01' },
  ];
  const kept = filterSectorDatasets(rows);
  assert.equal(kept.length, 2); // Anglet + carte scolaire ; la piste cyclable et la supprimée sortent
  assert.equal(kept[0].organisation, 'Mairie d\'Anglet');
  assert.equal(kept[0].certifie, true);
  assert.equal(kept[0].licence, 'lov2');
});

test('localSectorSearchUrl pointe vers la recherche officielle data.gouv', () => {
  const url = new URL(localSectorSearchUrl('Rennes'));
  assert.equal(url.origin + url.pathname, 'https://www.data.gouv.fr/fr/search/');
  assert.equal(url.searchParams.get('q'), 'sectorisation Rennes');
});

test('ApiError porte un type d\'erreur', () => {
  const error = new ApiError('réseau indisponible', { kind: 'network' });
  assert.equal(error instanceof Error, true);
  assert.equal(error.kind, 'network');
});

test('la configuration expose les sources officielles attendues', () => {
  assert.ok(SOURCES.geopf.url.startsWith('https://data.geopf.fr/'));
  assert.equal(SOURCES.annuaire.dataset, 'fr-en-annuaire-education');
  assert.equal(SOURCES.carteScolaire.dataset, 'fr-en-carte-scolaire-colleges-publics');
  assert.match(SOURCES.annuaire.licence, /Ouverte/);
  assert.match(SOURCES.carteScolaire.licence, /Ouverte/);
});

test('les niveaux de confiance sont les trois états réglementaires', () => {
  assert.deepEqual(Object.keys(RELIABILITY).sort(), ['confirmed', 'partial', 'unknown']);
  for (const [key, value] of Object.entries(LEVELS)) {
    assert.ok(value.label, `label manquant pour ${key}`);
  }
});

test('les clés de stockage sont réservées au service', () => {
  assert.match(STORAGE_KEYS.favoris, /^monsecteur/);
  assert.match(STORAGE_KEYS.historique, /^monsecteur/);
  assert.equal(MAX_HISTORIQUE, 30);
});
