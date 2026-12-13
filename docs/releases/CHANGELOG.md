# Historique des versions

Les changements notables sont consignés du plus récent au plus ancien. Les versions suivent SemVer et les tags `vX.Y.Z`. Les détails sont organisés ici :

- [Politique de versionnement](VERSIONING.md)
- [Procédure de publication](RELEASES.md)
- [Mises à jour et limites](UPDATES.md)

## [Non publié]

### Ajouté
- [À compléter]

### Modifié
- [À compléter]

### Corrigé
- [À compléter]

### Sécurité
- [À compléter]

## [0.12.2] — 2026-12-10

### Corrigé

- **Recherche bloquée à l'infini** : la résolution des lycées de secteur hors commune interrogeait l'annuaire national **règle par règle et en série** (jusqu'à 15 s chacune) — sur un service lent, la page restait en chargement une minute ou plus. Les recherches sont désormais **parallèles** avec un délai borné à 7 s (8 recherches maximum), et les replis « établissements les plus proches » respectent le même délai : la page s'affiche toujours en quelques secondes, même quand le service officiel rame.
- Ajout d'un délai d'attente maximal (5-8 s) sur les requêtes sans délai : chargement des fichiers de sectorisation locaux et contours de communes geo.api.gouv.fr.

### Ajouté

- **Test de bout en bout** (jsdom) : saisie d'une adresse → la liste complète doit s'afficher en moins de 12 s avec collège et lycée de secteur — garde-fou anti-régression contre tout blocage de rendu.

## [0.12.1] — 2026-12-10

### Corrigé

- **Icône du lycée de secteur sur la carte** : le lycée établi par une zone de desserte (académie de Versailles, Seine-et-Marne) ou par la carte scolaire Occitanie apparaissait en bleu (« autre établissement »), voire masqué, au lieu du pin vert de secteur — il est désormais vert avec l'initiale L et la mention « Lycée de secteur », y compris lorsque le lycée se situe dans une autre commune que l'adresse (marqueur ajouté explicitement).

## [0.12.0] — 2026-12-10

### Ajouté

- **Bouton « Afficher les autres établissements »** sous la carte : les écoles, collèges et lycées **hors secteur** sont masqués par défaut ; le bouton discret les révèle (avec leur nombre) puis permet de les masquer à nouveau, et la carte se recadre en conséquence.

### Modifié

- **Icônes de la carte lissées** : chaque marqueur porte l'initiale de son niveau — C (collège), L (lycée), EP (école élémentaire/primaire), EM (école maternelle) ; les établissements de secteur restent verts, les autres sont bleu marine, le secteur partagé reste ambre.
- **Bandeaux de confirmation supprimés** quand le secteur est établi (collège, lycée par zone de desserte, lycée Occitanie, écoles parisiennes confirmées) : le résultat est direct — titre de groupe et badge « Secteur de rattachement » / « Zone de desserte » — la source complète restant documentée dans « Sources des données » ; les bandeaux « à confirmer » et « non déterminable » sont conservés.

## [0.11.0] — 2026-12-10

### Ajouté

- **Lycées de secteur vérifiés dans l'annuaire** : chaque lycée publié par une règle de desserte (académie de Versailles, Seine-et-Marne) est désormais apparié à l'Annuaire de l'Éducation nationale (nom + commune du document, jamais un homonyme d'une autre ville) ; une règle sans établissement réel identifiable est **écartée et signalée honnêtement** au lieu d'afficher un lien cassé.
- **Repli de repérage « les plus proches »** : sans secteur déterminable, les collèges publics et lycées publics **les plus proches de l'adresse** (à vol d'oiseau, distance affichée) sont proposés — toujours étiquetés « le plus proche », jamais comme un secteur ; les lycées d'une commune sans lycée sont cherchés dans un rayon de 25 km via l'annuaire national.
- **Tri par distance** : les écoles de la commune, les lycées et les collèges de repli sont présentés du plus proche au plus loin.
- **Contours de sectorisation sur la fiche établissement** : pour un lycée des départements 77/78/91/92/95, les communes desservies (toutes les règles qui désignent ce lycée) sont tracées d'après le découpage administratif officiel geo.api.gouv.fr (Licence Ouverte 2.0) — ex. : le secteur de Thibaut de Champagne (Provins) regroupe 78 communes ; pour un collège public, les voies de son secteur officiel sont tracées automatiquement à l'ouverture de la fiche.

