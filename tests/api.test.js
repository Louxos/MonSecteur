/**
 * Tests de la couche données (api.js) et de la configuration (config.js).
 *
 * Les fixtures d'établissements reprennent la structure réelle des jeux
 * « fr-en-annuaire-education » et « fr-en-carte-scolaire-colleges-publics ».
 */

import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

import { detectLevel, detectLevels, ApiError, odsUrl, schoolTypeFilter, odsPageUrl, filterSectorDatasets, localSectorSearchUrl } from '../assets/js/api.js';
import { matchSector } from '../assets/js/sector.js';
import { parseOccitanieCote, normaliseOccitanieRecords, isOccitanieDepartement } from '../assets/js/api.js';
import {
  pointInRing,
  geometryContainsPoint,
  ringsOfGeometry,
  latestYearRecords,
  matchParisRecords,
  normaliseNomParis,
  matchEcoleCard,
  isParis,
} from '../assets/js/paris.js';
import { outilLyceePourDepartement, OUTILS_LYCEE_IDF } from '../assets/js/lycee.js';
import {
  ZONES_DESERTE_DEPARTEMENTS,
  cleZone,
  splitVoie,
  matchZoneDesserte,
  appareillerLycee,
  communesServeesPourLycee,
} from '../assets/js/versailles.js';
import { trierParDistance } from '../assets/js/cards.js';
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

test('parseOccitanieCote décode les cotes de numéro publiées', () => {
  assert.deepEqual(parseOccitanieCote('N° impairs, de  001 à 045'), { debut: 1, fin: 45, parite: 'I' });
  assert.deepEqual(parseOccitanieCote('N° pairs, de  002 à 100'), { debut: 2, fin: 100, parite: 'P' });
  assert.deepEqual(parseOccitanieCote('Tous les N°, de  001 à 9999'), { debut: 1, fin: 9999, parite: null });
  assert.deepEqual(parseOccitanieCote('N° 12'), { debut: 12, fin: 12, parite: null });
  assert.equal(parseOccitanieCote(''), null);
  assert.equal(parseOccitanieCote(null), null);
});

test('isOccitanieDepartement reconnaît les 13 départements publiés uniquement', () => {
  assert.equal(isOccitanieDepartement('9'), true);
  assert.equal(isOccitanieDepartement('31'), true);
  assert.equal(isOccitanieDepartement('81'), true);
  assert.equal(isOccitanieDepartement('66'), true);
  assert.equal(isOccitanieDepartement('75'), false);
  assert.equal(isOccitanieDepartement('2A'), false);
  assert.equal(isOccitanieDepartement(''), false);
});

test('normaliseOccitanieRecords traduit vers la forme nationale et déplie les secteurs partagés', () => {
  const rows = [
    {
      __id: 'rec1',
      type_et_libelle: 'AVENUE DE LA COUPE',
      numero_voie_et_cote: 'Tous les N°, de  001 à 9999',
      parite: 'PI',
      no_de_voie_debut: '1',
      no_de_voie_fin: '9999',
      code_rne: ['0110022P'],
      appellation_officielle: 'Lycée Docteur Lacroix',
    },
    {
      __id: 'rec2',
      type_et_libelle: 'AVENUE JEAN JAURES',
      numero_voie_et_cote: 'N° pairs, de  002 à 100',
      code_rne: '0311334G,0311335H',
    },
  ];
  const records = normaliseOccitanieRecords(rows);
  assert.equal(records.length, 3); // rec1 : 1 RNE ; rec2 : 2 RNE dépliés
  assert.equal(records[0].code_rne, '0110022P');
  assert.equal(records[0].n_de_voie_debut, '1'); // champs structurés prioritaires
  assert.equal(records[0].parite, null); // PI = les deux côtés → pas de filtre
  const pairs = records.filter((r) => r.__id === 'rec2');
  assert.deepEqual(pairs.map((r) => r.code_rne), ['0311334G', '0311335H']);
  assert.equal(pairs[0].n_de_voie_debut, 2); // repli sur la cote texte
  assert.equal(pairs[0].parite, 'P');
});

