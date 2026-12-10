/**
 * MonSecteur — fiche d'un établissement.
 *
 * Pour un collège public, la page affiche le secteur officiel qui lui est
 * rattaché (tronçons de voies issus de la carte scolaire) et permet de le
 * visualiser sur la carte.
 */

import { schoolByUai, sectorRecordsForCollege, searchAddresses } from './api.js';
import { groupRecordsByStreet, describeRecord } from './sector.js';
import { createMap, popupContent } from './map.js';
import { LEVELS, SOURCES } from './config.js';
import { el, escapeHtml, toast, errorState, icons } from './ui.js';
import { confidenceBlock, noticeBox, sourceNote } from './cards.js';
import { pushHistorique } from './storage.js';

let map = null;

document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('fiche');
  const uai = new URLSearchParams(window.location.search).get('uai');

  if (!uai) {
    container.replaceChildren(
      errorState({
        title: 'Établissement non identifié',
        message:
          "Aucune fiche n'a été demandée. Utilisez la recherche par établissement pour accéder à une fiche.",
      }),
    );
    return;
  }

  let school;
  try {
    school = await schoolByUai(uai);
  } catch (error) {
    container.replaceChildren(
      errorState({ title: 'Fiche indisponible', message: error.message, onRetry: () => location.reload() }),
    );
    return;
  }

  if (!school) {
    container.replaceChildren(
      errorState({
        title: 'Établissement introuvable',
        message: `Aucun établissement ne porte le numéro ${uai} dans l'Annuaire de l'Éducation nationale.`,
      }),
    );
    return;
  }

  document.title = `${school.nom} — MonSecteur`;
  const crumb = document.getElementById('fiche-crumb');
  if (crumb) crumb.textContent = school.nom;

  render(container, school);
  pushHistorique({
    id: `etablissement-${school.uai}`,
    type: 'etablissement',
    label: school.nom,
    subtitle: [school.codePostal, school.commune].filter(Boolean).join(' '),
    url: `etablissement.html?uai=${encodeURIComponent(school.uai)}`,
    meta: { uai: school.uai, level: school.level },
  });
});

