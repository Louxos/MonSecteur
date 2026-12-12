#!/usr/bin/env python3
"""
MonSecteur — nettoyage des jeux de données zones-desserte-{dep}.json.

Répare les artefacts d'extraction des PDF SAIO/DSDEN **sans altérer les
règles** (L321-2 CRPA : le nettoyage restaure l'encodage du document, il
ne change ni son contenu ni sa portée) :

  - double encodage cp1252/UTF-8 (« ChÃƒÂ¢tenay » → « Châtenay ») ;
  - préfixes de cases à cocher mal extraits (« _] », « [ ] », « ☐ »…) ;
  - clés dé-saccentuées après double encodage (« ACHAƑA¨RES » →
    « ACHERES », via A+caractère → « Ã »+caractère puis réparation) ;
  - lignes communales « (TOUTES) » transférées vers parCommune ;
  - plages « DEPUIS x [JUSQU'AU y] CÔTÉ PAIR/IMPAIR » (91/95) migrées
    vers parVoieNumeros ;
  - articles communaux « (LE) » replacés en tête (« LE BELLAY-EN-VEXIN ») ;
  - clés parasites (en-têtes répétés, noms vides) rejetées.

Usage :
    python scripts/nettoyer-donnees.py            # tous les départements
    python scripts/nettoyer-donnees.py 78 92     # départements choisis
"""

import json
import re
import sys
from pathlib import Path
import unicodedata

RACINE = Path(__file__).resolve().parent.parent
DOSSIER = RACINE / "assets" / "data"

JUNK_COMMUNE = ("ZONE DE DESSERTE", "DISTRICT", "LYCEE DE SECTEUR", "ZONE DE RECRUTEMENT")
PREFIXES_JUNK = ("_]", "[_]", "[]", "☐]", "[☐]", "(X)", "[X]", "( )", "[ ]", "X]", "(.)", "[.]")
RENTREE_CONNUE = {"77": "2026", "78": "2026", "91": "2026", "92": "2026", "95": "2026"}

RE_ARTICLE_SUFFIXE = re.compile(r"\s*\((LA|LE|LES|L)\)\s*$", re.I)
RE_PLAGE_95 = re.compile(
    r"\s+DE(?:PUIS)?\s+(\d+)(?:\s+(?:JUSQU'?AU|A{1,2})\s+(\d+))?\s+C[ÔO]TE?[ÉE]?\s+(PAIR|IMPAIR)\s*$",
    re.I,
)
RE_COTE_91 = re.compile(r"\s+C[ÔO]TE?[ÉE]?\s+(PAIR|IMPAIR)\s*$", re.I)
# Caractères de la zone cp1252 « injectifs » rencontrés après NFD-dé-saccentuation
RE_A_MANGLÉ = re.compile(r"A(?=[©¨´‰ˆ†‡‚»œŠŒ¸¼«ª¢£¤¥¦§¡])")
VALIDE_CLE = re.compile(r"^[A-Z0-9' /().&\\-]+$")


def sans_accents(texte):
    return "".join(
        c for c in unicodedata.normalize("NFD", str(texte)) if unicodedata.category(c) != "Mn"
    )


def reparer_mojibake(texte):
    """Répare les doubles encodages cp1252/UTF-8 tant que la réparation
    améliore la chaîne (repli latin-1 pour les caractères de contrôle
    C1 que cp1252 ne peut pas réencoder).

    La réparation se fait par segments non-ASCII : un fragment cassé
    (« ÃA 25 » issu d'un « À » incomplet) ne doit pas bloquer la
    réparation des segments sains (« ÃƒÂ´ » → « ô ») de la même chaîne.
    Un fragment français légitime (« â » seul) ne peut pas être
    réencodé en UTF-8 et reste donc intact."""
    texte = str(texte or "")
    segments = re.split(r"([^\x00-\x7f]+)", texte)
    resultat = []
    for segment in segments:
        if not re.search(r"[^\x00-\x7f]", segment):
            resultat.append(segment)
            continue
        for _ in range(6):
            repare = None
            for codec in ("cp1252", "latin-1"):
                try:
                    repare = segment.encode(codec).decode("utf-8")
                    break
                except (UnicodeEncodeError, UnicodeDecodeError):
                    continue
            if repare is None or repare == segment:
                break
            segment = repare
        resultat.append(segment)
    return "".join(resultat)


