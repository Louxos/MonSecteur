/**
 * MonSecteur — page « Recherche par adresse ».
 *
 * Principe éditorial : le collège de secteur provient de la carte scolaire
 * officielle du ministère ; les écoles du premier degré et les lycées sont
 * présentés comme des informations officielles de contexte, jamais comme un
 * « secteur » déduit de la proximité.
 */

import {
  searchAddresses,
  schoolsInCommune,
  sectorRecordsForCommune,
  searchLocalSectorDatasets,
  nearestSchools,
  lyceesParNom,
} from './api.js';
import {
  isOccitanieDepartement,
  normaliseDepartement,
  outilLyceePourDepartement,
  secteurLyceePourAdresse,
} from './lycee.js';
import {
  isParis,
  matchEcoleCard,
  normaliseNomParis,
  secteurParis,
} from './paris.js';
import { zoneDessertePourAdresse, appareillerLycee } from './versailles.js';
import { traceSectorStreets } from './sector-trace.js';
import { matchSector, describeRecord } from './sector.js';
import { createAddressAutocomplete } from './autocomplete.js';
import { createMap, popupContent } from './map.js';
import { LEVELS, LEVEL_ORDER, SOURCES } from './config.js';
import { el, escapeHtml, toast, setLoading, emptyState, errorState, icons } from './ui.js';
import {
  schoolCard,
  confidenceBlock,
  groupHeader,
  noticeBox,
  sourceNote,
  distanceKm,
  trierParDistance,
} from './cards.js';
import { pushHistorique } from './storage.js';

/** Départements sans carte scolaire intégrée à l'Affelnet 6e (rentrée 2026). */
const DEPARTEMENTS_NON_COUVERTS = {
  '17': 'Charente-Maritime',
  '22': 'Côtes-d’Armor',
  '2A': 'Corse-du-Sud',
  '971': 'Guadeloupe',
  '972': 'Martinique',
  '976': 'Mayotte',
};

/** Nombre d'établissements affichés avant le bouton « Voir tous ». */
const PREVIEW_COUNT = 5;

const state = {
  address: null,
  schools: [],
  sector: null,
  map: null,
  sectorShapes: [],
  parisAnnee: '',
  lyceeOccitanie: false,
  parisSecteurs: false,
  zoneDesserte: null,
  zoneResolution: null,
  lyceeSecteur: null,
};

const dom = {};

document.addEventListener('DOMContentLoaded', () => {
  dom.input = document.getElementById('address-input');
  dom.form = document.getElementById('address-form');
  dom.results = document.getElementById('results');
  dom.summary = document.getElementById('address-summary');
  dom.list = document.getElementById('results-list');
  dom.sources = document.getElementById('results-sources');
  dom.mapCanvas = document.getElementById('map-canvas');
  dom.mapBar = document.getElementById('map-bar');
  dom.status = document.getElementById('search-status');

  if (!dom.input) return;

  createAddressAutocomplete(dom.input, {
    onSelect: (address) => runSearch(address),
    onError: () => {
      dom.status.textContent =
        "Le service d'adresses est momentanément indisponible. Réessayez dans un instant.";
    },
  });

  dom.form.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = dom.input.value.trim();
    if (query.length < 3) {
      toast('Saisissez une adresse complète (au moins 3 caractères).', { type: 'error' });
      dom.input.focus();
      return;
    }
    searchAddresses(query, { limit: 8 })
      .then((results) => {
        if (!results.length) {
          toast("Aucune adresse trouvée pour cette saisie.", { type: 'error' });
          return;
        }
        if (results.length === 1) {
          runSearch(results[0]);
          return;
        }
        toast('Choisissez une adresse dans la liste pour continuer.', { type: 'info' });
        dom.input.focus();
      })
      .catch(() => {
        toast("Le service d'adresses est momentanément indisponible.", { type: 'error' });
      });
  });

  const params = new URLSearchParams(window.location.search);
  const initial = params.get('q');
  if (initial) {
    dom.input.value = initial;
    bootstrap(initial);
  } else {
    dom.status.textContent = '';
  }
});

/** Traitement de l'URL d'entrée : on tente de retrouver l'adresse exacte. */
async function bootstrap(query) {
  setLoading(dom.list, 'Recherche de l’adresse…', 0);
  dom.results.hidden = false;
  try {
    const results = await searchAddresses(query, { limit: 8 });
    if (!results.length) {
      dom.list.replaceChildren(
        emptyState({
          title: 'Adresse introuvable',
          message:
            "Nous n’avons pas trouvé d’adresse française correspondant à cette saisie. Vérifiez l’orthographe ou saisissez un code postal.",
        }),
      );
      return;
    }
    if (results.length === 1) {
      runSearch(results[0]);
      return;
    }
    dom.list.replaceChildren(
      el('div', { class: 'notice notice--info' }, [
        el('span', { html: icons.info, 'aria-hidden': 'true' }),
        el('div', {}, [
          el('strong', { text: 'Plusieurs adresses correspondent' }),
          el('p', {
            text:
              'Sélectionnez l’adresse exacte dans la liste déroulante du champ de recherche pour obtenir les établissements de secteur.',
          }),
        ]),
      ]),
    );
    dom.list.append(renderChoiceList(results));
  } catch (error) {
    dom.list.replaceChildren(
      errorState({
        title: 'Service indisponible',
        message: error.message,
        onRetry: () => bootstrap(query),
      }),
    );
  }
}

/** Liste de choix lorsque plusieurs adresses correspondent. */
function renderChoiceList(results) {
  const list = el('ul', { class: 'stack', style: 'list-style:none;padding:0;margin-top:1rem' });
  results.forEach((address) => {
    const item = el('li', { class: 'list-item' }, [
      el('div', { class: 'list-item__body' }, [
        el('p', { class: 'list-item__title', text: address.label }),
        el('p', { class: 'list-item__meta', text: address.context || '' }),
      ]),
      el('div', { class: 'list-item__actions' }, [
        el('button', {
          class: 'btn btn--secondary btn--sm',
          type: 'button',
          text: 'Choisir',
          onclick: () => runSearch(address),
        }),
      ]),
    ]);
    list.append(item);
  });
  return list;
}

