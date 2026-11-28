"""Record a choreographed 30fps walkthrough of Catalog Digitizer (PySide6) offscreen.

Runs the REAL `pdf-catalog-digitizer` application on a generated fictional
Beltora conveyor catalog PDF (`beltora-catalog-2026.pdf`), composites every
frame inside the matching 1600x1000 matte-stone studio OS window overlay
(`scripts/.raw-digitizer/frame-overlay.png`), draws the same smooth cursor and
blue click ripples as `kinetra-admin-demo`, and encodes web-optimized MP4 + WebM
plus 3 clean high-res modal/poster stills.

Usage:
  PYTHONPATH=/home/christopherevan/projects/pdf-catalog-digitizer \
    /home/christopherevan/projects/pdf-catalog-digitizer/.venv/bin/python \
    scripts/record-digitizer-demo.py
"""

from __future__ import annotations

import importlib.util
import math
import os
import subprocess
import sys
import tempfile

os.environ["QT_QPA_PLATFORM"] = "offscreen"

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIGITIZER_ROOT = os.environ.get(
    "DIGITIZER_ROOT", "/home/christopherevan/projects/pdf-catalog-digitizer"
)
if DIGITIZER_ROOT not in sys.path:
    sys.path.insert(0, DIGITIZER_ROOT)

from PIL import Image, ImageDraw, ImageFilter  # noqa: E402
from PySide6.QtCore import QPoint, QPointF, Qt  # noqa: E402
from PySide6.QtGui import (  # noqa: E402
    QColor,
    QFont,
    QImage,
    QPainter,
    QPainterPath,
    QPalette,
    QPen,
    QPixmap,
)
from PySide6.QtWidgets import QApplication, QDialogButtonBox, QToolBar  # noqa: E402

from catalog_digitizer.models import (  # noqa: E402
    STATUS_ANNOTATED,
    STATUS_COMPLETE,
    Annotation,
    Product,
)
from catalog_digitizer.processing.layout import detect_page_objects  # noqa: E402
from catalog_digitizer.processing.pipeline import process_product  # noqa: E402
from catalog_digitizer.processing.tables import extract_table  # noqa: E402
from catalog_digitizer.export import write_manifest  # noqa: E402
from catalog_digitizer.ui.dialogs import AutoDetectDialog, TableImportDialog  # noqa: E402
from catalog_digitizer.ui.main_window import MainWindow  # noqa: E402


# Match scripts/record-admin-demo.mjs studio frame geometry pixel-for-pixel.
CANVAS_W = 1600
CANVAS_H = 1000
WIN_W = 1392
BAR_H = 36
BODY_H = 870
WIN_X = (CANVAS_W - WIN_W) // 2   # 104
WIN_Y = (CANVAS_H - (BAR_H + BODY_H)) // 2  # 47
BODY_Y = WIN_Y + BAR_H            # 83
FPS = 30

RAW_DIR = os.path.join(REPO_ROOT, "scripts", ".raw-digitizer")
OUT_VID_DIR = os.path.join(REPO_ROOT, "public", "videos")
OUT_IMG_DIR = os.path.join(REPO_ROOT, "src", "assets", "images", "digitizer")
OVERLAY_PNG = os.path.join(RAW_DIR, "frame-overlay.png")

IMG_800 = (
    "/home/christopherevan/.gemini/antigravity/brain/"
    "af2470b4-51d9-4ac7-bfa0-1e01a46b50a1/beltora_series_800_1795787181709.jpg"
)
IMG_520 = (
    "/home/christopherevan/.gemini/antigravity/brain/"
    "af2470b4-51d9-4ac7-bfa0-1e01a46b50a1/beltora_series_520_1795787190964.jpg"
)