### Modifié

- **Un secteur établi masque les autres possibilités** : quand le lycée de secteur est confirmé, la liste générique « Lycées de la commune » n'est plus affichée — elle semblerait remettre en cause la décision officielle ; même logique pour le collège de secteur confirmé.
- Résultats de recherche : libellé « Lycées les plus proches » en lieu et place de « Lycées de la commune » lorsque la liste est triée par distance.

### Corrigé

- La notice « commune sans établissement » ne s'affiche plus à côté du repli lycées proches (textes redondants).

## [0.10.1] — 2026-12-10

### Ajouté

- **Données réelles 78/91/92/95 intégrées** (rectorat de Versailles, SAIO, rentrée 2026 — document « Lycées de secteur de proximité » de bv.ac-versailles.fr) : 78 : 3 167 voies sur 302 communes ; 91 : 3 489 voies et 231 communes ; 92 : 9 166 voies sur 23 communes ; 95 : 5 122 voies sur 215 communes. Le lycée de secteur 2de GT est **confirmé** voie par voie dans les quatre départements.

### Modifié

- **Nouveau script `scripts/nettoyer-donnees.py`** (auto-testé) : normalise les fichiers extraits avant publication — réparation des doubles encodages cp1252/UTF-8 **par segments** (le mojibake d'un fragment ne bloque plus la réparation des autres), clés « COMMUNE||VOIE » réparées (1 144 en Essonne, 1 444 en Hauts-de-Seine, 547 dans le Val-d'Oise), étiquettes PDF rejetées (« (TOUTES) » → règle communale, artefacts « La Zone » filtrés), articles « (LE)/(LA) » replacés en tête (forme BAN), plages « depuis x jusqu'au y côté pair/impair » et « de x à y » migrées en tranches de numéros (32 en 78, 19 en 91, 311 en 92, 101 en 95), rentrée 2026 posée en métadonnée.
- **Retrait des données 94** : le document source publié présente un tableau inversé (zone de desserte → communes) et des libellés non exploitable fidèlement ; les 20 règles parasites ont été supprimées et l'outil officiel DSDEN 94 reste présenté en lien. Un parseur dédié reste à écrire si un document réexploitable est publié.
- Mise à jour du canal Île-de-France dans le README : 78/91/92/95 activées, 93 en attente (extracteur prêt, mode `--debug`), 94 retiré.

### Corrigé

- **77 : suppression de 3 règles-modèles de la légende du PDF** (« COMMUNE || LIBELLE DE LA RUE » avec lycées numérotés 1-4) qui polluaient les résultats de la commune fictive « COMMUNE » ; la liste des communes est recalculée depuis les règles valides.

## [0.10.0] — 2026-12-10

### Ajouté

- **Extracteurs 93 et 94 prêts à lancer** : `scripts/extraire-seine-saint-denis.py` (zones de recrutement des lycées, XLSX/XLS de la DSDEN 93) et `scripts/extraire-val-de-marne.py` (sectorisation des lycées, fichier de la DSDEN 94). Détection automatique du fichier courant sur les pages officielles, lecture XLSX (openpyxl) et XLS (xlrd), regroupement communal avec **cellules fusionnées reportées**, règles multiples → **communes ambiguës ignorées** (aucune inférence), modes `--debug` pour diagnostic.
- **Radar des sources officielles** : `scripts/radar-lycees.py` sonde data.gouv.fr et les pages DSDEN/académiques connues pour repérer les publications de sectorisation (PDF/XLSX) dans toute la France et produit `reports/radar-lycees.json` — base pour créer les extracteurs des prochains départements.
- **Lanceur unique** : `scripts/extraire-tout.py` exécute toutes les extractions puis résume les données présentes.
- Le moteur d'application charge désormais les données des départements 77, 78, 91, 92, **93**, **94** et 95 dès que leurs fichiers `assets/data/zones-desserte-{dep}.json` sont présents.