/* ------------------------------------------------------------------ */
/* Recherche principale                                                */
/* ------------------------------------------------------------------ */

async function runSearch(address) {
  state.address = address;
  state.sectorShapes = [];
  state.parisAnnee = '';
  state.lyceeOccitanie = false;
  state.parisSecteurs = false;
  state.zoneDesserte = null;
  state.zoneResolution = null;
  state.lyceeSecteur = null;
  dom.results.hidden = false;
  dom.summary.replaceChildren();
  dom.summary.hidden = false;
  setLoading(dom.list, 'Chargement des données officielles…', 4);
  dom.status.textContent = '';
  updateUrl(address);

  const communeCode = address.citycode;
  if (!communeCode) {
    dom.list.replaceChildren(
      emptyState({
        title: 'Commune non identifiée',
        message:
          "Cette adresse n’a pas pu être rattachée à une commune française. Modifiez la saisie ou contactez l’administrateur du site.",
      }),
    );
    return;
  }

  try {
    const [schools, sectorRecords] = await Promise.all([
      schoolsInCommune(communeCode),
      sectorRecordsForCommune(communeCode),
    ]);
    state.schools = schools;
    state.sector = matchSector(sectorRecords, address);
    renderSummary(address);
    await renderResults(address, schools, state.sector);
    renderMap(address, schools, state.sector);
    renderSources(address, schools, sectorRecords);
    pushHistorique({
      id: `adresse-${communeCode}-${(address.postcode || '').slice(0, 5)}`,
      type: 'adresse',
      label: address.label,
      subtitle: [address.postcode, address.city].filter(Boolean).join(' '),
      url: buildUrl(address),
      meta: { citycode: communeCode, lat: address.lat, lon: address.lon },
    });
  } catch (error) {
    dom.list.replaceChildren(
      errorState({
        title: 'Données indisponibles',
        message: `${error.message} Les services officiels du ministère de l’Éducation nationale sont peut-être momentanément saturés.`,
        onRetry: () => runSearch(address),
      }),
    );
  }
}

/**
 * Bloc « école de secteur confirmée » (Ville de Paris) dans la section
 * « Ce que l'on sait » : carte de l'Annuaire si l'appariement par nom
 * réussit, sinon l'établissement officiel de la DASCO tel que publié.
 */
function buildParisEcoleConfirmee(res, type, ecoles) {
  const cell = el('div');
  const label = type === 'maternelle' ? 'École maternelle' : 'École élémentaire';
  /* Lissé : pas de bandeau de confirmation — titre de groupe et badges
   * portent l'information ; la source reste dans « Sources des données ». */
  const group = el('div');
  group.append(groupHeader(`${label} de secteur`, res.etablissements.length));
  res.etablissements.forEach((etab) => {
    const school = matchEcoleCard(ecoles, etab.nom);
    if (school) {
      group.append(schoolCard(school, { role: 'sector', badge: 'Secteur de rattachement' }));
    } else {
      group.append(
        el('div', { class: 'list-item' }, [
          el('div', { class: 'list-item__body' }, [
            el('p', { class: 'list-item__title', text: etab.nom }),
            el('p', {
              class: 'list-item__meta',
              text: [etab.adresse, 'Établissement publié par la Ville de Paris'].filter(Boolean).join(' · '),
            }),
          ]),
        ]),
      );
    }
  });
  cell.append(group);
  if (res.shapes?.length) state.sectorShapes.push(...res.shapes);
  return cell;
}

/**
 * Secteur d'école parisien partagé entre plusieurs établissements :
 * présenté comme un choix, jamais comme une certitude.
 */
function buildParisEcolePartagee(res, type) {
  const label = type === 'maternelle' ? 'École maternelle' : 'École élémentaire';
  const date = new Date().toLocaleDateString('fr-FR');
  const source =
    'Source : « Secteurs scolaires » de la Ville de Paris (Direction des Affaires Scolaires, DASCO), ' +
    `année scolaire ${res.annee}. Licence ODbL. Consultée le ${date}.`;
  const cell = el('div');
  cell.append(
    confidenceBlock('partial', {
      title: `${label} : secteur partagé — à confirmer`,
      message: `Plusieurs établissements se partagent le secteur de votre adresse : ${res.etablissements
        .map((e) => e.nom)
        .join(' · ')}.`,
      details: source,
    }),
  );
  if (res.shapes?.length) state.sectorShapes.push(...res.shapes);
  return cell;
}

/**
 * Règles « zone de desserte » résolues contre l'annuaire : un lycée publié
 * par la règle n'est affiché que s'il existe réellement dans l'Annuaire de
 * l'Éducation nationale (d'abord dans la commune de l'adresse, puis
 * nationalement). Une règle sans établissement identifiable est écartée —
 * jamais affichée comme une certitude.
 *
 * Les recherches nationales sont faites **en parallèle** et avec un délai
 * borné : l'API peut être lente ou saturée — la page ne doit jamais rester
 * en attente plus de quelques secondes.
 *
 * @returns {Promise<{confirmes: Array<{regle: object, school: object}>, fantomes: number}>}
 */
async function resoudreLyceesZoneDesserte(lyceesRegle, locaux) {
  const confirmes = [];
  const aChercher = [];
  for (const regle of lyceesRegle || []) {
    const school = appareillerLycee(regle.nom, regle.ville, locaux);
    if (school) {
      confirmes.push({ regle, school, ordre: confirmes.length + aChercher.length });
    } else {
      aChercher.push(regle);
    }
  }
  const LIMITE_RECHERCHES = 8;
  const DELAI_MS = 7000;
  const resultats = await Promise.all(
    aChercher.slice(0, LIMITE_RECHERCHES).map((regle, i) =>
      lyceesParNom(regle.nom, { timeout: DELAI_MS })
        .then((candidats) => ({ regle, candidats }))
        .catch(() => ({ regle, candidats: [] }))
        .then(({ regle, candidats }) => {
          const school = appareillerLycee(regle.nom, regle.ville, candidats);
          return { regle, school, ordre: confirmes.length + i };
        }),
    ),
  );
  let fantomes = Math.max(0, aChercher.length - LIMITE_RECHERCHES);
  for (const { regle, school, ordre } of resultats) {
    if (school) {
      confirmes.push({ regle, school, ordre });
    } else {
      fantomes += 1;
    }
  }
  confirmes.sort((a, b) => a.ordre - b.ordre);
  return { confirmes, fantomes };
}