def _apply_refined_light_theme(app: QApplication) -> None:
    """Apply a crisp modern light Fusion palette so offscreen Linux Qt matches
    a clean native desktop appearance without altering app behavior."""
    app.setStyle("Fusion")
    font = QFont("Adwaita Sans", 9)
    font.setHintingPreference(QFont.PreferFullHinting)
    app.setFont(font)

    pal = QPalette()
    pal.setColor(QPalette.Window, QColor("#f5f6f8"))
    pal.setColor(QPalette.WindowText, QColor("#181b20"))
    pal.setColor(QPalette.Base, QColor("#ffffff"))
    pal.setColor(QPalette.AlternateBase, QColor("#f7f8fa"))
    pal.setColor(QPalette.ToolTipBase, QColor("#181b20"))
    pal.setColor(QPalette.ToolTipText, QColor("#ffffff"))
    pal.setColor(QPalette.Text, QColor("#181b20"))
    pal.setColor(QPalette.Button, QColor("#ffffff"))
    pal.setColor(QPalette.ButtonText, QColor("#181b20"))
    pal.setColor(QPalette.Highlight, QColor("#2563eb"))
    pal.setColor(QPalette.HighlightedText, QColor("#ffffff"))
    pal.setColor(QPalette.Mid, QColor("#d5d9e2"))
    pal.setColor(QPalette.Dark, QColor("#bfc6d2"))
    app.setPalette(pal)

    app.setStyleSheet(
        """
        QMainWindow { background: #f3f4f6; }
        QMenuBar {
            background: #f7f8fa;
            border-bottom: 1px solid #e2e5ec;
            padding: 2px 6px;
            font-size: 9pt;
        }
        QMenuBar::item { padding: 4px 8px; border-radius: 4px; }
        QMenuBar::item:selected { background: #e8ecf4; }
        QToolBar {
            background: #f8f9fb;
            border-bottom: 1px solid #dfe3ec;
            spacing: 2px;
            padding: 3px 6px;
        }
        QToolButton {
            padding: 3px 5px;
            border: 1px solid transparent;
            border-radius: 4px;
            color: #1f2430;
            font-size: 8.5pt;
        }
        QToolButton:hover { background: #e9edf5; border-color: #d3d9e6; }
        QToolButton:checked {
            background: #dbeafe;
            border-color: #93c5fd;
            color: #1d4ed8;
            font-weight: 600;
        }
        QDockWidget::title {
            background: #eef0f4;
            padding: 6px 9px;
            font-weight: 600;
            color: #333a47;
            border-bottom: 1px solid #dfe3ec;
        }
        QGroupBox {
            font-weight: 600;
            color: #2c3340;
            border: 1px solid #dfe3ec;
            border-radius: 6px;
            margin-top: 10px;
            padding-top: 10px;
            background: #ffffff;
        }
        QGroupBox::title {
            subcontrol-origin: margin;
            left: 10px;
            padding: 0 5px;
        }
        QLineEdit, QPlainTextEdit, QComboBox, QSpinBox {
            background: #ffffff;
            border: 1px solid #d4d9e2;
            border-radius: 4px;
            padding: 3px 6px;
        }
        QTreeWidget, QTableWidget, QListWidget {
            background: #ffffff;
            border: 1px solid #dfe3ec;
            border-radius: 4px;
            gridline-color: #eceff4;
        }
        QHeaderView::section {
            background: #f3f5f8;
            color: #3b4252;
            font-weight: 600;
            padding: 4px 6px;
            border: 0;
            border-right: 1px solid #e2e6ee;
            border-bottom: 1px solid #d8dde7;
        }
        QPushButton {
            background: #ffffff;
            border: 1px solid #cfd5e0;
            border-radius: 4px;
            padding: 4px 10px;
            color: #1f2430;
        }
        QPushButton:hover { background: #f1f4f9; border-color: #b7c0d0; }
        QDialog {
            background: #f8f9fb;
            border: 1px solid #c9d0dc;
        }
        QStatusBar {
            background: #f5f6f8;
            border-top: 1px solid #dfe3ec;
            color: #4b5563;
            padding: 2px 8px;
        }
        """
    )


def _qpixmap_to_pil(pm: QPixmap) -> Image.Image:
    qimg = pm.toImage().convertToFormat(QImage.Format_RGBA8888)
    w, h = qimg.width(), qimg.height()
    ptr = qimg.constBits()
    return Image.frombytes("RGBA", (w, h), bytes(ptr), "raw", "RGBA")


