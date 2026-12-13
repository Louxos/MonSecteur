/**
 * MonSecteur — fiche d'un établissement.
 *
 * Pour un collège public, la page affiche le secteur officiel qui lui est
 * rattaché (tronçons de voies issus de la carte scolaire) et permet de le
 * visualiser sur la carte.
 */

import { schoolByUai, sectorRecordsForCollege, searchLocalSectorDatasets } from './api.js';
import { groupRecordsByStreet, describeRecord } from './sector.js';
import { traceSectorStreets } from './sector-trace.js';
import {
  isOccitanieDepartement,
  normaliseDepartement,
  outilLyceePourDepartement,
  secteurLyceeParUai,
} from './lycee.js';
import { createMap, popupContent } from './map.js';
import { LEVELS, SOURCES } from './config.js';
import {
  communesServeesPourLycee,
  contoursCommunes,
} from './versailles.js';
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

  const actions = el('div', { class: 'chips', role: 'list', 'aria-label': 'Actions et liens officiels' });
  if (school.web) {
    actions.append(
      el('a', {
        class: 'chip',
        role: 'listitem',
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
        class: 'chip',
        role: 'listitem',
        href: school.ficheOnisep,
        target: '_blank',
        rel: 'noopener noreferrer',
        html: `${icons.book}<span>Fiche ONISEP</span>`,
      }),
    );
  }
  actions.append(
    el('a', {
      class: 'chip',
      role: 'listitem',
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
    sectorContent.append(
      el('a', {
        class: 'chip',
        href: 'https://www.education.gouv.fr/les-dsden',
        target: '_blank',
        rel: 'noopener noreferrer',
        html: `${icons.external}<span>Contacter votre DSDEN</span>`,
      }),
    );
    sectorContent.append(
      el('a', {
        class: 'chip',
        href: 'https://educonnect.education.gouv.fr',
        target: '_blank',
        rel: 'noopener noreferrer',
        html: `${icons.external}<span>Service en ligne « Affectation » (Éduconnect)</span>`,
      }),
    );
    const outil = outilLyceePourDepartement(school.codeDepartement);
    if (outil) {
      sectorContent.append(
        el('a', {
          class: 'chip',
          href: outil.url,
          target: '_blank',
          rel: 'noopener noreferrer',
          html: `${icons.external}<span>${outil.label}</span>`,
        }),
      );
    }
    if (school.academie) {
      sectorContent.append(
        el('p', {
          class: 'small muted',
          style: 'margin-top:.5rem',
          text: `Académie de ${school.academie} : la sectorisation des lycées est publiée par l'académie ou la DSDEN (cartes et fiches sur leur site).`,
        }),
      );
    }
    if (isOccitanieDepartement(normaliseDepartement(school.codeDepartement))) {
      sectorContent.append(buildOccitanieSectorFiche(school));
    }
    const contour = buildContourLycee(school);
    if (contour) sectorContent.append(contour);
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
    sectorContent.append(buildLocalData(school.commune));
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
  const depNormalise = normaliseDepartement(school.codeDepartement);
  const sourceEntries = [
    `${SOURCES.annuaire.name} — ${SOURCES.annuaire.provider}. Licence : ${SOURCES.annuaire.licence}.`,
    `${SOURCES.carteScolaire.name} — ${SOURCES.carteScolaire.provider}. Licence : ${SOURCES.carteScolaire.licence}.`,
    `${SOURCES.geopf.name} — ${SOURCES.geopf.provider}. Licence : ${SOURCES.geopf.licence}.`,
  ];
  if (school.level === 'lycee' && ['77', '78', '91', '92', '95'].includes(depNormalise)) {
    const sourceZone =
      depNormalise === '77' ? SOURCES.sectorisationLycees77 : SOURCES.zonesDesserteVersailles;
    sourceEntries.push(
      `${sourceZone.name} — ${sourceZone.provider}. ${sourceZone.licence}. Consultée le ${new Date().toLocaleDateString('fr-FR')}.`,
    );
    sourceEntries.push(
      `${SOURCES.contoursCommunes.name} — ${SOURCES.contoursCommunes.provider}. Licence : ${SOURCES.contoursCommunes.licence}.`,
    );
  }
  wrap.append(sourceNote(sourceEntries));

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
    class: 'show-more',
    type: 'button',
    html: `${icons.map}<span>Retracer les voies du secteur (indicatif)</span>`,
  });
  button.addEventListener('click', () => traceSector(groups, school, button));
  actions.append(button);
  container.append(actions);

  /* Tracé automatique dès l'ouverture de la fiche : la carte est créée à
   * la fin du rendu, on diffère donc le tracé d'un tour de boucle. */
  setTimeout(() => traceSector(groups, school, button), 0);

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
/**
 * Contour de la sectorisation d'un lycée (départements à zone de desserte
 * publiée et intégrée : 77, 78, 91, 92, 95) : toutes les communes dont au
 * moins une règle désigne ce lycée sont tracées d'après le découpage
 * administratif officiel (geo.api.gouv.fr, Licence Ouverte 2.0). Le
 * contour regroupe la sectorisation publiée ; la règle exacte voie par
 * voie reste celle du document source.
 */
function buildContourLycee(school) {
  const dep = normaliseDepartement(school.codeDepartement);
  if (!['77', '78', '91', '92', '95'].includes(dep)) return null;
  const box = el('div', { class: 'local-data' }, [
    el('p', { class: 'local-data__title', text: 'Sectorisation publiée' }),
    el('div', { class: 'local-data__body' }, [
      el('span', { class: 'spinner', 'aria-hidden': 'true' }),
      el('span', { class: 'small muted', text: 'Recherche du contour de la zone desservie…' }),
    ]),
  ]);
  (async () => {
    const body = box.querySelector('.local-data__body');
    try {
      const url = new URL(`assets/data/zones-desserte-${dep}.json`, document.baseURI);
      const res = await fetch(url, {
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
          ? AbortSignal.timeout(5000)
          : undefined,
      });
      if (!res.ok) throw new Error('fichier absent');
      const data = await res.json();
      const { communes, voies } = communesServeesPourLycee(data, school.nom, school.commune);
      if (!communes.length) {
        body.replaceChildren(
          el('p', {
            class: 'small muted',
            text: "Ce lycée n'apparaît pas dans la sectorisation publiée du département.",
          }),
        );
        return;
      }
      const { shapes, trouvees } = await contoursCommunes(communes, dep, { cap: 40 });
      if (shapes.length && map?.addPolygons) {
        map.addPolygons(shapes);
        const points = [{ lat: school.lat, lon: school.lon }];
        shapes.forEach((ring) => {
          for (let i = 0; i < ring.length; i += 20) {
            const [lon, lat] = ring[i];
            points.push({ lat, lon });
          }
        });
        map.invalidateSize();
        map.fitTo(points, { padding: 36, maxZoom: 12 });
        body.replaceChildren(
          el('p', {
            class: 'small',
            html: `Contour officiel tracé sur la carte : ${communes.length} communes desservies${
              trouvees < communes.length ? ` (contour affiché pour ${trouvees} d'entre elles)` : ''
            } (${voies} règle(s) de la sectorisation publiée${
              data.meta?.rentree ? `, rentrée ${data.meta.rentree}` : ''
            }) — <a href="https://geo.api.gouv.fr/" target="_blank" rel="noopener noreferrer">service de géographie geo.api.gouv.fr</a>, Licence Ouverte 2.0.`,
          }),
        );
      } else {
        body.replaceChildren(
          el('p', {
            class: 'small muted',
            text: `${communes.length} communes desservies d'après la sectorisation publiée ; le contour géographique n'a pas pu être chargé.`,
          }),
        );
      }
    } catch {
      body.replaceChildren(
        el('p', {
          class: 'small muted',
          text: 'Sectorisation publiée indisponible pour ce département — voir les liens officiels ci-dessus.',
        }),
      );
    }
  })();
  return box;
}

/**
 * Données locales de sectorisation publiées sur data.gouv.fr pour la
 * commune de l'établissement (mairies, départements, intercommunalités).
 */
function buildLocalData(commune) {
  const box = el('div', { class: 'local-data' }, [
    el('p', { class: 'local-data__title', text: 'Données locales publiées' }),
    el('div', { class: 'local-data__body' }, [
      el('span', { class: 'spinner', 'aria-hidden': 'true' }),
      el('span', { class: 'small muted', text: 'Recherche dans le catalogue officiel data.gouv.fr…' }),
    ]),
  ]);
  searchLocalSectorDatasets(commune).then(({ datasets, searchUrl }) => {
    const body = box.querySelector('.local-data__body');
    body.replaceChildren();
    if (datasets.length) {
      const list = el('ul', { class: 'local-data__list' });
      datasets.forEach((d) => {
        list.append(
          el('li', {}, [
            el('a', { href: d.url, target: '_blank', rel: 'noopener noreferrer', text: d.title }),
            el('span', {
              class: 'small muted',
              text: d.organisation ? ` — ${d.organisation}${d.certifie ? ' (certifiée)' : ''}` : '',
            }),
          ]),
        );
      });
      body.append(list);
    } else {
      body.append(
        el('p', { class: 'small muted' }, [
          document.createTextNode('Aucun jeu de données local trouvé dans le catalogue. '),
          el('a', {
            href: searchUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            text: 'Rechercher sur data.gouv.fr',
          }),
          document.createTextNode(' ou contacter la mairie.'),
        ]),
      );
    }
  });
  return box;
}

/**
 * Fiche lycée en Occitanie : la carte scolaire publiée (Licence Ouverte)
 * décrit le secteur voie par voie et fournit le périmètre géographique —
 * on le trace sur la carte de la fiche au lieu de renvoyer vers l'académie.
 */
function buildOccitanieSectorFiche(school) {
  const cell = el('div', { class: 'local-data' }, [
    el('p', { class: 'local-data__title', text: 'Sectorisation publiée' }),
    el('div', { class: 'local-data__body' }, [
      el('span', { class: 'spinner', 'aria-hidden': 'true' }),
      el('span', { class: 'small muted', text: 'Recherche du périmètre officiel du secteur…' }),
    ]),
  ]);
  secteurLyceeParUai(school.uai).then((result) => {
    const body = cell.querySelector('.local-data__body');
    body.replaceChildren();
    if (!result.disponible) {
      body.append(
        el('p', {
          class: 'small muted',
          text: "Ce lycée n'apparaît pas dans la carte scolaire publiée de la région académique.",
        }),
      );
      return;
    }
    if (result.shapes?.length && map?.addPolygons) {
      map.addPolygons(result.shapes);
      const points = [{ lat: school.lat, lon: school.lon }];
      result.shapes.slice(0, 1).forEach((ring) => {
        for (let i = 0; i < ring.length; i += 12) {
          const [lon, lat] = ring[i];
          points.push({ lat, lon });
        }
      });
      map.invalidateSize();
      map.fitTo(points, { padding: 36, maxZoom: 14 });
      body.append(
        el('p', {
          class: 'small',
          text: `Périmètre officiel du secteur tracé sur la carte — ${result.voies} voie(s) de la carte scolaire (rentrée 2026, Licence Ouverte 2.0).`,
        }),
      );
    } else {
      body.append(
        el('p', {
          class: 'small muted',
          text: `La carte scolaire publiée décrit ${result.voies} voie(s) pour ce lycée ; aucun périmètre géographique exploitable n'y est associé.`,
        }),
      );
    }
  }).catch(() => {
    /* sans périmètre, la fiche reste utilisable */
  });
  return cell;
}

async function traceSector(groups, school, button) {
  if (!map) map = createMap(document.getElementById('fiche-map'), {
    center: [school.lat || 46.6, school.lon || 2.4],
    zoom: 14,
  });
  if (!map) return;

  button.disabled = true;
  const label = button.querySelector('span');
  const points = await traceSectorStreets({
    mapObj: map,
    groups,
    city: school.commune,
    cap: 15,
    onProgress: (done, total) => {
      if (label) label.textContent = `Géocodage ${done}/${total}…`;
    },
  });

  if (label) label.textContent = 'Retracer le secteur';
  button.disabled = false;

  if (points.length < 2) {
    toast("Le secteur n'a pas pu être tracé sur la carte.", { type: 'error' });
    return;
  }

  map.invalidateSize();
  if (typeof school.lat === 'number') {
    map.fitTo([{ lat: school.lat, lon: school.lon }, ...points], { padding: 40, maxZoom: 15 });
  }
  toast(`${points.length} voie(s) du secteur tracée(s) — représentation indicative.`, { type: 'success' });
}