/**
 * Bloc « lycée de secteur » d'après la zone de desserte publiée par le
 * rectorat de l'académie de Versailles (SAIO) — document administratif
 * extrait fidèlement (L321-2 CRPA), sans donnée personnelle.
 *
 * Seuls les lycées identifiables dans l'annuaire sont présentés ; les
 * règles sans établissement réel sont comptées et signalées honnêtement.
 */
function buildZoneDesserteResult(result, resolution) {
  const cell = el('div');
  const meta = result.meta || {};
  const { confirmes, fantomes } = resolution || { confirmes: [], fantomes: 0 };
  if (!confirmes.length) {
    cell.append(
      noticeBox(
        "La zone de desserte publiée désigne un ou des lycées que l'Annuaire de l'Éducation nationale ne permet pas d'identifier avec certitude : à confirmer auprès du rectorat.",
        { variant: 'warn', title: 'Lycée de secteur : à confirmer' },
      ),
    );
    return cell;
  }
  /* Lissé : pas de bandeau de confirmation — le titre de groupe et le
   * badge « Zone de desserte » portent l'information ; la source complète
   * reste documentée dans « Sources des données » (L321-2 CRPA). */
  const group = el('div');
  group.append(groupHeader('Lycée de secteur', confirmes.length));
  confirmes.forEach(({ school }) => {
    group.append(schoolCard(school, { role: 'sector', badge: 'Zone de desserte' }));
  });
  cell.append(group);
  if (fantomes) {
    const labels = confirmes.map(({ regle }) => (regle.ville ? `${regle.nom} (${regle.ville})` : regle.nom));
    cell.append(
      el('details', { class: 'small', style: 'margin-top:.5rem' }, [
        el('summary', { text: `Précision : ${fantomes} lycée(s) de la règle non identifié(s) dans l'annuaire` }),
        el('p', {
          text:
            `Règle publiée : ${labels.join(' · ')} — ces établissements ne sont pas affichés. ` +
            `Source : « ${meta.titre || 'Zone de desserte en fonction du domicile de résidence des élèves'} », département ${meta.departement || '?'}` +
            `${meta.rentree ? `, rentrée ${meta.rentree}` : ''} — document administratif réutilisé conformément à l'article L321-2 du CRPA.`,
        }),
      ]),
    );
  }
  return cell;
}

/**
 * Bloc « lycée de secteur » d'après la carte scolaire publiée par la
 * région académique Occitanie (Licence Ouverte) : confirmation, secteur
 * partagé ou voie non décrite — et périmètres officiels sur la carte.
 */
function buildLyceeSectorResult(result, lycees) {
  const cell = el('div');
  const date = new Date().toLocaleDateString('fr-FR');
  const source =
    'Source : « Carte scolaire des collèges, lycées publics de la région Occitanie — Rentrée 2026 » ' +
    '(région académique Occitanie, data.occitanie.education.gouv.fr, Licence Ouverte 2.0), consultée le ' +
    date + '. Les périmètres tracés sur la carte suivent la donnée officielle publiée.';
  if (result.status === 'confirmed' || result.status === 'ambiguous') {
    const confirmed = result.status === 'confirmed';
    if (!confirmed) {
      cell.append(
        confidenceBlock('partial', {
          title: 'Secteur partagé entre plusieurs lycées',
          message: 'Plusieurs lycées se partagent le secteur de votre adresse (secteur multi-lycées) : à confirmer.',
          details: source,
        }),
      );
    }
    const schoolsByUai = new Map(lycees.map((s) => [s.uai, s]));
    const group = el('div');
    group.append(groupHeader('Lycée de secteur', result.rnne.length));
    result.rnne.forEach((uai) => {
      const school = schoolsByUai.get(uai);
      if (school) {
        group.append(
          schoolCard(school, {
            role: 'sector',
            badge: confirmed ? 'Secteur de rattachement' : 'Secteur partagé — à confirmer',
          }),
        );
      } else {
        group.append(
          el('div', { class: 'list-item' }, [
            el('div', { class: 'list-item__body' }, [
              el('p', { class: 'list-item__title', text: `Lycée (code UAI ${uai})` }),
              el('p', {
                class: 'list-item__meta',
                text: "Cet établissement n'apparaît pas dans l'Annuaire de l'Éducation nationale.",
              }),
            ]),
          ]),
        );
      }
    });
    cell.append(group);
  } else if (result.status === 'not_found') {
    cell.append(
      noticeBox(
        "La carte scolaire des lycées publiée pour votre département ne décrit pas cette voie (ou aucun numéro ne correspond). Contactez la DSDEN en cas de doute.",
        { variant: 'warn', title: 'Lycée de secteur : voie non décrite dans la donnée publiée' },
      ),
    );
  }
  if (result.shapes?.length) {
    state.sectorShapes.push(...result.shapes);
  }
  if (result.status === 'confirmed' || result.status === 'ambiguous') {
    state.lyceeOccitanie = true;
  }
  return cell;
}

/**
 * Données locales de sectorisation publiées sur data.gouv.fr : quand une
 * mairie ou un département a publié la carte scolaire communale, on le
 * montre — plutôt que de dire simplement « on ne sait pas ».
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

/** Bouton discret « Voir les N autres » qui révèle la suite de la liste. */
function buildShowMore(rest, group, baseOptions) {
  const button = el('button', {
    class: 'show-more',
    type: 'button',
    text: `Voir les ${rest.length} autres`,
  });
  button.addEventListener('click', () => {
    rest.forEach((school) => {
      group.append(
        schoolCard(school, {
          ...baseOptions,
          distanceKm: baseOptions.address
            ? distanceKm(baseOptions.address, school)
            : baseOptions.distanceKm,
        }),
      );
    });
    button.remove();
  });
  return button;
}

