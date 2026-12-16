#!/usr/bin/env python3
"""
MonSecteur — extraction des zones de desserte des lycées publics
de l'académie de Versailles (départements 78, 91, 92, 95).

Le rectorat de Versailles (SAIO) publie les zones de desserte voie par
voie sous forme de documents PDF officiels (« Zone de desserte en
fonction du domicile de résidence des élèves », mis à jour à chaque
rentrée). Ce sont des documents administratifs sans donnée personnelle :
leur réutilisation est prévue par l'article L321-2 du CRPA, sous réserve
d'indiquer la source et la date et de ne pas altérer le sens — c'est ce
que fait ce script (extraction fidèle) et l'affichage de MonSecteur.

Usage (à lancer en local, pas dans le sandbox) :
    pip install pdfplumber requests
    python scripts/extraire-versailles.py
    # ou, avec des PDF déjà téléchargés :
    python scripts/extraire-versailles.py --pdf 92=mon-fichier.pdf

Produit : assets/data/zones-desserte-{dep}.json
"""

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DOSSIER_SORTIE = RACINE / "assets" / "data"

PDF_VERSAILLES = {
    "78": "https://bv.ac-versailles.fr/rechetab/lycee-de-secteur-78-yvelines.pdf",
    "91": "https://bv.ac-versailles.fr/rechetab/lycee-de-secteur-91-essonne.pdf",
    "92": "https://bv.ac-versailles.fr/rechetab/lycee-de-secteur-92-hauts-de-seine.pdf",
    "95": "https://bv.ac-versailles.fr/rechetab/lycee-de-secteur-95-val-d-oise.pdf",
}

# Clé d'établissement : code de zone type « 92ANTON1 »
CODE_ZONE = re.compile(r"^\d{2}[A-Z0-9]+$")
# Préfixe de légende devant un lycée : (X) / [X] = principal ; ( ) / [ ] / [.] / ☐ = autre
PREFIXE = re.compile(r"^\s*[\[\(]\s*([Xx.☐]?)\s*[\]\)]?\s*")
# Établissement « NOM (Ville) »
ETABLISSEMENT = re.compile(r"^(.+?)\s*\(([^)]+)\)\s*$")
# Types de voie utilisés par les documents SAIO (suffixe « (TYPE) » des voies)
TYPES_VOIE = {
    "RUE", "AVENUE", "BOULEVARD", "PLACE", "IMPASSE", "ALLEE", "SQUARE",
    "RUELLE", "CHEMIN", "VILLA", "PROMENADE", "PASSAGE", "COUR", "QUAI",
    "ROUTE", "TRAVERSE", "LOTISSEMENT", "RESIDENCE", "HAMEAU", "ZONE",
    "DOMAINE", "SENTE", "ESCALIER", "BERGE", "GALERIE", "ENCLAVE", "ACCES",
    "ROND-POINT",
}
SUFFIXE_TYPE = re.compile(
    r"\s*\((" + "|".join(sorted(TYPES_VOIE)) + r")\)\s*$"
)

def sans_accents(texte):
    return "".join(
        c for c in unicodedata.normalize("NFD", str(texte)) if unicodedata.category(c) != "Mn"
    )

def cle(texte):
    """Clé normalisée : MAJUSCULES, sans accents, espaces réduits."""
    return " ".join(sans_accents(texte).upper().split())

def parse_etablissements(cellule):
    """« [X] DESCARTES (Antony), [ ] JEAN JAURES (Châtenay-Malabry) » → liste structurée."""
    if not cellule:
        return []
    etablissements = []
    for morceau in str(cellule).split(","):
        morceau = morceau.strip()
        if not morceau:
            continue
        principal = None
        m = PREFIXE.match(morceau)
        if m:
            drapeau = m.group(1)
            principal = True if drapeau.upper() == "X" else False
            morceau = morceau[m.end() :].strip()
        m = ETABLISSEMENT.match(morceau)
        if m:
            etablissements.append(
                {"nom": m.group(1).strip(), "ville": m.group(2).strip(), "principal": principal}
            )
        else:
            etablissements.append({"nom": morceau, "ville": "", "principal": principal})
    return etablissements

