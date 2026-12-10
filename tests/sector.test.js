/**
 * Tests du moteur de correspondance au secteur (sector.js).
 *
 * Les tronçons utilisés en fixtures proviennent réellement de la carte
 * scolaire officielle des collèges publics (Rennes, code INSEE 35238),
 * interrogeant l'API data.education.gouv.fr le 10/12/2026.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeStreet,
  parseHousenumber,
  recordMatchesNumber,
  matchSector,
  describeRecord,
  groupRecordsByStreet,
} from '../assets/js/sector.js';

/** Tronçons réels de la carte scolaire de Rennes (rentrée en cours). */
const RENNES = [
  { code_insee: '35238', type_et_libelle: 'ALLEE ALBERT JUGON', n_de_voie_debut: 1, n_de_voie_fin: 9999, parite: 'PI', code_rne: '0350027P', secteur_unique: 'N', indice_de_repetition_debut: null },
  { code_insee: '35238', type_et_libelle: 'BOULEVARD DE METZ', n_de_voie_debut: 1, n_de_voie_fin: 25, parite: 'I', code_rne: '0350027P', secteur_unique: 'N' },
  { code_insee: '35238', type_et_libelle: 'BOULEVARD GEORGES CLEMENCEAU', n_de_voie_debut: 140, n_de_voie_fin: 150, parite: 'P', code_rne: '0351851X', secteur_unique: 'N' },
  { code_insee: '35238', type_et_libelle: 'LE HAUT BLOSNE', n_de_voie_debut: 1, n_de_voie_fin: 9999, parite: 'PI', code_rne: '0350734H', secteur_unique: 'N' },
];

test('normalizeStreet normalise accents, casse et type de voie en tête', () => {
  // symétrique : géocodeur et carte scolaire reçoivent le même traitement
  assert.equal(normalizeStreet('Rue de Rivoli'), 'DE RIVOLI');
  assert.equal(normalizeStreet('AVENUE des CHAMPS-ÉLYSÉES'), 'DES CHAMPS ELYSEES');
  assert.equal(normalizeStreet('ALLEE ALBERT JUGON'), 'ALBERT JUGON');
  assert.equal(normalizeStreet('Allée Albert Jugon'), 'ALBERT JUGON');
  assert.equal(normalizeStreet('BOULEVARD DE METZ'), 'DE METZ');
});

test('parseHousenumber sépare numéro et indice de répétition', () => {
  assert.deepEqual(parseHousenumber('12'), { num: 12, rep: null, raw: '12' });
  assert.deepEqual(parseHousenumber('12bis'), { num: 12, rep: 'B', raw: '12BIS' });
  assert.deepEqual(parseHousenumber('3 ter'), { num: 3, rep: 'T', raw: '3 TER' });
  assert.equal(parseHousenumber('').num, null);
});

test('recordMatchesNumber applique la parité officielle', () => {
  const metz = RENNES[1]; // impairs 1 à 25
  assert.equal(recordMatchesNumber(metz, { num: 11, rep: null }), true);
  assert.equal(recordMatchesNumber(metz, { num: 12, rep: null }), false); // pair
  assert.equal(recordMatchesNumber(metz, { num: 27, rep: null }), false); // hors tronçon

  const clemenceau = RENNES[2]; // pairs 140 à 150
  assert.equal(recordMatchesNumber(clemenceau, { num: 142, rep: null }), true);
  assert.equal(recordMatchesNumber(clemenceau, { num: 141, rep: null }), false);

  const jugon = RENNES[0]; // tous numéros (PI)
  assert.equal(recordMatchesNumber(jugon, { num: 57, rep: null }), true);

  // adresse sans numéro : le tronçon reste candidat
  assert.equal(recordMatchesNumber(metz, { num: null, rep: null }), true);
});

test('matchSector confirme un secteur sur tronçon exact', () => {
  const result = matchSector(RENNES, {
    street: 'Allée Albert Jugon',
    housenumber: '8',
  });
  assert.equal(result.status, 'confirmed');
  assert.deepEqual(result.rnne, ['0350027P']);
  assert.ok(result.reason.length > 0);
});

test('matchSector respecte la parité pair/impair', () => {
  const impair = matchSector(RENNES, { street: 'Boulevard de Metz', housenumber: '9' });
  assert.equal(impair.status, 'confirmed');
  assert.deepEqual(impair.rnne, ['0350027P']);

  const pair = matchSector(RENNES, { street: 'Boulevard de Metz', housenumber: '12' });
  // numéro pair : aucun tronçon ne correspond → pas de confirmation
  assert.notEqual(pair.status, 'confirmed');
});

test('matchSector signale une voie connue sans numéro compatible', () => {
  const result = matchSector(RENNES, { street: 'Boulevard Georges Clemenceau', housenumber: '200' });
  assert.equal(result.status, 'not_found');
  assert.equal(result.detail, 'range');
  assert.ok(result.reason.includes('Aucun numéro'));
});

test('matchSector reste prudent sans numéro dans l\'adresse', () => {
  const result = matchSector(RENNES, { street: 'Le Haut Blosne', housenumber: '' });
  // sans numéro, le tronçon (PI) reste candidat → confirmé mais signalé
  assert.ok(['confirmed', 'ambiguous'].includes(result.status));
});

test('matchSector détecte un secteur multi-collèges', () => {
  const records = [
    { type_et_libelle: 'RUE DE LA GAARE', n_de_voie_debut: 1, n_de_voie_fin: 9999, parite: 'PI', code_rne: '0350027P' },
    { type_et_libelle: 'RUE DE LA GAARE', n_de_voie_debut: 1, n_de_voie_fin: 9999, parite: 'PI', code_rne: '0350759K' },
  ];
  const result = matchSector(records, { street: 'Rue de la Gaare', housenumber: '10' });
  assert.equal(result.status, 'ambiguous');
  assert.deepEqual(result.rnne, ['0350027P', '0350759K']);
});

test('matchSector ne déduit RIEN d\'une voie absente de la carte', () => {
  const result = matchSector(RENNES, { street: 'Rue inventée nulle part', housenumber: '5' });
  assert.equal(result.status, 'not_found');
  assert.equal(result.rnne.length, 0);
  assert.ok(result.reason.includes('ne décrit pas'));
});

test('matchSector gère une commune sans aucune donnée', () => {
  const result = matchSector([], { street: 'Rue de Rivoli', housenumber: '10' });
  assert.equal(result.status, 'not_found');
  assert.ok(result.reason.includes('Aucune donnée'));
});

test('matchSector reconnaît un secteur communal sans libellé de voie', () => {
  const records = [{ code_insee: '35051', code_rne: '0350051Z' }];
  const result = matchSector(records, { street: 'Rue quelconque', housenumber: '3' });
  assert.equal(result.status, 'confirmed');
  assert.equal(result.detail, 'commune');
});

test('describeRecord produit une description lisible', () => {
  const text = describeRecord(RENNES[1]);
  assert.match(text, /boulevard de metz/);
  assert.match(text, /côtés impairs/);
});

test('groupRecordsByStreet regroupe les tronçons par voie', () => {
  const groups = groupRecordsByStreet(RENNES);
  assert.ok(groups.length >= 4);
  const metz = groups.find((g) => g.street.includes('metz'));
  assert.ok(metz);
  assert.deepEqual(metz.rnne, ['0350027P']);
});
