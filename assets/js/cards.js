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
 * Trie les établissements du plus proche au plus loin de l'adresse
 * (ceux sans coordonnées restent en fin de liste, ordre conservé).
 */
export function trierParDistance(elems, from) {
  if (!from || !Array.isArray(elems) || elems.length < 2) return [...(elems || [])];
  return elems
    .map((item, index) => ({ item, index, km: distanceKm(from, item) }))
    .sort((a, b) => {
      if (a.km === null && b.km === null) return a.index - b.index;
      if (a.km === null) return 1;
      if (b.km === null) return -1;
      return a.km - b.km;
    })
    .map((entry) => entry.item);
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

  /* Une seule ligne de méta, sobre : niveau · statut · adresse · distance. */
  const bits = [];
  if (level) bits.push(escapeHtml(level.label).toLowerCase());
  if (school.statut) bits.push(escapeHtml(school.statut.toLowerCase()));
  const localisation = [school.adresse, school.codePostal, school.commune].filter(Boolean).join(', ');
  if (localisation) bits.push(escapeHtml(localisation));
  if (distance !== null && role !== 'sector') bits.push(`à ${formatDistance(distance)}`);
  if (school.educationPrioritaire) bits.push(escapeHtml(school.educationPrioritaire));

  const ficheUrl = `etablissement.html?uai=${encodeURIComponent(school.uai)}`;

  const card = el('article', { class: classes.join(' ') });
  card.innerHTML = `
    <div class="school-card__body">
      <h3 class="school-card__name">
        <a href="${ficheUrl}">${escapeHtml(school.nom)}</a>
      </h3>
      <p class="school-card__meta">${bits.filter(Boolean).join(' · ')}</p>
      ${badge ? `<p class="school-card__badge">${escapeHtml(badge)}</p>` : ''}
    </div>
    <div class="school-card__aside"></div>`;

  const aside = card.querySelector('.school-card__aside');

  /* Favori : bouton rond réduit à l'icône. */
  aside.append(
    favoriteButton(
      {
        id: `etablissement-${school.uai}`,
        type: 'etablissement',
        label: school.nom,
        subtitle: [school.codePostal, school.commune].filter(Boolean).join(' '),
        url: ficheUrl,
        meta: { uai: school.uai, level: school.level, lat: school.lat, lon: school.lon },
      },
      { iconOnly: true },
    ),
  );

  /* Lien de fiche : discret, typographique, sans bouton. */
  aside.append(
    el('a', {
      class: 'school-card__link',
      href: ficheUrl,
      html: `Fiche<span aria-hidden="true"> →</span>`,
    }),
  );

  return card;
}

/** Bandeau de niveau de fiabilité. */
export function confidenceBlock(level, { title, message, details } = {}) {
  const config = RELIABILITY[level] || RELIABILITY.unknown;
  const icon = level === 'confirmed' ? icons.checkCircle : level === 'partial' ? icons.info : icons.alert;
  const children = [
    el('span', { class: 'confidence__icon', html: icon, 'aria-hidden': 'true' }),
    el('div', { class: 'confidence__body' }, [
      el('strong', { text: title || config.label }),
      el('span', { text: message || '' }),
      details
        ? el('details', { class: 'confidence__details' }, [
            el('summary', { text: 'En savoir plus' }),
            el('p', { text: details }),
          ])
        : null,
    ]),
  ];
  return el('div', { class: `confidence ${config.className}` }, children.filter(Boolean));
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
export function noticeBox(message, { variant = 'info', title = '', details } = {}) {
  const icon = variant === 'error' ? icons.alert : variant === 'warn' ? icons.info : icons.info;
  const body = [title ? el('strong', { text: title }) : null, el('p', { text: message })];
  if (details) {
    body.push(
      el('details', { class: 'notice__details' }, [
        el('summary', { text: 'En savoir plus' }),
        el('p', { text: details }),
      ]),
    );
  }
  return el('div', { class: `notice notice--${variant}` }, [
    el('span', { html: icon, 'aria-hidden': 'true' }),
    el('div', {}, body.filter(Boolean)),
  ]);
}

/** Bloc « source des données » affiché sous les résultats (replié par défaut). */
export function sourceNote(entries) {
  const box = el('details', { class: 'source-note' });
  box.innerHTML = `<summary>Sources des données et licences</summary><ul>${entries
    .map((entry) => `<li>${escapeHtml(entry)}</li>`)
    .join('')}</ul>`;
  return box;
}
