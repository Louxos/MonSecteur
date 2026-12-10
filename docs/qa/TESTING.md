# Vérifications et tests

## Stratégie

MonSecteur privilégie des vérifications **automatisées sans navigateur** (le moteur métier est pur et testable sous Node) complétées par des **vérifications manuelles ciblées** avant publication. Le site étant statique et sans backend, les risques principaux sont : correspondance au secteur incorrecte, régression d'affichage, cas d'erreur des API mal traités, régressions d'accessibilité clavier.

## Vérifications automatisées (Node ≥ 20)

```bash
npm run build   # régénère les pages (build-pages.mjs) et les images (build-images.mjs)
npm test        # exécute tous les tests : node --test tests/*.test.js
```

Couverture actuelle (54 tests, tous exigés au vert) :

| Fichier | Périmètre |
| --- | --- |
| `tests/sector.test.js` | moteur de correspondance : normalisation de voies, plages de numéros, parité pair/impair, indices de répétition, multi-collèges, commune sans donnée — avec des tronçons réels de la carte scolaire (Rennes) |
| `tests/api.test.js` | détection des niveaux scolaires, construction des URL ODS, filtres de type (`schoolTypeFilter`), pagination (plafond `limit` 100) |
| `tests/storage.test.js` | favoris et historique : ajout, doublons, suppression, plafond 30, strictement local |
| `tests/dom.test.js` (jsdom) | combobox d'adresses et d'établissements avec réponses API réelles simulées (débounce, clavier, sélection), cartes d'établissement, états vides/erreur, dégradation sans Leaflet |
| `tests/site.test.js` | site généré : pages présentes, titres uniques, liens internes résolus, sitemap, robots, conformité éditoriale et légale |

Les fixtures d'API reproduisent la structure réelle des jeux `fr-en-annuaire-education` et `fr-en-carte-scolaire-colleges-publics`. Aucune donnée réelle d'adresse de testeur n'est utilisée.

## Vérifications manuelles avant publication

À effectuer sur `npm run serve` (http://localhost:8080) puis sur le site publié :

- Recherche par adresse : autocomplétion au clavier (flèches, Entrée, Échap), plusieurs adresses homonymes, adresse sans numéro, commune sans données.
- Résultats : le collège de secteur n'est « confirmé » que si la carte scolaire le dit ; les écoles restent « à confirmer » ; les lycées affichent le message propre à leur filière (général et technologique vs professionnel) ; sources et dates affichées.
- Recherche par établissement : menu de suggestions, filtre par niveau, fiche collège avec son secteur.
- Erreurs : couper le réseau et vérifier les messages (géocodage, annuaire, carte scolaire) et le bouton « Réessayer ».
- Favoris et historique : ajout, suppression, effacement total ; aucune donnée visible côté serveur.
- Mobile : navigation, carte, formulaires au format téléphone ; navigation clavier complète.
- Pages légales : liens fonctionnels, aucune promesse non tenue (couverture, conformité, publication).

Noter les environnements utilisés (navigateur, version) et les échecs connus ; ne présenter jamais une vérification manuelle comme automatisée.

## Publication

Avant chaque version (voir [`../releases/RELEASES.md`](../releases/RELEASES.md)) : `npm run build` puis `npm test` doivent passer sans échec, et les vérifications manuelles ci-dessus être confirmées sur le site publié après push. Les contrôles requis dans GitHub sont définis séparément dans les paramètres du dépôt.

## Démarrage propre au projet

- Prérequis : Node.js ≥ 20 ; `npm install` une seule fois.
- Commande complète : `npm run build && npm test && npm run serve`.
- Résultat attendu : 54 tests passants, site servi sur `http://localhost:8080`, aucune erreur en console.
