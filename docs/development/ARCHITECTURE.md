# Architecture

## Objectif et périmètre

MonSecteur est un **service numérique français, gratuit et sans compte**, qui aide à connaître les établissements scolaires de rattachement d'une adresse : collège de secteur d'après la carte scolaire officielle, écoles de la commune (premier degré), lycées (informatifs).

**Dans le périmètre :** recherche par adresse et par établissement, détermination du collège de secteur à partir des données officielles, carte interactive, favoris et historique locaux, pages légales et de présentation.

**Hors périmètre (volontairement) :** gestion des affectations réelles et dérogations (Affelnet, DSDEN), inscription d'élèves, comptes utilisateurs, synchronisation distante, toute sectorisation déduite de la proximité.

## Vue d'ensemble

Le site est **100 % statique**, servi par GitHub Pages, sans backend ni base de données :

```
Navigateur
├── pages .html générées à la racine (build-pages.mjs, sources dans src/)
├── assets/js/ — ES modules sans framework
│   ├── api.js          ← clients HTTP : Géoplateforme (BAN) + OpenDataSoft (MEN)
│   ├── sector.js       ← moteur de correspondance adresse ↔ tronçons de secteur
│   ├── autocomplete.js ← combobox d'adresses accessible
│   ├── school-suggest.js ← combobox d'établissements accessible
│   ├── page-*.js       ← orchestration propre à chaque page
│   ├── cards.js / ui.js / map.js / storage.js / config.js / app.js
├── assets/vendor/leaflet/ ← Leaflet 1.9.4 hébergé localement
├── assets/vendor/fonts/   ← Source Serif 4 et Inter (WOFF2, OFL)
└── assets/img/            ← logo SVG original et déclinaisons (generate-logo.py)
```

Les dépendances d'exécution du site sont **nulles** : Leaflet et les fontes sont auto-hébergés, les API publiques ne demandent aucune clé. `sharp` et `jsdom` ne servent qu'au build et aux tests (`package.json`, `devDependencies`).

## Flux principaux

1. **Autocomplétion d'adresse** — le navigateur interroge directement la Géoplateforme (`data.geopf.fr/geocodage/search/`, Base Adresse Nationale). Aucun intermédiaire.
2. **Recherche par adresse** — l'adresse choisie fournit `citycode` (INSEE) ; le navigateur interroge en parallèle :
   - la **carte scolaire des collèges publics** (`fr-en-carte-scolaire-colleges-publics`) pour les tronçons de voies de la commune — pagination par lots de 100 (`offset`) car l'API plafonne `limit` à 100 ;
   - l'**Annuaire de l'Éducation nationale** (`fr-en-annuaire-education`) pour les établissements de la commune.
   `sector.js` compare ensuite le numéro de voie saisi aux tronçons officiels : plages `n_de_voie_debut/fin`, parité (`P`/`I`/`PI`), indice de répétition (bis, ter…). Résultat : `confirmed`, `ambiguous` (multi-collèges), `range` (voie connue, numéro incompatible), `commune` (secteur communal) ou `not_found` — jamais d'inférence géographique.
3. **Recherche par établissement** — recherche par nom dans l'annuaire (`search(nom_etablissement, …)`), suggestions en menu déroulant, fiche par UAI. Pour un collège public, la fiche liste ses voies de secteur (`code_rne` ↔ carte scolaire) et propose un tracé indicatif géocodé.
4. **Stockage local** — favoris et historique dans `localStorage` (clés `monsecteur.*`). Rien ne quitte l'appareil ; aucune recherche n'est enregistrée sur un serveur.

**Frontières de confiance :** les réponses des API sont des données externes non fiables — tout texte inséré dans le DOM passe par `escapeHtml` ou `textContent`. Les requêtes partent du navigateur uniquement (`referrerPolicy: no-referrer`) ; MonSecteur n'opère aucun serveur applicatif.

## Décisions et contraintes

