# Reconstituer et configurer le dépôt GitHub

Ce guide décrit comment reconstituer MonSecteur depuis zéro (nouveau clonage ou recréation du dépôt) et quels réglages GitHub activer. **LouxosCorporation ne crée ni ne publie le dépôt à votre place.**

## Recréer le dépôt

1. Cloner le dépôt : `git clone https://github.com/Louxos/MonSecteur.git && cd MonSecteur`.
2. Installer les dépendances de développement : `npm install` (sharp et jsdom — aucune dépendance d'exécution côté site).
3. Générer pages et images : `npm run build` (les pages générées à la racine sont committées, donc cette étape est déjà reflétée par le dépôt).
4. Vérifier : `npm test`, puis `npm run serve` et ouvrir `http://localhost:8080`.

## Réglages GitHub appliqués au projet

- **Branche par défaut :** `main`. Le travail se fait sur des branches dédiées fusionnées vers la branche de publication (voir [`../development/BRANCHING.md`](../development/BRANCHING.md)).
- **GitHub Pages :** source = branche de publication, chemin `/`. Le fichier `.nojekyll` à la racine désactive le traitement Jekyll. Vérifier la branche réellement configurée dans *Settings → Pages* : elle doit correspondre à la branche publiée par [`../releases/RELEASES.md`](../releases/RELEASES.md).
- **Modèle de Pull Request :** la copie active est `.github/PULL_REQUEST_TEMPLATE.md` ; la copie de référence vit dans [`../github/PULL_REQUEST_TEMPLATE.md`](../github/PULL_REQUEST_TEMPLATE.md).
- **Issues :** activées pour ce dépôt public — c'est le canal de signalement externe indiqué sur la page contact du site. LouxosLab reste le gestionnaire interne des projets, tickets et tâches.
- **Alertes de sécurité et mises à jour de dépendances :** à activer après examen ; les dépendances ne sont que des dépendances de développement (`sharp`, `jsdom`), le site publié n'en embarque aucune.
- **Signalement privé de vulnérabilité :** à activer dans *Settings → Code security* pour que la procédure de [`../qa/SECURITY.md`](../qa/SECURITY.md) soit praticable.

## Protections recommandées

Adaptez ces réglages au niveau de risque et au mode de collaboration :

- Protéger la branche de publication : exiger une PR, les vérifications disponibles, interdire les mises à jour forcées et suppressions si cela convient à l'équipe.
- Accorder les droits d'écriture au minimum nécessaire ; activer l'authentification à deux facteurs pour les membres lorsque possible.
- Activer la détection de secrets et les protections de poussée si disponibles dans le plan et l'organisation.
- Ne configurer un fichier CODEOWNERS, des environnements, des secrets d'actions ou des règles avancées que si des responsables sont définis pour les maintenir. MonSecteur ne nécessite aucun secret d'actions : le site est statique et les API publiques ne demandent aucune clé.

## Contrôle final

Confirmez que la description du dépôt est exacte, que Pages sert la bonne branche, que le modèle de PR est proposé à la création d'une PR, que les Issues sont ouvertes et que tous les documents de `docs/` sont adaptés. L'activation d'un réglage ne publie pas automatiquement une version logicielle : suivre la procédure de publication.
