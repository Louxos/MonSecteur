#!/usr/bin/env python3
"""
MonSecteur — extraction de la sectorisation des lycées publics du
Val-de-Marne (département 94).

La DSDEN 94 publie sur son article « Sectorisation des lycées » un
fichier XLS/XLSX (tableaux communes/voies → lycées). Document
administratif sans donnée personnelle : réutilisation conforme à
l'article L321-2 du CRPA (source et date indiquées, non altéré).

Usage (à lancer en local) :
    pip install requests openpyxl xlrd
    python scripts/extraire-val-de-marne.py
    python scripts/extraire-val-de-marne.py --debug

Produit : assets/data/zones-desserte-94.json (décision communale exacte
par le module versailles.js ; voies si le fichier en contient).
"""

import argparse
import json
import sys
from pathlib import Path

import extraction_common as xc

RACINE = Path(__file__).resolve().parent.parent
DOSSIER_SORTIE = RACINE / "assets" / "data"

PAGES = [
    "https://www.dsden94.ac-creteil.fr/spip.php?article5005",
    "http://www.dsden94.ac-creteil.fr/spip.php?article5005",
]

MOTS_LIENS = ("sectoris", "secteur", "desserte", "recrutement", "lycee", "lycées", "affelnet")


def trouver_fichier(session):
    for page in PAGES:
        try:
            reponse = session.get(page, timeout=45)
            if reponse.status_code != 200:
                continue
            html = reponse.text
        except Exception as erreur:
            print(f"  page indisponible ({page}) : {erreur}")
            continue
        liens = xc.find_document_links(html, exts=("xlsx", "xls"))
        candidats = [
            l
            for l in liens
            if l.lower().split("?")[0].endswith((".xlsx", ".xls"))
            and any(mot in l.lower() for mot in MOTS_LIENS)
        ] or [l for l in liens if l.lower().endswith((".xlsx", ".xls"))]
        if candidats:
            base = page.rsplit("/", 1)[0]
            url = candidats[0] if candidats[0].startswith("http") else base + "/" + candidats[0]
            return page, url, html
        print(f"  aucun XLSX/XLS trouvé sur {page}")
    return None


def lire_feuilles(chemin):
    if chemin.suffix.lower() == ".xlsx":
        import openpyxl

        classeur = openpyxl.load_workbook(chemin, data_only=True)
        return [
            (
                feuille.title,
                [[cell for cell in ligne] for ligne in feuille.iter_rows(values_only=True)],
            )
            for feuille in classeur.worksheets
        ]
    import xlrd

    classeur = xlrd.open_workbook(str(chemin))
    resultat = []
    for feuille in classeur.sheets():
        lignes = [
            [feuille.cell_value(l, c) for c in range(feuille.ncols)]
            for l in range(feuille.nrows)
        ]
        resultat.append((feuille.name, lignes))
    return resultat


def extraire(chemin):
    par_commune, ambigues, communes, detail = {}, [], [], []
    for nom_feuille, lignes in lire_feuilles(chemin):
        detection = xc.detecter_colonnes(lignes)
        detail.append(f"feuille « {nom_feuille} » : {len(lignes)} lignes, détection : {'ok' if detection else 'échec'}")
        if not detection:
            continue
        commune_col, lycee_cols, entete = detection
        pc, amb, com = xc.group_communes(lignes[entete + 1 :], commune_col, lycee_cols)
        detail.append(
            f"  → commune col {commune_col}, lycée cols {lycee_cols} : "
            f"{len(pc)} communes à règle exacte, {len(amb)} ambiguës"
        )
        for c, regle in pc.items():
            par_commune.setdefault(c, regle)
        ambigues.extend(amb)
        communes.extend(com)
    return par_commune, sorted(set(ambigues)), sorted(set(communes)), detail


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fichier", help="XLSX/XLS local (sinon téléchargement)")
    parser.add_argument("--debug", action="store_true", help="écrit un extrait de diagnostic")
    args = parser.parse_args()

    DOSSIER_SORTIE.mkdir(parents=True, exist_ok=True)
    import requests

    session = requests.Session()
    session.headers["User-Agent"] = "MonSecteur/0.10 (extraction sectorisation; contact via depot GitHub)"
    page = url = html = None
    chemin = Path(args.fichier) if args.fichier else None
    if chemin is None:
        trouve = trouver_fichier(session)
        if not trouve:
            print("94 → AUCUN fichier trouvé. Vérifiez la page DSDEN 94 (article 5005).")
            sys.exit(1)
        page, url, html = trouve
        print(f"Fichier détecté : {url}")
        reponse = session.get(url, timeout=120)
        reponse.raise_for_status()
        chemin = DOSSIER_SORTIE / ("sectorisation-94." + url.split("?")[0].rsplit(".", 1)[-1])
        chemin.write_bytes(reponse.content)

    par_commune, ambigues, communes, detail = extraire(chemin)
    if args.fichier is None:
        chemin.unlink()
    for ligne in detail:
        print("  " + ligne)

    if not par_commune:
        if args.debug and chemin.exists():
            extrait = DOSSIER_SORTIE / "debug-94.txt"
            lignes = []
            for nom_feuille, lignes_feuille in lire_feuilles(chemin):
                lignes.append(f"### {nom_feuille}")
                for row in lignes_feuille[:40]:
                    lignes.append(" | ".join(xc.norm_cell(c) for c in row))
            extrait.write_text("\n".join(lignes), encoding="utf-8")
            print(f"94 → --debug : extrait écrit dans {extrait} — transmettez-le sur GitHub/chat.")
        print("94 → AUCUNE commune extraite (structure inattendue). Fichier non écrit.")
        sys.exit(1)

    rentree = ""
    if html:
        m = xc.RE_RENTREE.search(html)
        rentree = m.group(1) if m else ""
    sortie = {
        "meta": {
            "departement": "94",
            "organisme": "DSDEN du Val-de-Marne (académie de Créteil)",
            "titre": "Sectorisation des lycées publics du Val-de-Marne",
            "source": page or PAGES[0],
            "fichier": url or "",
            "rentree": rentree,
        },
        "parVoie": {},
        "parVoieNumeros": {},
        "parCommune": par_commune,
        "communes": communes,
    }
    (DOSSIER_SORTIE / "zones-desserte-94.json").write_text(
        json.dumps(sortie, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(
        f"94 → zones-desserte-94.json : {len(par_commune)} communes à règle exacte, "
        f"{len(ambigues)} ambiguës ignorées, {len(communes)} communes — rentrée {rentree or '?'}"
    )


def _auto_test():
    rows = [
        ["Commune", "Lycée de secteur 1", "Lycée de secteur 2", "", ""],
        ["CRETEIL", "LYCEE A (Créteil)", "", "", ""],
        ["VITRY-SUR-SEINE", "LYCEE B (Vitry)", "LYCEE C (Villejuif)", "", ""],
        ["VITRY-SUR-SEINE", "LYCEE B (Vitry)", "LYCEE C (Villejuif)", "", ""],
    ]
    detection = xc.detecter_colonnes(rows)
    commune_col, lycee_cols, entete = detection
    pc, amb, com = xc.group_communes(rows[entete + 1 :], commune_col, lycee_cols)
    assert pc["CRETEIL"][0]["nom"] == "LYCEE A"
    assert len(pc["VITRY-SUR-SEINE"]) == 2
    assert amb == [] and set(com) == {"CRETEIL", "VITRY-SUR-SEINE"}
    assert xc.norm_cell(2.0) == "2" and xc.norm_cell(None) == ""
    print("auto-test 94 OK")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        _auto_test()
    else:
        main()