function render(container, school) {
  const level = LEVELS[school.level];
  const wrap = el('div');

  /* ------------------------------ En-tête ------------------------------ */
  const header = el('section', { class: 'fiche__header', style: 'margin-bottom:1.4rem' });
  header.innerHTML = `
    <p class="fiche__eyebrow">${escapeHtml(level?.label || 'Établissement')}</p>
    <h1 class="fiche__title">${escapeHtml(school.nom)}</h1>
    <p class="school-card__meta">
      ${escapeHtml([school.adresse, school.codePostal, school.commune].filter(Boolean).join(' · '))}
    </p>
    <div class="school-card__tags">
      <span class="tag ${school.isPublic ? 'tag--public' : 'tag--prive'}">${escapeHtml(
        school.statut || (school.isPublic ? 'Public' : 'Privé'),
      )}</span>
      <span class="tag">${escapeHtml(school.nature || '—')}</span>
      ${school.educationPrioritaire ? `<span class="tag">${escapeHtml(school.educationPrioritaire)}</span>` : ''}
      ${school.etat ? `<span class="tag">${escapeHtml(school.etat)}</span>` : ''}
    </div>`;

  const actions = el('div', { class: 'school-card__actions', style: 'margin-top:1rem' });
  if (school.web) {
    actions.append(
      el('a', {
        class: 'btn btn--primary btn--sm',
        href: school.web,
        target: '_blank',
        rel: 'noopener noreferrer',
        html: `${icons.external}<span>Site officiel</span>`,
      }),
    );
  }
  if (school.ficheOnisep) {
    actions.append(
      el('a', {
        class: 'btn btn--secondary btn--sm',
        href: school.ficheOnisep,
        target: '_blank',
        rel: 'noopener noreferrer',
        html: `${icons.book}<span>Fiche ONISEP</span>`,
      }),
    );
  }
  actions.append(
    el('a', {
      class: 'btn btn--secondary btn--sm',
      href: `recherche-adresse.html?q=${encodeURIComponent(
        [school.codePostal, school.commune].filter(Boolean).join(' '),
      )}`,
      html: `${icons.pin}<span>Établissements de la commune</span>`,
    }),
  );
  header.append(actions);
  wrap.append(header);

  /* ------------------------- Informations ----------------------------- */
  const layout = el('div', { class: 'fiche' });
  const left = el('div');
  const right = el('div');

  const info = el('section', { class: 'card' });
  info.append(el('h2', { class: 'card__title', text: 'Informations officielles' }));
  const dl = el('dl', { class: 'deflist' });
  const rows = [
    ['Nom officiel', school.nom],
    ['Type', [level?.label, school.nature].filter(Boolean).join(' — ')],
    ['Statut', school.statut || (school.isPublic ? 'Public' : 'Privé')],
    ['Adresse', school.adresse || '—'],
    ['Code postal', school.codePostal || '—'],
    ['Commune', school.commune || '—'],
    ['Département', school.departement || '—'],
    ['Académie', school.academie || '—'],
    ['Région', school.region || '—'],
    [
      'Coordonnées',
      typeof school.lat === 'number'
        ? `${school.lat.toFixed(5)}, ${school.lon.toFixed(5)}`
        : '—',
    ],
    ['Circonscription', school.circonscription || '—'],
    [
      'Rattachement',
      school.etablissementMere
        ? `${school.typeRattachement || 'Établissement'} ${school.etablissementMere}`
        : '—',
    ],
    ['Téléphone', school.telephone || '—'],
    ['Courriel', school.mail || '—'],
    ['Site internet', school.web || '—'],
    ['Date d’ouverture', school.dateOuverture || '—'],
    ['Numéro UAI', school.uai],
    ['Ministère de tutelle', school.ministere || '—'],
    ['Dernière mise à jour', school.dateMaj || '—'],
  ];
  rows.forEach(([label, value]) => {
    if (value === '—' && ['Circonscription', 'Rattachement', 'Téléphone', 'Courriel'].includes(label)) {
      return;
    }
    dl.append(el('div', {}, [el('dt', { text: label }), el('dd', { text: String(value) })]));
  });
  info.append(dl);
  left.append(info);

  /* ------------------------------ Secteur ----------------------------- */
  const sectorBox = el('section', { class: 'card', style: 'margin-top:1.2rem' });
  sectorBox.append(el('h2', { class: 'card__title', text: 'Secteur officiel' }));
  const sectorContent = el('div');
  sectorBox.append(sectorContent);
  right.append(sectorBox);

  if (school.level === 'college' && school.isPublic) {
    loadSector(school, sectorContent);
  } else if (school.level === 'college') {
    sectorContent.append(
      noticeBox(
        "Collège privé : pas de secteur de recrutement.",
        { details: "La carte scolaire nationale ne porte que sur les collèges publics ; l'admission relève de chaque établissement." },
      ),
    );
  } else if (school.level === 'lycee') {
    const isPro = /professionnel|métiers|metiers/i.test(school.nature || '');
    sectorContent.append(
      noticeBox(
        isPro
          ? "Lycée professionnel : recrutement élargi (bassin ou académie), pas de secteur d'adresse."
          : "Lycée de secteur : selon votre académie — renseignez-vous auprès d'elle.",
        { variant: 'info',
          details: isPro
            ? "L'affectation en voie professionnelle dépend de la formation choisie ; les capacités d'accueil sont fixées par le rectorat."
            : "En seconde générale et technologique, la plupart des académies définissent une zone de desserte avec priorité au domicile (Affelnet, dérogations possibles). Ces zones ne sont pas publiées dans un référentiel national exploitable." },
      ),
    );
  } else {
    sectorContent.append(
      noticeBox(
        "École du premier degré : secteur fixé par la commune.",
        {
          details:
            "Le rattachement est arrêté par la commune ou le RPI avec la DSDEN ; il n'est pas publié dans un jeu de données national. Contactez votre mairie.",
        },
      ),
    );
    if (school.circonscription) {
      sectorContent.append(
        el('p', {
          class: 'small muted',
          style: 'margin-top:.6rem',
          text: `Circonscription de rattachement : ${school.circonscription}.`,
        }),
      );
    }
  }

  /* ------------------------------- Carte ------------------------------ */
  const mapSection = el('section', { class: 'card', style: 'margin-top:1.2rem' });
  mapSection.append(el('h2', { class: 'card__title', text: 'Localisation' }));
  const canvas = el('div', { class: 'map__canvas', id: 'fiche-map', style: 'height:340px' });
  mapSection.append(el('div', { class: 'map', style: 'border:0;box-shadow:none' }, [canvas]));
  right.append(mapSection);

  layout.append(left, right);
  wrap.append(layout);

  /* ----------------------------- Sources ------------------------------ */
  wrap.append(
    sourceNote([
      `${SOURCES.annuaire.name} — ${SOURCES.annuaire.provider}. Licence : ${SOURCES.annuaire.licence}.`,
      `${SOURCES.carteScolaire.name} — ${SOURCES.carteScolaire.provider}. Licence : ${SOURCES.carteScolaire.licence}.`,
      `${SOURCES.geopf.name} — ${SOURCES.geopf.provider}. Licence : ${SOURCES.geopf.licence}.`,
    ]),
  );

  container.replaceChildren(wrap);

  if (typeof school.lat === 'number') {
    map = createMap(canvas, { center: [school.lat, school.lon], zoom: 16 });
    if (map) {
      map.addMarker({
        lat: school.lat,
        lon: school.lon,
        kind: 'other',
        label: '',
        title: school.nom,
        html: popupContent({
          title: school.nom,
          meta: [school.adresse, school.codePostal, school.commune].filter(Boolean).join(', '),
        }),
      });
    }
  }
}

