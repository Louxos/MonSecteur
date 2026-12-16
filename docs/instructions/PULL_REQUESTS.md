# Demandes de fusion

Une Pull Request (PR) propose un changement de code à examiner et à intégrer dans GitHub. Elle ne remplace pas le suivi du travail : créez ou mettez à jour le ticket ou la tâche dans LouxosLab (interne) ou l'issue GitHub (signalement externe), puis référencez-le dans la PR.

## Auteur

- Choisir un titre explicite et résumer le problème et la solution.
- Relier le travail suivi (LouxosLab ou issue) et décrire les décisions ou limites pertinentes.
- Garder la PR concentrée ; découper les grands changements lorsque cela clarifie la revue.
- Mettre à jour documentation, tests et [changelog](../releases/CHANGELOG.md) si nécessaire.
- Déclarer les changements incompatibles, migrations et impacts sur les plateformes.
- Retirer les secrets, données personnelles et journaux sensibles des commits et pièces jointes — MonSecteur ne doit contenir aucune donnée d'adresse réelle de testeur.

## Spécifique à MonSecteur

- Les changements touchant la [correspondance au secteur](../development/ARCHITECTURE.md#flux-principaux) doivent être accompagnés de tests couvrant les cas de parité, plages de numéros et voies multi-collèges.
- Les changements d'interface doivent rester conformes au design system (bleu marine, ivoire, rouge français discret) et être vérifiés en vue mobile.
- Les textes sont en français ; vérifier orthographe et typographie (espaces insécables, guillemets français).

## Revue

Les réviseurs évaluent la justesse, la lisibilité, la sécurité, les impacts et les vérifications. Les demandes de changement doivent être précises et respectueuses. Les responsables du dépôt définissent les approbations minimales et contrôles obligatoires dans les paramètres GitHub.

## Fusion

Fusionner seulement quand les approbations et vérifications exigées sont satisfaites, et que le statut du travail suivi est cohérent. Choisir une stratégie (merge, squash ou rebase) et la documenter si l'équipe a besoin d'un historique uniforme. La fusion ne publie pas automatiquement une version : suivre [`../releases/RELEASES.md`](../releases/RELEASES.md) — pour MonSecteur, la publication du site dépend de la branche configurée dans les réglages GitHub Pages du dépôt.
