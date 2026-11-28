"""Generate a realistic fictional Beltora industrial conveyor catalog PDF.

Used for recording the Catalog Digitizer portfolio walkthrough video and stills
without exposing real supplier catalog IP. Mirrors the fictional Beltora brand
and product series shown in Kinetra Admin (demo.csevan.com).
"""

from __future__ import annotations

import math
import os
import sys
import pymupdf as fitz


NAVY = (0.09, 0.16, 0.28)
SLATE = (0.28, 0.34, 0.42)
MUTED = (0.45, 0.50, 0.56)
ACCENT = (0.12, 0.41, 0.78)
LIGHT_BG = (0.95, 0.96, 0.98)
RULE = (0.76, 0.80, 0.85)
DARK_LINE = (0.15, 0.19, 0.25)
WHITE = (1.0, 1.0, 1.0)
CAD_BLUE = (0.32, 0.35, 0.40)


def _draw_running_chrome(page: fitz.Page, section: str, page_num: int) -> None:
    w, h = page.rect.width, page.rect.height
    page.draw_line((42, 30), (w - 42, 30), color=RULE, width=0.6)
    page.insert_text((42, 23), "BELTORA INDUSTRIAL SYSTEMS", fontsize=7.5, fontname="helv", color=MUTED)
    page.insert_text((w - 170, 23), section.upper(), fontsize=7.5, fontname="helv", color=MUTED)
    page.draw_line((42, h - 34), (w - 42, h - 34), color=RULE, width=0.6)
    page.insert_text((42, h - 20), "www.beltora.example", fontsize=7.5, fontname="helv", color=MUTED)
    page.insert_text((w - 58, h - 20), str(page_num), fontsize=7.5, fontname="hebo", color=SLATE)


