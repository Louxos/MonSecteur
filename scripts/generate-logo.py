#!/usr/bin/env python3
"""Génère les déclinaisons du logo MonSecteur (SVG).

Le symbole est dessiné à la main (voir MARK_* ci-dessous). Le logotype
« MonSecteur » est composé à partir de la fonte Source Serif 4 (SIL Open Font
License 1.1) puis converti en tracés vectoriels : le logo reste net à toutes
les résolutions et ne dépend d'aucune police chargée par le navigateur.

Usage :  python3 scripts/generate-logo.py
Sortie : assets/img/logo.svg, logo-symbol.svg, logo-dark.svg,
         logo-tricolore.svg, logo-tricolore-dark.svg, logo-vertical.svg,
         favicon.svg, og-image.svg
"""
from __future__ import annotations

import os
import tempfile

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "assets", "img")
FONT = os.path.join(ROOT, "assets", "vendor", "fonts", "source-serif-4-latin-wght-normal.woff2")

NAVY = "#0B2545"
IVORY = "#FAF8F3"
OFFWHITE = "#F4F2ED"
RED = "#C8102E"
SLATE = "#4A5568"

# --- Symbole ---------------------------------------------------------------
# Grille 64 x 64 : deux toits et un point rouge au creux de la lettre M.
MARK_PATHS = ("M15 50 V14 L28.4 29", "M49 50 V14 L35.6 29")
MARK_STROKE = 7
MARK_DOT = (32, 33, 5.2)

# --- Logotype --------------------------------------------------------------
WORD_PARTS = (("Mon", 400), ("Secteur", 600))
TRACKING = -6  # unités font (upem = 1000), soit -0,006 em
WORDMARK_SIZE = 40  # taille du logotype dans le lockup horizontal (unités SVG)
WORDMARK_BASELINE = 40.5  # ligne de base du logotype dans le lockup


def _instance(weight: int) -> TTFont:
    font = TTFont(FONT)
    instantiateVariableFont(font, {"wght": weight}, inplace=True, updateFontNames=False)
    font.flavor = None  # indispensable : la source est en WOFF2
    return font


def _shape(text: str, weight: int) -> tuple[list[tuple[str, float, float]], float]:
    """Renvoie ([(chemin, dx, dy)] en unités font, avance totale)."""
    font = _instance(weight)
    with tempfile.NamedTemporaryFile(suffix=".ttf", delete=False) as tmp:
        tmp_path = tmp.name
    try:
        font.save(tmp_path)
        with open(tmp_path, "rb") as fp:
            blob = fp.read()
    finally:
        os.unlink(tmp_path)

    face = hb.Face(blob)
    hb_font = hb.Font(face)
    hb.ot_font_set_funcs(hb_font)
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(hb_font, buf)

    glyphset = font.getGlyphSet()
    order = font.getGlyphOrder()
    out, x = [], 0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        name = order[info.codepoint]
        pen = SVGPathPen(glyphset)
        glyphset[name].draw(pen)
        d = pen.getCommands()
        if d:
            out.append((d, x + pos.x_offset, pos.y_offset))
        x += pos.x_advance
    font.close()
    return out, x


def build_wordmark() -> str:
    """« MonSecteur » : « Mon » en 400, « Secteur » en 600 (unités font)."""
    pieces, x = [], 0.0
    for text, weight in WORD_PARTS:
        glyphs, advance = _shape(text, weight)
        for d, dx, dy in glyphs:
            pieces.append(
                f'<path d="{d}" transform="translate({x + dx:.1f} {dy:.1f})"/>'
            )
        x += advance + TRACKING
    return "".join(pieces)


def mark(stroke: str, dot: str, width: float = MARK_STROKE) -> str:
    cx, cy, r = MARK_DOT
    paths = "".join(
        f'<path d="{d}" fill="none" stroke="{stroke}" stroke-width="{width}" '
        f'stroke-linecap="round" stroke-linejoin="round"/>'
        for d in MARK_PATHS
    )
    return paths + f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{dot}"/>'


def wordmark(fill: str, size: float, x: float, baseline: float) -> str:
    return (
        f'<g fill="{fill}" transform="translate({x} {baseline}) '
        f'scale({size / 1000:.5f} {-size / 1000:.5f})">{build_wordmark()}</g>'
    )


def wordmark_advance(size: float) -> float:
    """Largeur du logotype en unités SVG pour la taille donnée."""
    total = 0.0
    for text, weight in WORD_PARTS:
        _, advance = _shape(text, weight)
        total += advance
    total += TRACKING * (len(WORD_PARTS) - 1)
    return total * size / 1000