/* ------------------------------ Secteur ------------------------------- */

async function loadSector(school, container) {
  container.append(
    el('div', { class: 'loading-line', role: 'status' }, [
      el('span', { class: 'spinner', 'aria-hidden': 'true' }),
      el('span', { text: 'Chargement du secteur officiel…' }),
    ]),
  );

  let records = [];
  try {
    records = await sectorRecordsForCollege(school.uai);
  } catch (error) {
    container.replaceChildren(
      noticeBox(`Le secteur officiel n'a pas pu être chargé : ${error.message}`, { variant: 'warn' }),
    );
    return;
  }

  if (!records.length) {
    container.replaceChildren(
      confidenceBlock('unknown', {
        title: 'Secteur non déterminable',
        message:
          "Cet établissement ne figure pas dans la carte scolaire nationale, ou son secteur n'a pas été communiqué.",
        details:
          "La référence reste la DSDEN du département ou le conseil départemental, responsable de la carte scolaire.",
      }),
    );
    return;
  }

  const groups = groupRecordsByStreet(records);
  container.replaceChildren(
    confidenceBlock('confirmed', {
      title: 'Secteur confirmé par une source officielle',
      message: `${records.length} voie(s) rattachée(s) à cet établissement par la carte scolaire nationale.`,
      details:
        "Ces tronçons proviennent de la carte scolaire des collèges publics (ministère de l'Éducation nationale) ; la répartition d'une voie entre plusieurs collèges se fait par parité et plages de numéros.",
    }),
  );

  const summary = el('p', {
    class: 'small muted',
    style: 'margin:.8rem 0 .4rem',
    text: `${groups.length} voie(s) concernée(s) :`,
  });
  container.append(summary);

  const list = el('ul', { style: 'margin:0;padding-left:1.1rem;font-size:.92rem;color:var(--grey-700)' });
  groups.slice(0, 60).forEach((group) => {
    list.append(el('li', { text: `${group.street} — ${group.parts.join(' ; ')}` }));
  });
  if (groups.length > 60) {
    list.append(el('li', { text: `… et ${groups.length - 60} autre(s) voie(s).` }));
  }
  container.append(list);

  const actions = el('div', { class: 'school-card__actions', style: 'margin-top:1rem' });
  const button = el('button', {
    class: 'btn btn--secondary btn--sm',
    type: 'button',
    html: `${icons.map}<span>Tracer le secteur sur la carte</span>`,
  });
  button.addEventListener('click', () => traceSector(groups, school, button));
  actions.append(button);
  container.append(actions);

  container.append(
    el('p', {
      class: 'tiny muted',
      style: 'margin-top:.8rem',
      text:
        "Le tracé est une représentation indicative des voies du secteur, obtenue par géocodage de leurs noms de rue. Seule la donnée officielle fait foi.",
    }),
  );
}

/**
 * Géocode les voies du secteur et en trace une ligne sur la carte.
 */
async function traceSector(groups, school, button) {
  const canvas = document.getElementById('fiche-map');
  if (!canvas) return;
  if (!map) map = createMap(canvas, { center: [school.lat || 46.6, school.lon || 2.4], zoom: 14 });
  if (!map) return;

  button.disabled = true;
  const label = button.querySelector('span');
  const limit = Math.min(groups.length, 25);
  const points = [];

  for (let index = 0; index < limit; index += 1) {
    const group = groups[index];
    if (label) label.textContent = `Géocodage ${index + 1}/${limit}…`;
    const query = `${group.street}, ${school.commune}`;
    try {
      const results = await searchAddresses(query, { limit: 1 });
      if (results[0] && typeof results[0].lat === 'number') {
        points.push({ lat: results[0].lat, lon: results[0].lon, label: group.street });
      }
    } catch {
      /* on continue : le tracé est indicatif */
    }
    await new Promise((resolve) => setTimeout(resolve, 1100));
  }

  if (label) label.textContent = 'Tracer le secteur sur la carte';
  button.disabled = false;

  if (points.length < 2) {
    toast("Le secteur n'a pas pu être tracé sur la carte.", { type: 'error' });
    return;
  }

  map.addPolyline(points, { color: '#c8102e', weight: 3, dashArray: '7 7' });
  points.forEach((point) => {
    map.addMarker({
      lat: point.lat,
      lon: point.lon,
      kind: 'other',
      label: '',
      title: point.label,
      html: popupContent({ title: point.label, meta: 'Voie du secteur (représentation indicative)' }),
    });
  });
  map.fitTo([{ lat: school.lat, lon: school.lon }, ...points], { padding: 40 });
  toast(`${points.length} voie(s) du secteur tracée(s).`, { type: 'success' });
}