test('le matcher national trouve le lycée de secteur Occitanie (bout en bout)', () => {
  const rows = [
    {
      __id: 'rec1',
      type_et_libelle: 'AVENUE DE LA COUPE',
      numero_voie_et_cote: 'Tous les N°, de  001 à 9999',
      code_rne: ['0110022P'],
      appellation_officielle: 'Lycée général et technologique Docteur Lacroix',
    },
    {
      __id: 'rec2',
      type_et_libelle: 'AVENUE DE LA COUPE',
      numero_voie_et_cote: 'N° pairs, de  002 à 100',
      code_rne: ['0110023Q'],
      appellation_officielle: 'Autre lycée',
    },
  ];
  // numéro pair : les deux secteurs se partagent la voie → choix, pas certitude
  const shared = matchSector(normaliseOccitanieRecords(rows), {
    street: 'avenue de la coupe',
    housenumber: '12',
  });
  assert.equal(shared.status, 'ambiguous');
  assert.deepEqual(shared.rnne, ['0110022P', '0110023Q']);
  // numéro impair : un seul secteur correspond → confirmé
  const unique = matchSector(normaliseOccitanieRecords([rows[0]]), {
    street: 'avenue de la coupe',
    housenumber: '11',
  });
  assert.equal(unique.status, 'confirmed');
  assert.deepEqual(unique.rnne, ['0110022P']);
});

test('point-dans-polygone : dedans, dehors, trou et MultiPolygon', () => {
  const square = [[0, 0], [0, 2], [2, 2], [2, 0], [0, 0]];
  assert.equal(pointInRing(1, 1, square), true);
  assert.equal(pointInRing(3, 1, square), false);
  const avecTrou = {
    type: 'Polygon',
    coordinates: [[[0, 0], [0, 4], [4, 4], [4, 0], [0, 0]], [[1, 1], [1, 3], [3, 3], [3, 1], [1, 1]]],
  };
  assert.equal(geometryContainsPoint(avecTrou, 0.5, 2), true);
  assert.equal(geometryContainsPoint(avecTrou, 2, 2), false); // dans le trou
  const feature = {
    type: 'Feature',
    geometry: {
      type: 'MultiPolygon',
      coordinates: [[[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]], [[[5, 5], [5, 6], [6, 6], [6, 5], [5, 5]]]],
    },
  };
  assert.equal(geometryContainsPoint(feature, 5.5, 5.5), true);
  assert.equal(geometryContainsPoint(feature, 2, 2), false);
  assert.equal(ringsOfGeometry(feature).length, 2);
});

test('année scolaire la plus récente retenue pour les secteurs parisiens', () => {
  const rows = [
    { annee_scol: '2023-2024' },
    { annee_scol: '2026-2027' },
    { annee_scol: '2024-2025' },
    { annee_scol: '2026-2027' },
  ];
  const latest = latestYearRecords(rows);
  assert.equal(latest.length, 2);
  assert.ok(latest.every((r) => r.annee_scol === '2026-2027'));
});

test('décision exacte Paris : un seul secteur = confirmé, chevauchement = choix', () => {
  const A = {
    lib_etab_1: 'AIME CESAIRE',
    adr_etab_1: '22 RUE PAJOL',
    annee_scol: '2026-2027',
    geo_shape: { type: 'Polygon', coordinates: [[[2.36, 48.88], [2.36, 48.89], [2.38, 48.89], [2.38, 48.88], [2.36, 48.88]]] },
  };
  const B = {
    lib_etab_1: 'FRANCOISE DOLTO',
    annee_scol: '2026-2027',
    geo_shape: { type: 'Polygon', coordinates: [[[2.37, 48.885], [2.37, 48.895], [2.39, 48.895], [2.39, 48.885], [2.37, 48.885]]] },
  };
  const C = {
    lib_etab_1: 'ECOLE X',
    lib_etab_2: 'ECOLE Y',
    annee_scol: '2026-2027',
    geo_shape: { type: 'Polygon', coordinates: [[[2.35, 48.88], [2.35, 48.89], [2.37, 48.89], [2.37, 48.88], [2.35, 48.88]]] },
  };
  const un = matchParisRecords([A, B], 2.365, 48.885); // dans A seulement
  assert.equal(un.etablissements.length, 1);
  assert.equal(un.etablissements[0].nom, 'AIME CESAIRE');
  const deux = matchParisRecords([A, B], 2.375, 48.887); // chevauchement A∩B
  assert.equal(deux.etablissements.length, 2);
  const triple = matchParisRecords([A, B, C], 2.365, 48.885); // A + C (avec 2 étab)
  assert.equal(triple.etablissements.length, 3);
});

