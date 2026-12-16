# Données d'extractions locales (zones de desserte Versailles)

Ce dossier contient les jeux de données **générés** par
`scripts/extraire-versailles.py` :

```
pip install pdfplumber requests
python scripts/extraire-versailles.py
```

Chaque `zones-desserte-{dep}.json` (78, 91, 92, 95) porte ses propres
métadonnées (rentrée, date de génération, URL du document officiel SAIO
du rectorat de Versailles). Sans ces fichiers, l'application fonctionne
normalement et présente les outils officiels en lien ; avec eux, le
lycée de secteur (zone de desserte) est confirmé voie par voie.

Documents administratifs publics réutilisés conformément à l'article
L321-2 du CRPA (source et date indiquées, contenu non altéré).
