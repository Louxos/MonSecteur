# Versionnement

## Format

Le projet utilise le versionnement sémantique **MAJOR.MINOR.PATCH**, sous la forme `X.Y.Z` :

- **MAJOR** : changement incompatible avec les contrats ou usages précédemment annoncés.
- **MINOR** : fonctionnalité ajoutée de façon compatible.
- **PATCH** : correction compatible, notamment correction de défaut ou de sécurité.

Les préversions sont facultatives et servent à partager une version qui n'est pas encore stable : `1.2.0-alpha.1`, `1.2.0-beta.1` ou `1.2.0-rc.1`. Elles précèdent la version stable correspondante et ne doivent pas être présentées comme stables.

## Phase actuelle : `0.x`

Tant que la version commence par `0`, le projet est explicitement **en développement** : l'API et les comportements peuvent évoluer entre deux MINOR. La convention appliquée à MonSecteur :

- **`0.0.x`** : prototypage sans fonctionnalité complète — n'a plus cours ici.
- **`0.1.0`** : première version de développement fonctionnelle (recherche par adresse et par établissement, secteur officiel, carte, favoris, pages légales).
- **`0.Y.0`** : chaque ajout notable de fonctionnalité ou de couverture de données.
- **`0.Y.Z`** : chaque correction de défaut (ex. correctifs des erreurs 400 de l'API).
- **`1.0.0`** : première version stable, attribuée quand le service est complet, vérifié et que les contrats (niveaux de fiabilité, sources, limites) sont tenus sur la durée.

## Où le numéro de version figure

Le numéro doit rester **identique partout** à chaque publication :

1. `package.json` (`"version"`) ;
2. `assets/js/config.js` (`SITE.version` — affiché dans le pied de page du site) ;
3. [`CHANGELOG.md`](CHANGELOG.md) (entrée de version) ;
4. tag Git `vX.Y.Z` sur le commit publié ;
5. GitHub Release associée le cas échéant.

## Tags et releases GitHub

Chaque version stable publiée reçoit un tag Git annoté `vX.Y.Z`, par exemple `v1.4.2`. Les tags de préversion suivent le même préfixe, par exemple `v2.0.0-rc.1`.

- Une publication PATCH ne nécessite pas systématiquement une GitHub Release. Le tag et l'entrée du changelog restent utiles pour identifier le code livré.
- Chaque version MINOR et MAJOR est accompagnée d'une GitHub Release avec résumé lisible et notes de migration lorsqu'elles s'appliquent.
- Une préversion peut être accompagnée d'une Release marquée comme préversion si cela aide les testeurs.

Ne créez pas un tag ou une Release avant que le contenu correspondant soit finalisé et vérifié. Le tag doit désigner le commit effectivement publié.

## Procédure de publication

1. Confirmer le numéro selon les changements et les engagements de compatibilité.
2. Mettre à jour [`CHANGELOG.md`](CHANGELOG.md), `package.json`, `assets/js/config.js` et les références de version pertinentes.
3. Vérifier le changement selon [`../qa/TESTING.md`](../qa/TESTING.md) (`npm run build && npm test`) et confirmer le résultat.
4. Fusionner le travail approuvé dans la branche de publication.
5. Créer et pousser le tag `vX.Y.Z` sur le commit validé.
6. Pour toute MINOR ou MAJOR, créer la GitHub Release associée et y résumer nouveautés, corrections, compatibilité et migrations.
7. Une PATCH ne donne jamais lieu à une GitHub Release : tag annoté + push, le déploiement GitHub Pages part du push. La Release GitHub est réservée aux versions MINOR et MAJOR.
8. Après publication, vérifier que les liens, artefacts et notes correspondent au tag — et que GitHub Pages sert bien la nouvelle version (footer du site et date de build).

Cette procédure est un modèle : définissez les rôles, approbations et délais du projet avant le premier lancement.
