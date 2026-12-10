/**
 * MonSecteur — cartes d'établissement et blocs de résultat.
 */

import { LEVELS, RELIABILITY } from './config.js';
import { el, escapeHtml, favoriteButton, icons } from './ui.js';

/** Distance orthodromique en kilomètres. */
export function distanceKm(from, to) {
  if (!from || !to) return null;
  if (typeof from.lat !== 'number' || typeof from.lon !== 'number') return null;
  if (typeof to.lat !== 'number' || typeof to.lon !== 'number') return null;
  const R = 6371;
  const dLat = ((to.lat - from.lat) * Math.PI) / 180;
  const dLon = ((to.lon - from.lon) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((from.lat * Math.PI) / 180) * Math.cos((to.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Formate une distance en mètres ou kilomètres. */
export function formatDistance(km) {
  if (km === null || km === undefined) return '';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1).replace('.', ',')} km`;
  return `${Math.round(km)} km`;
}

/**
 * Carte d'un établissement.
 *
 * @param {object} school        établissement normalisé
 * @param {object} options
 * @param {'sector'|'other'|null} options.role  rôle dans le résultat
 * @param {string} options.badge  texte du badge de rôle
 * @param {number} options.distanceKm
 */
export function schoolCard(school, options = {}) {
  const { role = null, badge = '', distanceKm: distance = null } = options;
  const level = LEVELS[school.level];
  const classes = ['school-card'];
  if (role === 'sector') classes.push('school-card--sector');
  else if (role === 'other') classes.push('school-card--near');

  const tags = [];
  if (level) tags.push(`<span class="tag">${escapeHtml(level.label)}</span>`);
  tags.push(
    `<span class="tag ${school.isPublic ? 'tag--public' : 'tag--prive'}">${
      school.isPublic ? 'Public' : 'Privé'
    }</span>`,
  );
  if (school.educationPrioritaire) {
    tags.push(`<span class="tag">${escapeHtml(school.educationPrioritaire)}</span>`);
  }
  if (badge) {
    tags.push(`<span class="tag ${role === 'sector' ? 'tag--confirm' : 'tag--inconnu'}">${escapeHtml(badge)}</span>`);
  }

  const meta = [];
  if (school.adresse) meta.push(escapeHtml(school.adresse));
  meta.push(escapeHtml([school.codePostal, school.commune].filter(Boolean).join(' ')));

  const card = el('article', { class: classes.join(' ') });
  card.innerHTML = `
    <div class="school-card__body">
      <h3 class="school-card__name">
        <a href="etablissement.html?uai=${encodeURIComponent(school.uai)}">${escapeHtml(school.nom)}</a>
      </h3>
      <p class="school-card__meta">${meta.filter(Boolean).join(' · ')}</p>
      <div class="school-card__tags">${tags.join('')}</div>
      <div class="school-card__actions"></div>
    </div>`;

  const actions = card.querySelector('.school-card__actions');

  if (distance !== null && role !== 'sector') {
    actions.append(
      el('span', {
        class: 'tiny muted',
        text: `à ${formatDistance(distance)} (distance indicative)`,
      }),
    );
  }

  actions.append(
    favoriteButton({
      id: `etablissement-${school.uai}`,
      type: 'etablissement',
      label: school.nom,
      subtitle: [school.codePostal, school.commune].filter(Boolean).join(' '),
      url: `etablissement.html?uai=${encodeURIComponent(school.uai)}`,
      meta: { uai: school.uai, level: school.level, lat: school.lat, lon: school.lon },
    }),
  );

  actions.append(
    el('a', {
      class: 'btn btn--ghost btn--sm',
      href: `etablissement.html?uai=${encodeURIComponent(school.uai)}`,
      html: `${icons.book}<span>Voir la fiche</span>`,
    }),
  );

  return card;
}

/** Bandeau de niveau de fiabilité. */
export function confidenceBlock(level, { title, message } = {}) {
  const config = RELIABILITY[level] || RELIABILITY.unknown;
  const icon = level === 'confirmed' ? icons.checkCircle : level === 'partial' ? icons.info : icons.alert;
  return el('div', { class: `confidence ${config.className}` }, [
    el('span', { class: 'confidence__icon', html: icon, 'aria-hidden': 'true' }),
    el('div', { class: 'confidence__body' }, [
      el('strong', { text: title || config.label }),
      el('span', { text: message || '' }),
    ]),
  ]);
}

/** Titre d'un groupe de résultats. */
export function groupHeader(title, count, extra = '') {
  return el('div', { class: 'result-group__head' }, [
    el('h2', { class: 'result-group__title', text: title }),
    el('span', { class: 'result-group__count', text: `${count} établissement${count > 1 ? 's' : ''}` }),
    extra ? el('span', { class: 'result-group__count', html: extra }) : null,
  ]);
}

/** Encadré d'information (note de méthode, avertissement…). */
export function noticeBox(message, { variant = 'info', title = '' } = {}) {
  const icon = variant === 'error' ? icons.alert : variant === 'warn' ? icons.info : icons.info;
  return el('div', { class: `notice notice--${variant}` }, [
    el('span', { html: icon, 'aria-hidden': 'true' }),
    el('div', {}, [title ? el('strong', { text: title }) : null, el('p', { text: message })]),
  ]);
}

/** Bloc « source des données » affiché sous les résultats. */
export function sourceNote(entries) {
  const box = el('div', { class: 'source-note' });
  box.innerHTML = `<strong>Sources des données</strong><ul style="margin:.5rem 0 0;padding-left:1.1rem">${entries
    .map((entry) => `<li>${escapeHtml(entry)}</li>`)
    .join('')}</ul>`;
  return box;
}