function buildUrl(address) {
  const params = new URLSearchParams();
  params.set('q', address.label);
  params.set('citycode', address.citycode || '');
  params.set('pc', address.postcode || '');
  if (typeof address.lat === 'number') params.set('lat', String(address.lat));
  if (typeof address.lon === 'number') params.set('lon', String(address.lon));
  return `recherche-adresse.html?${params.toString()}`;
}

function updateUrl(address) {
  window.history.replaceState({}, '', buildUrl(address));
}

/* ------------------------------ Rendu ------------------------------- */

function renderSummary(address) {
  const wrap = el('div', { class: 'address-summary' });
  wrap.innerHTML = `
    <div>
      <div class="address-summary__label">Adresse recherchée</div>
      <div class="address-summary__value">${escapeHtml(address.label)}</div>
      <div class="address-summary__coords">${escapeHtml(
        [address.postcode, address.city, address.context].filter(Boolean).join(' · '),
      )}</div>
    </div>`;
  const right = el('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap;align-items:center' });
  right.append(
    el('button', {
      class: 'btn btn--secondary btn--sm',
      type: 'button',
      html: `${icons.target}<span>Recentrer la carte</span>`,
      onclick: () => {
        if (state.map && typeof address.lat === 'number') {
          state.map.setCenter(address.lat, address.lon, 16);
        }
      },
    }),
  );
  wrap.append(right);
  dom.summary.replaceChildren(wrap);
}

/** Titre de grande section : « Ce que l'on sait » / « À confirmer ». */
function sectionHead(title, subtitle) {
  const head = el('div', { class: 'results-section' });
  head.append(el('h2', { class: 'results-section__title', text: title }));
  if (subtitle) head.append(el('p', { class: 'results-section__sub', text: subtitle }));
  return head;
}