def reparer_cle(cle_commune_voie):
    """Répare une clé « COMMUNE||VOIE » : A+mangling → Ã+mangling puis
    réparation cp1252 ; valide que le résultat est propre (sinon None)."""
    def reparer_morceau(morceau):
        # « ACHÃƒÂ¨RES » dé-saccentué = « ACHAƑA¨RES » : AƑ → Ãƒ, puis
        # A+résidu → Â+résidu, puis réparation cp1252/UTF-8, enfin
        # dé-saccentuation (les clés sont des clés sans accents)
        reparer = morceau.replace("AƑ", "Ãƒ")
        reparer = RE_A_MANGLÉ.sub("Â", reparer)
        reparer = reparer_mojibake(reparer)
        reparer = sans_accents(reparer).upper()
        return " ".join(reparer.split())

    commune, sep, voie = cle_commune_voie.partition("||")
    commune, voie = reparer_morceau(commune), reparer_morceau(voie)
    if sep and not voie:
        return None
    for morceau in (commune, voie):
        if morceau and not VALIDE_CLE.match(morceau):
            return None  # réparation incertaine : on garde l'original
    if sep:
        return f"{commune}||{voie}"
    return commune


def deplacer_article(commune):
    """« BELLAY-EN-VEXIN (LE) » → « LE BELLAY-EN-VEXIN » (forme BAN)."""
    m = RE_ARTICLE_SUFFIXE.search(commune)
    if not m:
        return commune
    article = m.group(1).upper()
    reste = RE_ARTICLE_SUFFIXE.sub("", commune).strip()
    return f"{article} {reste}" if reste else commune


def nettoyer_texte(texte):
    texte = reparer_mojibake(str(texte or "")).strip()
    change = True
    while change and texte:
        debut = texte
        for prefixe in PREFIXES_JUNK:
            if texte.startswith(prefixe):
                texte = texte[len(prefixe):].lstrip(" ,")
        change = texte != debut
    return texte.strip()


# Mots qui proviennent d'étiquettes du PDF et jamais de vrais noms d'établissements.
NOMS_PARASITES = {"LA ZONE", "ZONE", "TOUTES", "ZONE DE DESSERTE", "SECTEUR", "COMMUNE"}
NOMS_PARASITES_CORE = {re.sub(r"\s+", "", n) for n in NOMS_PARASITES}


def nom_valide(nom):
    """Rejette les artefacts d'extraction : ") La Zone ()", "[]", "(TOUTES)"…"""
    if not nom:
        return False
    coeur = re.sub(r"[\s()\[\]{}]+", "", nom).upper()
    if not coeur or coeur in NOMS_PARASITES_CORE:
        return False
    # Une lettre entourée de ponctuation seule ("A-)") n'est pas un nom.
    return bool(re.search(r"[A-Z]", reparer_mojibake(nom).upper()))


# Le mojibake double-encodé se reconnaît à son "soufflet" U+0192 (ƒ) ou à un
# leader Ã/ã suivi d'un caractère accentué. On ne remappe la casse des leaders
# que dans ce contexte pour ne jamais abîmer un vrai "Châtenay".
RE_MAJIBAKE_SUSPECT = re.compile(r"ƒ|[ÃÃ][ÂÀÁÄÅ¨©´¸‰ˆ‡‚Ž]")


def reparer_mojibake_ville(ville):
    """Double décodage, avec remap de casse des leaders minuscules ("ãƒâ¢" → "ÃƒÂ¢")."""
    if not ville:
        return ville
    if not RE_MAJIBAKE_SUSPECT.search(ville):
        return reparer_mojibake(ville)
    remap = str.maketrans({"ã": "Ã", "â": "Â", "ä": "Ä", "å": "Å", "é": "É", "è": "È"})
    return reparer_mojibake(ville.translate(remap))


