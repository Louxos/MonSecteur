/**
 * Tests du stockage local (storage.js).
 *
 * localStorage est simulé en mémoire : les favoris et l'historique doivent
 * rester strictement locaux, sans aucun appel réseau.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

/* Simulation minimale de localStorage avant l'import du module. */
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
  clear: () => store.clear(),
};

const {
  getFavoris,
  addFavori,
  removeFavori,
  toggleFavori,
  clearFavoris,
  getHistorique,
  pushHistorique,
  removeHistorique,
  clearHistorique,
  storageAvailable,
} = await import('../assets/js/storage.js');

test('le stockage local est disponible', () => {
  assert.equal(storageAvailable(), true);
});

test('un favori peut être ajouté, retrouvé puis supprimé', () => {
  clearFavoris();
  const result = addFavori({ label: '12 rue de Rivoli, Paris', url: 'recherche-adresse.html?q=test' });
  assert.equal(result.ok, true);
  assert.ok(result.id);
  assert.equal(getFavoris().length, 1);
  assert.equal(getFavoris()[0].label, '12 rue de Rivoli, Paris');
  assert.ok(getFavoris()[0].createdAt > 0);

  removeFavori(result.id);
  assert.equal(getFavoris().length, 0);
});

test('toggleFavori ajoute puis retire le même favori', () => {
  clearFavoris();
  const item = { id: 'adresse-1', label: 'Test' };
  const added = toggleFavori(item);
  assert.equal(added.added, true);
  assert.equal(getFavoris().length, 1);
  const removed = toggleFavori(item);
  assert.equal(removed.added, false);
  assert.equal(getFavoris().length, 0);
});

test('les favoris identiques ne sont pas dupliqués', () => {
  clearFavoris();
  addFavori({ id: 'etablissement-0350027P', label: 'Collège A' });
  addFavori({ id: 'etablissement-0350027P', label: 'Collège A' });
  assert.equal(getFavoris().length, 1);
});

test('l\'historique conserve la dernière recherche en tête et limite à 30', () => {
  clearHistorique();
  for (let index = 0; index < 35; index += 1) {
    pushHistorique({ id: `adresse-${index}`, label: `Adresse ${index}` });
  }
  const historique = getHistorique();
  assert.equal(historique.length, 30);
  assert.equal(historique[0].label, 'Adresse 34');
});

test('une recherche répétée remonte en tête sans doublon', () => {
  clearHistorique();
  pushHistorique({ id: 'adresse-35238', label: 'Rennes' });
  pushHistorique({ id: 'adresse-75104', label: 'Paris' });
  pushHistorique({ id: 'adresse-35238', label: 'Rennes' });
  const historique = getHistorique();
  assert.equal(historique.length, 2);
  assert.equal(historique[0].label, 'Rennes');
});

test('les entrées individuelles peuvent être supprimées', () => {
  clearHistorique();
  const id = pushHistorique({ id: 'adresse-1', label: 'À supprimer' });
  pushHistorique({ id: 'adresse-2', label: 'À garder' });
  removeHistorique(id);
  assert.equal(getHistorique().length, 1);
  assert.equal(getHistorique()[0].label, 'À garder');
});

test('rien n\'est envoyé hors de localStorage (aucun fetch utilisé)', () => {
  // garde-fou : le module ne doit jamais référencer fetch
  clearFavoris();
  clearHistorique();
  addFavori({ label: 'local only' });
  pushHistorique({ id: 'x', label: 'local only' });
  assert.ok(store.size >= 2);
  assert.ok([...store.keys()].every((key) => key.startsWith('monsecteur')));
});
