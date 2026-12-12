#!/usr/bin/env python3
"""
MonSecteur — extraction des zones géographiques de recrutement des
lycées publics de Seine-Saint-Denis (département 93).

La DSDEN 93 publie sur son article « L'affectation en classe de seconde
générale et technologique » les zones de recrutement des lycées (fichier
XLSX/XLS) et propose l'application interactive « sectolycee ». Document
administratif sans donnée personnelle : réutilisation conforme à
l'article L321-2 du CRPA (source et date indiquées, non altéré).

Usage (à lancer en local) :
    pip install requests openpyxl xlrd
    python scripts/extraire-seine-saint-denis.py
    python scripts/extraire-seine-saint-denis.py --debug   # si échec : écrit un extrait à me transmettre

Produit : assets/data/zones-desserte-93.json (structure identique aux
autres départements : décision communale exacte par le module versailles.js).
"""

import argparse
import json
import sys
from pathlib import Path

import extraction_common as xc

RACINE = Path(__file__).resolve().parent.parent
DOSSIER_SORTIE = RACINE / "assets" / "data"

PAGES = [
    "https://www.dsden93.ac-creteil.fr/spip/spip.php?article2376",
    "https://www.dsden93.ac-creteil.fr/spip.php?article2376",
]

MOTS_LIENS = ("sectoris", "recrutement", "desserte", "secteur", "affelnet", "affect")


def trouver_fichier(session):
    """Retrouve le fichier XLSX/XLS de zones de recrutement sur la page."""
    for page in PAGES:
        try:
            reponse = session.get(page, timeout=45)
            if reponse.status_code != 200:
                continue
            html = reponse.text
        except Exception as erreur:  # réseau, DNS…
            print(f"  page indisponible ({page}) : {erreur}")
            continue
        liens = xc.find_document_links(html, exts=("xlsx", "xls"))
        candidats = [
            l
            for l in liens
            if l.lower().split("?")[0].endswith((".xlsx", ".xls"))
            and any(mot in l.lower() for mot in MOTS_LIENS)
        ]
        if not candidats:
            candidats = [l for l in liens if l.lower().endswith((".xlsx", ".xls"))]
        if candidats:
            base = page.rsplit("/", 1)[0]
            url = candidats[0] if candidats[0].startswith("http") else base + "/" + candidats[0]
            return page, url, html
        print(f"  aucun XLSX/XLS trouvé sur {page} (liens PDF : {len([l for l in liens if l.endswith('.pdf')])})")
    return None


def lire_feuilles(chemin):
    """Renvoie [(nom_feuille, lignes)] pour .xlsx (openpyxl) et .xls (xlrd)."""
    suffixe = chemin.suffix.lower()
    if suffixe == ".xlsx":
        import openpyxl

        classeur = openpyxl.load_workbook(chemin, data_only=True)
        return [
            (
                feuille.title,
                [[cell for cell in ligne] for ligne in feuille.iter_rows(values_only=True)],
            )
            for feuille in classeur.worksheets
        ]
    if suffixe == ".xls":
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
    raise ValueError(f"format non pris en charge : {suffixe}")


def extraire(chemin):
    """Toutes les feuilles → (parCommune, ambigues, communes, detail)."""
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
            print("93 → AUCUN fichier trouvé. Relancez avec --debug après vérification de la page DSDEN 93.")
            sys.exit(1)
        page, url, html = trouve
        print(f"Fichier détecté : {url}")
        reponse = session.get(url, timeout=120)
        reponse.raise_for_status()
        chemin = DOSSIER_SORTIE / ("sectolycee-93." + url.split("?")[0].rsplit(".", 1)[-1])
        chemin.write_bytes(reponse.content)

    par_commune, ambigues, communes, detail = extraire(chemin)
    if args.fichier is None:
        chemin.unlink()
    for ligne in detail:
        print("  " + ligne)

    if not par_commune:
        if args.debug:
            extrait = DOSSIER_SORTIE / "debug-93.txt"
            lignes = []
            for nom_feuille, lignes_feuille in lire_feuilles(chemin) if chemin.exists() else []:
                lignes.append(f"### {nom_feuille}")
                for row in lignes_feuille[:40]:
                    lignes.append(" | ".join(xc.norm_cell(c) for c in row))
            extrait.write_text("\n".join(lignes), encoding="utf-8")
            print(f"93 → --debug : extrait écrit dans {extrait} — transmettez-le sur GitHub/chat.")
        print("93 → AUCUNE commune extraite (structure inattendue). Fichier non écrit.")
        sys.exit(1)

    rentree = ""
    if html:
        m = xc.RE_RENTREE.search(html)
        rentree = m.group(1) if m else ""
    sortie = {
        "meta": {
            "departement": "93",
            "organisme": "DSDEN de Seine-Saint-Denis (académie de Créteil)",
            "titre": "Zones géographiques de recrutement des lycées (2nde générale et technologique)",
            "source": page or PAGES[0],
            "fichier": url or "",
            "rentree": rentree,
        },
        "parVoie": {},
        "parVoieNumeros": {},
        "parCommune": par_commune,
        "communes": communes,
    }
    (DOSSIER_SORTIE / "zones-desserte-93.json").write_text(
        json.dumps(sortie, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(
        f"93 → zones-desserte-93.json : {len(par_commune)} communes à règle exacte, "
        f"{len(ambigues)} ambiguës ignorées, {len(communes)} communes — rentrée {rentree or '?'}"
    )
    if ambigues:
        print(f"  communes multi-règles ignorées (aucune inférence) : {', '.join(ambigues[:10])}…")


def _auto_test():
    rows = [
        ["Zone de recrutement", "Lycée de secteur (priorité 1)", "Lycée (priorité 2)", "", ""],
        ["AUBERVILLIERS", "LYCEE A (Aubervilliers)", "LYCEE B (Paris)", "", ""],
        ["AUBERVILLIERS", "LYCEE A (Aubervilliers)", "LYCEE B (Paris)", "", ""],
        ["BOBIGNY", "LYCEE C (Bobigny)", "", "", ""],
        ["", "LYCEE C (Bobigny)", "", "", ""],  # cellule commune fusionnée (report)
        ["MONTREUIL", "LYCEE E (Montreuil)", "LYCEE F (Montreuil) (priorité 2)", "", ""],
        ["MONTREUIL", "LYCEE G (Bagnolet)", "", "", ""],
    ]
    detection = xc.detecter_colonnes(rows)
    assert detection, "en-tête attendu"
    commune_col, lycee_cols, entete = detection
    pc, amb, com = xc.group_communes(rows[entete + 1 :], commune_col, lycee_cols)
    assert pc["AUBERVILLIERS"][0]["nom"] == "LYCEE A"
    assert pc["AUBERVILLIERS"][1]["ville"] == "Paris"
    assert pc["BOBIGNY"][0]["nom"] == "LYCEE C", "report de commune (fusion de cellules)"
    assert "MONTREUIL" in amb, "multi-règles → ambiguë"
    e = xc.parse_etablissement("LYCEE E (Montreuil) (priorité 2)")
    assert e["nom"] == "LYCEE E" and e["ville"] == "Montreuil" and e["priorite"] == 2
    assert xc.parse_etablissement("LYCEE X")["ville"] == ""
    print("auto-test 93 OK")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        _auto_test()
    else:
        main()