def _draw_cursor_and_ripples(img: Image.Image, cx: float, cy: float,
                             ripples: list[tuple[float, float, float]]) -> None:
    """Draw the same sleek dark cursor + blue expanding click ripples as
    scripts/record-admin-demo.mjs onto an RGBA PIL image (in window coords)."""
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    # Expanding blue click ripples
    for rx, ry, progress in ripples:
        if 0.0 <= progress <= 1.0:
            ease = 1.0 - (1.0 - progress) ** 3
            rad = 4.5 + 18.0 * ease
            alpha_ring = int(195 * (1.0 - progress))
            alpha_fill = int(46 * (1.0 - progress))
            bbox = (rx - rad, ry - rad, rx + rad, ry + rad)
            draw.ellipse(bbox, fill=(37, 99, 235, alpha_fill),
                         outline=(37, 99, 235, alpha_ring), width=2)

    # Pointer arrow (matching record-admin-demo.mjs SVG polygon)
    pts = [
        (cx + 0.0, cy + 0.0),
        (cx + 12.8, cy + 7.1),
        (cx + 7.2, cy + 8.6),
        (cx + 4.8, cy + 14.0),
    ]
    # Soft drop shadow under cursor
    shad = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shad)
    sdraw.polygon([(x, y + 2.0) for x, y in pts], fill=(0, 0, 0, 95))
    shad = shad.filter(ImageFilter.GaussianBlur(2.2))
    overlay = Image.alpha_composite(overlay, shad)

    draw = ImageDraw.Draw(overlay)
    # White halo outline + crisp dark fill
    for ox, oy in ((-1.3, 0), (1.3, 0), (0, -1.3), (0, 1.3), (-1, -1), (1, 1), (-1, 1), (1, -1)):
        draw.polygon([(x + ox, y + oy) for x, y in pts], fill=(255, 255, 255, 255))
    draw.polygon(pts, fill=(17, 19, 24, 255))

    img.alpha_composite(overlay)