async function renderResults(address, schools, sector) {
  const container = el('div');
  const schoolsByUai = new Map(schools.map((s) => [s.uai, s]));

  /* Lycées : quand la région académique publie la carte scolaire
   * (Occitanie), le lycée de secteur peut être confirmé comme le collège. */
  let lyceeResult = null;
  if (isOccitanieDepartement(normaliseDepartement(address.depcode))) {
    try {
      lyceeResult = await secteurLyceePourAdresse(address);
    } catch {
      lyceeResult = null; // repli : notice académique classique
    }
  }

  /* Zones de desserte de l'académie de Versailles (78/91/92/95) :
   * documents officiels SAIO extraits localement — décision seulement
   * si le jeu de données du département est présent. */
  let zoneDesserte = null;
  if (!lyceeResult?.disponible) {
    try {
      zoneDesserte = await zoneDessertePourAdresse(address);
    } catch {
      zoneDesserte = null;
    }
  }
  state.zoneDesserte = zoneDesserte;

  /* Affichage en deux temps : d'abord ce qui est confirmé par la carte
   * scolaire officielle, puis tout ce qui reste à confirmer ou que l'on
   * ne peut pas déterminer — plutôt qu'un mélange de pastilles. */
  const knownWrap = el('section', { class: 'result-group result-group--known rise' });
  const restWrap = el('section', { class: 'result-group rise' });
  let knownCount = 0;
  let restCount = 0;

  /* --- Collège de secteur ---------------------------------------- */
  const collegeBlock = el('div');
  if (sector.status === 'confirmed' || sector.status === 'ambiguous') {
    const colleges = sector.rnne
      .map((rne) => schoolsByUai.get(rne))
      .filter(Boolean);
    const unknownColleges = sector.rnne.filter((rne) => !schoolsByUai.has(rne));

    /* Lissé : quand le secteur est confirmé, pas de bandeau — le titre
     * « Collège de secteur » et le badge portent déjà l'information. */
    if (sector.status === 'ambiguous') {
      collegeBlock.append(
        confidenceBlock('partial', {
          title: 'Secteur partagé par plusieurs collèges',
          message: sector.reason,
          details:
            'Rattachement établi par la carte scolaire des collèges publics (ministère de l’Éducation nationale) à partir du numéro et de la parité de votre voie. Consultée le ' +
            new Date().toLocaleDateString('fr-FR') + '.',
        }),
      );
    }

    const group = el('div');
    group.append(groupHeader('Collège de secteur', colleges.length || unknownColleges.length));
    colleges.forEach((college) => {
      group.append(
        schoolCard(college, {
          role: 'sector',
          badge: 'Secteur de rattachement',
        }),
      );
    });
    unknownColleges.forEach((rne) => {
      group.append(
        el('div', { class: 'list-item' }, [
          el('div', { class: 'list-item__body' }, [
            el('p', { class: 'list-item__title', text: `Collège (code RNE ${rne})` }),
            el('p', {
              class: 'list-item__meta',
              text: "Cet établissement n'apparaît pas dans l'Annuaire de l'Éducation nationale.",
            }),
          ]),
        ]),
      );
    });
    collegeBlock.append(group);

    if (sector.records.length) {
      const details = el('details', { class: 'small', style: 'margin-top:.6rem' });
      details.append(el('summary', { text: 'Détail du tronçon de voie rattaché' }));
      const list = el('ul', { style: 'margin:.5rem 0 0;padding-left:1.1rem;color:var(--grey-600)' });
      sector.records.slice(0, 12).forEach((record) => {
        list.append(el('li', { text: describeRecord(record) }));
      });
      details.append(list);
      collegeBlock.append(details);
    }
    if (sector.status === 'confirmed') {
      const traceButton = el('button', {
        class: 'show-more',
        type: 'button',
        text: 'Tracer les voies du secteur sur la carte (indicatif)',
      });
      traceButton.addEventListener('click', async () => {
        traceButton.disabled = true;
        traceButton.textContent = 'Géocodage des voies…';
        const { groupRecordsByStreet } = await import('./sector.js');
        const groups = groupRecordsByStreet(sector.records);
        const city = address.city || '';
        const points = await traceSectorStreets({
          mapObj: state.map,
          groups,
          city,
          cap: 12,
          onProgress: (done, total) => {
            traceButton.textContent = `Géocodage ${done}/${total}…`;
          },
        });
        traceButton.remove();
        if (state.map && points.length) {
          state.map.fitTo(
            [{ lat: address.lat, lon: address.lon }, ...points],
            { padding: 44, maxZoom: 15 },
          );
        } else {
          toast('Tracé impossible : les voies n\'ont pas pu être géocodées.', { type: 'error' });
        }
      });
      collegeBlock.append(traceButton);
    }
  } else {
    collegeBlock.append(
      confidenceBlock('unknown', {
        title: 'Collège de secteur non déterminable',
        message: sector.reason ||
          "La carte scolaire officielle ne décrit pas cette voie pour votre commune.",
        details:
          "Cela peut venir d’une voie absente de la carte scolaire, d’un numéro hors des plages publiées ou d’un département sans carte nationale. La référence reste votre DSDEN ou le conseil départemental.",
      }),
    );
    collegeBlock.append(buildLocalData(address.city));
    /* Repli de repérage : les collèges publics les plus proches — jamais
     * présentés comme un secteur (la proximité ne vaut pas sectorisation). */
    const collegesLocaux = schools.filter((s) => s.level === 'college' && s.isPublic);
    if (collegesLocaux.length) {
      const group = el('div');
      group.append(groupHeader('Collèges publics les plus proches', collegesLocaux.length));
      trierParDistance(collegesLocaux, address)
        .slice(0, PREVIEW_COUNT)
        .forEach((school) => {
          group.append(
            schoolCard(school, {
              role: 'other',
              badge: 'Collège public le plus proche (à vol d’oiseau)',
              distanceKm: distanceKm(address, school),
            }),
          );
        });
      collegeBlock.append(group);
    } else {
      const group = el('div');
      group.append(
        el('p', { class: 'small muted', text: 'Collèges publics les plus proches (repérage, à vol d’oiseau)…' }),
      );
      const proches = await nearestSchools({
        lat: address.lat,
        lon: address.lon,
        where: 'type_etablissement = "Collège"',
        limit: 5,
      });
      if (proches.length) {
        group.replaceChildren(groupHeader('Collèges publics les plus proches', proches.length));
        proches.forEach((school) => {
          group.append(
            schoolCard(school, {
              role: 'other',
              badge: 'Collège public le plus proche (à vol d’oiseau)',
              distanceKm: distanceKm(address, school),
            }),
          );
        });
      } else {
        group.replaceChildren(
          el('p', {
            class: 'small muted',
            text: "Aucun collège public référencé à proximité (25 km) dans l'Annuaire de l'Éducation nationale.",
          }),
        );
      }
      collegeBlock.append(group);
    }
    const dep = normaliseDepartement(address.depcode);
    if (DEPARTEMENTS_NON_COUVERTS[dep]) {
      collegeBlock.append(
        noticeBox(
          `Le département ${DEPARTEMENTS_NON_COUVERTS[dep]} n'a pas encore transmis sa carte scolaire à l'application nationale d'affectation. Le collège de secteur ne peut donc pas être indiqué ici.`,
          { variant: 'warn', title: 'Données absentes pour ce département' },
        ),
      );
    }
  }
  if (sector.status === 'confirmed') {
    knownWrap.append(collegeBlock);
    knownCount += 1;
  } else {
    restWrap.append(collegeBlock);
    restCount += 1;
  }

  /* --- Établissements du premier degré ---------------------------- */
  const maternelle = schools.filter((s) => (s.levels || [s.level]).includes('maternelle'));
  const elementaire = schools.filter((s) => (s.levels || [s.level]).includes('elementaire'));
  const lycees = schools.filter((s) => (s.levels || [s.level]).includes('lycee'));

  /* Paris : la Ville de Paris publie ses secteurs scolaires (écoles et
   * collèges) avec leurs périmètres officiels — on peut confirmer. */
  let parisEcoles = null;
  if (isParis(address) && (maternelle.length || elementaire.length)) {
    try {
      const [resMat, resElem, resColl] = await Promise.all([
        secteurParis('maternelle', address),
        secteurParis('elementaire', address),
        secteurParis('college', address),
      ]);
      parisEcoles = { maternelle: resMat, elementaire: resElem, college: resColl };
      state.parisSecteurs = Boolean(
        (resMat?.disponible && resMat.status !== 'not_found') ||
          (resElem?.disponible && resElem.status !== 'not_found'),
      );
      if (resMat?.annee) state.parisAnnee = resMat.annee;
      if (resElem?.annee && !state.parisAnnee) state.parisAnnee = resElem.annee;
      /* Le collège parisien est déjà confirmé par la carte scolaire
       * nationale : on trace son périmètre officiel si la Ville publie
       * le même établissement (contrôle par le nom normalisé). */
      if (resColl?.status === 'confirmed' && resColl.shapes?.length) {
        const nomColl = schoolsByUai.get(state.sector?.rnne?.[0])?.nom || '';
        const cible = normaliseNomParis(nomColl);
        const accord = cible && resColl.etablissements.some((e) => {
          const paris = normaliseNomParis(e.nom);
          return paris && (paris === cible || paris.includes(cible) || cible.includes(paris));
        });
        if (accord) state.sectorShapes.push(...resColl.shapes);
      }
    } catch {
      parisEcoles = null; // repli : notice communale classique
    }
  }

  if (maternelle.length || elementaire.length) {
    const block = el('section', { class: 'result-group' });
    const parisConfirmes = parisEcoles
      ? ['maternelle', 'elementaire'].filter(
          (t) => parisEcoles[t]?.status === 'confirmed' && parisEcoles[t]?.etablissements?.length,
        )
      : [];
    const parisPartages = parisEcoles
      ? ['maternelle', 'elementaire'].filter((t) => parisEcoles[t]?.status === 'ambiguous')
      : [];
    parisConfirmes.forEach((type) => {
      const res = parisEcoles[type];
      knownWrap.append(buildParisEcoleConfirmee(res, type, [...maternelle, ...elementaire]));
      knownCount += 1;
    });
    parisPartages.forEach((type) => {
      block.append(buildParisEcolePartagee(parisEcoles[type], type));
    });
    if (!parisConfirmes.length && !parisPartages.length) {
      block.append(
        confidenceBlock('partial', {
        title: 'Écoles : secteur fixé par la commune',
        message:
          "Le secteur des écoles est arrêté localement et n’existe pas au niveau national : les écoles ci-dessous sont celles de votre commune, à confirmer auprès d’elle.",
        details:
          "Le rattachement d’une adresse à une école maternelle ou élémentaire est décidé par la commune ou le regroupement pédagogique intercommunal (RPI) avec la DSDEN. Aucun jeu de données national ne l’attribue adresse par adresse : MonSecteur n’invente donc pas de secteur et liste simplement les établissements de la commune, publiés dans l’Annuaire de l’Éducation nationale.",
        }),
      );
    }
    block.append(buildLocalData(address.city));
    const group = el('div');
    group.append(
      groupHeader('Écoles du premier degré', maternelle.length + elementaire.length),
    );
    /* Du plus proche au plus loin : un simple repérage, jamais un secteur. */
    const ecoles = trierParDistance([...maternelle, ...elementaire], address);
    const ecolesVisibles = ecoles.slice(0, PREVIEW_COUNT);
    ecolesVisibles.forEach((school) => {
      group.append(
        schoolCard(school, {
          role: 'other',
          badge: 'Établissement de la commune',
          distanceKm: distanceKm(address, school),
        }),
      );
    });
    if (ecoles.length > PREVIEW_COUNT) {
      group.append(
        buildShowMore(ecoles.slice(PREVIEW_COUNT), group, {
          role: 'other',
          badge: 'Établissement de la commune',
          distanceKm: distanceKm(address, null),
          address,
        }),
      );
    }
    block.append(group);
    restWrap.append(block);
    restCount += 1;
  }

  /* --- Lycées ------------------------------------------------------ */
  /* Résolution des règles de desserte : un lycée publié par la règle
   * n'est affiché que s'il existe dans l'Annuaire de l'Éducation
   * nationale — une règle fantôme est écartée, jamais montrée. */
  let zoneResolution = null;
  if (zoneDesserte?.disponible && zoneDesserte.lycees?.length) {
    zoneResolution = await resoudreLyceesZoneDesserte(zoneDesserte.lycees, lycees);
    if (!zoneResolution.confirmes.length) {
      zoneDesserte = { ...zoneDesserte, status: 'unresolved' };
    }
    state.zoneDesserte = zoneDesserte;
    state.zoneResolution = zoneResolution;
  }
  /* Pour la carte : les lycées de secteur établis (Occitanie) — les
   * zones de desserte sont portées par state.zoneResolution. */
  state.lyceeSecteur =
    lyceeResult && lyceeResult.disponible
      ? { status: lyceeResult.status, rnne: lyceeResult.rnne || [] }
      : null;
  const lyceeConfirme =
    (lyceeResult && (lyceeResult.status === 'confirmed' || lyceeResult.status === 'ambiguous')) ||
    (zoneDesserte && zoneDesserte.status === 'confirmed');

  {
    const block = el('section', { class: 'result-group' });
    if (!lyceeConfirme) {
      const outil = outilLyceePourDepartement(address.depcode);
      block.append(
        noticeBox(
          outil
            ? "Lycée de secteur : votre département le publie — suivez le lien officiel ci-dessous."
            : "Lycée de secteur : selon votre académie — renseignez-vous auprès d’elle.",
          { variant: 'info', title: 'À noter',
            details: outil
              ? "Votre département publie la sectorisation des lycées (document officiel ci-dessous), mais sans licence de réutilisation ouverte : MonSecteur ne peut ni l’afficher ni l’exploiter automatiquement. Le lien officiel indique le ou les lycées de secteur de votre commune pour la seconde générale et technologique."
              : "En seconde générale et technologique, la plupart des académies définissent une zone de desserte avec priorité au domicile (Affelnet, dérogations possibles) ; en voie professionnelle, le recrutement est élargi au bassin ou à l’académie. Exception : la région académique Occitanie publie sa carte scolaire des lycées — si votre adresse y est couverte, le lycée de secteur s’affiche automatiquement." },
        ),
      );
      if (outil) {
        block.append(
          el('p', { style: 'margin-top:-.2rem' }, [
            el('a', {
              class: 'chip',
              href: outil.url,
              target: '_blank',
              rel: 'noopener noreferrer',
              html: `${icons.external}<span>${outil.label}</span>`,
            }),
          ]),
        );
      }
    }
    if (lyceeResult && lyceeResult.disponible) {
      block.append(buildLyceeSectorResult(lyceeResult, lycees));
    }
    if (zoneDesserte?.disponible) {
      block.append(buildZoneDesserteResult(zoneDesserte, zoneResolution));
    }

    /* Le secteur est établi : les « autres possibilités » ne sont pas
     * affichées — une liste générique semblerait les remettre en cause. */
    if (!lyceeConfirme) {
      const group = el('div');
      if (lycees.length) {
        /* Lycées de la commune, du plus proche au plus loin. */
        group.append(groupHeader('Lycées les plus proches', lycees.length));
        const tries = trierParDistance(lycees, address);
        tries.slice(0, PREVIEW_COUNT).forEach((school) => {
          group.append(
            schoolCard(school, {
              role: 'other',
              badge: 'Lycée de la commune',
              distanceKm: distanceKm(address, school),
            }),
          );
        });
        if (tries.length > PREVIEW_COUNT) {
          group.append(
            buildShowMore(tries.slice(PREVIEW_COUNT), group, {
              role: 'other',
              badge: 'Lycée de la commune',
              address,
            }),
          );
        }
      } else {
        /* Aucun lycée dans la commune : les publics les plus proches,
         * à titre de repérage — jamais présentés comme un secteur. */
        group.append(
          el('p', { class: 'small muted', text: 'Lycées publics les plus proches (repérage, à vol d’oiseau)…' }),
        );
        const proches = await nearestSchools({
          lat: address.lat,
          lon: address.lon,
          where: 'type_etablissement = "Lycée"',
          limit: 5,
        });
        if (proches.length) {
          group.replaceChildren(groupHeader('Lycées publics les plus proches', proches.length));
          proches.forEach((school) => {
            group.append(
              schoolCard(school, {
                role: 'other',
                badge: 'Lycée public le plus proche (à vol d’oiseau)',
                distanceKm: distanceKm(address, school),
              }),
            );
          });
        } else {
          group.replaceChildren(
            el('p', {
              class: 'small muted',
              text: "Aucun lycée public référencé à proximité (25 km) dans l'Annuaire de l'Éducation nationale.",
            }),
          );
        }
      }
      block.append(group);
    }

    if (
      (lyceeResult && lyceeResult.status === 'confirmed') ||
      (zoneDesserte && zoneDesserte.status === 'confirmed')
    ) {
      knownWrap.append(block);
      knownCount += 1;
    } else {
      restWrap.append(block);
      restCount += 1;
    }
  }

  if (!maternelle.length && !elementaire.length) {
    restWrap.append(
      noticeBox(
        "Aucune école n'est référencée dans l'Annuaire de l'Éducation nationale pour cette commune. L'adresse a peut-être été mal interprétée.",
        { variant: 'warn' },
      ),
    );
  }

  if (knownCount) {
    knownWrap.prepend(sectionHead('Ce que l’on sait'));
    container.append(knownWrap);
  }
  if (restCount) {
    restWrap.prepend(
      sectionHead(
        'À confirmer ou non déterminable',
        "Les éléments ci-dessous ne sont pas confirmés adresse par adresse par une source officielle : vérifiez auprès des autorités indiquées.",
      ),
    );
    container.append(restWrap);
  }

  dom.list.replaceChildren(container);
}

