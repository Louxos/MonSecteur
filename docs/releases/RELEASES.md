# Publications

Ce document décrit la préparation et l'annonce des versions de MonSecteur. Les détails normatifs du numéro figurent dans [`VERSIONING.md`](VERSIONING.md).

## Avant publication

- Définir le contenu inclus et vérifier les changements en attente.
- Mettre à jour [`CHANGELOG.md`](CHANGELOG.md), la documentation, les notes de migration et **les numéros affichés** : `package.json` et `assets/js/config.js` (`SITE.version`, affiché dans le pied de page) — les cinq emplacements listés dans [`VERSIONING.md`](VERSIONING.md) doivent concorder.
- Vérifier les tests (`npm run build && npm test`), l'absence de secrets dans les fichiers et artefacts.
- Construire les artefacts de façon reproductible : `npm run build` (pages + PNG) — les pages générées à la racine sont committées, ce qui garantit que GitHub Pages sert exactement ce qui a été testé.
- Ne pas suggérer de compatibilité non vérifiée (navigateurs, couverture de données).

## Créer la publication

Le tag est `vX.Y.Z` et doit viser le commit publié. Toute MINOR ou MAJOR possède une GitHub Release. Une PATCH peut être publiée avec son tag et son changelog sans GitHub Release systématique. Les préversions alpha, beta et rc sont clairement marquées comme telles.

```bash
git tag -a vX.Y.Z -m "MonSecteur vX.Y.Z"
git push origin vX.Y.Z
gh release create vX.Y.Z --title "MonSecteur vX.Y.Z" --notes "…"
```

Les notes de Release doivent expliquer les changements visibles, les incompatibilités, les migrations, les limites et, le cas échéant, les sommes de contrôle ou signatures vérifiables. Évitez les affirmations non démontrées : pour MonSecteur, rappeler systématiquement les limites de couverture des données (95/101 départements, premier degré, lycées).

## Particularité du déploiement web

La publication d'une version ne s'arrête pas au tag : **le site est servi par GitHub Pages** depuis la branche configurée dans les réglages du dépôt. Après le push :

1. Vérifier que le build Pages est parti sur le bon commit : `gh api repos/Louxos/MonSecteur/pages/builds/latest --jq '{status: .status, commit: .commit}'`.
2. Attendre le statut `built`, puis contrôler le site en ligne : le pied de page doit afficher `vX.Y.Z` et une page représentative doit répondre.
3. Si le build ne démarre pas automatiquement, re-pousser un commit vide (`git commit --allow-empty`) — le déclenchement manuel n'est pas disponible au token utilisé.

Lors d'une fusion vers la branche par défaut, basculer la source Pages sur cette branche (voir [`../development/BRANCHING.md`](../development/BRANCHING.md)).

## Après publication

Vérifier l'accès aux notes et artefacts, les liens et les métadonnées. Signaler les problèmes de publication par le canal du projet. Le suivi des tâches et tickets reste géré dans LouxosLab ; GitHub conserve le code et les éléments de versionnement.
