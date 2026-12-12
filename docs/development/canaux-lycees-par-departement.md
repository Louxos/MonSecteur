# Canaux officiels de sectorisation des lycées — recensement

> Objectif du projet : n'affirmer que ce qu'une source officielle permet
> d'affirmer. Ce document recense, département par département quand il
> existe, les **canaux officiels** qui publient la sectorisation des
> lycées publics (2de générale et technologique), leur format et leur
> statut d'exploitation par MonSecteur. Vérifié le 10/12/2026.

Cadre juridique : les districts (zones de desserte des lycées) sont
déterminés par le directeur académique des services de l'Éducation
nationale (art. D211-10 et D211-11 du code de l'éducation). Les
documents administratifs publiés (PDF/XLS sans donnée personnelle) sont
réutilisables conformément à l'article **L321-2 du CRPA** — source et
date indiquées, contenu non altéré.

## Exploité par MonSecteur (décision exacte voie/numéro)

| Départements | Canal | Format | Pipeline |
| --- | --- | --- | --- |
| **77** Seine-et-Marne ✅ **activé (données commitées, rentrée en cours)** | DSDEN 77 — « Sectorisation lycées » (`dsden77.ac-creteil.fr/spip.php?article1162`), PDF « 2nde GT » | PDF texte : COMMUNE \| RUE \| NUMÉROS \| LYCÉE DE SECTEUR 1-4 — sectorisation communale + rue par rue avec tranches de numéros et priorités | `scripts/extraire-seine-et-marne.py` → `assets/data/zones-desserte-77.json` |
| **78 / 91 / 92 / 95** 🟡 à relancer (script amélioré : lecture des lignes de texte) | Rectorat de Versailles (SAIO) — « Zone de desserte » (`bv.ac-versailles.fr/rechetab/lycees-de-secteur-proximite.html`) | PDF texte : ville : voie \| code zone \| lycée(s) — voie par voie | `scripts/extraire-versailles.py` → `assets/data/zones-desserte-{dep}.json` |
| **Occitanie (13 dépts)** | data.occitanie.education.gouv.fr — carte scolaire collèges/lycées | API ODS, Licence Ouverte 2.0, voie/numéro/parité | intégré nativement (api.js, lycee.js) |
| **75** Paris | Ville de Paris (DASCO) — secteurs scolaires (collèges, écoles) ; lycées = Affelnet | API ODS ODbL, polygones | intégré nativement (paris.js) |

## Publié officiellement mais pas encore exploité (pistes)

| Département | Canal | Format | Suite |
| --- | --- | --- | --- |
| **93** Seine-Saint-Denis 🟡 extracteur prêt (`scripts/extraire-seine-saint-denis.py`) | DSDEN 93 — « Affectation en 2nde GT » (`dsden93.ac-creteil.fr/spip/spip.php?article2376`) : zones géographiques de recrutement **en PDF et XLSX** ; + application interactive `sectolycee` | XLSX communes → lycées (priorités 1-3) | lancer, puis commiter `zones-desserte-93.json` ; mode `--debug` si structure inattendue |
| **94** Val-de-Marne 🟡 extracteur prêt (`scripts/extraire-val-de-marne.py`) | DSDEN 94 — « Sectorisation des lycées » (`dsden94.ac-creteil.fr/spip.php?article5005`) | fichier XLS/XLSX (tableaux communes → lycées) | lancer, puis commiter `zones-desserte-94.json` ; mode `--debug` si structure inattendue |
| **France entière** 🔭 radar (`scripts/radar-lycees.py`) | data.gouv.fr + pages DSDEN — repère les publications (PDF/XLSX) contenant sectorisation/desserte | rapport `reports/radar-lycees.json` | transmettre le rapport → extracteurs adaptés aux départements découverts |

## Publié en lien uniquement (pas de données extractibles identifiées)

| Territoire | Canal | Note |
| --- | --- | --- |
| Académie de Lille (Nord, Pas-de-Calais…) | DSDEN/Conseil départemental — « cartes des secteurs des collèges » par bassin | cartes PDF, pas de tables voie/numéro ; lycées : se renseigner (DSDEN, conseil départemental) |
| Académie de Bordeaux | guide Affelnet-lycée du rectorat (SAIO) : « sectorisation lycée définie en DSDEN » | sectorisation interne non publiée en données ; lien Affelnet présenté |
| Académie de Montpellier — **Lozère** | page « Sectorisation collèges et lycées » | les lycées publics de Lozère **ne sont pas sectorisés** — MonSecteur ne doit rien inférer |
| Autres académies | pages DSDEN « Affectation au lycée » génériques + Affelnet (Éduconnect) | canal national déjà présenté sur les fiches |

## Règles d'intégration (rappel)

1. Décision exacte uniquement : voie (avec/sans type de voie) puis
   tranches de numéros puis commune **à règle unique** — jamais de
   proximité, jamais d'inférence silencieuse.
2. Priorités multiples affichées dans l'ordre du document officiel.
3. Règles contradictoires ou numéro inconnu dans une rue découpée :
   aucune décision (repli sur les liens officiels).
4. Source, organisme, rentrée, date de consultation affichés ; licence
   ou réutilisation légale documentée (L321-2 CRPA pour les documents
   administratifs).