test('appariement des noms Paris (DASCO) ↔ Annuaire de l’Éducation nationale', () => {
  assert.equal(normaliseNomParis('PIERRE GIRARD (9) ELEM'), 'PIERRE GIRARD');
  const ecoles = [{ nom: 'École élémentaire Pierre Girard' }];
  assert.equal(matchEcoleCard(ecoles, 'PIERRE GIRARD (9) ELEM')?.nom, 'École élémentaire Pierre Girard');
  assert.equal(matchEcoleCard(ecoles, 'JEAN MOULIN (12) ELEM'), null);
});

test('isParis : commune de Paris uniquement (code INSEE 75056)', () => {
  assert.equal(isParis({ citycode: '75056' }), true);
  assert.equal(isParis({ citycode: '77447' }), false);
  assert.equal(isParis({}), false);
});

test('zones de desserte Versailles : décision exacte voie puis commune à règle unique', () => {
  const data = {
    meta: { departement: '92', rentree: '2025', genere: '09/08/2025' },
    parVoie: {
      'ANTONY||A RIOU (RUELLE)': [
        { nom: 'DESCARTES', ville: 'Antony', principal: true },
        { nom: 'JEAN JAURES', ville: 'Châtenay-Malabry', principal: false },
      ],
      'ANTONY||A RIOU': [
        { nom: 'DESCARTES', ville: 'Antony', principal: true },
        { nom: 'JEAN JAURES', ville: 'Châtenay-Malabry', principal: false },
      ],
      'ANTONY||AROUET (AVENUE)': [{ nom: 'LAKANAL', ville: 'Sceaux', principal: true }],
    },
    parCommune: { CHATILLON: [{ nom: 'DESCARTES', ville: 'Antony', principal: null }] },
  };
  const voie = matchZoneDesserte(data, 'Antony', 'Ruelle A Riou');
  assert.equal(voie.length, 2);
  assert.equal(voie[0].nom, 'DESCARTES');
  const bare = matchZoneDesserte(data, 'Antony', 'A Riou');
  assert.equal(bare.length, 2);
  assert.equal(matchZoneDesserte(data, 'Antony', 'Avenue Arouet')[0].nom, 'LAKANAL');
  assert.equal(matchZoneDesserte(data, 'Antony', 'Rue Inconnue'), null);
  const commune = matchZoneDesserte(data, 'Châtillon', '');
  assert.equal(commune[0].nom, 'DESCARTES');
  assert.equal(matchZoneDesserte(data, 'Commune absente', 'Rue de Paris'), null);
  assert.equal(matchZoneDesserte(null, 'Antony', ''), null);
});