class StudioRecorder:
    def __init__(self, window: MainWindow, overlay_path: str):
        self.window = window
        self.overlay = Image.open(overlay_path).convert("RGBA")
        self.bg_base = Image.new("RGBA", (CANVAS_W, CANVAS_H), (209, 213, 219, 255))
        self.frames: list[Image.Image] = []  # stored as RGB 1600x1000
        self.cx = 490.0
        self.cy = 440.0
        self.ripples: list[tuple[float, float, int]] = []  # (x, y, start_frame)

    def _compose_window(self, dialog=None, dialog_pos: tuple[int, int] | None = None,
                        with_cursor: bool = True) -> Image.Image:
        QApplication.processEvents()
        win_img = _qpixmap_to_pil(self.window.grab())
        if win_img.size != (WIN_W, BODY_H):
            win_img = win_img.resize((WIN_W, BODY_H), Image.Resampling.LANCZOS)

        if dialog is not None and dialog.isVisible():
            dlg_img = _qpixmap_to_pil(dialog.grab())
            dw, dh = dlg_img.size
            if dialog_pos is None:
                dx = (WIN_W - dw) // 2
                dy = (BODY_H - dh) // 2
            else:
                dx, dy = dialog_pos

            # Subtle dialog title bar + macOS-like drop shadow so modal dialogs pop crisply
            hdr_h = 28
            card = Image.new("RGBA", (dw + 2, dh + hdr_h + 2), (245, 244, 241, 255))
            cdraw = ImageDraw.Draw(card)
            cdraw.rectangle((1, 1, dw, hdr_h), fill=(241, 242, 245, 255))
            cdraw.line((1, hdr_h, dw, hdr_h), fill=(210, 214, 222, 255), width=1)
            # Subtle window title text via QPainter for sharp font rendering
            hdr_pm = QPixmap(dw, hdr_h)
            hdr_pm.fill(QColor("#f1f2f5"))
            p = QPainter(hdr_pm)
            p.setRenderHint(QPainter.Antialiasing)
            p.setPen(QColor("#3c4352"))
            f = QFont("Adwaita Sans", 9)
            f.setBold(True)
            p.setFont(f)
            p.drawText(hdr_pm.rect(), Qt.AlignCenter, dialog.windowTitle())
            p.end()
            card.paste(_qpixmap_to_pil(hdr_pm), (1, 1))
            card.paste(dlg_img, (1, hdr_h + 1))
            cdraw.rectangle((0, 0, dw + 1, dh + hdr_h + 1), outline=(170, 178, 192, 255), width=1)

            # Drop shadow behind dialog
            pad = 36
            sh = Image.new("RGBA", (card.width + pad * 2, card.height + pad * 2), (0, 0, 0, 0))
            sdraw = ImageDraw.Draw(sh)
            sdraw.rectangle((pad, pad + 8, pad + card.width, pad + card.height + 8), fill=(15, 23, 42, 72))
            sh = sh.filter(ImageFilter.GaussianBlur(14))
            win_img.alpha_composite(sh, (dx - pad, dy - pad))
            win_img.alpha_composite(card, (dx, dy))

        if with_cursor:
            cur_frame = len(self.frames)
            active = []
            kept = []
            for rx, ry, sf in self.ripples:
                prog = (cur_frame - sf) / 13.0
                if prog <= 1.0:
                    active.append((rx, ry, prog))
                    kept.append((rx, ry, sf))
            self.ripples = kept
            _draw_cursor_and_ripples(win_img, self.cx, self.cy, active)

        canvas = self.bg_base.copy()
        canvas.paste(win_img, (WIN_X, BODY_Y))
        canvas.alpha_composite(self.overlay, (0, 0))
        return canvas.convert("RGB")

    def hold(self, seconds: float, dialog=None, dialog_pos=None) -> None:
        n = max(1, int(round(seconds * FPS)))
        for _ in range(n):
            self.frames.append(self._compose_window(dialog, dialog_pos, with_cursor=True))

    def glide_to(self, tx: float, ty: float, seconds: float = 0.55,
                 dialog=None, dialog_pos=None) -> None:
        steps = max(4, int(round(seconds * FPS)))
        sx, sy = self.cx, self.cy
        for i in range(1, steps + 1):
            t = i / steps
            ease = 4 * t * t * t if t < 0.5 else 1 - ((-2 * t + 2) ** 3) / 2
            self.cx = sx + (tx - sx) * ease
            self.cy = sy + (ty - sy) * ease
            self.frames.append(self._compose_window(dialog, dialog_pos, with_cursor=True))

    def click_here(self, dialog=None, dialog_pos=None) -> None:
        self.ripples.append((self.cx, self.cy, len(self.frames)))
        self.hold(0.12, dialog=dialog, dialog_pos=dialog_pos)

    def save_still(self, path: str, dialog=None, dialog_pos=None) -> None:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        img = self._compose_window(dialog, dialog_pos, with_cursor=False)
        img.save(path, "PNG", optimize=True)
        print(f"Saved still -> {path}")

    def widget_center(self, widget, dialog=None, dialog_pos=None) -> tuple[float, float]:
        if dialog is not None and dialog_pos is not None:
            pt = widget.mapTo(dialog, QPoint(widget.width() // 2, widget.height() // 2))
            return (dialog_pos[0] + 1 + pt.x(), dialog_pos[1] + 29 + pt.y())
        pt = widget.mapTo(self.window, QPoint(widget.width() // 2, widget.height() // 2))
        return (float(pt.x()), float(pt.y()))

    def add_loop_crossfade(self, n_frames: int = 12) -> None:
        if len(self.frames) < n_frames + 2:
            return
        start = self.frames[0]
        end = self.frames[-1]
        for i in range(1, n_frames + 1):
            alpha = i / (n_frames + 1)
            self.frames.append(Image.blend(end, start, alpha))

    def encode(self, mp4_path: str, webm_path: str) -> None:
        os.makedirs(os.path.dirname(mp4_path), exist_ok=True)
        master_path = os.path.join(RAW_DIR, "master-lossless.mkv")
        print(f"Writing {len(self.frames)} frames ({len(self.frames) / FPS:.1f}s @ {FPS}fps) to master...")

        proc = subprocess.Popen(
            [
                "ffmpeg", "-y",
                "-f", "rawvideo", "-pix_fmt", "rgb24",
                "-s", f"{CANVAS_W}x{CANVAS_H}", "-r", str(FPS),
                "-i", "-",
                "-c:v", "libx264", "-preset", "ultrafast", "-crf", "0",
                "-pix_fmt", "yuv444p",
                master_path,
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
        assert proc.stdin is not None
        for fr in self.frames:
            proc.stdin.write(fr.tobytes())
        proc.stdin.close()
        err = proc.stderr.read().decode("utf-8", "replace") if proc.stderr else ""
        rc = proc.wait()
        if rc != 0:
            raise RuntimeError(f"Master encode failed ({rc}):\n{err}")

        print("Encoding H.264 MP4...")
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", master_path,
                "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "21",
                "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                mp4_path,
            ],
            check=True,
        )

        print("Encoding VP9 WebM...")
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", master_path,
                "-an", "-c:v", "libvpx-vp9", "-crf", "30", "-b:v", "0",
                "-row-mt", "1", "-deadline", "good", "-cpu-used", "2",
                "-pix_fmt", "yuv420p",
                webm_path,
            ],
            check=True,
        )

        # Extract QA keyframes every 2.5s for visual inspection
        for f in os.listdir(RAW_DIR):
            if f.startswith("qa-frame-"):
                os.remove(os.path.join(RAW_DIR, f))
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", mp4_path,
                "-vf", "fps=1/2.5",
                os.path.join(RAW_DIR, "qa-frame-%02d.png"),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        mp4_kb = os.path.getsize(mp4_path) / 1024.0
        webm_kb = os.path.getsize(webm_path) / 1024.0
        print(
            f"Done! {len(self.frames) / FPS:.1f}s | "
            f"MP4: {mp4_kb:.0f} KB | WebM: {webm_kb:.0f} KB"
        )


def _seed_existing_products(window: MainWindow, pdf_path: str) -> None:
    """Seed two neighboring catalog products (one complete, one flagged for
    review) so the Review Queue demonstrates real batch QA context."""
    proj = window.project
    assert proj is not None
    proj.supplier = "Beltora"
    proj.settings["extraction_mode"] = "hybrid"
    proj.settings["export_full_pages"] = True

    # Product 1: Page 3 (Series 520 Flush Grid Belt) — complete
    p520 = proj.add_product(Product(
        title="Series 520 Flush Grid Belt",
        category_path="Modular Belts > Flush Grid",
        external_id="BT-520",
        description="Open flush-grid modular belt with 25.4 mm pitch and 32% open area for drainage, cooling tunnels, and air circulation.",
        features=[
            {"name": "Pitch", "value": "25.4 mm (1.00 in)"},
            {"name": "Belt Surface", "value": "Flush Grid"},
            {"name": "Open Area", "value": "32%"},
            {"name": "Approved", "value": "FDA / EU 10/2011"},
        ],
        parts=[
            {"part_number": "BT-520-W200", "attributes": {"Belt Width": "200 mm", "Material": "Polypropylene"}},
            {"part_number": "BT-520-W400", "attributes": {"Belt Width": "400 mm", "Material": "Acetal (POM)"}},
        ],
        status=STATUS_COMPLETE,
    ))
    for reg in detect_page_objects(pdf_path, 2, doc=window.doc.doc):
        proj.annotations.append(Annotation(
            product_id=p520.id, page=2, kind="rect",
            rect=list(reg.rect), polygon=[], role=reg.role,
        ))

    # Product 2: Page 4 (TT820 Table Top Chain) — annotated with intentional
    # missing product photo & missing table -> triggers amber ⚠ warning badge!
    ptt = proj.add_product(Product(
        title="TT820 Table Top Chain",
        category_path="Chains > Table Top",
        external_id="TT820",
        status=STATUS_ANNOTATED,
    ))
    proj.annotations.append(Annotation(
        product_id=ptt.id, page=3, kind="rect",
        rect=[42, 54, 300, 86], polygon=[], role="title",
    ))


def main() -> int:
    os.makedirs(RAW_DIR, exist_ok=True)
    os.makedirs(OUT_VID_DIR, exist_ok=True)
    os.makedirs(OUT_IMG_DIR, exist_ok=True)

    # 1. Build fictional Beltora catalog PDF
    spec = importlib.util.spec_from_file_location(
        "build_beltora", os.path.join(REPO_ROOT, "scripts", "build-beltora-pdf.py")
    )
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    pdf_path = os.path.join(RAW_DIR, "beltora-catalog-2026.pdf")
    mod.build_beltora_catalog(pdf_path, IMG_800, IMG_520)

    # 2. Boot real MainWindow offscreen at native 1392x870
    app = QApplication([sys.argv[0]])
    app.setApplicationName("Catalog Digitizer")
    _apply_refined_light_theme(app)

    window = MainWindow()
    window.resize(WIN_W, BODY_H)
    window.show()
    QApplication.processEvents()

    # Load Beltora PDF and wait for thumbnail background thread to finish
    window._load_pdf(pdf_path)
    if window.thumbs._loader is not None:
        window.thumbs._loader.wait(5000)
    QApplication.processEvents()

    # Adjust dock proportions & column widths so headers and status badges never clip
    from PySide6.QtWidgets import QDockWidget, QScrollArea
    d_pages = window.findChild(QDockWidget, "dock_pages")
    d_queue = window.findChild(QDockWidget, "dock_queue")
    d_prod = window.findChild(QDockWidget, "dock_product")
    if d_pages and d_queue and d_prod:
        window.resizeDocks([d_pages], [170], Qt.Horizontal)
        window.resizeDocks([d_queue], [468], Qt.Horizontal)
        window.resizeDocks([d_queue, d_prod], [208, 600], Qt.Vertical)
    window.queue.tree.setColumnWidth(0, 196)
    window.queue.tree.setColumnWidth(1, 102)
    window.queue.tree.setColumnWidth(2, 56)
    window.queue.tree.setColumnWidth(3, 52)
    window.panel.features_table.setMinimumHeight(138)
    window.panel.parts_tree.setMinimumHeight(108)

    _seed_existing_products(window, pdf_path)

    # Start on Page 2 (Series 800 Heavy-Duty Flat Top Belt) fitted cleanly in viewport
    window.current_pid = None
    window.goto_page(1)
    window.view.fit_page()
    window.queue.refresh(window.project, None)
    window._reload_panel()
    window._dirty = False
    window._update_title()
    window.statusBar().showMessage(
        "Loaded beltora-catalog-2026.pdf (4 pages) — Press Ctrl+D to auto-detect layout"
    )
    QApplication.processEvents()

    rec = StudioRecorder(window, OVERLAY_PNG)
    tb = window.findChild(QToolBar, "tb_main")
    assert tb is not None

    # ---- Beat 1: Clean datasheet -> glide to Auto-Detect Page button ----
    rec.cx, rec.cy = 480.0, 420.0
    rec.hold(1.1)

    auto_btn = tb.widgetForAction(window.act_auto_detect)
    ax, ay = rec.widget_center(auto_btn)
    rec.glide_to(ax, ay, seconds=0.65)
    rec.click_here()

    # ---- Beat 2: Run REAL detect_page_objects() + show live dashed previews & AutoDetectDialog ----
    regions = detect_page_objects(pdf_path, 1, doc=window.doc.doc)
    print(f"Auto-detected {len(regions)} regions on Page 2:")
    for r in regions:
        print(f"  {r.role:18s} | {r.source:16s} | {r.summary}")

    window.view.set_preview_regions(regions)
    window.statusBar().showMessage(
        f"Auto-detected {len(regions)} regions on page 2 — review roles before adding"
    )
    QApplication.processEvents()

    # Brief pause so viewer watches the colored dashed boxes snap onto the page!
    rec.hold(0.85)

    auto_dlg = AutoDetectDialog(
        regions, has_current_product=True, default_new_product=True, parent=window
    )
    auto_dlg.resize(620, 390)
    auto_dlg.show()
    QApplication.processEvents()
    auto_pos = (WIN_W - auto_dlg.width() - 28, 220)

    # Save crisp high-res still of Auto-Detect overlays + dialog!
    rec.save_still(
        os.path.join(OUT_IMG_DIR, "autodetect-window.png"),
        dialog=auto_dlg,
        dialog_pos=auto_pos,
    )

    rec.hold(1.4, dialog=auto_dlg, dialog_pos=auto_pos)

    # Glide to "Add Selected" button in AutoDetectDialog and click!
    ok_btn = auto_dlg.findChild(QDialogButtonBox).button(QDialogButtonBox.Ok)
    bx, by = rec.widget_center(ok_btn, dialog=auto_dlg, dialog_pos=auto_pos)
    rec.glide_to(bx, by, seconds=0.6, dialog=auto_dlg, dialog_pos=auto_pos)
    rec.click_here(dialog=auto_dlg, dialog_pos=auto_pos)

    # Accept proposals -> real annotations lock onto PDF & autofill Product dock!
    auto_dlg._accept()
    auto_dlg.hide()
    window.view.set_preview_regions([])
    added = window.apply_detected_regions(
        1, auto_dlg.selected_regions, create_new_product=True
    )
    prod = window.project.product(window.current_pid)
    assert prod is not None
    prod.category_path = "Modular Belts > Flat Top"
    prod.source_url = "https://beltora.example/belts/series-800"
    prod.external_id = "BT-800"
    window._reload_panel()
    window.queue.refresh(window.project, window.current_pid)
    window.statusBar().showMessage(
        f"Added {len(added)} annotations to {prod.title} (page 2)"
    )
    QApplication.processEvents()

    rec.hold(1.0)

    # ---- Beat 3: Select Specification Table on canvas to show 8 resize handles ----
    spec_ann = next(a for a in added if a.role == "spec_table")
    dim_ann = next(a for a in added if a.role == "dimension_table")

    # Map spec_ann center from PDF pts -> PdfView viewport -> MainWindow coords
    sx_pt = (spec_ann.rect[0] + spec_ann.rect[2]) / 2.0
    sy_pt = (spec_ann.rect[1] + spec_ann.rect[3]) / 2.0
    vp_pt = window.view.mapFromScene(QPointF(sx_pt * 2.0, sy_pt * 2.0))
    mw_pt = window.view.viewport().mapTo(window, vp_pt)
    rec.glide_to(float(mw_pt.x()), float(mw_pt.y()), seconds=0.55)
    rec.click_here()
    window.view.select_annotation(spec_ann.id)
    rec.hold(0.75)

    # ---- Beat 4: Click Dimension Table -> open real TableImportDialog -> Transpose! ----
    dx_pt = (dim_ann.rect[0] + dim_ann.rect[2]) / 2.0
    dy_pt = (dim_ann.rect[1] + dim_ann.rect[3]) / 2.0
    vp_pt2 = window.view.mapFromScene(QPointF(dx_pt * 2.0, dy_pt * 2.0))
    mw_pt2 = window.view.viewport().mapTo(window, vp_pt2)
    rec.glide_to(float(mw_pt2.x()), float(mw_pt2.y()), seconds=0.5)
    rec.click_here()
    window.view.select_annotation(dim_ann.id)
    rec.hold(0.35)

    # Extract BOTH tables with the real table extractor!
    spec_rows, _ = extract_table(pdf_path, 1, spec_ann.rect, mode="hybrid")
    dim_rows, _ = extract_table(pdf_path, 1, dim_ann.rect, mode="hybrid")
    print(f"Extracted spec_table: {len(spec_rows)}x{len(spec_rows[0])}, "
          f"dimension_table: {len(dim_rows)}x{len(dim_rows[0])}")

    # Open real TableImportDialog in "parts" mode on Dimension Table
    tbl_dlg = TableImportDialog(dim_rows, "parts", has_existing_parts=False, parent=window)
    tbl_dlg.resize(750, 385)
    tbl_dlg.show()
    QApplication.processEvents()
    tbl_pos = (WIN_W - tbl_dlg.width() - 20, 200)
    rec.hold(0.95, dialog=tbl_dlg, dialog_pos=tbl_pos)

    # Glide to "Transpose" checkbox and click! Watch rows pivot into SKUs live!
    tx, ty = rec.widget_center(tbl_dlg.f_transpose, dialog=tbl_dlg, dialog_pos=tbl_pos)
    # Click near left side of checkbox text
    t_left = tbl_dlg.f_transpose.mapTo(tbl_dlg, QPoint(14, tbl_dlg.f_transpose.height() // 2))
    rec.glide_to(tbl_pos[0] + 1 + t_left.x(), tbl_pos[1] + 29 + t_left.y(),
                 seconds=0.55, dialog=tbl_dlg, dialog_pos=tbl_pos)
    rec.click_here(dialog=tbl_dlg, dialog_pos=tbl_pos)
    tbl_dlg.f_transpose.setChecked(True)
    # Select "Part Number" (index 1, after "(none)") as Part-number column
    if tbl_dlg.f_pn_col.count() > 1:
        tbl_dlg.f_pn_col.setCurrentIndex(1)
    QApplication.processEvents()

    # Save crisp high-res still of TableImportDialog (transposed SKUs ready for EAV)!
    rec.save_still(
        os.path.join(OUT_IMG_DIR, "table-import-window.png"),
        dialog=tbl_dlg,
        dialog_pos=tbl_pos,
    )

    rec.hold(1.35, dialog=tbl_dlg, dialog_pos=tbl_pos)

    # Click OK on TableImportDialog
    tok_btn = tbl_dlg.findChild(QDialogButtonBox).button(QDialogButtonBox.Ok)
    okx, oky = rec.widget_center(tok_btn, dialog=tbl_dlg, dialog_pos=tbl_pos)
    rec.glide_to(okx, oky, seconds=0.5, dialog=tbl_dlg, dialog_pos=tbl_pos)
    rec.click_here(dialog=tbl_dlg, dialog_pos=tbl_pos)
    tbl_dlg._accept()
    tbl_dlg.hide()

    # Apply imported Parts + Features and run real process_product export!
    from catalog_digitizer.mapping import table_to_features
    prod.parts = tbl_dlg.parts
    prod.features = table_to_features(spec_rows, skip_first_row=True)

    export_tmp = tempfile.mkdtemp(prefix="beltora_export_")
    window.project.export_dir = export_tmp
    process_product(window.project, prod, export_tmp, doc=window.doc.doc)
    write_manifest(window.project, export_tmp)

    window.view.select_annotation(None)
    window.queue.refresh(window.project, window.current_pid)
    window._reload_panel()
    window.statusBar().showMessage(
        f"Processed Series 800 Heavy-Duty Flat Top Belt — {len(prod.features)} features, "
        f"{len(prod.parts)} SKUs exported to import_manifest.json"
    )
    QApplication.processEvents()

    # Scroll Product dock smoothly so Features & Parts tables are prominently visible
    prod_scroll = d_prod.widget() if d_prod else None
    if isinstance(prod_scroll, QScrollArea):
        sb = prod_scroll.verticalScrollBar()
        target_scroll = min(sb.maximum(), 215)
        for step in range(1, 16):
            t = step / 15.0
            ease = 4 * t * t * t if t < 0.5 else 1 - ((-2 * t + 2) ** 3) / 2
            sb.setValue(int(round(target_scroll * ease)))
            rec.frames.append(rec._compose_window(with_cursor=True))
    rec.hold(0.85)

    # ---- Beat 5: Glide to Mark Complete in Review Queue -> green complete! ----
    mcx, mcy = rec.widget_center(window.queue.btn_complete)
    rec.glide_to(mcx, mcy, seconds=0.6)
    rec.click_here()
    window._set_status(prod.id, STATUS_COMPLETE)
    window.statusBar().showMessage(
        "Signed off Series 800 Heavy-Duty Flat Top Belt (2/3 done · 1 flagged for review)"
    )
    QApplication.processEvents()

    # Save crisp high-res hero workspace still / video poster (no cursor)!
    rec.save_still(os.path.join(OUT_IMG_DIR, "workspace-window.png"))

    # Relax cursor softly back to center & hold briefly before seamless loop crossfade
    rec.glide_to(480.0, 420.0, seconds=0.65)
    rec.hold(1.35)
    rec.add_loop_crossfade(n_frames=12)

    rec.encode(
        os.path.join(OUT_VID_DIR, "catalog-digitizer-demo.mp4"),
        os.path.join(OUT_VID_DIR, "catalog-digitizer-demo.webm"),
    )

    window._dirty = False
    window.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
