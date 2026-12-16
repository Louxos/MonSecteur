# MonSecteur

**Votre adresse, vos établissements.**

MonSecteur est un service numérique français, gratuit et sans compte, qui aide à
connaître les **établissements scolaires de rattachement** d'une adresse : collège
de secteur d'après la carte scolaire officielle du ministère, écoles maternelles
et élémentaires de la commune, lycées — avec un niveau de fiabilité affiché pour
chaque information.

Un projet indépendant créé par **Louxos** dans le cadre de
[LouxosCorporation](https://louxos-corporation.netlify.app/).

- **État :** en développement (`0.x`)
- **Version actuelle :** `0.1.0` — voir le [journal des versions](docs/releases/CHANGELOG.md)
- **Site en ligne :** [louxos.github.io/MonSecteur](https://louxos.github.io/MonSecteur/)
- **Responsable :** LouxosCorporation — projets et tâches gérés dans LouxosLab, code hébergé sur GitHub

---

## Le projet en deux minutes

Dans de nombreuses villes, le collège de rattachement change selon la rue —
parfois selon le numéro (pair/impair). MonSecteur permet de saisir une adresse
française et de connaître, quand les données officielles le permettent,
l'établissement correspondant.

Le principe fondateur du service :

> **La proximité géographique n'est pas une preuve de sectorisation.**
> MonSecteur n'affiche un établissement comme « de secteur » que si une source
> officielle le dit. Sinon, il l'explique clairement.

### Les trois niveaux de fiabilité

| État | Signification |
| --- | --- |
| **Secteur confirmé par une source officielle** | La carte scolaire rattache explicitement le tronçon de voie à cet établissement. |
| **Information officielle disponible mais à confirmer** | L'information existe et est officielle, mais elle ne permet pas de conclure pour l'adresse saisie (cas des écoles du premier degré). |
| **Secteur non déterminable** | La donnée n'existe pas ou n'est pas assez précise ; l'écran indique ce qui manque et vers qui se tourner. |

Chaque résultat affiche ses **sources** et la **date de consultation**.

---

## Fonctionnalités

- **Recherche par adresse** avec autocomplétion de la Base Adresse Nationale
  (navigation clavier complète, saisie manuelle possible) ;
- **Collège de secteur** déterminé par correspondance exacte de voie, de numéro
  et de parité dans la carte scolaire officielle ;
- **Écoles maternelles et élémentaires** de la commune, présentées comme données
  communales à confirmer localement — jamais comme un secteur déduit ;
- **Lycées** de la commune, informatifs (la sectorisation ne s'applique pas au lycée) ;
- **Recherche par établissement** (nom, avec filtre par niveau) et **fiche détaillée** :
  adresse, statut, coordonnées, circonscription, rattachements, site officiel ;
- **Fiche collège** : liste des voies du secteur officiel et tracé indicatif sur la carte ;
- **Carte interactive** (Leaflet + fonds OpenStreetMap) : adresse, établissements,
  repères couleur, fenêtres d'information ;
- **Favoris et historique** enregistrés dans le navigateur (localStorage),
  consultables et effaçables depuis une page dédiée ;
- **Accessibilité** : navigation clavier, rôles ARIA sur la combobox, libellés
  explicites, contrastes soignés, `lang="fr"`, skip-link ;
- **SEO** : titres et descriptions par page, Open Graph, sitemap, robots.txt,
  manifeste web, favicon SVG.

## Ce que le service ne fait pas (volontairement)

- Il **n'infère jamais** un secteur à partir de la distance la plus courte ;
- Il **n'affiche pas** d'école de secteur au premier degré : cette décision relève
  de la commune ou du RPI avec la DSDEN et n'existe pas dans un jeu de données
  national — le service l'explique à la place ;
- Il ne gère ni les **dérogations**, ni les **affectations réelles** (Affelnet),
  qui relèvent de l'administration ;
- Il ne fonctionne que pour la **France** (métropole et DROM-COM quand les données
  existent).

---

## Sources officielles

| Source | Organisme | Usage | Licence |
| --- | --- | --- | --- |
| [Géoplateforme — géocodage](https://data.geopf.fr/geocodage/search/) | IGN / Etalab (BAN) | Autocomplétion et géocodage des adresses | Licence Ouverte v2.0 / ODbL |
| [Carte scolaire des collèges publics](https://data.education.gouv.fr/explore/dataset/fr-en-carte-scolaire-colleges-publics/) | Ministère de l'Éducation nationale (DGESCO) | Tronçons de voies ↔ collège de rattachement | Licence Ouverte v2.0 |
| [Annuaire de l'Éducation nationale](https://data.education.gouv.fr/explore/dataset/fr-en-annuaire-education/) | Ministère de l'Éducation nationale (DNE) | Fiches établissements, statut, coordonnées | Licence Ouverte v2.0 |
| [Fonds de carte OpenStreetMap](https://www.openstreetmap.org/copyright) | Contributeurs OSM | Visualisation cartographique | ODbL |

**Limites connues des données :**

- **Paris** : la Ville de Paris publie ses secteurs scolaires (écoles maternelles, écoles élémentaires et collèges, périmètres officiels, licence ODbL) — à Paris, l'école de secteur est confirmée et le périmètre du collège est tracé sur la carte.
- **Île-de-France (hors Paris) — zones de desserte des lycées ACTIVÉES pour 77, 78, 91, 92 et 95** : données officielles (rentrée 2026) commitées dans `assets/data/` — 77 : 4 792 voies numérotées sur 503 communes (DSDEN 77) ; 78/91/92/95 : 5 122 à 9 166 voies rue par rue (rectorat de Versailles, SAIO), avec plages « depuis x jusqu'au y côté pair/impair » migrées en tranches de numéros ; le lycée de secteur 2de GT s'affiche confirmé, voie par voie. **93** : extracteur prêt (`python scripts/extraire-seine-saint-denis.py --debug`) mais données pas encore intégrées — l'outil officiel `sectolycee` est présenté en lien. **94** : le document source publié présente un tableau inversé et non exploitable fidèlement ; les données ont été retirées et un parseur dédié reste à écrire — l'outil officiel DSDEN 94 est présenté en lien. `scripts/radar-lycees.py` cherche d'autres départements publiant leurs données. Ces documents administratifs sont réutilisés conformément à l'article L321-2 du CRPA ; `python scripts/nettoyer-donnees.py` normalise les fichiers extraits (mojibake, clés parasites) — le lycée de secteur devient **confirmé** sur la page d'adresse (sinon, liens officiels présentés).
- La région académique Occitanie publie la carte scolaire **des collèges ET des lycées publics** de ses 13 départements (licence ouverte) : le lycée de secteur y est confirmé comme le collège, avec le périmètre officiel tracé sur la carte. Ailleurs, la référence reste l'académie ou la DSDEN.
- La carte scolaire nationale couvre **95 départements sur 101** pour l'année en
  cours (Charente-Maritime, Côtes-d'Armor, Corse-du-Sud, Guadeloupe, Martinique
  et Mayotte n'ont pas transmis leur carte) ; le service l'indique explicitement
  pour les adresses concernées ;
- La maille de la carte scolaire est le **tronçon de voie** : une voie peut être
  répartie entre plusieurs collèges selon la parité ;
- L'annuaire décrit l'implantation des établissements, pas leur secteur ;
- Les données sont celles de l'année scolaire en cours ; la date de consultation
  est affichée avec chaque résultat.

Ces sources sont utilisées sans clé d'API et sans coût : aucun service payant
n'est mobilisé.

---

## Architecture

Site **100 % statique**, sans backend, sans base de données, sans compte :

```
MonSecteur/
├── index.html, recherche-adresse.html, …   ← pages générées (racine = site publié)
├── src/
│   ├── pages/                              ← sources des pages (front-matter + HTML)
│   └── partials/                           ← head, header, footer partagés
├── assets/
│   ├── css/style.css                       ← design system (mobile-first)
│   ├── js/                                 ← ES modules métier
│   │   ├── api.js                          ← Géoplateforme + ODS (annuaire, carte scolaire)
│   │   ├── sector.js                       ← moteur de correspondance au secteur
│   │   ├── autocomplete.js                 ← combobox BAN accessible
│   │   ├── page-*.js                       ← logique propre à chaque page
│   │   └── …                               ← ui, cards, map, storage, config
│   ├── vendor/leaflet/                     ← Leaflet 1.9.4 hébergé localement
│   └── vendor/fonts/                       ← Source Serif 4 & Inter (WOFF2, OFL)
│   └── img/                                ← logo SVG original + déclinaisons (dont lockups tricolores)
├── scripts/
│   ├── build-pages.mjs                     ← assembleur de pages + SEO
│   ├── build-images.mjs                    ← PNG (favicon, icônes, OG) depuis les SVG
│   ├── generate-logo.py                    ← générateur du logo (fontTools + HarfBuzz)
│   └── serve.mjs                           ← serveur de développement
└── tests/                                  ← tests Node (node:test + jsdom)
```

**Identité visuelle.** Le symbole — un « M » formé de deux toits et d'un point
rouge au creux de la lettre — existe en version claire, sombre, verticale et
**tricolore** : une barre bleu-blanc-rouge souligne le logotype sur l'en-tête,
le pied de page et l'image de partage, en clin d'œil sobre à la signature
française du service. Tout est régénérable par `python3 scripts/generate-logo.py`.

**Le chemin de recherche complet :** l'adresse est géocodée (Géoplateforme) →
son `citycode` (INSEE) sert de clef pour la carte scolaire et l'annuaire →
`sector.js` compare le numéro saisi aux tronçons officiels (plages de numéros,
parité, indice de répétition) → le résultat est présenté avec son niveau de
fiabilité et ses sources.

**Confidentialité par construction :** aucun traceur, aucun cookie, aucune donnée
envoyée à un serveur applicatif. Les requêtes d'adresses et d'établissements sont
adressées directement par le navigateur aux API publiques ci-dessus ; les favoris
et l'historique restent dans le navigateur.

---

## Développement

Prérequis : Node.js ≥ 20, Python 3 (uniquement pour régénérer le logo).

```bash
npm install            # dépendances de développement (sharp, jsdom)
npm run build          # pages + images (les pages générées sont committées)
npm test               # 78 tests (moteur de secteur, API, stockage, DOM, site)
npm run serve          # serveur local sur http://localhost:8080
```

Le site publié est la racine du dépôt : les pages générées sont commitées, ce qui
garantit que GitHub Pages sert exactement ce qui a été testé.

### Déploiement GitHub Pages

GitHub Pages est configuré pour publier la branche `main` à la racine.
À la fusion de cette branche dans `main`, le site est servi à
`https://louxos.github.io/MonSecteur/` sans étape de compilation côté Pages
(le fichier `.nojekyll` désactive le traitement Jekyll).

---

## Contribuer

Les signalements d'erreur (commune, voie, numéro, établissement attendu) et les
propositions sont bienvenus dans les
[issues GitHub](https://github.com/Louxos/MonSecteur/issues). La documentation
complète du projet vit dans [`docs/`](docs/README.md) :

- [Architecture](docs/development/ARCHITECTURE.md) · [Standards de code](docs/development/CODING_STANDARDS.md) · [Convention de commits](docs/development/COMMIT_CONVENTION.md) · [Branches](docs/development/BRANCHING.md)
- [Tests](docs/qa/TESTING.md) · [Sécurité](docs/qa/SECURITY.md) · [Contribuer](docs/instructions/CONTRIBUTING.md) · [Code de conduite](docs/instructions/CODE_OF_CONDUCT.md)
- [Versionnement](docs/releases/VERSIONING.md) · [Changelog](docs/releases/CHANGELOG.md) · [Publication](docs/releases/RELEASES.md) · [Mises à jour](docs/releases/UPDATES.md)

## Versionnement

Le projet suit SemVer `MAJOR.MINOR.PATCH` avec des tags `vX.Y.Z` ; la version
courante est affichée dans le pied de page du site. Une GitHub Release accompagne
chaque version MINOR ou MAJOR. Voir la
[politique de versionnement](docs/releases/VERSIONING.md).

## Licence

Code source sous [licence MIT](LICENSE) (Copyright 2026 Louxos).
Les données publiques réutilisées restent soumises à leurs licences propres
(Licence Ouverte 2.0, ODbL) ; les fontes Source Serif 4 et Inter sont sous
SIL Open Font License 1.1. Le logo et l'identité visuelle sont des créations
originales de l'auteur.