function renderSources(address, schools, sectorRecords) {
  const date = new Date().toLocaleDateString('fr-FR');
  const entries = [
    `${SOURCES.geopf.name} (${SOURCES.geopf.provider}) — autocomplétion et géocodage de l'adresse. Licence : ${SOURCES.geopf.licence}.`,
    `${SOURCES.carteScolaire.name} — ${SOURCES.carteScolaire.provider}. ${sectorRecords.length} tronçon(s) de voie pour ${address.city}. Licence : ${SOURCES.carteScolaire.licence}.`,
    `${SOURCES.annuaire.name} — ${SOURCES.annuaire.provider}. ${schools.length} établissement(s) référencé(s) pour ${address.city}. Licence : ${SOURCES.annuaire.licence}.`,
  ];
  if (state.lyceeOccitanie) {
    entries.push(
      `${SOURCES.carteScolaireOccitanie.name} — secteur de lycée confirmé et périmètres officiels. Licence : ${SOURCES.carteScolaireOccitanie.licence}. Consultée le ${date}.`,
    );
  }
  if (state.parisSecteurs) {
    entries.push(
      `${SOURCES.secteursScolairesParis.name} (${SOURCES.secteursScolairesParis.provider})${state.parisAnnee ? ` — année scolaire ${state.parisAnnee}` : ''}. Licence : ${SOURCES.secteursScolairesParis.licence}. Consultée le ${date}.`,
    );
  }
  if (state.zoneDesserte?.disponible) {
    const m = state.zoneDesserte.meta || {};
    const source =
      String(m.departement) === '77' ? SOURCES.sectorisationLycees77 : SOURCES.zonesDesserteVersailles;
    entries.push(
      `${source.name} — département ${m.departement || '?'}${m.rentree ? `, rentrée ${m.rentree}` : ''}${m.genere ? `, document généré le ${m.genere}` : ''}. ${source.licence}. Consultée le ${date}.`,
    );
  }
  const box = sourceNote(entries);
  dom.sources.replaceChildren(box);
}