def lisser_casse_ville(ville):
    """Répare les capitales internes héritées du PDF ("AchèRes" → "Achères")."""
    if not ville:
        return ville
    lisse = re.sub(
        r"(?<=[\wàâäéèêëîïôöùûüç])([A-ZÉÈÊËÀÂÄÎÏÔÖÙÛÜÇ])(?=[a-zàâäéèêëîïôöùûüç])",
        lambda m: m.group(1).lower(),
        ville,
    )
    lisse = re.sub(
        r"(^|[\s\-–—'’])([a-zàâäéèêëîïôöùûüç])",
        lambda m: m.group(1) + m.group(2).upper(),
        lisse,
    )
    return lisse


def nettoyer_etablissement(etab):
    nom = nettoyer_texte(etab.get("nom"))
    ville = lisser_casse_ville(reparer_mojibake_ville(nettoyer_texte(etab.get("ville"))))
    if not ville and nom.endswith(")"):
        i = nom.rfind(" (")
        if i > 0:
            nom, ville = nom[:i].strip(), nom[i + 2 : -1].strip()
    if nom.endswith(")") and nom.startswith("("):
        nom, ville = "", ville
    if nom and not nom_valide(nom):
        return None
    etab["nom"], etab["ville"] = nom, ville
    return etab if nom else None


def nettoyer_liste(etabs):
    resultat = []
    for etab in etabs:
        e = nettoyer_etablissement(dict(etab))
        if e:
            resultat.append(e)
    return resultat


def meme_regle(a, b):
    return tuple((e["nom"], e["ville"]) for e in a) == tuple((e["nom"], e["ville"]) for e in b)


def nettoyer_departement(donnees):
    stats = {"voies": 0, "numeross": 0, "communes": 0, "toutes": 0, "junk": 0, "plages": 0, "cles_fixees": 0, "cles_rejetees": 0}

    meta = donnees.get("meta", {})
    for champ in ("organisme", "titre", "source", "fichier"):
        if meta.get(champ):
            meta[champ] = reparer_mojibake(meta[champ])
    if not meta.get("rentree") and meta.get("departement") in RENTREE_CONNUE:
        meta["rentree"] = RENTREE_CONNUE[meta["departement"]]

    par_voie = {}
    par_numeros = {}
    par_commune = dict(donnees.get("parCommune", {}))

    def cle_reparee(cle):
        reparee = reparer_cle(cle)
        if reparee is None:
            stats["cles_rejetees"] += 1
            return cle, False
        if reparee != cle:
            stats["cles_fixees"] += 1
        return reparee, True

    # parVoie : nettoie, répare les clés, migre (TOUTES) et les plages
    for cle_brute, etabs in donnees.get("parVoie", {}).items():
        etabs = nettoyer_liste(etabs)
        if not etabs:
            stats["junk"] += 1
            continue
        cle, ok = cle_reparee(cle_brute)
        if not ok:
            continue
        commune, _, voie = cle.partition("||")
        if voie in ("(TOUTES)", "(TOUS)", "", "(COMMUNE)"):
            stats["toutes"] += 1
            existante = par_commune.get(commune)
            if not existante or meme_regle(existante, etabs):
                par_commune[commune] = etabs
            continue
        if any(j in commune for j in JUNK_COMMUNE):
            stats["junk"] += 1
            continue

        m = RE_PLAGE_95.search(voie)
        if m:
            base_voie = voie[: m.start()].strip()
            mini = int(m.group(1))
            maxi = int(m.group(2)) if m.group(2) else 9999
            parite = m.group(3).lower()
            par_numeros.setdefault(f"{commune}||{base_voie}", []).append(
                {"min": mini, "max": maxi, "parite": parite, "lycees": etabs}
            )
            stats["plages"] += 1
            continue
        m = RE_COTE_91.search(voie)
        if m:
            base_voie = voie[: m.start()].strip()
            par_numeros.setdefault(f"{commune}||{base_voie}", []).append(
                {"min": 1, "max": 9999, "parite": m.group(1).lower(), "lycees": etabs}
            )
            stats["plages"] += 1
            continue
        par_voie[cle] = etabs
        stats["voies"] += 1

    # parVoieNumeros existant (77) : nettoie les lycees
    for cle, tranches in donnees.get("parVoieNumeros", {}).items():
        if cle in par_numeros:
            continue
        sorties = []
        for tranche in tranches:
            etabs_n = nettoyer_liste(tranche.get("lycees", []))
            if etabs_n:
                sorties.append({**tranche, "lycees": etabs_n})
        if sorties:
            par_numeros[cle] = sorties
            stats["numeross"] += 1

    # parCommune
    communes_propres = {}
    for commune_brute, etabs in par_commune.items():
        etabs = nettoyer_liste(etabs)
        if not etabs:
            stats["junk"] += 1
            continue
        cle, ok = cle_reparee(commune_brute)
        if not ok:
            continue
        commune = deplacer_article(cle)
        if any(j in commune for j in JUNK_COMMUNE):
            stats["junk"] += 1
            continue
        existante = communes_propres.get(commune)
        if not existante or meme_regle(existante, etabs):
            communes_propres[commune] = etabs
        stats["communes"] += 1

    donnees["parVoie"] = par_voie
    donnees["parVoieNumeros"] = par_numeros
    donnees["parCommune"] = communes_propres
    donnees["communes"] = sorted(
        {c.split("||")[0] for c in par_voie}
        | {c.split("||")[0] for c in par_numeros}
        | set(communes_propres)
    )
    return stats


