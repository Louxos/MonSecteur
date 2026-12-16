#!/usr/bin/env python3
"""
MonSecteur — extraction de la sectorisation des lycées publics de
Seine-et-Marne (département 77, académie de Créteil).

La DSDEN 77 publie sur son site (article « Sectorisation lycées ») un
document PDF « 2nde générale et technologique » : table COMMUNE |
LIBELLE DE LA RUE | NUMÉROS | LYCÉE DE SECTEUR 1 à 4. Sectorisation
communale (la plupart des communes) et rue par rue avec tranches de
numéros pour les communes découpées (Chelles, etc.). Document
administratif sans donnée personnelle : réutilisation conforme à
l'article L321-2 du CRPA (source et date indiquées, non altéré).

Usage (à lancer en local) :
    pip install pdfplumber requests
    python scripts/extraire-seine-et-marne.py
    python scripts/extraire-seine-et-marne.py --selftest

Produit : assets/data/zones-desserte-77.json (même structure que les
départements Versailles, plus `parVoieNumeros` pour les tranches de
numéros).
"""

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DOSSIER_SORTIE = RACINE / "assets" / "data"

PAGE_DSDEN77 = "https://www.dsden77.ac-creteil.fr/spip.php?article1162"

# Tranches de numéros (« du 1 au 9999 - tous numéros », « du 1 au 117- tous
# numéros » sans espace avant le tiret, « numéro 1 » isolé, « Pairs/Impairs »)
RE_PLAGE = re.compile(r"(?i)du\s*(\d+)\s*au\s*(\d+)")
RE_NUMERO_SIMPLE = re.compile(r"(?i)^num[ée]ro\s+(\d+)$")
RE_PARITE = re.compile(r"(?i)\b(pairs?|impairs?)\b")
RE_PRIORITE = re.compile(r"\(\s*priorit[ée]\s*(\d)\s*\)", re.I)
# Articles placés en suffixe par la DSDEN 77 : « BROSSE-MONTCEAUX (LA) »
RE_ARTICLE = re.compile(r"\s*\((LA|LE|LES|L)\)\s*$", re.I)

ARTICLES = ("en", "sur", "le", "la", "du", "de", "des", "les", "sous")


def sans_accents(texte):
    return "".join(
        c for c in unicodedata.normalize("NFD", str(texte)) if unicodedata.category(c) != "Mn"
    )


def cle(texte):
    """Clé normalisée : MAJUSCULES, sans accents, espaces réduits."""
    return " ".join(sans_accents(texte).upper().split())


def move_article(commune):
    """« BROSSE-MONTCEAUX (LA) » → « LA BROSSE-MONTCEAUX » (forme BAN)."""
    m = RE_ARTICLE.search(commune)
    if not m:
        return cle(commune)
    article = m.group(1).upper()
    reste = RE_ARTICLE.sub("", commune).strip()
    return cle(f"{article} {reste}")


def parse_lycee(label):
    """
    « FONTAINEBLEAU François Couperin » → {ville, nom, priorite}.
    La ville est en capitales (avec connecteurs minuscules « en »,
    « sur »…) ; le nom de l'établissement commence au premier mot à
    casse mixte (« François », « Emilie », « La Fayette »).
    """
    texte = str(label).strip()
    if not texte:
        return None
    priorite = None
    m = RE_PRIORITE.search(texte)
    if m:
        priorite = int(m.group(1))
        texte = (texte[: m.start()] + texte[m.end():]).strip()
    ville, nom = [], []
    for token in texte.split():
        est_capitalise = token.upper() == token and any(c.isalpha() for c in token)
        connecteur = token.lower() in ARTICLES and not token.isupper()
        if nom or (not est_capitalise and not connecteur):
            nom.append(token)
        else:
            ville.append(token)
    if not nom and ville:
        nom, ville = ville, []
    return {
        "nom": " ".join(nom),
        "ville": " ".join(ville),
        "principal": None,
        "priorite": priorite,
    }