- **Statique et gratuit** : compatible GitHub Pages, aucun service payant, aucune clé d'API.
- **Fond de carte résilient** : les serveurs bénévoles OpenStreetMap appliquent une politique d'usage stricte et bloquent parfois des sites (403). MonSecteur rend donc les données via une chaîne de fournisseurs avec bascule automatique en cas d'échec : OpenStreetMap standard, puis OpenStreetMap France (association, accessibilité vérifiée), puis Esri World Street Map (infrastructure professionnelle, sans clé d'API, attribution complète) — l'attribution accompagne chaque fournisseur ; aucun service demandant un compte n'est utilisé.
- **Fiabilité avant confort** : un secteur n'est affiché que si la donnée officielle le dit ; les trois niveaux (`confirmed`, `partial`, `unknown`) sont visibles avec source et date de consultation.
- **Limites de données assumées et affichées** : carte scolaire nationale à 95/101 départements (Charente-Maritime, Côtes-d'Armor, Corse-du-Sud, Guadeloupe, Martinique, Mayotte absentes) ; premier degré non couvert adresse par adresse au niveau national ; lycées : zones de desserte définies académiquement (2de générale et technologique : lycée de secteur avec priorité au domicile via Affelnet ; voie professionnelle : recrutement élargi) sans référentiel national exploitable — **exception confirmée : la région académique Occitanie publie la carte scolaire des collèges ET lycées publics de ses 13 départements** (`fr-en-occitanie-carte-scolaire-des-colleges-lycees-publics`, data.occitanie.education.gouv.fr, Licence Ouverte 2.0) : granularité voie/numéro/parité, secteurs multi-lycées et périmètres géographiques (geo_shape) ; MonSecteur y confirme le lycée de secteur et trace le périmètre officiel.
- **Confidentialité par construction** : aucun cookie ni traceur (donc pas de bandeau), favoris locaux, requêtes directes navigateur → API publiques.
- **Compatibilité** : navigateurs modernes à jour (ES modules, `fetch`, `localStorage`) ; Node.js ≥ 20 pour le build et les tests. Ne prétendre à aucune compatibilité non vérifiée.
- **Recensement des canaux « lycées »** : voir `docs/development/canaux-lycees-par-departement.md` — exploité (77, 78/91/92/95, Occitanie, Paris), pistes (93 XLSX, 94 XLS), liens uniquement (Lille, Bordeaux), départements sans sectorisation (Lozère).
- **Seine-et-Marne (77) — sectorisation des lycées (communale + rue par rue)** : la DSDEN 77 publie le PDF « 2nde GT » (`dsden77.ac-creteil.fr/spip.php?article1162`) : COMMUNE | RUE | NUMÉROS | LYCÉE DE SECTEUR 1-4, avec tranches de numéros et priorités. `assets/data/zones-desserte-77.json` est **commité** (généré par `scripts/extraire-seine-et-marne.py`, rentrée en cours : plus de 500 communes et 4 700 voies rue par rue) — décision voie puis **tranche de numéros** (la plus resserrée) puis règle communale ; numéro inconnu dans une rue découpée = aucune décision (L321-2 CRPA).
- **Versailles — zones de desserte des lycées (voie par voie)** : le rectorat de l'académie de Versailles (SAIO) publie les zones de desserte des lycées publics des départements 78, 91, 92 et 95 (`bv.ac-versailles.fr/rechetab/lycee-de-secteur-{dep}-*.pdf`). Documents administratifs sans donnée personnelle : réutilisation prévue par l'article **L321-2 du CRPA** (source et date indiquées, contenu non altéré). Pipeline : `scripts/extraire-versailles.py` (pdfplumber, à lancer en local) génère `assets/data/zones-desserte-{dep}.json` — décision exacte voie puis commune uniquement à règle unique (`assets/js/versailles.js`, aucune inférence de proximité) ; sans fichier, le site présente les liens officiels et reste honnête.
- **Île-de-France hors Paris — outils officiels « lycée de secteur »** : recherche par ville de l'académie de Versailles (`bv.ac-versailles.fr/rechetab/lycees-de-secteur-proximite.html`, départements 78/91/92/95), application DSDEN 93 (`dsden93.ac-creteil.fr/sectolycee/`), sectorisations publiées des DSDEN 77 et 94. Ces documents n'ont pas de licence de réutilisation ouverte : MonSecteur les lie (page des résultats, fiche lycée) sans les extraire.
- **Paris — secteurs scolaires publiés** : la Ville de Paris (DASCO) publie sur `opendata.paris.fr` les secteurs des collèges, écoles élémentaires et maternelles avec leurs périmètres géographiques (`secteurs-scolaires-*`, licence ODbL, annuelle). Sectorisation zonale : pré-filtre serveur `within_distance` puis décision exacte point-dans-polygone côté client, dernière année scolaire retenue. À Paris, l'école de secteur est confirmée et le périmètre du collège est tracé (croisement par nom normalisé avec la confirmation nationale).
- **Lycées — canaux officiels** : le lycée de secteur est identifié automatiquement par le Service en ligne « Affectation » (accès familles via Éduconnect, `educonnect.education.gouv.fr`) ; les cartes interactives « rue → lycée » sont publiées académiquement (ex. DSDEN44 « carte d'accueil par commune et par rue », académie de Lyon pour le Rhône, plateforme open data de la région académique Occitanie). Ces publications sont locales, hétérogènes et sans licence d'exploitation uniforme : MonSecteur y renvoie (fiche lycée) sans les extraire en masse.

## Données et évolutions

Il n'y a ni base de données ni migration : les seules données persistées sont les clés `monsecteur.favoris` et `monsecteur.historique` du `localStorage`, Effacer les données du navigateur ou la page Favoris suffit à les supprimer. Les jeux de données officiels évoluent sans action du projet (carte scolaire : annuelle à la rentrée ; annuaire : continu) — la date de consultation est affichée avec chaque résultat.

## Maintenir ce document

Mettre à jour l'architecture lorsque les frontières ou flux changent (nouvelle source de données, nouveau module, changement d'hébergement). Les détails d'implémentation volatils restent documentés près du code concerné (en-têtes de modules).
