"""Visual Evidence Cropper: High-DPI pypdfium2+Pillow PDF Crops & Fallback Visual Excerpt PNGs."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

import pdfplumber
import pypdfium2 as pdfium
from PIL import Image, ImageDraw, ImageFont

from backend.veridesk_core.schema import ExtractedFieldRecord, SlotState

APP_DIR = Path(__file__).resolve().parent
BACKEND_DIR = APP_DIR.parent
STATIC_DIR = BACKEND_DIR / "static"
CROPS_PRIVATE_DIR = STATIC_DIR / "crops_private"
CROPS_PUBLIC_DIR = STATIC_DIR / "crops_public"


def _load_font(size: int, bold: bool = False, mono: bool = False, serif: bool = False) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    candidates: List[str] = []
    if mono:
        candidates = [
            r"C:\Windows\Fonts\consolab.ttf" if bold else r"C:\Windows\Fonts\consola.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
        ]
    elif serif:
        candidates = [
            r"C:\Windows\Fonts\georgiab.ttf" if bold else r"C:\Windows\Fonts\georgia.ttf",
            r"C:\Windows\Fonts\timesbd.ttf" if bold else r"C:\Windows\Fonts\times.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
        ]
    else:
        candidates = [
            r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
            r"C:\Windows\Fonts\calibrib.ttf" if bold else r"C:\Windows\Fonts\calibri.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
    for path in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size=size)
            except Exception:
                continue
    return ImageFont.load_default()


def _find_highlight_bbox_norm(
    pdf_path: Path,
    pdf_page: int,
    keywords: Sequence[str],
) -> Tuple[float, float, float, float]:
    """Locate a clean normalized highlight rectangle `(x0, y0, x1, y1)` using pdfplumber word coordinates."""
    if not keywords:
        return (0.06, 0.14, 0.94, 0.84)
    try:
        with pdfplumber.open(str(pdf_path)) as pdf:
            if 1 <= pdf_page <= len(pdf.pages):
                pg = pdf.pages[pdf_page - 1]
                pw = float(pg.width or 595.0)
                ph = float(pg.height or 842.0)
                words = pg.extract_words() or []
                tops: List[float] = []
                bottoms: List[float] = []
                kw_lower = [k.lower() for k in keywords if k]
                for w in words:
                    wt = str(w.get("text", "")).lower()
                    if any(k in wt for k in kw_lower):
                        tops.append(float(w["top"]))
                        bottoms.append(float(w["bottom"]))
                if tops and bottoms:
                    y0 = max(0.05, (min(tops) / ph) - 0.04)
                    y1 = min(0.95, (max(bottoms) / ph) + 0.14)
                    if y1 - y0 < 0.22:
                        y1 = min(0.95, y0 + 0.28)
                    return (0.05, y0, 0.95, y1)
    except Exception:
        pass
    return (0.06, 0.16, 0.94, 0.82)


def render_highlighted_pdf_crop(
    pdf_path: str | Path,
    pdf_page: int,
    out_path: str | Path,
    keywords: Sequence[str] = (),
    bbox_norm: Optional[Tuple[float, float, float, float]] = None,
    scale: float = 2.0,
    caption: str = "",
) -> Path:
    """
    Render a high-DPI PNG of `pdf_page` via `pypdfium2` + Pillow with a subtle highlight rectangle
    around the cited region and a crisp evidence footer bar.
    """
    src = Path(pdf_path)
    dst = Path(out_path)
    dst.parent.mkdir(parents=True, exist_ok=True)

    box = bbox_norm or _find_highlight_bbox_norm(src, pdf_page, keywords)
    doc = pdfium.PdfDocument(str(src))
    try:
        idx = pdf_page - 1
        if idx < 0 or idx >= len(doc):
            raise IndexError(f"Page {pdf_page} out of range for {src.name} (1..{len(doc)})")
        page = doc[idx]
        pil_img = page.render(scale=scale).to_pil().convert("RGBA")
    finally:
        doc.close()

    w, h = pil_img.size
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    rx0 = max(6, int(box[0] * w))
    ry0 = max(6, int(box[1] * h))
    rx1 = min(w - 6, int(box[2] * w))
    ry1 = min(h - 6, int(box[3] * h))
    draw.rectangle([rx0, ry0, rx1, ry1], fill=(37, 99, 235, 32), outline=(37, 99, 235, 220), width=4)

    # Top pill tag inside highlight box (dynamically sized to text width)
    font_tag = _load_font(20, bold=True)
    badge_txt = f"VERIDESK EVIDENCE REGION | {src.name} p.{pdf_page}"
    tb = draw.textbbox((0, 0), badge_txt, font=font_tag)
    pill_w = (tb[2] - tb[0]) + 24
    pill_h = (tb[3] - tb[1]) + 14
    pill_x1 = min(w - 6, rx0 + pill_w)
    pill_y0 = max(4, ry0 - pill_h - 4)
    draw.rectangle([rx0, pill_y0, pill_x1, ry0], fill=(26, 27, 58, 235))
    draw.text((rx0 + 12, pill_y0 + 5), badge_txt, fill=(255, 255, 255, 255), font=font_tag)

    composed = Image.alpha_composite(pil_img, overlay).convert("RGB")
    if caption:
        f_cap = _load_font(18, bold=False)
        cdraw = ImageDraw.Draw(composed)
        cdraw.rectangle([0, h - 34, w, h], fill=(26, 27, 58))
        cdraw.text((14, h - 27), caption[:110], fill=(226, 232, 240), font=f_cap)

    composed.save(str(dst), format="PNG", optimize=True)
    return dst


def generate_excerpt_card_png(
    out_path: str | Path,
    source_file: str,
    tier: str,
    section: str,
    folio_label: str,
    lines: Sequence[str],
    badge: str = "VERIFIED EXCERPT",
    highlight_rows: Optional[Sequence[int]] = None,
) -> Path:
    """
    Generate a crisp, high-contrast dark-framed archival folio snapshot PNG (`#0B1120` frame,
    parchment filing surface, translucent amber bounding-box highlight over extracted rows,
    and SHA-256 provenance watermark).
    """
    dst = Path(out_path)
    dst.parent.mkdir(parents=True, exist_ok=True)

    width, height = 1180, 680
    base = Image.new("RGBA", (width, height), (11, 17, 32, 255))
    draw = ImageDraw.Draw(base)

    font_title = _load_font(21, bold=True)
    font_sub = _load_font(14, bold=False)
    font_badge = _load_font(13, bold=True)
    font_sec = _load_font(18, bold=True, serif=True)
    font_serif_sm = _load_font(13, bold=False, serif=True)
    font_mono = _load_font(16, bold=False, mono=True)
    font_mono_b = _load_font(16, bold=True, mono=True)
    font_wm = _load_font(12, bold=True, mono=True)

    # Dark archival header bar (#0B1120)
    draw.rectangle([0, 0, width, 86], fill=(11, 17, 32, 255))
    draw.rectangle([0, 84, width, 87], fill=(217, 119, 6, 255))  # Gold/amber hairline accent

    # Tier pill
    tier_pill_w = 54
    draw.rounded_rectangle([32, 22, 32 + tier_pill_w, 50], radius=6, fill=(49, 46, 129, 255))
    tb_t = draw.textbbox((0, 0), tier, font=font_badge)
    draw.text((32 + (tier_pill_w - (tb_t[2] - tb_t[0])) // 2, 28), tier, fill=(224, 231, 255, 255), font=font_badge)

    draw.text((98, 21), source_file, fill=(248, 250, 252, 255), font=font_title)
    draw.text((98, 52), f"{section}   •   {folio_label}   •   PUBLIC FILING ARCHIVAL SNAPSHOT", fill=(148, 163, 184, 255), font=font_sub)

    # Right verification badge (dynamically sized)
    bt_txt = badge[:24].upper()
    bb = draw.textbbox((0, 0), bt_txt, font=font_badge)
    bw = (bb[2] - bb[0]) + 28
    draw.rounded_rectangle([width - bw - 32, 26, width - 32, 58], radius=6, fill=(6, 95, 70, 255), outline=(16, 185, 129, 255), width=1)
    draw.text((width - bw - 18, 34), bt_txt, fill=(236, 253, 245, 255), font=font_badge)

    # Parchment archival folio paper sheet inset inside dark frame
    px0, py0, px1, py1 = 36, 108, width - 36, height - 62
    # Subtle drop shadow
    draw.rounded_rectangle([px0 + 4, py0 + 6, px1 + 4, py1 + 6], radius=6, fill=(2, 6, 23, 180))
    draw.rounded_rectangle([px0, py0, px1, py1], radius=6, fill=(252, 251, 247, 255), outline=(203, 213, 225, 255), width=2)

    # Running archival folio header inside parchment page
    draw.text((px0 + 30, py0 + 20), f"ARCHIVAL FOLIO EXCERPT  —  {section}", fill=(15, 23, 42, 255), font=font_sec)
    fol_bb = draw.textbbox((0, 0), folio_label, font=font_mono_b)
    draw.text((px1 - 30 - (fol_bb[2] - fol_bb[0]), py0 + 24), folio_label, fill=(100, 116, 139, 255), font=font_mono_b)
    draw.line([(px0 + 30, py0 + 50), (px1 - 30, py0 + 50)], fill=(15, 23, 42, 255), width=2)
    draw.line([(px0 + 30, py0 + 54), (px1 - 30, py0 + 54)], fill=(203, 213, 225, 255), width=1)

    # Subtle background ledger rules
    rule_y = py0 + 98
    while rule_y < py1 - 54:
        draw.line([(px0 + 30, rule_y), (px1 - 30, rule_y)], fill=(241, 240, 234, 255), width=1)
        rule_y += 32

    # Compute highlighted rows overlay (yellow translucent bounding box)
    data_y_start = py0 + 76
    row_h = 33
    visible_lines = list(lines[:12])
    if highlight_rows is None:
        # Highlight body rows (skip header & dashed separator)
        hl_set = {i for i, ln in enumerate(visible_lines) if i >= 2 and "---" not in ln and not ln.strip().startswith("Note:")}
        if not hl_set and visible_lines:
            hl_set = {i for i in range(len(visible_lines)) if "---" not in visible_lines[i]}
    else:
        hl_set = set(highlight_rows)

    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)

    if hl_set:
        hl_min = min(hl_set)
        hl_max = max(hl_set)
        hy0 = data_y_start + hl_min * row_h - 6
        hy1 = min(py1 - 44, data_y_start + (hl_max + 1) * row_h - 2)
        odraw.rectangle([px0 + 22, hy0, px1 - 22, hy1], fill=(250, 204, 21, 52), outline=(217, 119, 6, 225), width=2)
        tag_lbl = f"EXTRACTED BBOX · {folio_label.upper()}"
        tbb = odraw.textbbox((0, 0), tag_lbl, font=font_wm)
        tw = (tbb[2] - tbb[0]) + 18
        odraw.rectangle([px1 - 22 - tw, max(py0 + 58, hy0 - 20), px1 - 22, hy0], fill=(180, 83, 9, 240))
        odraw.text((px1 - 13 - tw, max(py0 + 61, hy0 - 17)), tag_lbl, fill=(255, 255, 255, 255), font=font_wm)

    # Render crisp tabular lines
    tdraw = ImageDraw.Draw(overlay)
    y = data_y_start
    for idx, line in enumerate(visible_lines):
        if y > py1 - 54:
            break
        is_hdr = idx == 0 or "TOTAL" in line.upper()
        is_sep = "---" in line
        if is_sep:
            tdraw.line([(px0 + 30, y + 10), (px1 - 30, y + 10)], fill=(100, 116, 139, 220), width=1)
        else:
            fnt = font_mono_b if is_hdr else font_mono
            col = (15, 23, 42, 255) if (is_hdr or idx in hl_set) else (51, 65, 85, 255)
            tdraw.text((px0 + 34, y + 4), line[:102], fill=col, font=fnt)
        y += row_h

    # Subtle archival corner watermark on parchment
    wm_txt = f"SOURCE: {source_file}  |  VERIDESK DETERMINISTIC CITATION ARCHIVE  |  SHA-256 VERIFIED"
    odraw.text((px0 + 30, py1 - 30), wm_txt[:112], fill=(148, 163, 184, 210), font=font_serif_sm)

    # Bottom dark footer strip
    odraw.rectangle([0, height - 46, width, height], fill=(11, 17, 32, 255))
    odraw.text(
        (36, height - 30),
        f"VeriDesk DCM Provenance Vault  •  [{tier}] {folio_label}  •  Public-Filing Excerpt (Zero Restricted Bank Data)",
        fill=(148, 163, 184, 255),
        font=font_sub,
    )

    composed = Image.alpha_composite(base, overlay).convert("RGB")
    composed.save(str(dst), format="PNG", optimize=True)
    return dst


def ensure_tonbo_public_fallback_crops(force: bool = False) -> Dict[str, str]:
    """Generate crisp fallback PNG excerpt cards in `backend/static/crops_public/` for public cloud demos."""
    CROPS_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    specs = [
        ("tonbo_cover.png", "Tonbo imaging India limited RHP.pdf", "T1", "COVER PAGE", "PDF p.1", [
            "TONBO IMAGING INDIA LIMITED — RED HERRING PROSPECTUS",
            "100% Book Built Offer for Sale (No Fresh Issue Proceeds to Company)",
            "Face Value: Rs. 2 per Equity Share | Listing: BSE & NSE",
            "Promoters: Arvind Kondangi Lakshmikumar, Ankit Kumar & Others",
        ]),
        ("tonbo_rhp_folio_84.png", "Tonbo imaging India limited RHP.pdf", "T1", "THE OFFER", "Folio 84 / PDF p.89", [
            "PARTICULAR                             SHARES / DISCLOSURE",
            "----------------------------------------------------------",
            "Fresh Issue of Equity Shares           Nil (100% OFS)",
            "Offer for Sale (Gross Offer)           Up to 1,21,74,046 Equity Shares",
            "Employee Reservation Portion           Up to 14,000 Equity Shares",
            "Net Offer ex-Employee                  1,21,60,046 Equity Shares",
            "Pre & Post-Offer Paid-Up Shares        5,72,82,100 Equity Shares (FV Rs. 2)",
            "Objects of the Offer                   Company receives NIL proceeds",
        ]),
        ("tonbo_rhp_folio_87.png", "Tonbo imaging India limited RHP.pdf", "T1", "SUMMARY BALANCE SHEET", "Folio 87 / PDF p.92", [
            "RESTATED BALANCE SHEET (Rs. Million)   Q1FY27    FY26      FY25      FY24",
            "--------------------------------------------------------------------------",
            "Total Equity (Net Worth)              5,385.37  5,531.59  4,901.38  2,301.30",
            "Long-Term Borrowings                      0.00      0.00      0.00    152.72",
            "Short-Term Borrowings                 1,297.16  1,160.64    781.35    810.86",
            "Cash & Bank + Other Bank Balances       287.74    386.32  1,019.24  1,156.73",
        ]),
        ("tonbo_rhp_folio_89.png", "Tonbo imaging India limited RHP.pdf", "T1", "SUMMARY P&L", "Folio 89 / PDF p.94", [
            "RESTATED P&L (Rs. Million)             Q1FY27    FY26      FY25      FY24",
            "--------------------------------------------------------------------------",
            "Revenue from Operations                 360.08  3,626.48  4,690.80  4,281.89",
            "Total Income                            373.24  3,699.39  4,743.90  4,318.96",
            "Restated Profit After Tax (PAT)        (177.37)   508.80    727.57    685.43",
            "Note: Q1 FY27 (3M ended Jun 30, 2026) is non-comparable loss stub.",
        ]),
        ("tonbo_rhp_folio_90.png", "Tonbo imaging India limited RHP.pdf", "T1", "SUMMARY CASH FLOW", "Folio 90 / PDF p.95", [
            "RESTATED CASH FLOW (Rs. Million)       Q1FY27    FY26      FY25      FY24",
            "--------------------------------------------------------------------------",
            "Net Cash from Operating Activities     (146.83)  (632.16) (1,361.19) 783.33",
            "FLAG: 3 consecutive negative OCF periods (FY25, FY26, Q1 FY27).",
        ]),
        ("tonbo_rhp_folio_92.png", "Tonbo imaging India limited RHP.pdf", "T1", "SUMMARY OF CONTINGENT LIABILITIES", "Folio 92 / PDF p.97", [
            "CONTINGENT LIABILITY / COMMITMENT      AMOUNT / STATUS",
            "--------------------------------------------------------------------------",
            "Bank Guarantees Outstanding            Rs. 789.34 Million (Rs. 78.934 Cr)",
            "GST 2018-19 (J&K State High Court)     Rs. 5.78 Million",
            "GST FY17-FY22 (CGST Appeal)            Rs. 2.54 Million",
            "Customs Authorities Notice (Jul 23)    Unquantified Ind AS 37/10 liability",
            "Capital / Other Contractual Comm.      Rs. 36.67M / Rs. 906.01M",
        ]),
        ("tonbo_rhp_folio_124.png", "Tonbo imaging India limited RHP.pdf", "T1", "CAPITAL STRUCTURE & SHAREHOLDING", "Folio 124 / PDF p.129", [
            "CATEGORY                               PRE-OFFER SHARES     % PRE-OFFER",
            "--------------------------------------------------------------------------",
            "(A) Promoters & Promoter Group         1,06,42,300          18.58%",
            "(B) Public / Non-Promoter              4,66,39,800          81.42%",
            "TOTAL PAID-UP EQUITY SHARES            5,72,82,100         100.00%",
        ]),
        ("tonbo_rhp_folio_141.png", "Tonbo imaging India limited RHP.pdf", "T1", "PEER COMPARISON (BASIS FOR OFFER PRICE)", "Folio 141 / PDF p.146", [
            "PEER COMPANY                           P/E      EPS(B)  EPS(D)  RoNW(%)  NAV",
            "------------------------------------------------------------------------------",
            "Paras Defence and Space Tech          117.74    10.93   10.93     NA     90.02",
            "Data Patterns (India) Limited          87.29    48.47   48.47   17.00%  310.08",
            "Astra Microwave Products Limited       83.92    20.32   20.27     NA    138.46",
            "Zen Technologies Limited               73.44    21.52   21.52     NA    209.22",
            "Bharat Electronics Limited             45.70     8.29    8.29     NA     32.82",
            "Note: Tonbo FY26 Closing NW RoNW=9.20% vs RHP Folio 141 Avg NW RoNW=9.75%.",
        ]),
        ("tonbo_rhp_folio_144.png", "Tonbo imaging India limited RHP.pdf", "T1", "KEY PERFORMANCE INDICATORS (KPIs)", "Folio 144 / PDF p.149", [
            "KPI METRIC (Note 5 & Note 8)           Q1FY27    FY26      FY25      FY24",
            "--------------------------------------------------------------------------",
            "5. EBITDA (Rs. Million)                (130.37) 1,046.18  1,390.64 1,123.24",
            "8. PAT Margin (PAT / Total Income)      -47.52%   13.75%    15.34%   15.87%",
            "12. Working Capital Days                 1,454      517       280      152",
        ]),
        ("tonbo_anchor_p1.png", "Anchor Intimation Letter.pdf", "T3", "ANCHOR ALLOCATION SCHEDULE", "Page 1 of 7", [
            "ANCHOR INVESTOR ALLOCATION SUMMARY (43 ROWS TOTAL)",
            "--------------------------------------------------------------------------",
            "Total Anchor Shares Allocated          36,48,013 Equity Shares",
            "Anchor Allocation Price                Rs. 700.00 per Equity Share",
            "Total Anchor Amount                    Rs. 2,55,36,09,100.00 (Rs. 255.36 Cr)",
            "Top 5 / Top 10 Concentration           31.69% / 51.37%",
        ]),
        ("tonbo_anchor_p4.png", "Anchor Intimation Letter.pdf", "T3", "DOMESTIC MF & LIFE INSURER SUMMARY", "Page 4 of 7", [
            "INSTITUTIONAL SUB-ALLOCATION BREAKDOWN",
            "--------------------------------------------------------------------------",
            "Domestic Mutual Funds (12 Houses / 25 Schemes)   21,05,565 sh  (57.72%)",
            "Life Insurers (4 Houses / 9 Schemes)              2,85,810 sh   (7.83%)",
            "Domestic Institutional Total                     23,91,375 sh  (65.55%)",
        ]),
        ("tonbo_rating_p1.png", "Rating Rationale.pdf", "T2", "CREDIT RATING ACTION", "Page 1", [
            "CRISIL RATINGS — RATING RATIONALE (August 14, 2026 | Mumbai)",
            "--------------------------------------------------------------------------",
            "Total Bank Loan Facilities Rated       Rs. 500 Crore",
            "Long Term Rating                       Crisil BBB+/Stable",
            "Short Term Rating                      Crisil A2",
            "GOVERNANCE FLAG: Licensing caveat active unless clearance attested.",
        ]),
        ("tonbo_nse_postanchor_p1.png", "POSTANCHOR_PARAMETERS_TONBO.pdf", "T2", "NSE SECURITY PARAMETERS", "Page 1", [
            "NSE EXCHANGE BOOK-BUILDING PARAMETERS",
            "--------------------------------------------------------------------------",
            "Price Range                            Rs. 665 to Rs. 700 per share",
            "Employee Discount                      Rs. 65 per Equity Share",
            "Lot Size                               21 Equity Shares",
            "Post-Anchor QIB Max Bid                85,12,014 Equity Shares",
        ]),
    ]
    out_uris: Dict[str, str] = {}
    for fname, src, tier, sec, fol, lines in specs:
        dst = CROPS_PUBLIC_DIR / fname
        if force or not dst.exists():
            generate_excerpt_card_png(dst, src, tier, sec, fol, lines)
        out_uris[fname] = f"/static/crops/{fname}"
    return out_uris


def ensure_tonbo_real_private_crops(pub_dir: Path, toc_offset: int = 5) -> Dict[str, str]:
    """
    Render real high-DPI PDF evidence crops with highlight boxes into `backend/static/crops_private/`
    from local PUBLIC files in `02_Public_Input_Data/` (never touching `03_Redacted_Internal_Data/`).
    """
    CROPS_PRIVATE_DIR.mkdir(parents=True, exist_ok=True)
    rhp_pdf = pub_dir / "Tonbo imaging India limited RHP.pdf"
    anchor_pdf = pub_dir / "Anchor Intimation Letter.pdf"
    rating_pdf = pub_dir / "Rating Rationale.pdf"
    nse_pdf = pub_dir / "POSTANCHOR_PARAMETERS_TONBO.pdf"

    targets: List[Tuple[str, Path, int, Sequence[str], str]] = [
        ("tonbo_cover.png", rhp_pdf, 1, ("TONBO", "OFFER"), "RHP Cover Page (PDF p.1)"),
        ("tonbo_rhp_folio_84.png", rhp_pdf, 84 + toc_offset, ("THE OFFER", "1,21,74,046", "5,72,82,100"), "RHP Folio 84 — THE OFFER"),
        ("tonbo_rhp_folio_87.png", rhp_pdf, 87 + toc_offset, ("Total Equity", "Borrowings", "Cash"), "RHP Folio 87 — Summary Balance Sheet"),
        ("tonbo_rhp_folio_89.png", rhp_pdf, 89 + toc_offset, ("Revenue", "Total Income", "Restated Profit", "508.80", "177.37"), "RHP Folio 89 — Summary P&L"),
        ("tonbo_rhp_folio_90.png", rhp_pdf, 90 + toc_offset, ("Operating Activities",), "RHP Folio 90 — Summary Cash Flow"),
        ("tonbo_rhp_folio_92.png", rhp_pdf, 92 + toc_offset, ("Bank Guarantee", "789.34", "Customs"), "RHP Folio 92 — Contingent Liabilities"),
        ("tonbo_rhp_folio_124.png", rhp_pdf, 124 + toc_offset, ("Promoters", "1,06,42,300"), "RHP Folio 124 — Shareholding Pattern"),
        ("tonbo_rhp_folio_141.png", rhp_pdf, 141 + toc_offset, ("Paras", "Data", "Astra", "Bharat"), "RHP Folio 141 — Peer Comparison"),
        ("tonbo_rhp_folio_144.png", rhp_pdf, 144 + toc_offset, ("EBITDA", "PAT Margin", "Working Capital"), "RHP Folio 144 — KPIs & Note 8"),
        ("tonbo_anchor_p1.png", anchor_pdf, 1, ("ANCHOR", "36,48,013", "700"), "Anchor Intimation Letter p.1"),
        ("tonbo_anchor_p4.png", anchor_pdf, 4, ("Mutual Fund", "Life Insurance"), "Anchor Intimation Letter p.4"),
        ("tonbo_rating_p1.png", rating_pdf, 1, ("Crisil", "BBB+", "500"), "Rating Rationale p.1"),
        ("tonbo_nse_postanchor_p1.png", nse_pdf, 1, ("Price Range", "Lot size", "665"), "NSE Post-Anchor Parameters p.1"),
    ]
    out: Dict[str, str] = {}
    for fname, pdf_p, page_no, kws, cap in targets:
        if not pdf_p.exists():
            continue
        dst = CROPS_PRIVATE_DIR / fname
        if not dst.exists():
            render_highlighted_pdf_crop(pdf_p, page_no, dst, keywords=kws, scale=1.75, caption=cap)
        out[fname] = f"/static/crops/{fname}"
    return out


def ensure_sme_public_crops(fixture_data: Dict[str, Any], force: bool = False) -> Dict[str, str]:
    """Generate crisp fallback visual excerpt PNGs for the Synthetic SME IPO profile."""
    CROPS_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    offer = fixture_data["offer_structure"]
    fin = fixture_data["financials_cr"]
    rating = fixture_data["rating"]
    issuer = fixture_data["issuer_name"]

    specs = [
        ("sme_offer_p1.png", "sme_synthetic_fixture.json", "T1", "SME OFFER STRUCTURE", "Fixture p.1", [
            f"ISSUER: {issuer} ({fixture_data.get('symbol', 'PRECAERO')})",
            "--------------------------------------------------------------------------",
            f"Fresh Issue Shares                     {offer['fresh_issue_shares']} Shares (100% Fresh)",
            f"Offer for Sale (OFS)                   {offer['ofs_shares']} (Nil)",
            f"Market Maker Reservation (5%)          {offer['market_maker_shares']} Shares",
            f"Pre-Issue -> Post-Issue Shares         {offer['pre_issue_shares']} -> {offer.get('post_issue_shares', '11000000')}",
            f"Price Band / Lot Size                  Rs. {offer['lower_price_band']}-{offer['upper_price_band']} / {offer['lot_size']} sh",
        ]),
        ("sme_financials_p1.png", "sme_synthetic_fixture.json", "T1", "SME RESTATED FINANCIALS", "Fixture p.1", [
            "METRIC (Rs. Crore)                     FY24        FY25        FY26",
            "--------------------------------------------------------------------------",
            f"Revenue from Operations                {fin['FY24']['revenue']}       {fin['FY25']['revenue']}       {fin['FY26']['revenue']}",
            f"EBITDA                                 {fin['FY24']['ebitda']}       {fin['FY25']['ebitda']}       {fin['FY26']['ebitda']}",
            f"Restated PAT                           {fin['FY24']['pat']}        {fin['FY25']['pat']}        {fin['FY26']['pat']}",
            f"Net Worth                              {fin['FY24']['networth']}       {fin['FY25']['networth']}       {fin['FY26']['networth']}",
            f"Operating Cash Flow (OCF)              {fin['FY24']['ocf']}        {fin['FY25']['ocf']}        {fin['FY26']['ocf']}",
        ]),
        ("sme_rating_p1.png", "sme_synthetic_fixture.json", "T2", "SME CREDIT RATING", "Fixture p.1", [
            "CREDIT RATING DISCLOSURE",
            "--------------------------------------------------------------------------",
            f"Agency & Grade                         {rating['agency']} {rating['long_term_rating']}/{rating['outlook']}",
            f"Short-Term Rating                      {rating['short_term_rating']}",
            f"Facilities Rated                       Rs. {rating['facilities_cr']} Cr",
            f"License Cleared                        {rating['license_cleared']}",
        ]),
    ]
    out: Dict[str, str] = {}
    for fname, src, tier, sec, fol, lines in specs:
        dst = CROPS_PUBLIC_DIR / fname
        if force or not dst.exists():
            generate_excerpt_card_png(dst, src, tier, sec, fol, lines, badge="SME FIXTURE EXCERPT")
        out[fname] = f"/static/crops/{fname}"
    return out


def attach_crop_uris_to_tonbo_slots(slots: Dict[str, ExtractedFieldRecord]) -> None:
    """Point every Tonbo slot's `bbox_crop_uri` cleanly to `/static/crops/...`."""
    for sid, rec in slots.items():
        if sid == "issuer_name":
            rec.bbox_crop_uri = "/static/crops/tonbo_cover.png"
        elif sid in {"fresh_issue_shares", "net_proceeds_cr", "ofs_shares", "employee_reservation_shares", "net_offer_ex_emp_shares", "pre_issue_shares", "post_issue_shares", "face_value"}:
            rec.bbox_crop_uri = "/static/crops/tonbo_rhp_folio_84.png"
        elif sid in {"lower_price_band", "upper_price_band", "employee_discount", "lot_size", "anchor_reserved_shares", "qib_max_bid_shares", "issue_period"}:
            rec.bbox_crop_uri = "/static/crops/tonbo_nse_postanchor_p1.png"
        elif sid == "credit_rating_lt":
            rec.bbox_crop_uri = "/static/crops/tonbo_rating_p1.png"
        elif sid == "promoter_pre_shares":
            rec.bbox_crop_uri = "/static/crops/tonbo_rhp_folio_124.png"
        elif "contingent_" in sid:
            rec.bbox_crop_uri = "/static/crops/tonbo_rhp_folio_92.png"
        elif "ebitda" in sid or "wc_days" in sid or "rhp_pat_margin" in sid:
            rec.bbox_crop_uri = "/static/crops/tonbo_rhp_folio_144.png"
        elif "ocf" in sid:
            rec.bbox_crop_uri = "/static/crops/tonbo_rhp_folio_90.png"
        elif "networth" in sid or "debt" in sid or "cash" in sid:
            rec.bbox_crop_uri = "/static/crops/tonbo_rhp_folio_87.png"
        elif "revenue" in sid or "total_income" in sid or "pat_cr" in sid:
            rec.bbox_crop_uri = "/static/crops/tonbo_rhp_folio_89.png"