## [0.9.0] — 2026-12-10

### Ajouté

- **Sectorisation des lycées de Seine-et-Marne (77) ACTIVÉE dans l'application** : les données officielles de la DSDEN 77 (rentrée en cours, document généré par le script du dépôt) sont commitées dans `assets/data/zones-desserte-77.json` — **503 communes** à règle communale et **4 792 voies** rue par rue avec tranches de numéros. Le lycée de secteur (2de générale et technologique) s'affiche désormais **confirmé** dans « Ce que l'on sait » pour les adresses du 77, avec source, rentrée et date (article L321-2 du CRPA).
- **Test d'intégration sur les données réelles** : Soisy-Bouy → Provins ; tranches de numéros de Chelles (les deux moitiés d'une même voie diffèrent).

### Modifié

- **Script Versailles renforcé** : les PDF SAIO n'ont pas de bordures de tableau — le script lit maintenant les **lignes de texte** en secours (fusion des cellules repliées, détection de la rentrée), écrit uniquement des données non vides et propose `--debug` en cas d'échec. Les quatre départements 78/91/92/95 restent à relancer localement.

## [0.8.7] — 2026-12-10

### Corrigé

- **Parseur DSDEN 77 durci sur les lignes réelles du document** (lu via l'Internet Archive) : numéros isolés (« numéro 1 »), plages collées au tiret (« du 1 au 117- tous numéros »), parités seules (« Pairs/Impairs »). Auto-test étendu avec des lignes authentiques (Chelles, Fontainebleau).

## [0.8.6] — 2026-12-10

### Ajouté

- **Sectorisation des lycées de Seine-et-Marne (77) — le département pilote intégré** : la DSDEN 77 publie le PDF officiel « 2nde générale et technologique » (sectorisation communale + rue par rue avec **tranches de numéros** et priorités). Pipeline `scripts/extraire-seine-et-marne.py` (auto-testé sur des lignes réelles du document) → `assets/data/zones-desserte-77.json` ; décision exacte : voie → tranche de numéros (la plus resserrée, parité prise en compte) → règle communale ; numéro inconnu dans une rue découpée = **aucune décision** (jamais d'inférence). Source DSDEN 77 documentée (L321-2 CRPA).
- **Recensement complet des canaux officiels « lycées »** (`docs/development/canaux-lycees-par-departement.md`) : exploité (77, 78/91/92/95, Occitanie, Paris), pistes documentées (93 : XLSX zones de recrutement + application interactive ; 94 : XLS), liens uniquement (Lille, Bordeaux), départements **sans sectorisation** (Lozère) — plus d'« on ne sait pas » quand l'information existe officiellement.

### Modifié

- Le bloc « Lycée de secteur — zone de desserte » et les sources affichées citent désormais l'organisme réel du document (DSDEN 77 ou rectorat de Versailles), son titre et la rentrée.

## [0.8.5] — 2026-12-10

### Ajouté

- **Zones de desserte des lycées publics — académie de Versailles (78, 91, 92, 95)** : le rectorat (SAIO) publie la sectorisation des lycées **voie par voie** dans des documents officiels mis à jour à chaque rentrée. Documents administratifs sans donnée personnelle, réutilisés conformément à l'article **L321-2 du CRPA** (source et date indiquées, contenu non altéré).
  - **Pipeline d'extraction** : `scripts/extraire-versailles.py` télécharge et analyse les 4 documents officiels (pdfplumber) et génère `assets/data/zones-desserte-{dep}.json` avec métadonnées (rentrée, date de génération, URL) ;
  - **Décision exacte** (`assets/js/versailles.js`) : voie avec type, puis voie sans type si non ambiguë, puis commune **uniquement quand toutes ses voies renvoient exactement les mêmes lycées** — jamais d'inférence ;
  - **Affichage** : quand le jeu de données du département est présent, le lycée de secteur s'affiche **confirmé** dans « Ce que l'on sait » (badge « Zone de desserte », carte de l'Annuaire appariée par nom, source SAIO datée) ; sans fichier généré, la page présente les liens officiels comme auparavant ;
  - Source documentée (organisme, couverture, fréquence, réutilisation CRPA) dans les sources affichées et la documentation.

## [0.8.4] — 2026-12-10

### Modifié

- **Carte : chaîne de fonds de carte vérifiée** — OpenStreetMap standard reste le fond principal ; en cas de blocage (403) ou de panne, la carte bascule automatiquement vers **OpenStreetMap France** (serveur de l'association OSM France, accessibilité vérifiée), puis vers **Esri World Street Map** (infrastructure professionnelle Esri, sans clé d'API, accessibilité vérifiée, attribution complète). Le fournisseur CARTO est retiré. L'avertissement « chargement du fond de carte en difficulté » n'apparaît qu'après épuisement des trois fournisseurs.

## [0.8.3] — 2026-12-10

### Corrigé

- **Page de résultats** : la liste des sources énumérées sous « Ce que l'on sait » est retirée — le titre seul suffit, la provenance reste détaillée dans les « Sources d'information ».
- **Carte** : retour au fond de carte **OpenStreetMap standard** seul (le style CARTO de la v0.8.2 était confondu avec un service demandant un compte/API — il n'en demande pas, mais on reste sur les serveurs OpenStreetMap officiels).
- **Lycées — message clarifié** : quand le département publie sa sectorisation des lycées (Île-de-France hors Paris), la notice explique désormais que MonSecteur ne peut ni l'afficher ni l'exploiter automatiquement (pas de licence de réutilisation ouverte) et renvoie au lien officiel qui donne le lycée de secteur de la commune.

### Politique de publication

- **Les versions PATCH ne donnent plus lieu à une GitHub Release** (règle actualisée dans VERSIONING) : tag annoté + push, le déploiement Pages part du push. Les Releases des PATCH v0.8.1 et v0.8.2 sont supprimées — les tags restent dans l'historique SemVer.

## [0.8.2] — 2026-12-10

### Corrigé

- **Carte : tuiles « 403 Access blocked »** — les serveurs bénévoles OpenStreetMap appliquent une politique d'usage stricte et bloquaient le chargement (« App is not following the tile usage policy »). Le fond de carte est désormais une **chaîne de fournisseurs avec bascule automatique** : style clair CARTO (données OpenStreetMap, usage web toléré avec attribution), puis serveurs OpenStreetMap standard, puis OpenStreetMap France. La bascule se déclenche après quelques erreurs de tuiles ; le message d'avertissement n'apparaît qu'après épuisement de tous les fournisseurs. L'attribution reste visible à chaque bascule.

## [0.8.1] — 2026-12-10

### Ajouté

- **Outils officiels « lycée de secteur » d'Île-de-France** (hors Paris) : sur la page des résultats et sur la fiche d'un lycée, lien direct vers l'outil officiel du département — recherche par ville de l'académie de Versailles (78, 91, 92, 95), application interactive de la DSDEN de Seine-Saint-Denis (93), sectorisations publiées des DSDEN 77 (Seine-et-Marne) et 94 (Val-de-Marne). Ces documents n'ont pas de licence de réutilisation ouverte : ils sont liés, jamais extraits.

### Modifié

- **Révélation au défilement nettement plus réactive** : déclenchement dès l'approche du bloc (zone de détection étendue de 25 % sous le bord de l'écran, seuil quasi nul), transition raccourcie (0,38 s) et cascade resserrée (35 ms) — l'apparition accompagne le défilement au lieu de le suivre avec du retard.

## [0.8.0] — 2026-12-10

### Ajouté

- **Sectorisation officielle de la Ville de Paris** : la DASCO publie sur `opendata.paris.fr` (licence ODbL) les secteurs scolaires parisiens avec leurs **périmètres géographiques** — collèges, écoles élémentaires, écoles maternelles, année scolaire en cours.
  - À Paris, **l'école de secteur est confirmée** (maternelle et élémentaire) et affichée dans « Ce que l'on sait », avec la carte de l'Annuaire de l'Éducation nationale quand l'appariement par nom réussit (sinon l'établissement officiel DASCO tel que publié) ;
  - **Secteurs partagés** (plusieurs écoles sur la zone) présentés comme « à confirmer » — jamais comme une certitude ;
  - **Périmètre officiel du collège parisien tracé sur la carte**, en croisement par nom normalisé avec la confirmation issue de la carte scolaire nationale ;
  - Méthode : pré-filtre serveur par distance (`within_distance`) puis décision exacte point-dans-polygone côté client, dernière année scolaire publiée retenue — nouvelle source documentée dans les sources affichées.
- Source « Secteurs scolaires de Paris » documentée (organisme, couverture, fréquence, licence).

### Corrigé

- **Les périmètres officiels d'Occitanie (v0.7.0) ne s'affichaient jamais** : ils étaient dessinés avant que la carte ne soit réinitialisée pour les marqueurs — ils sont désormais collectés pendant le rendu puis tracés après les marqueurs.
- **La section « À confirmer » pouvait disparaître** quand le collège était confirmé et qu'aucun lycée n'était listé : les titres de sections sont posés à la fin du rendu et chaque section n'est affichée que selon son contenu réel.

## [0.7.0] — 2026-12-10

### Ajouté

- **Sectorisation officielle des lycées — région académique Occitanie** : la plateforme officielle `data.occitanie.education.gouv.fr` publie (Licence Ouverte 2.0) la carte scolaire **des collèges ET des lycées publics** de ses 13 départements (09, 11, 12, 30, 31, 32, 34, 46, 48, 65, 66, 81, 82), agrégée des fichiers départementaux utilisés par les DSDEN pour l'affectation automatique.
  - Sur la **page d'adresse** : pour ces départements, le **lycée de secteur est désormais confirmé** (ou « secteur partagé » s'il y a choix) à partir de la voie, du numéro et de la parité — placé dans « Ce que l'on sait » quand il est confirmé ; ailleurs, la notice académique reste affichée sans rien inventer.
  - **Périmètre officiel tracé sur la carte** : le polygone réel du secteur (geo_shape publié) est dessiné au lieu d'un simple tracé indicatif ; nouvelle entrée de légende « Périmètre officiel du secteur de lycée ».
  - Sur la **fiche d'un lycée occitan** : le périmètre officiel de son secteur est tracé sur la carte de la fiche, avec le nombre de voies publiées.
  - Nouveau module métier `lycee.js`, client API Occitanie dans `api.js` (pagination, champs structurés, dépliage des secteurs partagés, `geo_shape`), source documentée dans les sources affichées.

### Modifié

- Les secteurs multi-lycées publiés (choix entre plusieurs lycées) sont présentés comme « à confirmer » — jamais comme une certitude, conformément à la règle du projet.

## [0.6.0] — 2026-12-10

### Ajouté

- **Révélation au défilement généralisée** : tous les blocs de contenu — sections de résultats, cartes d'établissement, encadrés de fiabilité, notices, données locales, éléments de liste, fiche complète — apparaissent en glissé doux lorsqu'ils entrent dans l'écran, avec un léger décalage en cascade. Les contenus ajoutés dynamiquement (résultats de recherche, « Voir les N autres ») sont eux aussi animés.
- Accessibilité et robustesse : effet désactivé sous `prefers-reduced-motion` ou sans IntersectionObserver ; sans JavaScript, rien n'est masqué (le masquage ne s'applique qu'une fois la révélation démarrée).

## [0.5.0] — 2026-12-10

### Ajouté

- **Résultats en deux temps** : la page d'adresse sépare désormais « Ce que l'on sait » (secteur confirmé par la carte scolaire officielle, en haut) de « À confirmer ou non déterminable » (en dessous) — fini le mélange de pastilles et de messages « ça on sait / ça on sait pas ».
- **Popups cliquables** : chaque marqueur d'établissement ouvre une popup qui au-dessus duquel le nom est suivi d'un lien « Voir la fiche → » menant à la fiche complète (pages d'adresse et de recherche par établissement).
- **Animations d'entrée** : le titre, le sous-titre et le panneau de recherche de l'accueil apparaissent en glissé-déplié progressif (fade-up échelonné), ainsi que les groupes de résultats. Accessibilité : tout est désactivé si le système demande `prefers-reduced-motion`.

## [0.4.0] — 2026-12-10

### Ajouté

- **Zoom Ctrl + molette** sur les cartes : la molette seule fait toujours défiler la page (elle n'est pas capturée) ; avec **Ctrl** (ou **⌘** sur Mac) maintenue, la molette zoome vers le pointeur — convention des cartes intégrées (Google Maps). Une bulle discrète « Ctrl + molette pour zoomer » apparaît au survol de la carte (masquée sur écran tactile, où le pincement reste actif).

## [0.3.0] — 2026-12-10

### Ajouté

- **Lycées — accès au canal officiel** : sur la fiche d'un lycée, puces « Service en ligne « Affectation » (Éduconnect) » — le service du ministère qui identifie automatiquement le lycée de secteur à partir de l'adresse — et rappel de l'académie de rattachement (la sectorisation des lycées est publiée académiquement, carte par carte).

### Corrigé

- **Carte : tuiles dispersées et fond gris** (capture d'écran fournie) — la feuille de style de Leaflet n'était jamais chargée : les tuiles subissaient la règle globale `img { max-width: 100% }` et s'affichaient réduites et décalées. `leaflet.css` est désormais lié sur toutes les pages et une garde CSS empêche tout rétrécissement des tuiles et panneaux SVG. Test de non-régression ajouté (les trois pages à carte doivent charger `leaflet.css`).

### Modifié

- **Accueil** : la présentation ne laisse plus croire à un service public — « Service indépendant et gratuit · 100 % de données officielles » et mention explicite « MonSecteur n'est ni un site de l'État ni de l'Éducation nationale ; il s'appuie uniquement sur leurs données publiques ».

## [0.2.0] — 2026-12-10

### Ajouté

- **Données locales publiées** : sur chaque page de résultats (et chaque fiche d'école ou de lycée), MonSecteur interroge désormais le catalogue officiel data.gouv.fr et affiche les jeux de données de sectorisation publiés pour la commune (mairie, département, intercommunalité) avec leur organisation et licence — et un lien vers la recherche data.gouv si rien n'est trouvé. Fini le « on ne sait pas » sec : quand une source locale existe, elle est montrée.
- **Tracé indicatif des voies du secteur** sur la carte des résultats d'adresse : quand le collège de secteur est confirmé, un bouton discret « Tracer les voies du secteur sur la carte » géocode les voies du rattachement officiel (12 premières, limite de débit respectée) et les dessine en pointillés rouges.
- **Distinction sur la carte** entre les collèges de secteur **certains** (vert, « C ») et les **secteurs partagés** (ambre, « ? », « à confirmer ») : un choix entre plusieurs collèges n'est jamais présenté comme une certitude. Légende mise à jour.
- **Carte plus robuste** : recalcul de taille après affichage (fin des fonds grisés), message discret en cas d'échec de tuiles, tracé dans une couche dédiée (retracer efface l'ancien au lieu d'empiler), bouton de traçage de la fiche reutilisable.

### Modifié

- Boutons de la fiche établissement remplacés par des liens typographiques compacts (chips) : Site officiel, Fiche ONISEP, Établissements de la commune, Contacter votre DSDEN (lycées).

### Corrigé

- Tests : 57 passants (nouveaux tests du filtre de jeux de données et de l'URL de recherche data.gouv).

## [0.1.2] — 2026-12-10

### Modifié
- Messages « lycées » nuancés et lissés : en seconde générale et technologique, la plupart des académies définissent un lycée de secteur (zone de desserte) avec priorité au domicile lors de l'affectation Affelnet, avec dérogations possibles ; en voie professionnelle, le recrutement est élargi au bassin ou à l'académie. Ces zones restent publiées académiquement, sans référentiel national exploitable — la fiche d'un lycée professionnel affiche désormais un message propre à sa filière (détection dans `libelle_nature`).

### Ajouté
- La version affichée dans le pied de page est substituée à la construction depuis `package.json`, avec un test de cohérence (`package.json` ↔ `config.js` ↔ pages générées) pour éviter toute dérive de version.

## [0.1.1] — 2026-12-10

### Corrigé
- Page remerciements : « si une source **évolue** » (orthographe).

## [0.1.0] — 2026-12-10

Première version de développement fonctionnelle de MonSecteur. Le service est déployé sur GitHub Pages et couvre l'ensemble des parcours annoncés, avec ses limites de données assumées et affichées.

### Ajouté

- **Recherche par adresse** : autocomplétion de la Base Adresse Nationale (Géoplateforme `data.geopf.fr`), combobox accessible au clavier avec rôles ARIA, choix parmi plusieurs adresses homonymes, liens profonds avec paramètres.
- **Détermination du collège de secteur** à partir de la carte scolaire officielle des collèges publics : correspondance de voie normalisée, plages de numéros, parité pair/impair, indices de répétition (bis, ter) ; résultats distingués `confirmed` / `ambiguous` (multi-collèges) / `range` / `commune` / `not_found` — aucune inférence par proximité, jamais.
- **Écoles du premier degré** présentées comme données communales à confirmer localement (bloc « information officielle disponible mais à confirmer ») ; **lycées** informatifs avec rappel que la sectorisation ne s'applique pas.
- **Recherche par établissement** : recherche par nom dans l'Annuaire de l'Éducation nationale, menu déroulant de suggestions (nom, niveau, commune), filtre par niveau (maternelle, élémentaire, collège, lycée), fiche complète par UAI (adresse, statut, circonscription, contacts, site officiel, date de mise à jour).
- **Fiche collège** avec liste de ses voies de secteur officielles et tracé indicatif géocodé sur la carte.
- **Carte interactive** Leaflet 1.9.4 auto-hébergée : adresse, collège de secteur, autres établissements, popups, recentrage, attribution OpenStreetMap.
- **Favoris et historique** strictement locaux (localStorage `monsecteur.*`), page dédiée avec onglets, suppressions unitaire et globale — aucun compte, aucun serveur.
- **Pages du site** : accueil, recherche par adresse, recherche par établissement, fiche, favoris, à propos, remerciements, mentions légales, politique de confidentialité, contact, 404 — en français, responsive mobile-first, design system bleu marine / ivoire / rouge français.
- **Logo original** généré par script (fontTools + HarfBuzz, Source Serif 4) : symbole « M » à point rouge, lockups clair, sombre, vertical et **tricolores** (barre bleu-blanc-rouge), favicon, icônes PWA, image Open Graph — inspectés visuellement et corrigés (rognage du lockup vertical).
- **Identité française** : lockups tricolores en en-tête et pied de page, drapeau discret dans la puce « France », signature « Conçu et développé en France ».
- **SEO** : titres et descriptions uniques, canonical, Open Graph, sitemap.xml, robots.txt, site.webmanifest, `.nojekyll`.
- **Tests** : 54 tests automatisés (node:test + jsdom) couvrant le moteur de sectorisation avec tronçons réels de la carte scolaire (Rennes), les clients API, le stockage local, les combobox et le site généré.
- **Documentation** : adaptation du modèle de documentation LouxosCorporation (`docs/` complet : architecture, branches, standards, commits, tests, sécurité, licence, versionnement, publication, mises à jour, contribution, code de conduite, modèle de PR).
- **Numéro de version** affiché dans le pied de page du site et synchronisé entre `package.json`, `config.js` et le changelog.

### Corrigé

- Paramètre `index=StreetAddress` rejeté par la Géoplateforme — retiré de l'autocomplétion d'adresses.
- Détection du niveau scolaire effectuée sur les champs normalisés (et non les champs bruts) ; comparaison insensible aux accents et à la casse ; écoles primaires à double niveau présentées dans les deux groupes.
- **Erreurs HTTP 400** de l'API OpenDataSoft : le filtre de niveau envoyait la clé brute (`lycee`) au lieu de la condition ODSQL (`type_etablissement = "Lycée"`) ; et `limit=1000` dépassait le plafond de l'API (100) — pagination par lots de 100 via `offset` avec ordre déterministe pour la carte scolaire et l'annuaire des communes.
- Coquilles de texte sur les pages légales ; orthographe **LouxosCorporation** harmonisée ; page « remediements » renommée « remerciements ».

### Sécurité

- Aucun cookie ni traceur (donc aucun bandeau de consentement nécessaire) ; favoris et historique strictement locaux.
- Aucune clé d'API ni secret ; requêtes directes navigateur → API publiques avec `referrerPolicy: no-referrer`.
- Données externes insérées après échappement (`escapeHtml`/`textContent`) ; fontes et Leaflet auto-hébergés (aucun CDN tiers).

### Limites connues (assumées et affichées dans le service)

- Carte scolaire nationale couvrant 95/101 départements (Charente-Maritime, Côtes-d'Armor, Corse-du-Sud, Guadeloupe, Martinique, Mayotte absentes) — signalées explicitement pour les adresses concernées.
- Pas de référentiel national d'écoles de secteur (premier degré) : décision communale/RPI ; lycées non sectorisés.

[Non publié]: https://github.com/Louxos/MonSecteur/compare/v0.10.0...HEAD
[0.10.0]: https://github.com/Louxos/MonSecteur/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/Louxos/MonSecteur/compare/v0.8.7...v0.9.0
[0.8.7]: https://github.com/Louxos/MonSecteur/compare/v0.8.6...v0.8.7
[0.8.6]: https://github.com/Louxos/MonSecteur/compare/v0.8.5...v0.8.6
[0.8.5]: https://github.com/Louxos/MonSecteur/compare/v0.8.4...v0.8.5
[0.8.4]: https://github.com/Louxos/MonSecteur/compare/v0.8.3...v0.8.4
[0.8.3]: https://github.com/Louxos/MonSecteur/compare/v0.8.2...v0.8.3
[0.8.2]: https://github.com/Louxos/MonSecteur/compare/v0.8.1...v0.8.2
[0.8.1]: https://github.com/Louxos/MonSecteur/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/Louxos/MonSecteur/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/Louxos/MonSecteur/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/Louxos/MonSecteur/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/Louxos/MonSecteur/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Louxos/MonSecteur/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Louxos/MonSecteur/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Louxos/MonSecteur/compare/v0.1.2...v0.2.0
[0.1.2]: https://github.com/Louxos/MonSecteur/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/Louxos/MonSecteur/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Louxos/MonSecteur/releases/tag/v0.1.0