def tricolore(x: float, y: float, w: float, h: float, light: bool = True) -> str:
    """Barre tricolore bleu-blanc-rouge, signature française du logo.

    Sur fond clair, la bande blanche reçoit un filet discret pour rester
    lisible sur l'ivoire ; sur fond sombre, elle est ivoire.
    """
    blue = "#13345C" if light else "#5E86C1"
    stroke = ' stroke="#D9D3C7" stroke-width="0.5"' if light else ""
    middle = "#FFFFFF" if light else IVORY
    seg = w / 3
    return (
        f'<rect x="{x:.1f}" y="{y:.1f}" width="{seg:.2f}" height="{h:.1f}" rx="{h / 2:.2f}" fill="{blue}"/>'
        f'<rect x="{x + seg:.2f}" y="{y:.1f}" width="{seg:.2f}" height="{h:.1f}" fill="{middle}"{stroke}/>'
        f'<rect x="{x + 2 * seg:.2f}" y="{y:.1f}" width="{seg:.2f}" height="{h:.1f}" rx="{h / 2:.2f}" fill="{RED}"/>'
    )


def write(name: str, content: str) -> None:
    with open(os.path.join(IMG, name), "w", encoding="utf-8") as fp:
        fp.write(content)
    print(f"  → assets/img/{name}")


def main() -> None:
    os.makedirs(IMG, exist_ok=True)
    print("Génération du logo MonSecteur…")

    # 1. Symbole seul (fond transparent, pour fond clair)
    write(
        "logo-symbol.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" '
        f'role="img" aria-label="MonSecteur">{mark(NAVY, RED)}</svg>\n',
    )

    # 2. Symbole inversé (fond sombre)
    write(
        "logo-symbol-dark.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" '
        f'role="img" aria-label="MonSecteur">{mark(IVORY, RED)}</svg>\n',
    )

    # 3. Lockup horizontal — fond clair
    write(
        "logo.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 64" width="320" height="64" '
        f'role="img" aria-label="MonSecteur">'
        f"{mark(NAVY, RED)}"
        f"{wordmark(NAVY, WORDMARK_SIZE, 80, WORDMARK_BASELINE)}"
        f"</svg>\n",
    )

    # 4. Lockup horizontal — fond sombre
    write(
        "logo-dark.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 64" width="320" height="64" '
        f'role="img" aria-label="MonSecteur">'
        f"{mark(IVORY, RED)}"
        f"{wordmark(IVORY, WORDMARK_SIZE, 80, WORDMARK_BASELINE)}"
        f"</svg>\n",
    )

    # 5. Lockup horizontal tricolore — fond clair (signature française)
    w40 = wordmark_advance(WORDMARK_SIZE)
    write(
        "logo-tricolore.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 64" width="320" height="64" '
        f'role="img" aria-label="MonSecteur">'
        f"{mark(NAVY, RED)}"
        f"{wordmark(NAVY, WORDMARK_SIZE, 80, WORDMARK_BASELINE)}"
        f"{tricolore(80, 51.5, w40, 3.5, light=True)}"
        f"</svg>\n",
    )

    # 6. Lockup horizontal tricolore — fond sombre (pied de page)
    write(
        "logo-tricolore-dark.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 64" width="320" height="64" '
        f'role="img" aria-label="MonSecteur">'
        f"{mark(IVORY, RED)}"
        f"{wordmark(IVORY, WORDMARK_SIZE, 80, WORDMARK_BASELINE)}"
        f"{tricolore(80, 51.5, w40, 3.5, light=False)}"
        f"</svg>\n",
    )

    # 7. Lockup vertical — canvas de 260 unités pour accueillir le logotype
    #    (242,6 unités à 42 px) sans rognage, symbole centré au-dessus,
    #    souligné de la barre tricolore.
    w42 = wordmark_advance(42)
    write(
        "logo-vertical.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 136" width="260" height="136" '
        f'role="img" aria-label="MonSecteur">'
        f'<g transform="translate(98 0)">{mark(NAVY, RED)}</g>'
        f"{tricolore((260 - w42) / 2, 74, w42, 4.5)}"
        f"{wordmark(NAVY, 42, 8.7, 126)}"
        f"</svg>\n",
    )

    # 8. Favicon : le symbole sur un fond marine arrondi
    write(
        "favicon.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" '
        f'role="img" aria-label="MonSecteur">'
        f'<rect width="64" height="64" rx="14" fill="{NAVY}"/>'
        f'<g transform="translate(8.6 8.6) scale(0.731)">{mark(IVORY, RED)}</g>'
        f"</svg>\n",
    )

    # 9. Image de partage (Open Graph / Twitter)
    og_w = wordmark_advance(92)
    write(
        "og-image.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">'
        f'<rect width="1200" height="630" fill="{IVORY}"/>'
        f'<rect x="0" y="0" width="1200" height="10" fill="{NAVY}"/>'
        f'<rect x="0" y="0" width="400" height="10" fill="{RED}"/>'
        f'<g transform="translate(96 140) scale(2.4)">{mark(NAVY, RED)}</g>'
        f"{wordmark(NAVY, 92, 96, 430)}"
        f"{tricolore(96, 470, og_w, 6, light=True)}"
        f'<text x="96" y="524" font-family="Georgia, serif" font-size="34" fill="{SLATE}">'
        f"Votre adresse, vos établissements.</text>"
        f'<text x="96" y="576" font-family="Georgia, serif" font-size="26" fill="{SLATE}" opacity="0.82">'
        f"MonSecteur — le service français de la sectorisation scolaire, gratuit et sans compte.</text>"
        f"</svg>\n",
    )

    print("Terminé.")


if __name__ == "__main__":
    main()