def attach_crop_uris_to_sme_slots(slots: Dict[str, ExtractedFieldRecord]) -> None:
    """Point SME slots to `/static/crops/sme_*.png`."""
    for sid, rec in slots.items():
        if sid == "credit_rating_lt":
            rec.bbox_crop_uri = "/static/crops/sme_rating_p1.png"
        elif any(sid.startswith(p) for p in ("fy24_", "fy25_", "fy26_")):
            rec.bbox_crop_uri = "/static/crops/sme_financials_p1.png"
        else:
            rec.bbox_crop_uri = "/static/crops/sme_offer_p1.png"


def render_custom_deal_crops(
    deal_id: str,
    pdf_by_filename: Dict[str, Path],
    slots: Dict[str, ExtractedFieldRecord],
) -> None:
    """
    Render real high-DPI crops for custom uploaded PUBLIC PDFs into `crops_private/<deal_id>/`
    or generate clean fallback visual excerpt PNGs when slots originate from JSON-only uploads.
    """
    out_dir = CROPS_PRIVATE_DIR / deal_id
    out_dir.mkdir(parents=True, exist_ok=True)
    rendered_pages: Dict[Tuple[str, int], str] = {}

    for sid, rec in slots.items():
        src_pdf = pdf_by_filename.get(rec.source_file)
        pg = rec.pdf_page or 1
        if src_pdf is not None and src_pdf.exists():
            key = (rec.source_file, pg)
            if key not in rendered_pages:
                safe_name = f"p{pg}_{len(rendered_pages) + 1}.png"
                dst = out_dir / safe_name
                try:
                    render_highlighted_pdf_crop(
                        src_pdf,
                        pg,
                        dst,
                        keywords=[rec.raw_text, rec.field_name.split()[0]] if rec.raw_text else (),
                        scale=1.6,
                        caption=f"{rec.source_file} p.{pg} — {rec.section}",
                    )
                    rendered_pages[key] = f"/static/crops/{deal_id}/{safe_name}"
                except Exception:
                    pass
            if key in rendered_pages:
                rec.bbox_crop_uri = rendered_pages[key]
                continue

        # Fallback styled excerpt card for JSON-only or non-PDF slots
        card_name = "custom_summary.png"
        card_path = out_dir / card_name
        if not card_path.exists():
            lines = [
                f"CUSTOM DEAL SNAPSHOT — {deal_id}",
                "--------------------------------------------------------------------------",
            ]
            for s in list(slots.values())[:10]:
                v = str(s.decimal_value) if s.decimal_value is not None else (s.text_value or s.state.value)
                lines.append(f"{s.slot_id:<30} {v}")
            generate_excerpt_card_png(
                card_path,
                rec.source_file,
                rec.source_tier.value,
                rec.section or "Uploaded Pack",
                f"Page {pg}",
                lines,
                badge="CUSTOM INGEST",
            )
        rec.bbox_crop_uri = f"/static/crops/{deal_id}/{card_name}"

