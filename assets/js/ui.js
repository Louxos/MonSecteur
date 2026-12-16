/**
 * MonSecteur — helpers d'interface (DOM, notifications, icônes).
 */

/** Crée un élément avec ses attributs et enfants. */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** Échappe le texte destiné à être injecté en HTML. */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Affiche une notification éphémère. */
export function toast(message, { type = 'info', duration = 4000 } = {}) {
  let region = document.querySelector('.toast-region');
  if (!region) {
    region = el('div', { class: 'toast-region', role: 'status', 'aria-live': 'polite' });
    document.body.append(region);
  }
  const icon = type === 'error' ? icons.alert : type === 'success' ? icons.check : icons.info;
  const node = el('div', { class: `toast toast--${type}` }, [
    el('span', { html: icon }),
    el('span', { text: message }),
  ]);
  region.append(node);
  setTimeout(() => {
    node.style.opacity = '0';
    node.style.transform = 'translateY(8px)';
    node.style.transition = 'opacity 200ms, transform 200ms';
    setTimeout(() => node.remove(), 220);
  }, duration);
}

/** Formate une date ISO ou « JJ/MM/AAAA ». */
export function formatDate(value) {
  if (!value) return '';
  const text = String(value).slice(0, 10);
  const parts = text.split('-');
  if (parts.length !== 3) return text;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/** Date longue à la française : « 10 décembre 2026 ». */
export function formatDateLong(value) {
  if (!value) return '';
  const date = new Date(String(value).slice(0, 10));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Formate une date relative (il y a X jours). */
export function relativeDate(timestamp) {
  if (!timestamp) return '';
  const delta = Date.now() - timestamp;
  const minutes = Math.round(delta / 60000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `il y a ${days} j`;
  const months = Math.round(days / 30);
  if (months < 12) return `il y a ${months} mois`;
  return `il y a ${Math.round(months / 12)} an(s)`;
}

/** Remplace le contenu d'un conteneur par un état de chargement. */
export function setLoading(container, message = 'Chargement…', rows = 3) {
  container.replaceChildren(
    el('div', { class: 'loading-line', role: 'status' }, [
      el('span', { class: 'spinner', 'aria-hidden': 'true' }),
      el('span', { text: message }),
    ]),
  );
  if (rows > 0) {
    const wrapper = el('div');
    for (let i = 0; i < rows; i += 1) {
      wrapper.append(el('div', { class: 'skeleton skeleton--card' }));
    }
    container.append(wrapper);
  }
}

/** Affiche un état vide. */
export function emptyState({ title, message, action = null, icon = icons.search }) {
  return el('div', { class: 'empty-state' }, [
    el('div', { class: 'empty-state__icon', html: icon, 'aria-hidden': 'true' }),
    el('h3', { text: title }),
    el('p', { text: message }),
    action,
  ]);
}

/** Affiche un message d'erreur avec une action de réessai. */
export function errorState({ title = 'Une erreur est survenue', message, onRetry }) {
  return el('div', { class: 'notice notice--error', role: 'alert' }, [
    el('span', { html: icons.alert, 'aria-hidden': 'true' }),
    el('div', {}, [
      el('strong', { text: title }),
      el('p', { text: message }),
      onRetry
        ? el('button', {
            class: 'btn btn--secondary btn--sm',
            type: 'button',
            text: 'Réessayer',
            onclick: onRetry,
          })
        : null,
    ]),
  ]);
}

/** Bouton favori (étoile) synchronisé avec le stockage local. */
export function favoriteButton(item, { onChange, iconOnly = false } = {}) {
  const button = el('button', {
    class: iconOnly ? 'icon-btn' : 'btn btn--secondary btn--sm',
    type: 'button',
    'aria-pressed': 'false',
  });
  const render = () => {
    const active = favoriteActive(item.id);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
    if (iconOnly) {
      button.innerHTML = active ? icons.starFilled : icons.star;
      button.title = active ? 'Retirer des favoris' : 'Ajouter aux favoris';
      button.setAttribute('aria-label', `${active ? 'Retirer' : 'Ajouter'} ${item.label} des favoris`);
    } else {
      button.innerHTML = `${active ? icons.starFilled : icons.star}<span>${
        active ? 'Retirer des favoris' : 'Ajouter aux favoris'
      }</span>`;
      button.title = active ? 'Retirer des favoris' : 'Ajouter aux favoris';
    }
  };
  button.addEventListener('click', () => {
    const result = toggleFavorite(item);
    render();
    if (onChange) onChange(result);
  });
  render();
  return button;
}

import { getFavoris, isFavori, toggleFavori } from './storage.js';

function favoriteActive(id) {
  return isFavori(id);
}

function toggleFavorite(item) {
  return toggleFavori(item);
}

/* ------------------------------ Icônes ------------------------------- */

export const icons = {
  flag: '<svg viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" rx="1.8" fill="#13345C"/><rect x="6" width="6" height="12" fill="#FFFFFF" stroke="#D9D3C7" stroke-width="0.5"/><rect x="12" width="6" height="12" rx="1.8" fill="#C8102E"/></svg>',
  flagDark: '<svg viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect width="6" height="12" rx="1.8" fill="#5E86C1"/><rect x="6" width="6" height="12" fill="#FAF8F3"/><rect x="12" width="6" height="12" rx="1.8" fill="#C8102E"/></svg>',
  hexagon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4Z"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.7 7-11a7 7 0 1 0-14 0c0 5.3 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m12 3.6 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z"/></svg>',
  starFilled: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m12 3.6 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
  checkCircle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16 9.5"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.8 2.6 20h18.8L12 3.8Z"/><path d="M12 10v4"/><circle cx="12" cy="17.2" r=".9" fill="currentColor" stroke="none"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".9" fill="currentColor" stroke="none"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  school: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 4 9 4.5-9 4.5-9-4.5Z"/><path d="M6.5 10.8v5.4c0 1.6 2.5 2.8 5.5 2.8s5.5-1.2 5.5-2.8v-5.4"/><path d="M21 8.5v5"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 5.8v5.4c0 4.3 2.9 8.2 7 9.4 4.1-1.2 7-5.1 7-9.4V5.8Z"/><path d="m9 12 2 2 4-4"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5Z"/><path d="M9 4v13M15 6.5v13"/></svg>',
  external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="m20 4-8.5 8.5"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4.5V10H9"/><path d="M12 8v4.5l3 1.8"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20s-7-4.3-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.7-7 9-7 9Z"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5Z"/><path d="m3 13 9 5 9-5"/></svg>',
  target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l-6 6 6 6"/></svg>',
};