def _draw_cad_sprocket_profile(page: fitz.Page, x0: float, y0: float, w: float, h: float,
                               pitch_label: str = "50.8 mm", thick_label: str = "16.0 mm",
                               bore_label: str = "40 mm sq.") -> None:
    """Draw a crisp engineering CAD sprocket + curved belt engagement schematic.

    Uses toothed involute-style polylines, concentric pitch circles, angled
    chamfers, and diagonal section hatching (never axis-aligned table grids),
    so both humans and layout detectors immediately recognize it as a CAD
    technical drawing.
    """
    sh = page.new_shape()

    # Left half: Toothed drive sprocket wheel with square bore & pitch circle
    cx = x0 + w * 0.30
    cy = y0 + h * 0.56
    r_outer = min(h * 0.37, 46.0)
    r_root = r_outer * 0.80
    r_pitch = r_outer * 0.90
    r_hub = r_outer * 0.44
    n_teeth = 10

    pts = []
    for k in range(n_teeth):
        a0 = (2 * math.pi * k) / n_teeth
        a1 = a0 + (2 * math.pi) / (n_teeth * 4.5)
        a2 = a0 + (2 * math.pi) / (n_teeth * 2.4)
        a3 = a0 + (2 * math.pi) / (n_teeth * 1.6)
        pts.append((cx + r_root * math.cos(a0), cy + r_root * math.sin(a0)))
        pts.append((cx + r_outer * math.cos(a1), cy + r_outer * math.sin(a1)))
        pts.append((cx + r_outer * math.cos(a2), cy + r_outer * math.sin(a2)))
        pts.append((cx + r_root * math.cos(a3), cy + r_root * math.sin(a3)))
    pts.append(pts[0])
    sh.draw_polyline(pts)
    sh.finish(color=DARK_LINE, fill=(0.94, 0.95, 0.97), width=0.95)

    # Pitch diameter dashed circle
    sh.draw_circle((cx, cy), r_pitch)
    sh.finish(color=CAD_BLUE, width=0.6, dashes="[3 2] 0")

    # Hub circle + square shaft bore (rotated slightly or with diagonal hatch)
    sh.draw_circle((cx, cy), r_hub)
    sh.finish(color=DARK_LINE, fill=WHITE, width=0.85)
    bore_half = r_hub * 0.46
    sh.draw_polyline([
        (cx - bore_half, cy - bore_half),
        (cx + bore_half, cy - bore_half),
        (cx + bore_half, cy + bore_half),
        (cx - bore_half, cy + bore_half),
        (cx - bore_half, cy - bore_half),
    ])
    sh.finish(color=DARK_LINE, fill=(0.88, 0.91, 0.95), width=0.9)
    # Crosshair centerlines on sprocket
    sh.draw_line((cx - r_outer - 8, cy), (cx + r_outer + 8, cy))
    sh.draw_line((cx, cy - r_outer - 8), (cx, cy + r_outer + 8))
    sh.finish(color=CAD_BLUE, width=0.5, dashes="[5 2 1.5 2] 0")

    # Right half: Beveled modular belt side profile (chamfered teeth, zero grid)
    bx0 = x0 + w * 0.56
    by_mid = cy - 4.0
    seg_w = (w * 0.38) / 2.0
    seg_h = 20.0
    for i in range(2):
        sx = bx0 + i * seg_w
        # Chamfered hexagonal link profile
        link_poly = [
            (sx + 2.0, by_mid - seg_h * 0.55),
            (sx + seg_w - 4.0, by_mid - seg_h * 0.55),
            (sx + seg_w - 1.5, by_mid - seg_h * 0.25),
            (sx + seg_w - 4.5, by_mid + seg_h * 0.45),
            (sx + 5.0, by_mid + seg_h * 0.45),
            (sx + 1.5, by_mid - seg_h * 0.20),
            (sx + 2.0, by_mid - seg_h * 0.55),
        ]
        sh.draw_polyline(link_poly)
        sh.finish(color=DARK_LINE, fill=(0.93, 0.95, 0.98), width=0.95)
        # Diagonal section hatch lines inside link
        for hi in range(1, 5):
            hx = sx + 5.0 + hi * ((seg_w - 14.0) / 5.0)
            sh.draw_line((hx, by_mid - seg_h * 0.48), (hx - 4.5, by_mid + seg_h * 0.38))
        sh.finish(color=RULE, width=0.45)
        # Hinge pin circle
        px = sx + seg_w - 1.5
        py = by_mid + 1.0
        sh.draw_circle((px, py), 4.0)
        sh.finish(color=DARK_LINE, fill=WHITE, width=0.85)

    # Pitch dimension arrow above belt profile
    dim_y = by_mid - seg_h * 0.55 - 15.0
    p1x = bx0 + 2.0
    p2x = bx0 + seg_w + 1.0
    sh.draw_line((p1x, by_mid - seg_h * 0.55 - 2), (p1x, dim_y - 3))
    sh.draw_line((p2x, by_mid - seg_h * 0.55 - 2), (p2x, dim_y - 3))
    sh.draw_line((p1x, dim_y), (p2x, dim_y))
    sh.draw_polyline([(p1x + 4.5, dim_y - 2.0), (p1x, dim_y), (p1x + 4.5, dim_y + 2.0)])
    sh.draw_polyline([(p2x - 4.5, dim_y - 2.0), (p2x, dim_y), (p2x - 4.5, dim_y + 2.0)])
    sh.finish(color=CAD_BLUE, width=0.7)

    # Thickness dimension arrow on right of profile
    tx = bx0 + 2 * seg_w + 8.0
    y_top = by_mid - seg_h * 0.55
    y_bot = by_mid + seg_h * 0.45
    sh.draw_line((bx0 + 2 * seg_w, y_top), (tx + 4, y_top))
    sh.draw_line((bx0 + 2 * seg_w, y_bot), (tx + 4, y_bot))
    sh.draw_line((tx, y_top), (tx, y_bot))
    sh.draw_polyline([(tx - 2.0, y_top + 4.5), (tx, y_top), (tx + 2.0, y_top + 4.5)])
    sh.draw_polyline([(tx - 2.0, y_bot - 4.5), (tx, y_bot), (tx + 2.0, y_bot - 4.5)])
    sh.finish(color=CAD_BLUE, width=0.7)

    # Bore callout leader line
    lx1, ly1 = cx + bore_half + 1, cy + bore_half + 1
    lx2, ly2 = cx + r_outer * 0.65, cy + r_outer + 12.0
    sh.draw_polyline([(lx1, ly1), (lx2, ly2), (lx2 + 34, ly2)])
    sh.finish(color=CAD_BLUE, width=0.65)

    sh.commit()

    page.insert_text(((p1x + p2x) / 2 - 14, dim_y - 4), pitch_label, fontsize=7.2, fontname="hebo", color=CAD_BLUE)
    page.insert_text((tx + 4, (y_top + y_bot) / 2 + 2.5), thick_label, fontsize=6.8, fontname="hebo", color=CAD_BLUE)
    page.insert_text((lx2 + 37, ly2 + 2.5), bore_label, fontsize=6.8, fontname="helv", color=SLATE)
    page.insert_text((cx - 18, cy - r_outer - 12), "PD 162.4", fontsize=6.8, fontname="hebo", color=CAD_BLUE)


