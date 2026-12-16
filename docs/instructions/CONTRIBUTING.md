# Contribuer à MonSecteur

Merci de contribuer aux projets de **LouxosCorporation**. Ce dépôt est public : les précisions ci-dessous adaptent le modèle général au cas de MonSecteur.

## Organisation du travail

LouxosLab gère les projets, tickets et tâches de LouxosCorporation ; GitHub héberge et versionne le code. GitHub Issues n'est pas imposé comme gestionnaire de tickets interne.

Pour ce dépôt **public**, les signalements externes (erreur de données, défaut, proposition) sont accueillis dans les [GitHub Issues](https://github.com/Louxos/MonSecteur/issues) — c'est le canal indiqué sur la [page contact du site](https://louxos.github.io/MonSecteur/contact.html). Les signalements de vulnérabilités suivent exclusivement la [politique de sécurité](../qa/SECURITY.md).

## Préparer un changement

1. Vérifier les instructions, la branche cible et les prérequis du projet (Node.js ≥ 20, Python 3 uniquement pour régénérer le logo).
2. Clarifier l'objectif et les critères d'acceptation (ticket LouxosLab pour l'interne, issue GitHub pour l'externe).
3. Créer une branche dédiée depuis la branche de développement à jour et effectuer un changement cohérent — voir [`BRANCHING.md`](../development/BRANCHING.md).
4. Suivre [`CODING_STANDARDS.md`](../development/CODING_STANDARDS.md) et [`COMMIT_CONVENTION.md`](../development/COMMIT_CONVENTION.md).
5. Ajouter ou adapter les vérifications pertinentes et suivre [`TESTING.md`](../qa/TESTING.md) — `npm test` doit rester au vert.
6. Mettre à jour la documentation et le [changelog](../releases/CHANGELOG.md) lorsque le changement l'exige.
7. Ouvrir une PR à l'aide de `.github/PULL_REQUEST_TEMPLATE.md` et suivre [`PULL_REQUESTS.md`](PULL_REQUESTS.md).

## Spécifique aux données scolaires

MonSecteur a une exigence de fiabilité absolue sur la sectorisation :

- Ne jamais déduire un secteur de la proximité géographique.
- Ne jamais présenter une donnée approximative comme certaine ; chaque résultat porte son niveau de fiabilité (`confirmed`, `partial`, `unknown`) et sa source.
- Les écoles du premier degré restent présentées comme données communales à confirmer ; pour les lycées, les messages distinguent la voie générale et technologique (lycée de secteur académique) de la voie professionnelle (recrutement élargi) — sans jamais inventer un secteur par adresse.
- Toute nouvelle source doit être une source officielle française, documentée (organisme, couverture, fréquence, licence, limites) dans la page « À propos » et dans le changelog.

## Signaler un défaut ou proposer une amélioration

Fournissez le contexte, les étapes de reproduction, le résultat attendu et observé, ainsi que les versions et environnements pertinents. Pour une erreur de sectorisation, indiquez : la commune, la voie, le numéro, l'établissement attendu et la source qui fait foi — cela permet de vérifier la donnée officielle.

## Contributions externes et droits

En soumettant une contribution, vous confirmez que le contenu est le vôtre ou que vous êtes autorisé à le partager, et qu'il peut être publié sous la [licence du dépôt](../reference/LICENSE.md) (MIT). Les données réutilisées restent soumises à leurs licences propres (Licence Ouverte 2.0, ODbL, OFL).

## Revue et intégration

Les responsables indiquent les approbations et contrôles requis dans GitHub. Les PR sont discutées avec respect selon [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). La publication d'une version suit [`../releases/RELEASES.md`](../releases/RELEASES.md).
