# Mises à jour

MonSecteur est un **service web** : il n'y a rien à installer pour les utilisateurs. Ce document couvre les deux points de vue — visiteur du site et éditeur qui publie une nouvelle version.

## Pour les visiteurs du site

- **Rien à mettre à jour** : chaque visite sert la dernière version publiée. Si une page semble obsolète, recharger avec la touche de rechargement forcé (Ctrl+Shift+R / Cmd+Shift+R) : les ressources statiques peuvent rester en cache du navigateur.
- **Favoris et historique** restent sur l'appareil : ils survivent aux mises à jour du site et ne sont jamais transférés. Les effacer se fait depuis la page Favoris ou les réglages du navigateur.
- **Compatibilité** : navigateurs modernes à jour (ES modules, `fetch`, `localStorage`). En navigation privée ou si le stockage local est bloqué, les favoris ne peuvent pas être conservés — le site l'indique. Une compatibilité non vérifiée n'est pas annoncée.

## Pour l'éditeur : publier une nouvelle version

1. Vérifier le canal officiel : le dépôt `github.com/Louxos/MonSecteur` est la seule source de publication ; le site officiel est celui servi par GitHub Pages (`louxos.github.io/MonSecteur`).
2. Lire le [changelog](CHANGELOG.md) depuis la version déployée jusqu'à la version cible — les changements intermédiaires s'appliquent tous.
3. Suivre la procédure de [`RELEASES.md`](RELEASES.md) : numéro de version, changelog, build, tests, tag, Release, vérification du build Pages.
4. Vérifier l'intégrité de ce qui est servi : le commit du build Pages (`gh api repos/Louxos/MonSecteur/pages/builds/latest`) doit correspondre au commit tagué ; le pied de page du site doit afficher la nouvelle version.
5. Vérifier le fonctionnement de base après publication : recherche d'adresse, résultats sourcés, favoris — selon [`../qa/TESTING.md`](../qa/TESTING.md).

## Retour arrière

Le déploiement est statique et Git est la source de vérité : pour rétablir une version précédente, créer un commit qui ramène la branche de publication à l'état du tag précédent (`git revert` ou restauration des fichiers du tag), vérifier (`npm run build && npm test`), puis pousser. Ne jamais réécrire l'historique d'une branche publiée. Les données utilisateurs (favoris locaux) ne sont pas affectées par un retour arrière : elles vivent dans le navigateur.

## Limites des plateformes

- **Le navigateur décide du cache** : aucun mécanisme n'impose un rechargement instantané chez un visiteur déjà en train d'utiliser le site ; ne pas promettre une « mise à jour silencieuse » universelle.
- **Les API officielles évoluent sans préavis du projet** : une rupture de schéma côté Géoplateforme ou OpenDataSoft peut affecter le service entre deux versions ; les tests avec fixtures réelles permettent de le détecter, mais la correction dépend de l'évolution de ces services.
- **GitHub Pages** impose ses propres limites (taille, fréquence de build) ; les respecter plutôt que de promettre des délais de publication non garantis.