test('appareillerLycee : nom + ville du document ↔ annuaire, règle fantôme rejetée', () => {
  const annuaire = [
    { nom: 'Lycée Jean Jaurès', commune: 'Châtenay-Malabry', level: 'lycee', uai: '0920055X' },
    { nom: 'Lycée Descartes', commune: 'Antony', level: 'lycee', uai: '0920056Y' },
    { nom: 'Collège Jean Jaurès', commune: 'Châtenay-Malabry', level: 'college', uai: '0920057Z' },
  ];
  // Nom dé-saccentué du document, ville du document : appariement exact.
  const hit = appareillerLycee('JEAN JAURES', 'Châtenay-Malabry', annuaire);
  assert.equal(hit?.uai, '0920055X', 'le lycée l’emporte sur le collège homonyme');
  // Sans le mot « Lycée » dans le nom publié, la sous-chaîne suffit.
  assert.equal(appareillerLycee('DESCARTES', 'Antony', annuaire)?.uai, '0920056Y');
  // Ville publiée sans établissement correspondant : jamais un homonyme
  // d'une autre commune.
  assert.equal(appareillerLycee('DESCARTES', 'Sceaux', annuaire), null);
  // Commune désignée avec un seul lycée d'un nom éloigné : identification.
  const seul = [{ nom: 'Lycée des Métiers du Bocage', commune: 'Ville-Écartée', level: 'lycee', uai: '001A' }];
  assert.equal(appareillerLycee('LYCÉE REGIONAL', 'Ville-Écartée', seul)?.uai, '001A');
  // Règle fantôme : aucun établissement réel.
  assert.equal(appareillerLycee('LYCEE FANTOME', 'Nulle-part-sur-Orge', annuaire), null);
  assert.equal(appareillerLycee('', '', annuaire), null);
});

test('communesServeesPourLycee : toutes les règles qui désignent le lycée', () => {
  const data = {
    parVoie: {
      'ANTONY||A RIOU (RUELLE)': [
        { nom: 'DESCARTES', ville: 'Antony' },
        { nom: 'JEAN JAURES', ville: 'Châtenay-Malabry' },
      ],
      'CHATILLON||GRAND RUE (RUE)': [{ nom: 'DESCARTES', ville: 'Antony' }],
    },
    parVoieNumeros: {
      'ANTONY||CHEMIN DES ECOLES': [
        { min: 1, max: 40, parite: 'pair', lycees: [{ nom: 'JEAN JAURES', ville: 'Châtenay-Malabry' }] },
      ],
    },
    parCommune: { VERIERES: [{ nom: 'JEAN JAURES', ville: 'Châtenay-Malabry' }] },
  };
  const jaurès = communesServeesPourLycee(data, 'Lycée Jean Jaurès', 'Châtenay-Malabry');
  assert.deepEqual(jaurès.communes, ['ANTONY', 'VERIERES']);
  assert.equal(jaurès.voies, 3, 'voie + tranche + règle communale');
  const descartes = communesServeesPourLycee(data, 'Descartes', 'Antony');
  assert.deepEqual(descartes.communes, ['ANTONY', 'CHATILLON']);
  assert.deepEqual(communesServeesPourLycee(data, 'Inconnu', 'Partout'), { communes: [], voies: 0 });
  assert.deepEqual(communesServeesPourLycee(null, 'X', 'Y'), { communes: [], voies: 0 });
});

test('trierParDistance : du plus proche au plus loin, sans coordonnées en fin', () => {
  const origine = { lat: 48.8, lon: 2.3 };
  const proches = trierParDistance(
    [
      { nom: 'loin', lat: 49.2, lon: 2.9 },
      { nom: 'pres', lat: 48.81, lon: 2.31 },
      { nom: 'sans-point', lat: null, lon: null },
    ],
    origine,
  );
  assert.deepEqual(proches.map((s) => s.nom), ['pres', 'loin', 'sans-point']);
});

test('données réelles DSDEN 77 (rentrée en cours) : décisions exactes', () => {
  const data = JSON.parse(
    readFileSync(new URL('../assets/data/zones-desserte-77.json', import.meta.url), 'utf8'),
  );
  assert.ok(data.meta && data.meta.departement === '77', 'métadonnées du département présentes');
  assert.ok(data.meta.rentree, 'rentrée indiquée');
  assert.ok(
    Object.keys(data.parCommune).length > 400 && Object.keys(data.parVoieNumeros).length > 2000,
    'couverture communale et rue par rue présentes',
  );
  // Soisy-Bouy : règle communale → Provins
  const soisy = matchZoneDesserte(data, 'Soisy-Bouy', 'Rue inconnue', {});
  assert.ok(soisy && soisy.length >= 1, 'Soisy-Bouy résolu');
  assert.equal(soisy[0].ville, 'PROVINS');
  // Chelles : tranches de numéros sur l'avenue de Claye
  const moitie = matchZoneDesserte(data, 'Chelles', 'Avenue de Claye', { number: 55 });
  const haut = matchZoneDesserte(data, 'Chelles', 'Avenue de Claye', { number: 300 });
  assert.ok(moitie && haut, 'tranches de Chelles résolues');
  assert.notEqual(moitie[0].nom, haut[0].nom, 'les deux moitiés de la voie diffèrent');
});

