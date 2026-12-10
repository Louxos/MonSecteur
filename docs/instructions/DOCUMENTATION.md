# Documentation

## Principes

La documentation explique à qui s'adresse le projet, ce qu'il fait, comment l'installer, comment l'utiliser et quelles limites s'appliquent. Distinguez les faits vérifiés des éléments prévus. Maintenez les exemples en phase avec le code et ne publiez pas de secrets ou de données réelles sensibles.

Sur MonSecteur, une exigence supplémentaire s'applique : **ne jamais laisser croire qu'une couverture ou une fiabilité de données existe sans vérification**. Les limites (95/101 départements pour la carte scolaire, premier degré non couvert adresse par adresse, lycées non sectorisés) doivent rester explicites partout où le service est décrit.

## Emplacements

- `README.md` (racine) : présentation, démarrage rapide, liens et statut.
- `docs/` : guides détaillés, décisions et procédures propres au projet (ce dépôt).
- `docs/releases/CHANGELOG.md` : changements notables ordonnés par version.
- `docs/releases/RELEASES.md` : procédure de publication.
- `docs/releases/UPDATES.md` : mises à jour du site et limites des plateformes.
- Page « À propos » du site (`src/pages/a-propos.html`) : sources officielles, méthodologie et limites visibles par les utilisateurs — à synchroniser avec `docs/` à chaque évolution de données.

## Rédaction et maintenance

Utilisez des titres hiérarchisés, des étapes ordonnées et des exemples complets. Expliquez les prérequis, entrées, sorties, erreurs courantes et versions concernées. Vérifiez les liens et commandes lors des changements pertinents. Pour une procédure risquée, indiquez les sauvegardes et conditions de retour arrière réellement disponibles.

Les documents de ce dépôt sont adaptés du modèle LouxosCorporation : les crochets restants signalent une information que l'éditeur doit compléter (contacts, délais) — ne les laissez pas suggérer un fait non vérifié.
