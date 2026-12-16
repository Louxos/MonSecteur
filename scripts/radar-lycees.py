#!/usr/bin/env python3
"""
MonSecteur — radar des sources officielles de sectorisation des lycées.

But : trouver, département par département, les documents publiés par
les DSDEN/rectorats (sectorisation, zones de desserte, zones de
recrutement) pour étendre la couverture « lycée de secteur » à toute la
France. Deux sondes :
  1. data.gouv.fr (API publique) — mots-clés sectorisation/desserte ;
  2. pages DSDEN/académiques connues ou passées en --url — extraction des
     liens PDF/XLSX/XLS contenant les mots-clés sectorisation.

Usage (à lancer en local, aucune installation nécessaire hors requests) :
    pip install requests
    python scripts/radar-lycees.py            # sondes connues + data.gouv
    python scripts/radar-lycees.py --url https://…   # sonde une page précise

Produit : reports/radar-lycees.json (à me transmettre — je créerai les
extracteurs adaptés aux documents trouvés).
"""

import argparse
import json
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DOSSIER_REPORTS = RACINE / "reports"

import re

RE_DOC = re.compile(r"""(?:href|src)\s*=\s*["']([^"']+\.(?:xlsx?|pdf))["']""", re.I)
MOTS_DOCS = ("sectoris", "desserte", "recrutement", "secteur", "affelnet", "affectation")

# Pages officielles connues (vérifiées) et points d'entrée par académie.
SONDES = {
    "77": "https://www.dsden77.ac-creteil.fr/spip.php?article1162",
    "93": "https://www.dsden93.ac-creteil.fr/spip/spip.php?article2376",
    "94": "https://www.dsden94.ac-creteil.fr/spip.php?article5005",
    "78/91/92/95": "https://bv.ac-versailles.fr/rechetab/lycees-de-secteur-proximite.html",
}

REQUETES_DATA_GOUV = [
    "sectorisation lycées",
    "zones de desserte lycées",
    "zones de recrutement lycées",
    "carte scolaire lycées",
]


def sonder_page(session, label, url):
    try:
        reponse = session.get(url, timeout=30)
        if reponse.status_code != 200:
            return {"url": url, "statut": reponse.status_code, "documents": []}
        html = reponse.text
    except Exception as erreur:
        return {"url": url, "statut": f"erreur ({erreur.__class__.__name__})", "documents": []}
    base = url.rsplit("/", 1)[0]
    documents = []
    for m in RE_DOC.finditer(html):
        lien = m.group(1)
        if any(mot in lien.lower() for mot in MOTS_DOCS):
            documents.append(lien if lien.startswith("http") else base + "/" + lien)
    return {"url": url, "statut": 200, "documents": sorted(set(documents))[:15]}


def sonder_data_gouv(session):
    resultats = []
    for requete in REQUETES_DATA_GOUV:
        try:
            reponse = session.get(
                "https://www.data.gouv.fr/api/2/datasets/",
                params={"q": requete, "page_size": 8, "sort": "-last_update"},
                timeout=30,
            )
            if reponse.status_code != 200:
                continue
            for jeu in reponse.json().get("data", []):
                resultats.append(
                    {
                        "requete": requete,
                        "titre": jeu.get("title"),
                        "page": jeu.get("page"),
                        "licence": (jeu.get("license") or {}).get("name"),
                        "organisation": ((jeu.get("organization") or {}).get("name")),
                    }
                )
        except Exception as erreur:
            print(f"  data.gouv indisponible pour « {requete} » : {erreur.__class__.__name__}")
    return resultats


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", action="append", default=[], help="page supplémentaire à sonder")
    args = parser.parse_args()

    DOSSIER_REPORTS.mkdir(parents=True, exist_ok=True)
    import requests

    session = requests.Session()
    session.headers["User-Agent"] = "MonSecteur/0.10 (radar sectorisation; contact via depot GitHub)"

    rapport = {"pages": [], "data_gouv": []}
    for label, url in SONDES.items():
        print(f"Sonde {label} : {url}")
        resultat = sonder_page(session, label, url)
        print(f"  statut {resultat['statut']} — documents sectorisation : {len(resultat['documents'])}")
        for doc in resultat["documents"][:5]:
            print("   -", doc)
        rapport["pages"].append({"label": label, **resultat})
    for url in args.url:
        print(f"Sonde personnalisée : {url}")
        resultat = sonder_page(session, "custom", url)
        rapport["pages"].append({"label": "custom", **resultat})

    print("\ndata.gouv.fr :")
    rapport["data_gouv"] = sonder_data_gouv(session)
    for jeu in rapport["data_gouv"][:12]:
        print(f"  - {jeu['titre']} [{jeu['licence']}] → {jeu['page']}")

    sortie = DOSSIER_REPORTS / "radar-lycees.json"
    sortie.write_text(
        json.dumps(rapport, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\nRapport complet : {sortie} — transmettez-le moi pour créer les extracteurs adaptés.")


if __name__ == "__main__":
    main()