test('rues découpées par tranches de numéros (DSDEN 77) : décision avec numéro, jamais sans', () => {
  const data = {
    parVoie: {},
    parVoieNumeros: {
      'CHELLES||ALEXIS LEGRAND (ALLEE)': [
        { min: 1, max: 40, parite: 'pair', lycees: [{ nom: 'Gaston Bachelard', ville: 'CHELLES', principal: true }] },
        { min: 1, max: 9999, parite: 'impair', lycees: [{ nom: 'Jehan de Chelles', ville: 'CHELLES', principal: true }] },
        { min: 41, max: 9999, parite: null, lycees: [{ nom: 'René Descartes', ville: 'CHAMPS SUR MARNE', principal: true }] },
      ],
    },
    parCommune: {},
  };
  const pair = matchZoneDesserte(data, 'Chelles', 'Allée Alexis Legrand', { number: '12' });
  assert.equal(pair[0].nom, 'Gaston Bachelard');
  const impair = matchZoneDesserte(data, 'Chelles', 'Allée Alexis Legrand', { number: 15 });
  assert.equal(impair[0].nom, 'Jehan de Chelles');
  const haut = matchZoneDesserte(data, 'Chelles', 'Allée Alexis Legrand', { number: 55 });
  assert.equal(haut[0].nom, 'René Descartes');
  assert.equal(matchZoneDesserte(data, 'Chelles', 'Allée Alexis Legrand', {}), null, 'sans numéro : pas de décision');
  assert.equal(matchZoneDesserte(data, 'Chelles', 'Allée Alexis Legrand', { number: 'abc' }), null);
  const commune = matchZoneDesserte({ parVoie: {}, parVoieNumeros: {}, parCommune: { MELUN: [{ nom: 'Jacques Amyot', ville: 'MELUN' }] } }, 'Melun', '', {});
  assert.equal(commune[0].nom, 'Jacques Amyot');
});

test('normalisation des clés et des voies (zones de desserte)', () => {
  assert.equal(cleZone('Le Pré-Saint-Gervais'), 'LE PRE-SAINT-GERVAIS');
  assert.deepEqual(splitVoie('rue Charles Péguy'), { type: 'RUE', nom: 'CHARLES PEGUY' });
  assert.deepEqual(splitVoie('A Riou'), { type: '', nom: 'A RIOU' });
  assert.deepEqual(splitVoie(''), { type: '', nom: '' });
  assert.deepEqual([...ZONES_DESERTE_DEPARTEMENTS].sort(), ['77', '78', '91', '92', '93', '94', '95']);
});

test('outils officiels « lycée de secteur » d\'Île-de-France par département', () => {
  assert.ok(outilLyceePourDepartement('77').url.includes('dsden77'), '77 → DSDEN 77');
  assert.ok(outilLyceePourDepartement('93').url.includes('sectolycee'), '93 → application DSDEN 93');
  assert.ok(outilLyceePourDepartement('94').url.includes('dsden94'), '94 → DSDEN 94');
  for (const dep of ['78', '91', '92', '95']) {
    assert.ok(outilLyceePourDepartement(dep).url.includes('ac-versailles'), `${dep} → académie de Versailles`);
  }
  assert.equal(outilLyceePourDepartement('75'), null, 'Paris : Affelnet, pas d\'outil à lier');
  assert.equal(outilLyceePourDepartement('13'), null, 'Hors IDF : pas d\'outil');
  assert.equal(outilLyceePourDepartement('7'), outilLyceePourDepartement('07'), 'padding 1 chiffre');
  assert.equal(Object.keys(OUTILS_LYCEE_IDF).length, 7);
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