def _draw_bullet_block(page: fitz.Page, x0: float, y0: float, heading: str,
                       bullets: list[str]) -> None:
    """Draw a compact heading + bullet list whose lines stay grouped in one
    PyMuPDF text block so layout.py recognizes it as a single feature_list."""
    page.insert_text((x0, y0), heading, fontsize=10.2, fontname="hebo", color=NAVY)
    y = y0 + 16.0
    for line in bullets:
        page.insert_text((x0, y), f"- {line}", fontsize=8.4, fontname="helv", color=DARK_LINE)
        y += 11.4


def _draw_ruled_table(page: fitz.Page, x0: float, y0: float, col_widths: list[float],
                      row_h: float, rows: list[list[str]],
                      header_fill=NAVY, header_text=WHITE,
                      stripe_fill=LIGHT_BG) -> float:
    """Draw a clean ruled table with vector grid lines (pdfplumber-friendly)."""
    total_w = sum(col_widths)
    nrows = len(rows)
    total_h = nrows * row_h

    for r in range(nrows):
        ry = y0 + r * row_h
        if r == 0 and header_fill is not None:
            page.draw_rect(fitz.Rect(x0, ry, x0 + total_w, ry + row_h),
                           color=None, fill=header_fill)
        elif r % 2 == 0 and stripe_fill is not None:
            page.draw_rect(fitz.Rect(x0, ry, x0 + total_w, ry + row_h),
                           color=None, fill=stripe_fill)

    for r in range(nrows + 1):
        ry = y0 + r * row_h
        page.draw_line((x0, ry), (x0 + total_w, ry),
                       color=NAVY if r in (0, 1, nrows) else RULE,
                       width=0.9 if r in (0, 1, nrows) else 0.55)
    cx = x0
    for c in range(len(col_widths) + 1):
        page.draw_line((cx, y0), (cx, y0 + total_h),
                       color=NAVY if c in (0, len(col_widths)) else RULE,
                       width=0.8 if c in (0, len(col_widths)) else 0.55)
        if c < len(col_widths):
            cx += col_widths[c]

    for r, row in enumerate(rows):
        cx = x0
        for c, val in enumerate(row):
            cw = col_widths[c]
            is_hdr = r == 0
            font = "hebo" if (is_hdr or c == 0) else "helv"
            color = header_text if is_hdr else (NAVY if c == 0 else DARK_LINE)
            fsize = 8.4 if is_hdr else 8.2
            page.insert_text((cx + 6.5, y0 + r * row_h + row_h * 0.66),
                             val, fontsize=fsize, fontname=font, color=color)
            cx += cw

    return y0 + total_h


