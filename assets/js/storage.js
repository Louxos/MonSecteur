/**
 * MonSecteur — stockage local (favoris et historique).
 *
 * Tout est conservé dans le navigateur de l'utilisateur (localStorage).
 * Aucun compte, aucune synchronisation distante : les données ne quittent
 * jamais l'appareil, conformément à la politique de confidentialité.
 */

import { MAX_FAVORIS, MAX_HISTORIQUE, STORAGE_KEYS } from './config.js';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function makeId(prefix) {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

/* ------------------------------ Favoris ------------------------------ */

export function getFavoris() {
  return read(STORAGE_KEYS.favoris, []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function isFavori(id) {
  return getFavoris().some((f) => f.id === id);
}

export function addFavori(item) {
  const favoris = getFavoris();
  const id = item.id || makeId('fav');
  if (favoris.some((f) => f.id === id)) return { ok: false, reason: 'exists', id };
  favoris.unshift({
    id,
    type: item.type || 'etablissement',
    label: item.label || '',
    subtitle: item.subtitle || '',
    url: item.url || '',
    meta: item.meta || {},
    createdAt: Date.now(),
  });
  write(STORAGE_KEYS.favoris, favoris.slice(0, MAX_FAVORIS));
  return { ok: true, id };
}

export function removeFavori(id) {
  const favoris = getFavoris().filter((f) => f.id !== id);
  write(STORAGE_KEYS.favoris, favoris);
  return favoris;
}

export function toggleFavori(item) {
  if (isFavori(item.id)) {
    removeFavori(item.id);
    return { ok: true, added: false };
  }
  const result = addFavori(item);
  return { ok: result.ok, added: result.ok };
}

export function clearFavoris() {
  write(STORAGE_KEYS.favoris, []);
}

/* ---------------------------- Historique ----------------------------- */

export function getHistorique() {
  return read(STORAGE_KEYS.historique, []).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export function pushHistorique(item) {
  const historique = read(STORAGE_KEYS.historique, []);
  const id = item.id || makeId('hist');
  const filtered = historique.filter((h) => h.id !== id);
  filtered.unshift({
    id,
    type: item.type || 'adresse',
    label: item.label || '',
    subtitle: item.subtitle || '',
    url: item.url || '',
    meta: item.meta || {},
    timestamp: Date.now(),
  });
  write(STORAGE_KEYS.historique, filtered.slice(0, MAX_HISTORIQUE));
  return id;
}

export function removeHistorique(id) {
  write(STORAGE_KEYS.historique, read(STORAGE_KEYS.historique, []).filter((h) => h.id !== id));
}

export function clearHistorique() {
  write(STORAGE_KEYS.historique, []);
}

/* ------------------------------ divers ------------------------------- */

/** Supprime toutes les données locales du service. */
export function clearAll() {
  clearFavoris();
  clearHistorique();
}

export function storageAvailable() {
  try {
    const probe = '__monsecteur_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}