def parse_lignes(lignes):
    """
    Analyse les lignes (commune : voie, code, lycées) d'un document SAIO.
    Renvoie {parVoie, parCommune, communes} ; parCommune ne recense une
    commune que si TOUTES ses voies renvoient exactement les mêmes lycées
    (règle exacte, aucune inférence).
    """
    par_voie = {}
    voies_par_commune = {}
    for ligne in lignes:
        if not ligne or len(ligne) < 3:
            continue
        ville_voie, code, cellule = str(ligne[0]), str(ligne[1] or ""), ligne[2]
        if ":" not in ville_voie or not CODE_ZONE.match(code):
            continue
        commune, voie = (x.strip() for x in ville_voie.split(":", 1))
        etablissements = parse_etablissements(cellule)
        if not commune or not voie or not etablissements:
            continue
        tuple_lycees = tuple(
            (e["nom"].upper(), e["ville"].upper()) for e in etablissements
        )
        c = cle(commune)
        par_voie[f"{c}||{cle(voie)}"] = etablissements
        voies_par_commune.setdefault(c, {}).setdefault(tuple_lycees, []).append(cle(voie))

    # Clés de voies sans le type (« ANTONY||A RIOU ») quand elles ne sont
    # pas ambiguës : les référentiels d'adresses nomment parfois la voie
    # avec son type, parfois sans.
    bare_map = {}
    for full_key, etabs in par_voie.items():
        c, voie_cle = full_key.split("||", 1)
        m = SUFFIXE_TYPE.search(voie_cle)
        if not m:
            continue
        bare = cle(voie_cle[: m.start()])
        if not bare:
            continue
        t = tuple((e["nom"].upper(), e["ville"].upper()) for e in etabs)
        if (c, bare) not in bare_map:
            bare_map[(c, bare)] = {"tuples": set(), "etabs": etabs}
        bare_map[(c, bare)]["tuples"].add(t)
    for (c, bare), groupe in bare_map.items():
        if len(groupe["tuples"]) == 1:
            par_voie[f"{c}||{bare}"] = groupe["etabs"]

    par_commune = {}
    for c, groupes in voies_par_commune.items():
        if len(groupes) == 1:
            tuple_lycees = next(iter(groupes))
            etablissements = parse_etablissements(
                ", ".join(f"{nom.title()} ({ville.title()})" for nom, ville in tuple_lycees)
            )
            for e in etablissements:
                e["principal"] = None
            par_commune[c] = etablissements
    return {
        "parVoie": par_voie,
        "parCommune": par_commune,
        "communes": sorted(voies_par_commune.keys()),
    }

def meta_depuis_texte(texte, dep):
    meta = {"departement": dep}
    m = re.search(r"Rentr[ée]e\s*:?\s*(\d{4})", texte)
    if m:
        meta["rentree"] = m.group(1)
    m = re.search(r"Document g[ée]n[ée]r[ée] le\s+([\d/: ]+)", texte)
    if m:
        meta["genere"] = m.group(1).strip()
    return meta

RE_LIGNE_SAIO = re.compile(r"^(?P<vv>.*?)\s+(?P<code>\d{2}[A-Z0-9]+)\s+(?P<lycees>\[.+)$")


def parse_lignes_texte(texte):
    """Secours : les PDF SAIO sont souvent sans bordures de table — on
    lit les lignes de texte (commune : voie, code zone, cellule lycées)."""
    lignes = []
    courant = None
    for brut in str(texte).splitlines():
        ligne = brut.rstrip()
        if not ligne.strip():
            continue
        m = RE_LIGNE_SAIO.match(ligne)
        if m and CODE_ZONE.match(m.group("code")):
            if courant:
                lignes.append(courant)
            courant = [m.group("vv").strip(), m.group("code"), m.group("lycees").strip()]
            continue
        morceau = ligne.strip()
        if courant is None:
            continue
        # ignorer en-têtes et pieds de page
        if any(
            mot in morceau
            for mot in ("Rectorat", "Document généré", "Légende", "Ville : voie", "Zone de desserte")
        ) or re.match(r"^Page\s+\d+", morceau):
            continue
        # cellule lycées repliée sur la ligne suivante
        if courant[2].endswith("-") or courant[2].endswith(",") or morceau.startswith("["):
            courant[2] = courant[2] + morceau
        else:
            courant[2] = courant[2] + ", " + morceau
    if courant:
        lignes.append(courant)
    return parse_lignes(lignes)