def build_beltora_catalog(out_pdf: str, img_800: str, img_520: str) -> str:
    doc = fitz.open()
    W, H = 595.0, 842.0  # A4 portrait

    # ------------------------------------------------------------ Page 1: Cover
    p1 = doc.new_page(width=W, height=H)
    p1.draw_rect(fitz.Rect(0, 0, W, H), color=None, fill=NAVY)
    for gx in range(42, int(W), 46):
        p1.draw_line((gx, 0), (gx, H), color=(0.14, 0.22, 0.36), width=0.5)
    for gy in range(42, int(H), 46):
        p1.draw_line((0, gy), (W, gy), color=(0.14, 0.22, 0.36), width=0.5)
    p1.draw_rect(fitz.Rect(42, 68, 48, 226), color=None, fill=ACCENT)
    p1.insert_text((64, 100), "BELTORA", fontsize=34, fontname="hebo", color=WHITE)
    p1.insert_text((64, 136), "MODULAR BELTS & CHAINS", fontsize=17, fontname="helv", color=(0.74, 0.84, 0.96))
    p1.insert_text((64, 166), "Technical Product Catalog  -  2026 Edition", fontsize=11, fontname="helv", color=(0.58, 0.67, 0.80))
    p1.insert_text((64, 214), "CONVEYOR COMPONENTS FOR FOOD, PACKAGING & INDUSTRIAL LINES", fontsize=8.5, fontname="hebo", color=(0.48, 0.68, 0.92))

    p1.draw_rect(fitz.Rect(64, 286, W - 64, 616), color=None, fill=WHITE)
    if os.path.isfile(img_800):
        p1.insert_image(fitz.Rect(98, 314, W - 98, 588), filename=img_800, keep_proportion=True)
    p1.insert_text((64, 748), "SERIES 800  |  SERIES 520  |  TT820 CHAINS  |  SPROCKETS & ACCESSORIES",
                   fontsize=8.5, fontname="hebo", color=(0.72, 0.78, 0.86))
    p1.insert_text((64, 770), "Beltora Industrial Systems  -  Metric & Imperial Engineering Datasheets",
                   fontsize=8.5, fontname="helv", color=(0.54, 0.62, 0.72))

    # ------------------------------------- Page 2: Series 800 Flat Top (STAR!)
    p2 = doc.new_page(width=W, height=H)
    _draw_running_chrome(p2, "Modular Belts - Flat Top", 2)

    p2.insert_text((42, 76), "Series 800 Heavy-Duty Flat Top Belt", fontsize=20.5, fontname="hebo", color=NAVY)
    p2.draw_line((42, 86), (168, 86), color=ACCENT, width=2.2)

    p2.insert_textbox(
        fitz.Rect(42, 96, 550, 148),
        "Closed flat-top modular conveyor belt with 50.8 mm pitch engineered for heavy unit loads, "
        "packed cartons, metal drums, and high-washdown food processing lines. Interlocking molded "
        "modules with snap-in hinge rods ensure stable conveyance and quick on-site maintenance.",
        fontsize=9.5,
        fontname="helv",
        color=SLATE,
        lineheight=1.35,
    )

    if os.path.isfile(img_800):
        p2.insert_image(fitz.Rect(46, 158, 282, 314), filename=img_800, keep_proportion=True)

    _draw_cad_sprocket_profile(p2, 300, 162, 250, 150,
                               pitch_label="50.8 mm", thick_label="16.0 mm", bore_label="40 mm sq.")

    p2.insert_text((42, 344), "Technical Specifications", fontsize=10.5, fontname="hebo", color=NAVY)
    _draw_ruled_table(
        p2,
        x0=42,
        y0=352,
        col_widths=[122, 140],
        row_h=22.5,
        rows=[
            ["Specification", "Value"],
            ["Pitch", "50.8 mm (2.00 in)"],
            ["Belt Surface", "Closed Flat Top"],
            ["Open Area", "0%"],
            ["Minimum Width", "152 mm (6.0 in)"],
            ["Belt Thickness", "16.0 mm"],
            ["Pin Diameter", "6.0 mm PA6 / PP"],
            ["Cleanability", "Excellent"],
            ["Approved", "FDA / EU 10/2011"],
        ],
    )

    _draw_bullet_block(
        p2,
        x0=320,
        y0=366,
        heading="Product Features & Benefits",
        bullets=[
            "Closed surface carries drums & heavy cases cleanly",
            "Snap-in clips speed up on-site hinge rod swaps",
            "High beam stiffness lowers wear on long runs",
            "Smooth underside geometry simplifies washdown",
            "Fits molded square-bore sprockets (Z10-Z16)",
            "FDA and EU 10/2011 food-contact compliant",
        ],
    )

    # Bottom full-width Dimension & SKU Table (uses strong dim keywords so
    # auto-detect classifies it as `dimension_table`, and attributes are rows
    # so clicking Transpose in TableImportDialog pivots it into clean SKUs!)
    p2.insert_text((42, 586), "Belt Width & Sprocket Dimensions", fontsize=10.5, fontname="hebo", color=NAVY)
    _draw_ruled_table(
        p2,
        x0=42,
        y0=594,
        col_widths=[142, 123, 123, 123],
        row_h=24.0,
        rows=[
            ["Part Number", "BT-800-W305", "BT-800-W610", "BT-800-W914"],
            ["Belt Width", "305 mm (12 in)", "610 mm (24 in)", "914 mm (36 in)"],
            ["Material", "Acetal (POM)", "Acetal (POM)", "Polypropylene"],
            ["Pitch Diameter", "162.4 mm (Z10)", "194.2 mm (Z12)", "194.2 mm (Z12)"],
            ["Sprocket Bore", "40 mm square", "60 mm square", "60 mm square"],
            ["Working Load", "11,000 N", "22,000 N", "22,400 N"],
            ["Temp. Range", "-40 to +90 C", "-40 to +90 C", "+5 to +100 C"],
        ],
    )

    # --------------------------------------- Page 3: Series 520 Flush Grid Belt
    p3 = doc.new_page(width=W, height=H)
    _draw_running_chrome(p3, "Modular Belts - Flush Grid", 3)

    p3.insert_text((42, 76), "Series 520 Flush Grid Belt", fontsize=20.5, fontname="hebo", color=NAVY)
    p3.draw_line((42, 86), (168, 86), color=ACCENT, width=2.2)
    p3.insert_textbox(
        fitz.Rect(42, 96, 550, 146),
        "Open flush-grid modular belt with 25.4 mm pitch and 32% open area for drainage, "
        "cooling tunnels, and air circulation across beverage and bakery conveyors.",
        fontsize=9.5,
        fontname="helv",
        color=SLATE,
        lineheight=1.35,
    )
    if os.path.isfile(img_520):
        p3.insert_image(fitz.Rect(46, 158, 282, 314), filename=img_520, keep_proportion=True)
    _draw_cad_sprocket_profile(p3, 300, 162, 250, 150,
                               pitch_label="25.4 mm", thick_label="10.0 mm", bore_label="40 mm sq.")

    p3.insert_text((42, 344), "Technical Specifications", fontsize=10.5, fontname="hebo", color=NAVY)
    _draw_ruled_table(
        p3,
        x0=42,
        y0=352,
        col_widths=[122, 140],
        row_h=22.5,
        rows=[
            ["Specification", "Value"],
            ["Pitch", "25.4 mm (1.00 in)"],
            ["Belt Surface", "Flush Grid"],
            ["Open Area", "32%"],
            ["Minimum Width", "100 mm (4.0 in)"],
            ["Belt Thickness", "10.0 mm"],
            ["Cleanability", "Very Good"],
            ["Approved", "FDA / EU 10/2011"],
        ],
    )
    p3.insert_text((42, 574), "Belt Width & Sprocket Dimensions", fontsize=10.5, fontname="hebo", color=NAVY)
    _draw_ruled_table(
        p3,
        x0=42,
        y0=582,
        col_widths=[142, 123, 123, 123],
        row_h=24.0,
        rows=[
            ["Part Number", "BT-520-W200", "BT-520-W400", "BT-520-W600"],
            ["Belt Width", "200 mm", "400 mm", "600 mm"],
            ["Material", "Polypropylene", "Acetal (POM)", "Polyethylene"],
            ["Pitch Diameter", "101.6 mm", "129.0 mm", "129.0 mm"],
            ["Sprocket Bore", "40 mm square", "40 mm square", "60 mm square"],
        ],
    )

    # ---------------------------------------- Page 4: TT820 Table Top Chain
    p4 = doc.new_page(width=W, height=H)
    _draw_running_chrome(p4, "Chains - Table Top", 4)
    p4.insert_text((42, 76), "TT820 Table Top Chain", fontsize=20.5, fontname="hebo", color=NAVY)
    p4.draw_line((42, 86), (168, 86), color=ACCENT, width=2.2)
    p4.insert_textbox(
        fitz.Rect(42, 96, 550, 146),
        "Straight-running thermoplastic slat chain with 38.1 mm pitch and low-friction POM top plates "
        "designed for high-speed bottling, canning, and container accumulation lines.",
        fontsize=9.5,
        fontname="helv",
        color=SLATE,
        lineheight=1.35,
    )
    _draw_cad_sprocket_profile(p4, 150, 166, 290, 155,
                               pitch_label="38.1 mm", thick_label="4.0 mm", bore_label="30 mm rd.")
    p4.insert_text((42, 360), "Chain Width & Sprocket Dimensions", fontsize=10.5, fontname="hebo", color=NAVY)
    _draw_ruled_table(
        p4,
        x0=42,
        y0=368,
        col_widths=[142, 123, 123, 123],
        row_h=24.0,
        rows=[
            ["Part Number", "TT820-K325", "TT820-K450", "TT820-K750"],
            ["Belt Width", "82.5 mm", "114.3 mm", "190.5 mm"],
            ["Pitch Diameter", "122.7 mm", "122.7 mm", "147.2 mm"],
            ["Sprocket Bore", "30 mm round", "30 mm round", "40 mm round"],
            ["Material", "LF Acetal", "LF Acetal", "LF Acetal"],
        ],
    )

    os.makedirs(os.path.dirname(os.path.abspath(out_pdf)), exist_ok=True)
    doc.save(out_pdf)
    doc.close()
    return out_pdf


if __name__ == "__main__":
    out = sys.argv[1]
    img800 = sys.argv[2]
    img520 = sys.argv[3]
    build_beltora_catalog(out, img800, img520)
    print(f"Built {out}")
