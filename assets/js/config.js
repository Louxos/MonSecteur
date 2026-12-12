/**
 * MonSecteur — configuration et sources de données.
 *
 * Toutes les sources listées ici sont des services publics et gratuits.
 * Aucune clé d'API n'est requise : le site fonctionne sans back-end.
 */

export const SITE = {
  name: 'MonSecteur',
  version: '0.11.0',
  tagline: 'Votre adresse, vos établissements.',
  creator: 'Louxos',
  organisation: 'LouxosCorporation',
  organisationUrl: 'https://louxos-corporation.netlify.app/',
  repository: 'https://github.com/Louxos/MonSecteur',
};

export const SOURCES = {
  geopf: {
    id: 'geopf',
    name: 'Géoplateforme — service de géocodage',
    provider: "IGN / Etalab (Base Adresse Nationale)",
    url: 'https://data.geopf.fr/geocodage/search/',
    page: 'https://geoplateforme.fr/',
    licence: 'Licence Ouverte v2.0 / ODbL (Base Adresse Nationale)',
    coverage: 'France métropolitaine et DROM-COM',
    frequency: 'Mise à jour continue (BAN)',
  },
  annuaire: {
    id: 'annuaire',
    dataset: 'fr-en-annuaire-education',
    name: 'Annuaire de l’Éducation nationale',
    provider: 'Ministère de l’Éducation nationale et de la Jeunesse (DNE)',
    url: 'https://data.education.gouv.fr/explore/dataset/fr-en-annuaire-education/',
    api: 'https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-annuaire-education/records',
    licence: 'Licence Ouverte v2.0 (Etalab)',
    coverage: 'France métropolitaine et DROM-COM',
    frequency: 'Mise à jour continue (publication mensuelle annoncée)',
  },
  carteScolaire: {
    id: 'carteScolaire',
    dataset: 'fr-en-carte-scolaire-colleges-publics',
    name: 'Carte scolaire des collèges publics',
    provider: 'Ministère de l’Éducation nationale (DGESCO) — agrégation des cartes scolaires départementales',
    url: 'https://data.education.gouv.fr/explore/dataset/fr-en-carte-scolaire-colleges-publics/',
    api: 'https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-carte-scolaire-colleges-publics/records',
    licence: 'Licence Ouverte v2.0 (Etalab)',
    coverage: '95 départements sur 101 (année scolaire en cours)',
    frequency: 'Annuelle, à la rentrée scolaire',
  },
  carteScolaireOccitanie: {
    id: 'carteScolaireOccitanie',
    dataset: 'fr-en-occitanie-carte-scolaire-des-colleges-lycees-publics',
    name: 'Carte scolaire des collèges et lycées publics — région académique Occitanie',
    provider: "Ministère de l'Éducation nationale — région académique Occitanie (agrégation des fichiers départementaux utilisés par les DSDEN)",
    url: 'https://data.occitanie.education.gouv.fr/explore/dataset/fr-en-occitanie-carte-scolaire-des-colleges-lycees-publics/',
    api: 'https://data.occitanie.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-occitanie-carte-scolaire-des-colleges-lycees-publics/records',
    licence: 'Licence Ouverte 2.0 (Etalab)',
    coverage: '13 départements : 09, 11, 12, 30, 31, 32, 34, 46, 48, 65, 66, 81, 82 — collèges et lycées publics, voie par voie (numéros et parité) avec périmètres géographiques',
    frequency: 'Annuelle, à la rentrée scolaire',
  },
  secteursScolairesParis: {
    id: 'secteursScolairesParis',
    dataset: 'secteurs-scolaires-colleges',
    name: 'Secteurs scolaires de Paris — collèges, écoles élémentaires et maternelles',
    provider: 'Direction des Affaires Scolaires (DASCO) — Ville de Paris',
    url: 'https://opendata.paris.fr/explore/dataset/secteurs-scolaires-colleges/',
    api: 'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/secteurs-scolaires-colleges/records',
    licence: 'Open Database License (ODbL)',
    coverage: 'Paris uniquement — périmètres géographiques officiels par année scolaire',
    frequency: 'Annuelle, à la rentrée scolaire',
  },
  zonesDesserteVersailles: {
    id: 'zonesDesserteVersailles',
    dataset: 'lycee-de-secteur-{dep}',
    name: 'Zones de desserte des lycées publics — académie de Versailles',
    provider: 'SAIO — Rectorat de l’académie de Versailles',
    url: 'https://bv.ac-versailles.fr/rechetab/lycees-de-secteur-proximite.html',
    api: 'https://bv.ac-versailles.fr/rechetab/',
    licence: 'Document administratif — article L321-2 du CRPA (source et date indiquées, contenu non altéré)',
    coverage: 'Départements 78, 91, 92 et 95 — zones de desserte des lycées voie par voie',
    frequency: 'À chaque rentrée scolaire',
  },
  sectorisationLycees77: {
    id: 'sectorisationLycees77',
    dataset: 'sectorisation-lycees-77',
    name: 'Sectorisation des lycées publics de Seine-et-Marne (2nde générale et technologique)',
    provider: 'DSDEN de Seine-et-Marne (académie de Créteil)',
    url: 'https://www.dsden77.ac-creteil.fr/spip.php?article1162',
    api: 'https://www.dsden77.ac-creteil.fr/',
    licence: 'Document administratif — article L321-2 du CRPA (source et date indiquées, contenu non altéré)',
    coverage: 'Seine-et-Marne (77) — sectorisation communale et rue par rue avec tranches de numéros',
    frequency: 'À chaque rentrée scolaire',
  },
  contoursCommunes: {
    id: 'contoursCommunes',
    dataset: 'decoupage-administratif-communal',
    name: 'Contours des communes — service de géographie',
    provider: 'IGN / Étalab (Découpage administratif)',
    url: 'https://geo.api.gouv.fr/',
    api: 'https://geo.api.gouv.fr/communes',
    licence: 'Licence Ouverte v2.0 (Étalab)',
    coverage: 'France métropolitaine et DROM-COM',
    frequency: 'Mise à jour à chaque recensement géographique',
  },
  osm: {
    id: 'osm',
    name: 'Fonds de carte OpenStreetMap',
    provider: 'Contributeurs OpenStreetMap',
    url: 'https://www.openstreetmap.org/copyright',
    licence: 'ODbL',
  },
};

