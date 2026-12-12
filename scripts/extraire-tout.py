#!/usr/bin/env python3
"""
MonSecteur — lance toutes les extractions de sectorisation des lycées
disponibles et résume les résultats.

Usage :
    pip install pdfplumber requests openpyxl xlrd
    python scripts/extraire-tout.py
"""

import json
import subprocess
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DOSSIER = RACINE / "assets" / "data"

SCRIPTS = [
    ("77 Seine-et-Marne", "extraire-seine-et-marne.py"),
    ("78/91/92/95 Versailles", "extraire-versailles.py"),
    ("93 Seine-Saint-Denis", "extraire-seine-saint-denis.py"),
    ("94 Val-de-Marne", "extraire-val-de-marne.py"),
]


def main():
    code_retour = 0
    for label, script in SCRIPTS:
        print(f"\n===== {label} ({script}) =====")
        code = subprocess.run([sys.executable, str(RACINE / "scripts" / script)]).returncode
        if code != 0:
            code_retour = code
            print(f"(script terminé avec le code {code} — voir les messages ci-dessus)")

    print("\n===== Résumé des données présentes =====")
    for fichier in sorted(DOSSIER.glob("zones-desserte-*.json")):
        try:
            donnees = json.loads(fichier.read_text(encoding="utf-8"))
            meta = donnees.get("meta", {})
            voies = len(donnees.get("parVoie", {}))
            numeros = len(donnees.get("parVoieNumeros", {}))
            communes = len(donnees.get("parCommune", {}))
            total = voies + numeros + communes
            print(f"{fichier.name} : {total} règles (voies {voies}, numéros {numeros}, communes {communes}) — rentrée {meta.get('rentree', '?')}")
        except Exception as erreur:
            print(f"{fichier.name} : illisible ({erreur})")
    print("\nEnsuite : git add assets/data/*.json && git commit && git push — puis dites-le moi ici.")
    sys.exit(code_retour)


if __name__ == "__main__":
    main()