/* ------------------------------ Carte ------------------------------- */

function renderMap(address, schools, sector) {
  if (!dom.mapCanvas) return;
  const center =
    typeof address.lat === 'number' ? [address.lat, address.lon] : [46.6, 2.4];
  if (!state.map) {
    state.map = createMap(dom.mapCanvas, {
      center,
      zoom: 14,
      onTileError: () => {
        if (dom.mapBar && !dom.mapBar.querySelector('.map__tilewarn')) {
          dom.mapBar.append(
            el('span', {
              class: 'map__tilewarn',
              text: 'Chargement du fond de carte en difficulté — les résultats restent lisibles.',
            }),
          );
        }
      },
    });
    if (dom.mapBar) {
      dom.mapBar.replaceChildren(
        el('div', { class: 'map__legend' }, [
          el('span', {}, [
            el('span', { class: 'map__dot map__dot--address' }),
            document.createTextNode('Adresse recherchée'),
          ]),
          el('span', {}, [
            el('span', { class: 'map__dot map__dot--sector' }),
            document.createTextNode('Collège de secteur (certain)'),
          ]),
          el('span', {}, [
            el('span', { class: 'map__dot map__dot--shared' }),
            document.createTextNode('Secteur partagé — à confirmer'),
          ]),
          el('span', {}, [
            el('span', { class: 'map__dot map__dot--polygon' }),
            document.createTextNode('Périmètre officiel du secteur de lycée'),
          ]),
          el('span', {}, [
            el('span', { class: 'map__dot map__dot--other' }),
            document.createTextNode('Autres établissements (cachés)'),
          ]),
        ]),
        el('span', { text: `© OpenStreetMap` }),
      );
    }
  }
  if (!state.map) return;
  state.map.reset();

  if (typeof address.lat === 'number') {
    state.map.addMarker({
      lat: address.lat,
      lon: address.lon,
      kind: 'address',
      label: '',
      title: address.label,
      html: popupContent({
        title: 'Adresse recherchée',
        meta: [address.postcode, address.city].filter(Boolean).join(' '),
      }),
    });
  }

  /* Vert = secteur certain (initiale du niveau). Ambre = secteur partagé
   * (choix possible, à confirmer). Les autres établissements sont masqués
   * par défaut : un bouton discret sous la carte les révèle. On ne
   * présente jamais un choix comme une certitude.
   * Secteurs établis pour les lycées : zones de desserte résolues
   * (académie de Versailles, Seine-et-Marne) et carte scolaire Occitanie. */
  const confirmedRnne = new Set([
    ...(sector?.status === 'confirmed' ? sector.rnne : []),
    ...(state.lyceeSecteur?.status === 'confirmed' ? state.lyceeSecteur.rnne : []),
    ...((state.zoneResolution?.confirmes || []).map(({ school }) => school?.uai).filter(Boolean)),
  ]);
  const sharedRnne = new Set([
    ...(sector?.status === 'ambiguous' ? sector.rnne : []),
    ...(state.lyceeSecteur?.status === 'ambiguous' ? state.lyceeSecteur.rnne : []),
  ]);

  /** Initiale du niveau affichée dans le pin : C, L, EP, EM. */
  const lettresNiveau = (s) => {
    const niveaux = s.levels || [s.level];
    if (niveaux.includes('maternelle')) return 'EM';
    if (niveaux.includes('elementaire')) return 'EP';
    if (s.level === 'college') return 'C';
    if (s.level === 'lycee') return 'L';
    return '•';
  };

  const pointsVisibles = [];
  if (typeof address.lat === 'number') pointsVisibles.push({ lat: address.lat, lon: address.lon });
  const autres = [];

  schools
    .filter((s) => typeof s.lat === 'number')
    .forEach((school) => {
      const confirmed = confirmedRnne.has(school.uai);
      const shared = sharedRnne.has(school.uai);
      const tag =
        confirmed
          ? '<span class="tag tag--confirm">' +
            (school.level === 'college'
              ? 'Collège de secteur'
              : school.level === 'lycee'
                ? 'Lycée de secteur'
                : 'Établissement de secteur') +
            '</span>'
          : shared
            ? '<span class="tag tag--partiel">Secteur partagé — à confirmer</span>'
            : `<span class="tag">${escapeHtml(LEVELS[school.level]?.label || 'Établissement')}</span>`;
      const markerConfig = {
        lat: school.lat,
        lon: school.lon,
        kind: confirmed ? 'sector' : shared ? 'shared' : 'other',
        label: confirmed ? lettresNiveau(school) : shared ? '?' : lettresNiveau(school),
        title: school.nom,
        html: popupContent({
          url: `etablissement.html?uai=${encodeURIComponent(school.uai)}`,
          title: school.nom,
          meta: [school.adresse, school.codePostal, school.commune].filter(Boolean).join(', '),
          tag,
        }),
      };
      if (confirmed || shared) {
        state.map.addMarker(markerConfig);
        pointsVisibles.push({ lat: school.lat, lon: school.lon });
      } else {
        autres.push(markerConfig);
      }
    });

  /* Lycées de secteur résolus hors de la commune (règle communale ou
   * multi-communes) : ils ne figurent pas dans la liste communale —
   * on les ajoute explicitement, verts, pour que le secteur soit visible. */
  const dejaAffiches = new Set(schools.map((s) => s.uai));
  (state.zoneResolution?.confirmes || []).forEach(({ school }) => {
    if (!school || typeof school.lat !== 'number' || dejaAffiches.has(school.uai)) return;
    state.map.addMarker({
      lat: school.lat,
      lon: school.lon,
      kind: 'sector',
      label: lettresNiveau(school),
      title: school.nom,
      html: popupContent({
        url: `etablissement.html?uai=${encodeURIComponent(school.uai)}`,
        title: school.nom,
        meta: [school.adresse, school.codePostal, school.commune].filter(Boolean).join(', '),
        tag: '<span class="tag tag--confirm">Lycée de secteur</span>',
      }),
    });
    pointsVisibles.push({ lat: school.lat, lon: school.lon });
  });

  /* Périmètres officiels (Occitanie, Paris) collectés pendant le rendu. */
  if (state.sectorShapes?.length) {
    state.map.addPolygons(state.sectorShapes);
  }

  /* Cadrage : adresse et secteur(s) uniquement — les autres ne sont pas
   * affichés, ils ne doivent pas dicter la vue. */
  state.map.fitTo(pointsVisibles, { padding: 48, maxZoom: 16 });

  /* Bouton discret : révèle (et masque à nouveau) les autres
   * établissements — écoles, lycées et collèges hors secteur. */
  dom.mapBar?.querySelectorAll('.map__toggle-autres').forEach((b) => b.remove());
  if (autres.length && dom.mapBar) {
    const bouton = el('button', {
      class: 'show-more map__toggle-autres',
      type: 'button',
      text: `Afficher les autres établissements (${autres.length})`,
    });
    let visibles = false;
    let ajoutes = [];
    bouton.addEventListener('click', () => {
      visibles = !visibles;
      if (visibles) {
        ajoutes = autres.map((cfg) => state.map.addMarker(cfg));
        bouton.textContent = 'Masquer les autres établissements';
        state.map.fitTo(
          [...pointsVisibles, ...autres.map((a) => ({ lat: a.lat, lon: a.lon }))],
          { padding: 48 },
        );
      } else {
        ajoutes.forEach((m) => m.remove());
        ajoutes = [];
        bouton.textContent = `Afficher les autres établissements (${autres.length})`;
        state.map.fitTo(pointsVisibles, { padding: 48, maxZoom: 16 });
      }
    });
    dom.mapBar.append(bouton);
  }
}