def parse_numeros(cellule):
    """« du 1 au 9999 - tous numéros » → {min, max, parite}."""
    texte = str(cellule or "").strip()
    if not texte:
        return None
    parite = None
    m = RE_PARITE.search(texte)
    if m:
        mot = m.group(1).lower()
        parite = "pair" if mot.startswith("pair") else "impair"
    m = RE_PLAGE.search(texte)
    if m:
        return {"min": int(m.group(1)), "max": int(m.group(2)), "parite": parite}
    m = RE_NUMERO_SIMPLE.search(texte)
    if m:
        numero = int(m.group(1))
        return {"min": numero, "max": numero, "parite": parite}
    if parite or "tous" in texte.lower():
        return {"min": 1, "max": 9999, "parite": parite}
    return None


def forme_cles_voie(commune, rue):
    """Clés de voie : telle qu'imprimée (type en tête) et « nom (type) »."""
    c = cle(commune)
    r = cle(rue)
    cles = [f"{c}||{r}"]
    m = re.match(r"^([A-Z'-]+(?:/[A-Z'-]+)?)\s+(.+)$", r)
    if m and m.group(1) not in ARTICLES:
        cles.append(f"{c}||{m.group(2)} ({m.group(1)})")
    return cles


def nom_sans_type(rue):
    """« ALLEE ALEXIS LEGRAND » → « ALEXIS LEGRAND » (clé sans type)."""
    r = cle(rue)
    m = re.match(r"^([A-Z'-]+(?:/[A-Z'-]+)?)\s+(.+)$", r)
    if m and m.group(1) not in ARTICLES:
        return m.group(2)
    return None


def parse_lignes(lignes):
    """
    Analyse la table du document DSDEN 77 :
    {parVoie, parVoieNumeros, parCommune, communes}.
    Les clés « bare » (sans type de voie) ne sont émises que si toutes
    les voies qui la portent renvoient exactement les mêmes lycées.
    """
    par_voie = {}
    par_numeros = {}
    brut_commune = {}
    communes_voies = set()
    bare = {}  # (commune, nom_sans_type) -> {tuples, avec_numeros, sans_numeros}
    for ligne in lignes:
        if not ligne or len(ligne) < 4:
            continue
        commune = str(ligne[0] or "").strip()
        rue = str(ligne[1] or "").strip()
        numeros = parse_numeros(ligne[2])
        lycees = [parse_lycee(x) for x in ligne[3:9]]
        lycees = [x for x in lycees if x]
        if not commune or not lycees:
            continue
        for i, lycee in enumerate(lycees):
            if lycee["principal"] is None:
                lycee["principal"] = i == 0
        c = move_article(commune)
        if rue:
            communes_voies.add(c)
            tuple_lycees = tuple((x["nom"], x["ville"]) for x in lycees)
            cles = forme_cles_voie(commune, rue)
            if numeros is None:
                for k in cles:
                    precedent = par_voie.get(k)
                    if precedent and tuple((x["nom"], x["ville"]) for x in precedent) != tuple_lycees:
                        continue  # règle contradictoire : on n'infère pas
                    par_voie[k] = lycees
            else:
                for k in cles:
                    par_numeros.setdefault(k, []).append({**numeros, "lycees": lycees})
            nom_bare = nom_sans_type(rue)
            if nom_bare:
                e = bare.setdefault((c, nom_bare), {"tuples": set(), "avec": [], "sans": []})
                e["tuples"].add(tuple_lycees)
                (e["avec"] if numeros else e["sans"]).append({**numeros, "lycees": lycees} if numeros else lycees)
        else:
            brut_commune.setdefault(c, []).append(lycees)

    # clés « bare » : uniquement sans ambiguïté (aucune inférence)
    for (c, nom_bare), e in bare.items():
        if len(e["tuples"]) != 1:
            continue
        if e["avec"] and not e["sans"]:
            par_numeros[f"{c}||{nom_bare}"] = e["avec"]
        elif e["sans"] and not e["avec"]:
            par_voie[f"{c}||{nom_bare}"] = e["sans"][0]

    par_commune = {}
    for c, lignes_commune in brut_commune.items():
        tuples = {tuple((x["nom"], x["ville"]) for x in row) for row in lignes_commune}
        if len(tuples) == 1:
            # règle communale par défaut ; les rues listées (voies ou
            # tranches de numéros) l'emportent — c'est l'ordre de la
            # décision côté application
            par_commune[c] = lignes_commune[0]
    return {
        "parVoie": par_voie,
        "parVoieNumeros": par_numeros,
        "parCommune": par_commune,
        "communes": sorted(set(brut_commune) | communes_voies),
    }


