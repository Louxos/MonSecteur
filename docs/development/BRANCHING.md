# Branches et flux de travail

## Principes

Adaptez les branches à la taille de l'équipe. Gardez une branche par défaut protégée, intégrable et documentée. Préférez des branches courtes décrivant un changement ou une correction. Noms utilisés : `feature/description`, `fix/description`, `docs/description`, `release/X.Y.Z`.

## Flux appliqué à MonSecteur

1. Consulter le ticket ou la tâche (LouxosLab pour l'interne, GitHub Issue pour un signalement externe) et clarifier son périmètre.
2. Créer une branche depuis la branche de publication à jour (`main`, ou la branche de développement active tant que la fusion n'a pas eu lieu).
3. Commiter des changements cohérents et conserver une branche compréhensible — voir [`COMMIT_CONVENTION.md`](COMMIT_CONVENTION.md).
4. Vérifier avant de proposer : `npm run build` puis `npm test` (voir [`../qa/TESTING.md`](../qa/TESTING.md)).
5. Ouvrir une Pull Request vers la branche cible, avec le modèle `.github/PULL_REQUEST_TEMPLATE.md`.
6. Effectuer la revue et les vérifications prévues par le dépôt.
7. Corriger les retours puis fusionner selon la stratégie choisie par le projet.
8. Supprimer la branche fusionnée si elle n'est plus utile.

## Particularité de publication

GitHub Pages sert le site depuis la branche configurée dans les réglages du dépôt (*Settings → Pages*). Tant que la source Pages pointe sur une branche de développement, chaque push sur cette branche **publie directement le site** : vérifier le build (`npm test`) et le résultat en ligne avant tout push. Lors de la fusion vers `main`, basculer la source Pages sur `main` pour que la publication suive la branche par défaut — et noter ce basculement dans le changelog.

## Exceptions

Les noms et flux ci-dessus sont des recommandations. Documentez ici les exceptions nécessaires aux branches de maintenance ou aux publications.
