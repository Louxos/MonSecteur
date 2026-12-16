#!/usr/bin/env python3
"""
MonSecteur — utilitaires partagés d'extraction des sectorisations DSDEN.

Documents administratifs (sans donnée personnelle) réutilisés selon
l'article L321-2 du CRPA : source et date indiquées, contenu non altéré.
"""

import re
import unicodedata

RE_PRIORITE = re.compile(r"\(\s*priorit[ée]\s*(\d)\s*\)", re.I)
RE_ETABLISSEMENT = re.compile(r"^(.+?)\s*\(([^)]+)\)\s*$")
RE_DOC = re.compile(r"""(?:href|src)\s*=\s*["']([^"']+\.(?:xlsx?|pdf))["']""", re.I)
RE_RENTREE = re.compile(r"(?i)rentr[ée]e\s*(?:scolaire\s*)?(?:de\s*septembre\s*)?(\d{4})")

ARTICLES = ("en", "sur", "le", "la", "du", "de", "des", "les", "sous")


def sans_accents(texte):
    return "".join(
        c for c in unicodedata.normalize("NFD", str(texte)) if unicodedata.category(c) != "Mn"
    )


def cle(texte):
    """Clé normalisée : MAJUSCULES, sans accents, espaces réduits."""
    return " ".join(sans_accents(texte).upper().split())


def norm_cell(valeur):
    """Cellule XLS/XLSX → texte propre (None et flottants gérés)."""
    if valeur is None:
        return ""
    if isinstance(valeur, float) and valeur.is_integer():
        return str(int(valeur))
    return str(valeur).strip()


def parse_etablissement(texte):
    """
    « LYCEE X (Ville) », « LYCEE X (Ville) (priorité 2) », « LYCEE X »
    → {nom, ville, principal: None, priorite}.
    """
    brut = str(texte or "").strip()
    if not brut:
        return None
    priorite = None
    m = RE_PRIORITE.search(brut)
    if m:
        priorite = int(m.group(1))
        brut = (brut[: m.start()] + brut[m.end():]).strip()
    ville = ""
    m = RE_ETABLISSEMENT.match(brut)
    if m:
        brut, ville = m.group(1).strip(), m.group(2).strip()
    return {"nom": brut, "ville": ville, "principal": None, "priorite": priorite}


def find_document_links(html, exts=("xlsx", "xls", "pdf")):
    """Liens de documents trouvés dans une page HTML."""
    liens = []
    for m in RE_DOC.finditer(html or ""):
        lien = m.group(1)
        if lien.lower().split("?")[0].endswith(tuple(exts)):
            liens.append(lien)
    return liens


def detecter_colonnes(rows):
    """
    Détecte (commune_col, lycee_cols, ligne_entete) dans une feuille :
    cherche une ligne d'en-tête contenant « COMMUNE » / « VILLE » et des
    colonnes « LYCÉE » / « PRIORITÉ » / « SECTEUR » / « ÉTABL ».
    """
    for i, row in enumerate(rows[:20]):
        cellules = [cle(norm_cell(c)) for c in row]
        commune_col = next(
            (
                j
                for j, c in enumerate(cellules)
                if c.startswith(("COMMUNE", "VILLE", "ZONE", "BASSIN", "DISTRICT"))
            ),
            None,
        )
        if commune_col is None:
            continue
        lycee_cols = [
            j
            for j, c in enumerate(cellules)
            if j != commune_col
            and any(mot in c for mot in ("LYC", "PRIOR", "SECTEUR", "ETABL", "DESSERTE"))
        ]
        if lycee_cols:
            return commune_col, lycee_cols, i
        # en-tête commune sans colonnes nommées : toutes les autres colonnes
        autres = [j for j in range(len(row)) if j != commune_col]
        if autres:
            return commune_col, autres, i
    return None


def group_communes(rows, commune_col, lycee_cols):
    """
    Regroupe les lignes par commune (cellule de commune reportée vers le
    bas — fusion de cellules). Commune retenue uniquement si UNE règle
    exacte ; règles multiples → liste `ambigues` (aucune inférence).
    """
    regles = {}
    communes = set()
    commune_courante = ""
    for row in rows:
        cells = [norm_cell(c) for c in row]
        brut_commune = cells[commune_col] if commune_col < len(cells) else ""
        if brut_commune:
            commune_courante = brut_commune
        if not commune_courante:
            continue
        etablissements = [parse_etablissement(cells[j]) for j in lycee_cols if j < len(cells)]
        etablissements = [e for e in etablissements if e and e["nom"]]
        if not etablissements:
            continue
        for i, e in enumerate(etablissements):
            if e["principal"] is None:
                e["principal"] = i == 0
        c = cle(commune_courante)
        communes.add(c)
        regles.setdefault(c, []).append(etablissements)

    par_commune, ambigues = {}, []
    for c, groupes in regles.items():
        tuples = {tuple((e["nom"], e["ville"]) for e in g) for g in groupes}
        if len(tuples) == 1:
            par_commune[c] = groupes[0]
        else:
            ambigues.append(c)
    return par_commune, sorted(set(ambigues)), sorted(communes)
