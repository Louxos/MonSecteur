# Standards de code

Ces règles complètent le modèle technologiquement neutre de LouxosCorporation avec les choix réels de MonSecteur : JavaScript ES modules, CSS sans préprocesseur, HTML généré par script, Python pour la génération du logo.

## Lisibilité

- Choisir des noms explicites et cohérents avec le vocabulaire du domaine : `secteur`, `tronçon`, `parité`, `uai`, `citycode` (INSEE)…
- Préférer des unités de code petites et à responsabilité compréhensible : un module par responsabilité (`api.js` = clients HTTP, `sector.js` = correspondance, `storage.js` = persistance locale).
- Éviter la duplication inutile et les abstractions sans besoin concret ; ne pas introduire de framework tant qu'un besoin réel ne l'exige pas.
- Documenter les décisions non évidentes, les contrats publics et les limites en tête de module (JSDoc concise).
- Utiliser l'encodage UTF-8 ; le texte affiché est en français avec une typographie soignée (guillemets « », apostrophes typographiques, espaces insécables).

## Fiabilité et sécurité

- Valider les données aux frontières de confiance : toute réponse d'API est **non fiable**. Insérer du texte via `textContent` ou `escapeHtml` — jamais d'interpolation brute d'une donnée externe dans `innerHTML` sans échappement.
- Traiter explicitement les erreurs réseau, HTTP (400, 429…), annulation (`AbortError`) et indisponibilité : chaque écran prévoit son état d'erreur et de réessai.
- Réduire au strict nécessaire : aucune clé d'API, aucun secret, aucune donnée personnelle dans le code, les tests ou les journaux. MonSecteur n'a besoin d'aucun secret pour fonctionner.
- Les requêtes partent du navigateur avec `referrerPolicy: no-referrer` ; ne pas ajouter de service tiers sans mettre à jour la politique de confidentialité du site.
- Examiner toute nouvelle dépendance (provenance, maintenance, licence, poids) — et se demander d'abord si elle est vraiment nécessaire.

## Spécificités du projet

- **JavaScript** : ES modules natifs, sans build applicatif ; `const` par défaut, fonctions pures quand possible (le moteur `sector.js` est testable sans DOM) ; code exécuté par les pages organisé dans `DOMContentLoaded`.
- **API OpenDataSoft** : passer par les helpers de `api.js` (`odsUrl`, `odsPageUrl`, `fetchOdsAll`) — ne jamais construire une URL ODS en dehors de ce module. `limit` plafonne à 100 : tout grand ensemble doit passer par la pagination.
- **API Géoplateforme** : endpoint `data.geopf.fr/geocodage/search/` avec `q`, `limit`, `autocomplete` — le paramètre `index=StreetAddress` provoque des erreurs et est proscrit.
- **CSS** : variables du design system (`assets/css/style.css`) — bleu marine `#0B2545`, ivoire `#FAF8F3`, rouge `#C8102E` avec parcimonie ; mobile-first ; ne pas introduire de couleur ou de composant hors du design system.
- **Pages** : sources dans `src/pages/*.html` (front-matter + HTML), partials dans `src/partials/`, jamais d'édition directe des `.html` générés à la racine.
- **Logo** : régénéré par `python3 scripts/generate-logo.py` — ne jamais retoucher les SVG à la main.

## Dépendances et compatibilité

Prérequis : Node.js ≥ 20 (build et tests), Python 3 avec `fonttools`, `brotli`, `uharfbuzz` (logo uniquement). Versions supportées : navigateurs modernes à jour ; toute compatibilité non vérifiée n'est pas annoncée. Les changements incompatibles sont signalés dans le changelog et le numéro de version.

## Revue

Les changements doivent être compréhensibles et accompagnés d'explications et de vérifications adaptées (`npm test` au minimum). Une dérogation motivée peut être acceptée par les responsables ; consignez-la si elle a un impact durable.