def main():
    cibles = sys.argv[1:] or ["77", "78", "91", "92", "94", "95"]
    for dep in cibles:
        fichier = DOSSIER / f"zones-desserte-{dep}.json"
        if not fichier.exists():
            print(f"{dep}: fichier absent, ignoré")
            continue
        donnees = json.loads(fichier.read_text(encoding="utf-8"))
        stats = nettoyer_departement(donnees)
        total = stats["voies"] + stats["numeross"] + stats["communes"]
        fichier.write_text(
            json.dumps(donnees, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
        )
        print(
            f"{dep}: {total} règles (voies {stats['voies']}, numéros {stats['numeross']} "
            f"[+{stats['plages']} plages migrées], communes {stats['communes']}) — "
            f"(TOUTES)→communales {stats['toutes']}, clés réparées {stats['cles_fixees']}, "
            f"rejetées {stats['junk'] + stats['cles_rejetees']} — rentrée {donnees['meta'].get('rentree', '?')}"
        )


def _auto_test():
    donnees = {
        "meta": {"departement": "78", "source": "https://bv.ac-versailles.fr/x.pdf"},
        "parVoie": {
            "ANTONY||A RIOU (RUELLE)": [
                {"nom": "DESCARTES", "ville": "Antony", "principal": True},
                {"nom": "_] JEAN JAURES", "ville": "ChÃƒÂ¢tenay-Malabry", "principal": False},
            ],
            "ACHAƑA¨RES||(TOUTES)": [
                {"nom": "LOUISE WEISS", "ville": "AchÃƒÂ¨res", "principal": True}
            ],
            "CANTON||CAƑA´TAƑA© EXEMPLE (RUE)": [
                {"nom": "TRUC", "ville": "Ville", "principal": True}
            ],
        },
        "parVoieNumeros": {},
        "parCommune": {"BELLAY-EN-VEXIN (LE)": [{"nom": "X", "ville": "Y", "principal": True}]},
        "communes": [],
    }
    stats = nettoyer_departement(donnees)
    assert donnees["parCommune"]["ACHERES"][0]["nom"] == "LOUISE WEISS", "clé (TOUTES) réparée"
    assert donnees["parCommune"]["LE BELLAY-EN-VEXIN"], "article replacé"
    etabs = donnees["parVoie"]["ANTONY||A RIOU (RUELLE)"]
    assert etabs[1]["nom"] == "JEAN JAURES" and etabs[1]["ville"] == "Châtenay-Malabry"
    assert "CANTON||COTE EXEMPLE (RUE)" in donnees["parVoie"], donnees["parVoie"].keys()
    print("auto-test nettoyage OK")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        _auto_test()
    else:
        main()
