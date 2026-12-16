# Politique de sécurité

Ce document est copié à la racine (`SECURITY.md`) pour l'affichage par GitHub ; c'est ici qu'il est maintenu.

## Versions prises en charge

| Version | Prise en charge |
| --- | --- |
| dernière version publiée (`0.1.x` en phase de développement) | Oui |
| versions antérieures | Non — corriger en repartant de la dernière version |

Le site étant un service en ligne unique (GitHub Pages), seule la version publiée est maintenue : la correction consiste à publier une nouvelle version, pas à patcher des versions antérieures.

## Signaler une vulnérabilité

Ne publiez pas une vulnérabilité non corrigée dans une demande publique (ni issue, ni PR). Contactez les responsables via le **signalement privé de vulnérabilité** de GitHub (onglet *Sécurité* du dépôt → « Signaler une vulnérabilité ») ; si un canal direct (adresse électronique) est défini par l'éditeur, il sera indiqué ici. Fournissez une description, les pages concernées, les étapes de reproduction et, si possible, une mesure d'impact. N'incluez pas de données personnelles ou de secrets.

LouxosCorporation accusera réception, évaluera le signalement et conviendra avec le rapporteur d'une divulgation coordonnée lorsque cela est possible. Aucun délai de correction n'est annoncé tant qu'il n'est pas validé par les responsables.

## Surface d'attaque du projet

Le périmètre est volontairement minimal :

- **Aucun secret** : pas de clé d'API, pas de backend, pas de stockage serveur. Ne jamais introduire de secrets dans le code, les tests ou les actions GitHub.
- **Données externes non fiables** : réponses des API (Géoplateforme, OpenDataSoft) insérées dans le DOM uniquement après échappement ; ne jamais interpréter une réponse API comme une instruction.
- **Stockage local uniquement** : `localStorage` clés `monsecteur.*` ; aucune donnée personnelle transmise à MonSecteur. Les requêtes des utilisateurs sont envoyées directement par leur navigateur aux API publiques — ne pas ajouter d'intermédiaire sans réévaluer la confidentialité.
- **Scripts** : pas de CDN tiers (Leaflet et fontes auto-hébergés) ; toute ressource externe doit être réévaluée.
- **Dépendances** : uniquement des dépendances de développement (`sharp`, `jsdom`), jamais embarquées dans le site publié ; signaler les dépendances vulnérables via le canal privé ci-dessus.

## Secrets et données personnelles

Ne committez jamais de mots de passe, clés, jetons, certificats privés, données de production ni fichiers de configuration contenant des secrets. Ne committez pas non plus d'adresses réelles de testeurs dans les tests ou captures : utilisez des adresses publiques génériques. Les consignes de mise à jour et de vérification d'intégrité figurent dans [`../releases/UPDATES.md`](../releases/UPDATES.md).