def traiter_pdf(chemin, dep, source):
    import pdfplumber

    with pdfplumber.open(chemin) as pdf:
        pages = [page.extract_text() or "" for page in pdf.pages]
        texte = "\n".join(pages)
        lignes = []
        for page in pdf.pages:
            for table in page.extract_tables():
                lignes.extend(table)
    resultat = parse_lignes(lignes)
    if not resultat["parVoie"] and not resultat["parCommune"]:
        print(f"  [{dep}] extract_tables() : 0 ligne (PDF sans bordures) → lecture des lignes de texte")
        resultat = parse_lignes_texte(texte)
    resultat["meta"] = meta_depuis_texte(texte, dep)
    resultat["meta"]["source"] = source
    return resultat

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--pdf", action="append", default=[],
        help="PDF local pour un département : 92=chemin/vers.pdf",
    )
    args = parser.parse_args()

    locales = dict(x.split("=", 1) for x in args.pdf)
    DOSSIER_SORTIE.mkdir(parents=True, exist_ok=True)

    import requests  # retardé : seulement si un téléchargement est nécessaire

    total = 0
    for dep, url in PDF_VERSAILLES.items():
        if dep in locales:
            chemin = Path(locales[dep])
        else:
            print(f"Téléchargement {dep} : {url}")
            reponse = requests.get(url, timeout=60)
            reponse.raise_for_status()
            chemin = DOSSIER_SORTIE / f"zones-desserte-{dep}.pdf"
            chemin.write_bytes(reponse.content)

        resultat = traiter_pdf(chemin, dep, url)
        n = len(resultat["parVoie"]) + len(resultat["parCommune"])
        if n == 0 and "--debug" in sys.argv:
            (DOSSIER_SORTIE / f"debug-versailles-{dep}.txt").write_text(
                texte[:20000], encoding="utf-8"
            )
            print(f"  [{dep}] --debug : texte extrait (20000 premiers car.) → assets/data/debug-versailles-{dep}.txt")
        if n == 0:
            print(
                f"  [{dep}] AUCUNE donnée extraite (texte : {len(texte)} car.) — "
                "fichier non écrit. Relancez avec --debug et envoyez le fichier debug."
            )
            continue
        sortie = DOSSIER_SORTIE / f"zones-desserte-{dep}.json"
        sortie.write_text(
            json.dumps(resultat, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        if chemin == DOSSIER_SORTIE / f"zones-desserte-{dep}.pdf":
            chemin.unlink()  # le PDF téléchargé n'est pas conservé dans le dépôt
        total += len(resultat["parVoie"])
        print(
            f"{dep} → {sortie.name} : {len(resultat['parVoie'])} voies, "
            f"{len(resultat['parCommune'])} communes à règle exacte, "
            f"{len(resultat['communes'])} communes — rentrée {resultat['meta'].get('rentree', '?')}"
        )
    print(f"Total : {total} voies extraites.")

def _auto_test():
    """Vérification du parseur sur des lignes réelles du document 92."""
    texte = (
        "Zone de desserte en fonction du domicile de résidence des élèves - département 92 - Rentrée 2026\n"
        "Antony : A RIOU (RUELLE) 92ANTON1 [☐] DESCARTES (Antony), [☐] JEAN JAURES (Châtenay-Malabry)\n"
        "Antony : AROUET (AVENUE) 92ANTON2 [☐] DESCARTES (Antony), [☐] JEAN JAURES (Châtenay-\n"
        "Malabry), [☐] LAKANAL (Sceaux)\n"
    )
    r = parse_lignes_texte(texte)
    assert r["parVoie"]["ANTONY||A RIOU (RUELLE)"][0]["nom"] == "DESCARTES"
    assert len(r["parVoie"]["ANTONY||AROUET (AVENUE)"]) == 3, r["parVoie"]["ANTONY||AROUET (AVENUE)"]
    assert r["parVoie"]["ANTONY||AROUET (AVENUE)"][2]["ville"] == "Sceaux"
    assert meta_depuis_texte(texte, "92")["rentree"] == "2026"

    lignes = [
        ["Ville : voie résidence élève", "Code", "Lycée(s)", "Légende"],
        ["Antony : A RIOU (RUELLE)", "92ANTON1", "[X] DESCARTES (Antony), [ ] JEAN JAURES (Châtenay-Malabry)", ""],
        ["Antony : AROUET (AVENUE)", "92ANTON2", "[X] DESCARTES (Antony), [ ] JEAN JAURES (Châtenay-Malabry), [ ] LAKANAL (Sceaux)", ""],
        ["Antony : CHARLES PERRAULT (ALLEE)", "92ANTON1", "[X] DESCARTES (Antony), [ ] JEAN JAURES (Châtenay-Malabry)", ""],
        ["CHATILLON : RUE DE PARIS", "92CHAT1", "[X] DESCARTES (Antony)", ""],
    ]
    resultat = parse_lignes(lignes)
    assert resultat["parVoie"]["ANTONY||A RIOU (RUELLE)"][0]["nom"] == "DESCARTES"
    assert resultat["parVoie"]["ANTONY||A RIOU (RUELLE)"][0]["principal"] is True
    assert resultat["parVoie"]["ANTONY||A RIOU (RUELLE)"][1]["ville"] == "Châtenay-Malabry"
    assert len(resultat["parVoie"]["ANTONY||AROUET (AVENUE)"]) == 3
    assert resultat["parVoie"]["ANTONY||A RIOU"][0]["nom"] == "DESCARTES", "clé sans type" 
    # Chatillon : une seule voie → commune à règle exacte
    assert resultat["parCommune"].get("CHATILLON"), "commune mono-voie attendue"
    assert resultat["parCommune"]["CHATILLON"][0]["nom"] == "Descartes"
    # Antony : deux règles différentes → pas de règle communale inférée
    assert "ANTONY" not in resultat["parCommune"]
    print("auto-test OK")

if __name__ == "__main__":
    if "--selftest" in sys.argv:
        _auto_test()
    else:
        main()