/** Types d'établissement retenus par le service. */
export const LEVELS = {
  maternelle: { key: 'maternelle', label: 'École maternelle', plural: 'Écoles maternelles' },
  elementaire: { key: 'elementaire', label: 'École élémentaire', plural: 'Écoles élémentaires' },
  college: { key: 'college', label: 'Collège', plural: 'Collèges' },
  lycee: { key: 'lycee', label: 'Lycée', plural: 'Lycées' },
};

export const LEVEL_ORDER = ['maternelle', 'elementaire', 'college', 'lycee'];

/** Niveaux de fiabilité exigés par la charte éditoriale du service. */
export const RELIABILITY = {
  confirmed: {
    key: 'confirmed',
    label: 'Secteur confirmé par une source officielle',
    className: 'confidence--confirm',
    tagClass: 'tag--confirm',
  },
  partial: {
    key: 'partial',
    label: 'Information officielle disponible mais à confirmer',
    className: 'confidence--partiel',
    tagClass: 'tag--partiel',
  },
  unknown: {
    key: 'unknown',
    label: 'Secteur non déterminable avec les données disponibles',
    className: 'confidence--inconnu',
    tagClass: 'tag--inconnu',
  },
};

/** Champs sélectionnés pour l'Annuaire de l'Éducation nationale. */
export const ANNUAIRE_FIELDS = [
  'identifiant_de_l_etablissement',
  'nom_etablissement',
  'type_etablissement',
  'statut_public_prive',
  'adresse_1',
  'adresse_2',
  'adresse_3',
  'code_postal',
  'code_commune',
  'nom_commune',
  'code_departement',
  'libelle_departement',
  'code_academie',
  'libelle_academie',
  'code_region',
  'libelle_region',
  'position',
  'latitude',
  'longitude',
  'web',
  'mail',
  'telephone',
  'code_nature',
  'libelle_nature',
  'ecole_maternelle',
  'ecole_elementaire',
  'code_circonscription',
  'nom_circonscription',
  'etablissement_mere',
  'type_rattachement_etablissement_mere',
  'rpi_concentre',
  'rpi_disperse',
  'appartenance_education_prioritaire',
  'date_ouverture',
  'date_maj_ligne',
  'etat',
  'ministere_tutelle',
  'fiche_onisep',
].join(',');

/** Champs sélectionnés pour la carte scolaire des collèges publics. */
export const SECTEUR_FIELDS = [
  'code_region',
  'libelle_region',
  'code_academie',
  'libelle_academie',
  'code_departement',
  'libelle_departement',
  'code_postal',
  'code_insee',
  'libelle_commune',
  'lieu_dit',
  'type_et_libelle',
  'n_de_voie_debut',
  'indice_de_repetition_debut',
  'n_de_voie_fin',
  'indice_de_repetition_fin',
  'parite',
  'code_rne',
  'secteur_unique',
].join(',');

export const STORAGE_KEYS = {
  favoris: 'monsecteur.favoris.v1',
  historique: 'monsecteur.historique.v1',
};

export const MAX_HISTORIQUE = 30;
export const MAX_FAVORIS = 100;