def meta_depuis_texte(texte):
    meta = {"departement": "77"}
    m = re.search(r"rentr[ée]e\s+scolaire\s+de\s+septembre\s+(\d{4})", texte, re.I)
    if m:
        meta["rentree"] = m.group(1)
    meta["organisme"] = "DSDEN de Seine-et-Marne (académie de Créteil)"
    meta["titre"] = "Sectorisation des lycées de Seine-et-Marne — 2nde générale et technologique"
    meta["source"] = PAGE_DSDEN77
    return meta


def trouver_pdf(session, html):
    """Retrouve le lien du PDF « 2nde générale et technologique »."""
    liens = re.findall(r"(IMG/pdf/[^\"'<>]+?\.pdf)", html)
    candidats = [
        l for l in liens if "sectorisation" in l.lower() and ("lyc" in l.lower() or "2nde" in l.lower())
    ]
    if not candidats:
        print("Aucun PDF de sectorisation détecté. Liens PDF trouvés :")
        for l in liens:
            print("  -", l)
        sys.exit(1)
    return "https://www.dsden77.ac-creteil.fr/" + candidats[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdf", help="PDF local (sinon téléchargement depuis la page DSDEN 77)")
    args = parser.parse_args()

    import pdfplumber

    if args.pdf:
        chemin = Path(args.pdf)
    else:
        import requests

        reponse = requests.get(PAGE_DSDEN77, timeout=60)
        reponse.raise_for_status()
        url_pdf = trouver_pdf(None, reponse.text)
        print(f"PDF 2nde GT détecté : {url_pdf}")
        reponse_pdf = requests.get(url_pdf, timeout=120)
        reponse_pdf.raise_for_status()
        chemin = DOSSIER_SORTIE / "sectorisation-77.pdf"
        chemin.parent.mkdir(parents=True, exist_ok=True)
        chemin.write_bytes(reponse_pdf.content)

    DOSSIER_SORTIE.mkdir(parents=True, exist_ok=True)
    with pdfplumber.open(chemin) as pdf:
        texte = "\n".join(page.extract_text() or "" for page in pdf.pages)
        lignes = []
        for page in pdf.pages:
            for table in page.extract_tables():
                lignes.extend(table)
    resultat = parse_lignes(lignes)
    resultat["meta"] = meta_depuis_texte(texte)
    if args.pdf is None:
        chemin.unlink()

    sortie = DOSSIER_SORTIE / "zones-desserte-77.json"
    sortie.write_text(
        json.dumps(resultat, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(
        f"77 → {sortie.name} : {len(resultat['parVoie'])} voies, "
        f"{len(resultat['parVoieNumeros'])} voies à tranches de numéros, "
        f"{len(resultat['parCommune'])} communes — rentrée {resultat['meta'].get('rentree', '?')}"
    )


def _auto_test():
    lignes = [
        ["COMMUNE", "LIBELLE DE LA RUE", "NUMEROS", "LYCEE DE SECTEUR 1", "LYCEE DE SECTEUR 2", "LYCEE DE SECTEUR 3", "LYCEE DE SECTEUR 4"],
        ["ACHERES-LA-FORET", "", "", "FONTAINEBLEAU François Couperin", "", "", ""],
        ["BUSSY-SAINT-GEORGES", "", "", "BUSSY ST GEORGES Martin Luther King", "TORCY Jean Moulin", "LOGNES Emily Brontë", ""],
        ["CHAMPS-SUR-MARNE", "", "", "CHAMPS SUR MARNE René Descartes", "NOISIEL Simone Veil (priorité 2)", "", ""],
        ["BROSSE-MONTCEAUX (LA)", "", "", "MONTEREAU André Malraux", "", "", ""],
        ["CHELLES", "ALLEE ALEXIS LEGRAND", "du 1 au 9999 - tous numéros", "CHELLES Gaston Bachelard", "", "", ""],
        ["CHELLES", "ALLEE DE LA NOUE BROSSARD", "numéro 1", "CHELLES Gaston Bachelard", "CHELLES Jehan de Chelles", "", ""],
        ["CHELLES", "ALLEE DE LA NOUE BROSSARD", "du 2 au 8 - tous numéros", "CHELLES Gaston Bachelard", "", "", ""],
        ["CHELLES", "AVENUE DE CLAYE", "du 1 au 117- tous numéros", "CHELLES Gaston Bachelard", "", "", ""],
        ["FONTAINEBLEAU", "RUE SAINT HONORE", "du 1 au 67 - Impairs", "FONTAINEBLEAU François Couperin", "", "", ""],
        ["BOIS-LE-ROI", "", "", "FONTAINEBLEAU François Couperin", "FONTAINEBLEAU François 1er", "", ""],
    ]
    resultat = parse_lignes(lignes)

    acheres = resultat["parCommune"]["ACHERES-LA-FORET"]
    assert acheres[0]["nom"] == "François Couperin"
    assert acheres[0]["ville"] == "FONTAINEBLEAU"
    assert acheres[0]["principal"] is True

    bussy = resultat["parCommune"]["BUSSY-SAINT-GEORGES"]
    assert [x["nom"] for x in bussy] == ["Martin Luther King", "Jean Moulin", "Emily Brontë"]
    assert bussy[1]["ville"] == "TORCY"

    champs = resultat["parCommune"]["CHAMPS-SUR-MARNE"]
    assert champs[1]["nom"] == "Simone Veil"
    assert champs[1]["priorite"] == 2

    assert resultat["parCommune"]["LA BROSSE-MONTCEAUX"][0]["nom"] == "André Malraux"

    cle_leg = "CHELLES||ALEXIS LEGRAND (ALLEE)"
    assert cle_leg in resultat["parVoieNumeros"], resultat["parVoieNumeros"].keys()
    tranche = resultat["parVoieNumeros"][cle_leg][0]
    assert tranche["min"] == 1 and tranche["max"] == 9999
    assert tranche["lycees"][0]["nom"] == "Gaston Bachelard"
    assert "CHELLES||ALEXIS LEGRAND" in resultat["parVoieNumeros"]

    # numéro isolé (« numéro 1 »), plage collée au tiret et parité seule
    cle_noue = "CHELLES||DE LA NOUE BROSSARD (ALLEE)"
    tranches_noue = resultat["parVoieNumeros"][cle_noue]
    assert any(t["min"] == 1 and t["max"] == 1 for t in tranches_noue)
    assert any(t["min"] == 2 and t["max"] == 8 for t in tranches_noue)
    assert any(t["min"] == 1 and t["max"] == 67 and t["parite"] == "impair"
               for t in resultat["parVoieNumeros"]["FONTAINEBLEAU||SAINT HONORE (RUE)"])
    assert any(t["min"] == 1 and t["max"] == 117
               for t in resultat["parVoieNumeros"]["CHELLES||DE CLAYE (AVENUE)"])

    # communes découpées rue par rue : pas de règle communale inférée
    assert "CHELLES" not in resultat["parCommune"]

    bois = resultat["parCommune"]["BOIS-LE-ROI"]
    assert [x["nom"] for x in bois] == ["François Couperin", "François 1er"]

    # commune avec deux règles contradictoires : ignorée (aucune inférence)
    parse_lignes([["X", "", "", "A B", "", "", ""], ["X", "", "", "C D", "", "", ""]])
    print("auto-test OK")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        _auto_test()
    else:
        main()
