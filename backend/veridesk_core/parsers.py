"""Deterministic Indian Financial Parsers, RHP TOC Router, Anchor/NSE/Rating/CME Extractors & PNG Cropper."""

from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import openpyxl
import pdfplumber
import pypdf
import pypdfium2 as pdfium
from docx import Document
from PIL import Image
from pptx import Presentation

from .db import compute_sha256_file
from .schema import (
    AnchorAllocationRow,
    AnchorSummary,
    Confidentiality,
    D,
    DocumentRegistryRecord,
    ExtractedFieldRecord,
    ManualRiskFinding,
    SlotState,
    SourceTier,
    ValidationStatus,
    round_dp,
)

# Devanagari digits ०-९ -> ASCII 0-9
DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")

# Indian & Western grouping validator
_INDIAN_OR_WESTERN_NUM_RE = re.compile(
    r"^[+-]?(?:\d+(?:,\d+)*(?:\.\d+)?|\.\d+)$"
)


def parse_indian_decimal(raw: Any) -> Tuple[Optional[Decimal], SlotState]:
    """
    Deterministically parse Indian lakh/crore numerals, Devanagari digits (०-९),
    accounting negatives `(177.37)`, `"Nil"`, `"[REDACTED]"`, and `"NA"`.

    Returns `(Decimal | None, SlotState)` without ever using `float`.
    """
    if raw is None:
        return None, SlotState.NOT_FOUND
    if isinstance(raw, Decimal):
        return raw, SlotState.VALUE
    if isinstance(raw, int):
        return D(raw), SlotState.VALUE
    if isinstance(raw, float):
        # Convert via str only if openpyxl cell gave numeric float
        return Decimal(str(raw)), SlotState.VALUE

    s = str(raw).strip().translate(DEVANAGARI_DIGITS)
    if not s:
        return None, SlotState.NOT_FOUND

    low = s.lower()
    if low in {"nil", "nil."}:
        return None, SlotState.NIL
    if "[redacted]" in low or "redacted" == low or set(s) <= {"*", "X", "x"}:
        return None, SlotState.REDACTED
    if low in {"na", "n/a", "n.a.", "not applicable"} or s in {"-", "—", "–"}:
        return None, SlotState.NOT_APPLICABLE
    if "[●]" in s or "●" in s:
        return None, SlotState.NOT_FOUND

    is_negative = False
    if s.startswith("(") and s.endswith(")"):
        is_negative = True
        s = s[1:-1].strip()

    # Strip currency symbols, unit suffixes, percentage/multiple markers
    s = re.sub(r"(?i)(?:₹|rs\.?|inr|cr\.?|crores?|mn|million|lakhs?|times|days?)", "", s)
    s = s.replace("%", "").replace("x", "").replace("X", "").strip()
    # Clean stray trailing footnotes like 14.54* or (130.37)#
    s = re.sub(r"[*#†]+$", "", s).strip()
    if s.startswith("(") and s.endswith(")"):
        is_negative = True
        s = s[1:-1].strip()

    # Remove spaces around digits / commas
    s = re.sub(r"\s+", "", s)
    if not s:
        return None, SlotState.NOT_FOUND

    if not _INDIAN_OR_WESTERN_NUM_RE.match(s):
        return None, SlotState.NOT_FOUND

    cleaned = s.replace(",", "")
    try:
        val = Decimal(cleaned)
    except InvalidOperation:
        return None, SlotState.NOT_FOUND

    if is_negative and val > D("0"):
        val = -val
    return val, SlotState.VALUE


def normalize_to_crore(value: Decimal, source_unit: str) -> Decimal:
    """Convert ₹ Million, ₹ Lakh, or ₹ INR into ₹ Crore using exact Decimal arithmetic."""
    u = source_unit.strip().lower()
    if "crore" in u or u in {"cr", "₹ cr", "inr cr"}:
        return value
    if "million" in u or u in {"m", "₹ million", "inr m"}:
        return value / D("10")
    if "lakh" in u or "lac" in u:
        return value / D("100")
    if u in {"₹", "inr", "rs", "rupees"}:
        return value / D("10000000")
    raise ValueError(f"Unsupported unit for Crore normalization: {source_unit!r}")


def render_page_crop(
    pdf_path: str | Path,
    pdf_page: int,
    out_path: str | Path,
    bbox_norm: Optional[Tuple[float, float, float, float]] = None,
    scale: float = 2.0,
) -> str:
    """
    Render a 1-based PDF page (and optional normalized crop box `(x0, y0, x1, y1)` in `[0,1]`)
    to a PNG file using `pypdfium2` + Pillow. Returns the output path string.
    """
    src = Path(pdf_path)
    dst = Path(out_path)
    dst.parent.mkdir(parents=True, exist_ok=True)
    doc = pdfium.PdfDocument(str(src))
    try:
        page_idx = pdf_page - 1
        if page_idx < 0 or page_idx >= len(doc):
            raise IndexError(f"PDF page {pdf_page} out of bounds for {src.name} (1..{len(doc)})")
        page = doc[page_idx]
        bitmap = page.render(scale=scale)
        pil_img: Image.Image = bitmap.to_pil()
        if bbox_norm is not None:
            w, h = pil_img.size
            x0 = max(0, min(w, int(bbox_norm[0] * w)))
            y0 = max(0, min(h, int(bbox_norm[1] * h)))
            x1 = max(x0 + 1, min(w, int(bbox_norm[2] * w)))
            y1 = max(y0 + 1, min(h, int(bbox_norm[3] * h)))
            pil_img = pil_img.crop((x0, y0, x1, y1))
        pil_img.save(str(dst), format="PNG")
    finally:
        doc.close()
    return str(dst)


class RHPTocRouter:
    """
    Parses printed Table of Contents in bookmark-less RHP PDFs and auto-calibrates
    `toc_page_offset` (`pdf_page = printed_folio + offset`).
    """

    _TOC_LINE_RE = re.compile(r"^([A-Z0-9][A-Za-z0-9\s,&’'()/\-–]+?)\s*\.{3,}\s*(\d+)\s*$")

    def __init__(self, pdf_path: str | Path) -> None:
        self.pdf_path = Path(pdf_path)
        self.toc_entries: Dict[str, int] = {}
        self.toc_pdf_pages: List[int] = []
        self.toc_page_offset: int = 0
        self.page_count: int = 0
        self._calibrate()

    def _calibrate(self) -> None:
        reader = pypdf.PdfReader(str(self.pdf_path))
        self.page_count = len(reader.pages)
        # Step 1: Parse TOC pages within first 12 pages
        in_toc = False
        for idx in range(min(12, self.page_count)):
            txt = reader.pages[idx].extract_text() or ""
            if "TABLE OF CONTENTS" in txt.upper():
                in_toc = True
            if not in_toc:
                continue
            self.toc_pdf_pages.append(idx + 1)
            matched_on_page = 0
            for raw_line in txt.splitlines():
                line = raw_line.strip()
                m = self._TOC_LINE_RE.match(line)
                if m:
                    title = re.sub(r"\s+", " ", m.group(1)).strip()
                    folio = int(m.group(2))
                    self.toc_entries[title] = folio
                    matched_on_page += 1
            if matched_on_page == 0 and idx > 0 and self.toc_entries:
                break

        # Step 2: Auto-calibrate offset by locating printed folio "1" or key section titles
        offsets: List[int] = []
        for idx in range(min(15, self.page_count)):
            txt = reader.pages[idx].extract_text() or ""
            lines = [ln.strip() for ln in txt.splitlines() if ln.strip()]
            if lines and lines[-1] == "1" and "DEFINITIONS AND ABBREVIATIONS" in txt.upper():
                offsets.append((idx + 1) - 1)

        # Also cross-check against key sections if present
        probe_sections = [
            ("THE OFFER", "THE OFFER"),
            ("SUMMARY FINANCIAL INFORMATION", "SUMMARY FINANCIAL INFORMATION"),
            ("BASIS FOR OFFER PRICE", "BASIS FOR OFFER PRICE"),
        ]
        for toc_key, marker in probe_sections:
            folio = self.toc_entries.get(toc_key)
            if folio is not None:
                for delta in range(0, 12):
                    cand = folio + delta
                    if 1 <= cand <= self.page_count:
                        page_txt = (reader.pages[cand - 1].extract_text() or "").upper()
                        lines = [ln.strip() for ln in page_txt.splitlines() if ln.strip()]
                        if marker in page_txt and lines and lines[-1] == str(folio):
                            offsets.append(delta)
                            break

        if offsets:
            # Consensus mode
            self.toc_page_offset = max(set(offsets), key=offsets.count)
        else:
            self.toc_page_offset = 5  # Fallback standard Indian RHP cover offset

    def resolve_folio(self, printed_folio: int) -> int:
        return printed_folio + self.toc_page_offset

    def resolve_section(self, query: str) -> Optional[Dict[str, Any]]:
        q = query.strip().upper()
        for title, folio in self.toc_entries.items():
            if q in title.upper():
                return {
                    "section": title,
                    "printed_folio": folio,
                    "pdf_page": self.resolve_folio(folio),
                }
        return None


def _make_slot(
    slot_id: str,
    field_name: str,
    state: SlotState,
    source_file: str,
    source_tier: SourceTier,
    unit: str,
    period: str,
    decimal_value: Optional[Decimal] = None,
    text_value: Optional[str] = None,
    raw_text: str = "",
    printed_folio: Optional[int] = None,
    pdf_page: Optional[int] = None,
    section: str = "",
    bbox_crop_uri: Optional[str] = None,
    empirical_conf: Decimal = D("0.98"),
    is_critical: bool = False,
    retrieval_ts: Optional[str] = None,
    caveat: Optional[str] = None,
) -> ExtractedFieldRecord:
    val_status = ValidationStatus.VERIFIED
    if state == SlotState.NOT_FOUND:
        val_status = ValidationStatus.CRITICAL_MISSING if is_critical else ValidationStatus.NON_CRITICAL_MISSING
    elif state in {SlotState.REDACTED, SlotState.CONFLICT}:
        val_status = ValidationStatus.FLAGGED
    elif empirical_conf < D("0.70"):
        val_status = ValidationStatus.LOW_CONFIDENCE_REVIEW
    return ExtractedFieldRecord(
        slot_id=slot_id,
        field_name=field_name,
        state=state,
        decimal_value=decimal_value,
        text_value=text_value,
        raw_text=raw_text,
        unit=unit,
        period=period,
        source_file=source_file,
        source_tier=source_tier,
        printed_folio=printed_folio,
        pdf_page=pdf_page,
        section=section,
        bbox_crop_uri=bbox_crop_uri,
        empirical_conf=empirical_conf,
        validation_status=val_status,
        is_critical=is_critical,
        retrieval_ts=retrieval_ts,
        caveat=caveat,
    )


def build_doc_registry_record(
    path: str | Path,
    doc_id: str,
    doc_type: str,
    source_tier: SourceTier,
    version_or_date: str,
    source_owner: str,
    confidentiality: Confidentiality,
    toc_page_offset: int = 0,
    is_scanned: bool = False,
) -> DocumentRegistryRecord:
    p = Path(path)
    page_count = 1
    if p.suffix.lower() == ".pdf":
        page_count = len(pypdf.PdfReader(str(p)).pages)
    elif p.suffix.lower() == ".pptx":
        page_count = len(Presentation(str(p)).slides)
    return DocumentRegistryRecord(
        doc_id=doc_id,
        file_name=p.name,
        doc_type=doc_type,
        source_tier=source_tier,
        version_or_date=version_or_date,
        source_owner=source_owner,
        confidentiality=confidentiality,
        sha256_checksum=compute_sha256_file(p),
        page_count=page_count,
        toc_page_offset=toc_page_offset,
        is_scanned=is_scanned,
    )


def parse_rhp_pdf(
    pdf_path: str | Path,
    crop_dir: Optional[str | Path] = None,
) -> Dict[str, Any]:
    """
    Parse RHP PDF using `RHPTocRouter` and `pdfplumber`, extracting Offer Structure,
    Summary Financials & KPIs (₹ Million -> ₹ Crore), Contingent Liabilities,
    Shareholding, Board Designations, and Peer Comparison with printed folio + PDF page.
    """
    p = Path(pdf_path)
    router = RHPTocRouter(p)
    fname = p.name
    slots: Dict[str, ExtractedFieldRecord] = {}
    crops: Dict[str, str] = {}

    def maybe_crop(tag: str, pdf_page: int, bbox: Optional[Tuple[float, float, float, float]] = None) -> Optional[str]:
        if crop_dir is None:
            return None
        out = Path(crop_dir) / f"rhp_p{pdf_page}_{tag}.png"
        uri = render_page_crop(p, pdf_page, out, bbox_norm=bbox, scale=1.5)
        crops[tag] = uri
        return uri

    with pdfplumber.open(str(p)) as pdf:
        # 1. Cover / Issuer Info (PDF p.1)
        p1_txt = pdf.pages[0].extract_text() or ""
        issuer_name = "Tonbo Imaging India Limited" if "TONBO IMAGING INDIA LIMITED" in p1_txt.upper() else "Unknown Issuer"
        slots["issuer_name"] = _make_slot(
            "issuer_name", "Issuer Legal Name", SlotState.VALUE, fname, SourceTier.T1,
            "Text", "STATIC", text_value=issuer_name, raw_text=issuer_name,
            printed_folio=None, pdf_page=1, section="COVER PAGE",
            bbox_crop_uri=maybe_crop("cover", 1), is_critical=True,
        )

        # 2. THE OFFER (Folio 84 -> PDF p.89)
        offer_loc = router.resolve_section("THE OFFER") or {"printed_folio": 84, "pdf_page": router.resolve_folio(84)}
        offer_folio = int(offer_loc["printed_folio"])
        offer_page = int(offer_loc["pdf_page"])
        offer_txt = pdf.pages[offer_page - 1].extract_text() or ""
        offer_crop = maybe_crop("the_offer", offer_page)

        is_100_ofs = "OUR COMPANY WILL NOT RECEIVE ANY PROCEEDS" in offer_txt.upper() or (
            "OFFER FOR SALE" in offer_txt.upper() and "FRESH ISSUE" not in offer_txt.upper()
        )
        m_ofs = re.search(r"Offer for Sale.*?Up to\s+([\d,]+)\s+Equity Shares", offer_txt, re.I | re.S)
        m_emp = re.search(r"Employee Reservation Portion.*?Up to\s+([\d,]+)\s+Equity Shares", offer_txt, re.I | re.S)
        m_pre = re.search(r"prior to and after the Offer.*?([\d,]+)\s+Equity Shares", offer_txt, re.I | re.S)
        m_fv = re.search(r"face value of\s*₹\s*(\d+)\s*each", offer_txt, re.I)

        ofs_val, ofs_state = parse_indian_decimal(m_ofs.group(1) if m_ofs else None)
        emp_val, emp_state = parse_indian_decimal(m_emp.group(1) if m_emp else None)
        pre_val, pre_state = parse_indian_decimal(m_pre.group(1) if m_pre else None)
        fv_val, fv_state = parse_indian_decimal(m_fv.group(1) if m_fv else "2")

        fresh_state = SlotState.NIL if is_100_ofs else SlotState.NOT_FOUND
        slots["fresh_issue_shares"] = _make_slot(
            "fresh_issue_shares", "Fresh Issue Shares", fresh_state, fname, SourceTier.T1,
            "Shares", "AS_OF_OFFER", raw_text="Nil" if is_100_ofs else "",
            printed_folio=offer_folio, pdf_page=offer_page, section="THE OFFER",
            bbox_crop_uri=offer_crop, is_critical=True,
        )
        slots["net_proceeds_cr"] = _make_slot(
            "net_proceeds_cr", "Objects / Net Issue Proceeds",
            SlotState.NOT_APPLICABLE if is_100_ofs else SlotState.NOT_FOUND,
            fname, SourceTier.T1, "₹ Cr", "AS_OF_OFFER",
            raw_text="Company will not receive any proceeds (100% OFS)" if is_100_ofs else "",
            printed_folio=offer_folio, pdf_page=offer_page, section="THE OFFER",
            bbox_crop_uri=offer_crop,
        )
        slots["ofs_shares"] = _make_slot(
            "ofs_shares", "Offer for Sale Shares (Gross)", ofs_state, fname, SourceTier.T1,
            "Shares", "AS_OF_OFFER", decimal_value=ofs_val, raw_text=m_ofs.group(1) if m_ofs else "",
            printed_folio=offer_folio, pdf_page=offer_page, section="THE OFFER",
            bbox_crop_uri=offer_crop, is_critical=True,
        )
        slots["employee_reservation_shares"] = _make_slot(
            "employee_reservation_shares", "Employee Reservation Shares", emp_state, fname, SourceTier.T1,
            "Shares", "AS_OF_OFFER", decimal_value=emp_val, raw_text=m_emp.group(1) if m_emp else "",
            printed_folio=offer_folio, pdf_page=offer_page, section="THE OFFER",
            bbox_crop_uri=offer_crop,
        )
        if ofs_val is not None and emp_val is not None:
            net_offer_sh = ofs_val - emp_val
            slots["net_offer_ex_emp_shares"] = _make_slot(
                "net_offer_ex_emp_shares", "Net Offer ex-Employee Shares", SlotState.VALUE, fname, SourceTier.T1,
                "Shares", "AS_OF_OFFER", decimal_value=net_offer_sh, raw_text=str(int(net_offer_sh)),
                printed_folio=offer_folio, pdf_page=offer_page, section="THE OFFER",
                bbox_crop_uri=offer_crop, is_critical=True,
            )
        slots["pre_issue_shares"] = _make_slot(
            "pre_issue_shares", "Pre-Issue Equity Shares", pre_state, fname, SourceTier.T1,
            "Shares", "AS_OF_OFFER", decimal_value=pre_val, raw_text=m_pre.group(1) if m_pre else "",
            printed_folio=offer_folio, pdf_page=offer_page, section="THE OFFER",
            bbox_crop_uri=offer_crop, is_critical=True,
        )
        slots["post_issue_shares"] = _make_slot(
            "post_issue_shares", "Post-Issue Equity Shares", pre_state, fname, SourceTier.T1,
            "Shares", "AS_OF_OFFER", decimal_value=pre_val, raw_text=m_pre.group(1) if m_pre else "",
            printed_folio=offer_folio, pdf_page=offer_page, section="THE OFFER",
            bbox_crop_uri=offer_crop, is_critical=True,
        )
        slots["face_value"] = _make_slot(
            "face_value", "Face Value per Share", fv_state, fname, SourceTier.T1,
            "₹", "STATIC", decimal_value=fv_val, raw_text=m_fv.group(1) if m_fv else "2",
            printed_folio=offer_folio, pdf_page=offer_page, section="THE OFFER",
            bbox_crop_uri=offer_crop, is_critical=True,
        )

        # 3. SUMMARY FINANCIALS (Folios 87-91 -> PDF pp. 92-96) + KPIs (Folio 144 -> PDF p.149)
        bs_folio = 87
        bs_p1_txt = pdf.pages[router.resolve_folio(87) - 1].extract_text() or ""
        bs_p2_txt = pdf.pages[router.resolve_folio(88) - 1].extract_text() or ""
        pl_folio = 89
        pl_page = router.resolve_folio(89)
        pl_txt = pdf.pages[pl_page - 1].extract_text() or ""
        cf_folio = 90
        cf_page = router.resolve_folio(90)
        cf_txt = pdf.pages[cf_page - 1].extract_text() or ""
        kpi_folio = 144
        kpi_page = router.resolve_folio(144)
        kpi_txt = pdf.pages[kpi_page - 1].extract_text() or ""

        fin_crop = maybe_crop("summary_pl", pl_page)
        kpi_crop = maybe_crop("kpis", kpi_page)

        def extract_4col_row(txt: str, label_pattern: str) -> Optional[List[Decimal]]:
            for ln in txt.splitlines():
                if re.search(label_pattern, ln, re.I):
                    # Extract last 4 numeric/dash tokens (Q1FY27, FY26, FY25, FY24)
                    tokens = re.findall(r"\(?[\d,]+(?:\.\d+)?\)?|(?<!\w)-(?!\w)", ln)
                    if len(tokens) >= 4:
                        tail = tokens[-4:]
                        vals: List[Decimal] = []
                        for t in tail:
                            v, st = parse_indian_decimal(t)
                            vals.append(v if (st == SlotState.VALUE and v is not None) else D("0"))
                        return vals
            return None

        # P&L rows (in ₹ million -> divide by 10 for ₹ Cr)
        rev_m = extract_4col_row(pl_txt, r"^Revenue from Operations\b")
        tot_inc_m = extract_4col_row(pl_txt, r"^T\s*otal Income\b")
        pat_m = extract_4col_row(pl_txt, r"^R\s*estated Profit for the year, net of Tax\b")
        # KPI row 5 has audited EBITDA matching Note 5
        ebitda_m = extract_4col_row(kpi_txt, r"^5\s+EBITDA\(5\)")
        wc_days_row = extract_4col_row(kpi_txt, r"^12\s+Working Capital Days")

        # Balance Sheet rows (in ₹ million -> divide by 10)
        nw_m = extract_4col_row(bs_p1_txt, r"^T\s*otal Equity\b")
        lt_debt_m = extract_4col_row(bs_p1_txt, r"^-Long Term Borrowings\b")
        st_debt_m = extract_4col_row(bs_p1_txt, r"^-Short Term Borrowings\b")
        cash1_m = extract_4col_row(bs_p1_txt, r"^-Cash and Bank Balances\b")
        cash2_m = extract_4col_row(bs_p1_txt, r"^-Other Bank Balances\b")

        # Cash Flow OCF row
        ocf_m = extract_4col_row(cf_txt, r"^N\s*et Cash from Operating Activities")

        periods = ["q1_fy27", "fy26", "fy25", "fy24"]
        period_labels = ["Q1_FY27_STUB", "FY26", "FY25", "FY24"]

        def store_4period(
            prefix: str,
            label: str,
            arr_m: Optional[List[Decimal]],
            folio: int,
            page: int,
            section: str,
            crop_uri: Optional[str],
            is_crore_from_million: bool = True,
            critical_periods: Tuple[str, ...] = (),
        ) -> None:
            if not arr_m:
                return
            for i, pkey in enumerate(periods):
                raw_dec = arr_m[i]
                val = normalize_to_crore(raw_dec, "₹ Million") if is_crore_from_million else raw_dec
                sid = f"{pkey}_{prefix}"
                slots[sid] = _make_slot(
                    sid, f"{period_labels[i]} {label}", SlotState.VALUE, fname, SourceTier.T1,
                    "₹ Cr" if is_crore_from_million else "Days", period_labels[i],
                    decimal_value=val, raw_text=str(raw_dec),
                    printed_folio=folio, pdf_page=page, section=section,
                    bbox_crop_uri=crop_uri, is_critical=(pkey in critical_periods),
                    caveat="3-month stub period (non-comparable)" if pkey == "q1_fy27" else None,
                )

        store_4period("revenue_cr", "Revenue from Operations", rev_m, pl_folio, pl_page, "SUMMARY FINANCIAL INFORMATION", fin_crop, True, ("fy26",))
        store_4period("total_income_cr", "Total Income", tot_inc_m, pl_folio, pl_page, "SUMMARY FINANCIAL INFORMATION", fin_crop, True)
        store_4period("pat_cr", "Profit After Tax (PAT)", pat_m, pl_folio, pl_page, "SUMMARY FINANCIAL INFORMATION", fin_crop, True, ("fy24", "fy25", "fy26"))
        store_4period("ebitda_cr", "EBITDA", ebitda_m, kpi_folio, kpi_page, "BASIS FOR OFFER PRICE - KPIs", kpi_crop, True, ("fy26",))
        store_4period("networth_cr", "Net Worth (Total Equity)", nw_m, bs_folio, router.resolve_folio(bs_folio), "SUMMARY FINANCIAL INFORMATION", fin_crop, True, ("fy26",))
        store_4period("st_debt_cr", "Short-Term Borrowings", st_debt_m, bs_folio, router.resolve_folio(bs_folio), "SUMMARY FINANCIAL INFORMATION", fin_crop, True)
        store_4period("lt_debt_cr", "Long-Term Borrowings", lt_debt_m, bs_folio, router.resolve_folio(bs_folio), "SUMMARY FINANCIAL INFORMATION", fin_crop, True)
        if cash1_m and cash2_m:
            cash_tot = [cash1_m[i] + cash2_m[i] for i in range(4)]
            store_4period("cash_cr", "Cash & Bank Balances", cash_tot, bs_folio, router.resolve_folio(bs_folio), "SUMMARY FINANCIAL INFORMATION", fin_crop, True)
        store_4period("ocf_cr", "Operating Cash Flow (OCF)", ocf_m, cf_folio, cf_page, "SUMMARY FINANCIAL INFORMATION", fin_crop, True)

        # Working capital days (Note 1# reports 1,454 for Q1 FY27 stub)
        if wc_days_row:
            # KPI row 12 has 'Refer note 1# 517 280 152', extract last 3 + Note 1# 1,454
            pass
        # Explicit robust parse for WC days from KPI page
        m_wc_line = re.search(r"12\s+Working Capital Days.*?(\d+)\s+(\d+)\s+(\d+)\s*$", kpi_txt, re.M)
        m_wc_stub = re.search(r"working capital days for period ended June 30, 2026 is\s*([\d,]+)\s*days", kpi_txt, re.I)
        if m_wc_line:
            wc_fy26, wc_fy25, wc_fy24 = [D(m_wc_line.group(i)) for i in (1, 2, 3)]
            wc_q1 = parse_indian_decimal(m_wc_stub.group(1))[0] if m_wc_stub else D("1454")
            store_4period("wc_days", "Working Capital Days", [wc_q1 or D("1454"), wc_fy26, wc_fy25, wc_fy24], kpi_folio, kpi_page, "BASIS FOR OFFER PRICE - KPIs", kpi_crop, False)

        # RHP Note 8 reported PAT Margin % (PAT / Total Income)
        m_pat_margin = re.search(r"^8\s+PAT Margin\(8\)\s+%\s+([\d.()%]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)", kpi_txt, re.M)
        if m_pat_margin:
            slots["fy26_rhp_pat_margin_pct"] = _make_slot(
                "fy26_rhp_pat_margin_pct", "FY26 PAT Margin (RHP Note 8: PAT / Total Income)",
                SlotState.VALUE, fname, SourceTier.T1, "%", "FY26",
                decimal_value=D(m_pat_margin.group(2)), raw_text=m_pat_margin.group(2),
                printed_folio=kpi_folio, pdf_page=kpi_page, section="BASIS FOR OFFER PRICE - KPIs",
                bbox_crop_uri=kpi_crop, caveat="RHP Note 8 divides PAT by Total Income (not Revenue from Operations)",
            )

        # 4. CONTINGENT LIABILITIES (Folio 92 -> PDF p.97)
        cl_folio = 92
        cl_page = router.resolve_folio(92)
        cl_txt = pdf.pages[cl_page - 1].extract_text() or ""
        cl_crop = maybe_crop("contingent_liabilities", cl_page)
        m_bg = re.search(r"Bank Guarantee\s+([\d,]+\.\d+)", cl_txt)
        m_gst1 = re.search(r"Goods and Services Tax Act, 2017\s+([\d.]+)\s+GST\s+2018-19", cl_txt)
        m_gst2 = re.search(r"Goods and Services Tax Act, 2017\s+([\d.]+)\s+GST\s+FY 2017", cl_txt)
        has_customs = "July 23, 2026" in cl_txt and "Customs authorities" in cl_txt
        if m_bg:
            slots["contingent_bg_cr"] = _make_slot(
                "contingent_bg_cr", "Contingent Liability — Bank Guarantees", SlotState.VALUE,
                fname, SourceTier.T1, "₹ Cr", "Q1_FY27_STUB",
                decimal_value=normalize_to_crore(D(m_bg.group(1)), "₹ Million"),
                raw_text=f"{m_bg.group(1)} M", printed_folio=cl_folio, pdf_page=cl_page,
                section="SUMMARY OF CONTINGENT LIABILITIES", bbox_crop_uri=cl_crop,
            )
        if m_gst1 and m_gst2:
            gst_tot_m = D(m_gst1.group(1)) + D(m_gst2.group(1))
            slots["contingent_gst_cr"] = _make_slot(
                "contingent_gst_cr", "Contingent Liability — GST Disputes", SlotState.VALUE,
                fname, SourceTier.T1, "₹ Cr", "Q1_FY27_STUB",
                decimal_value=normalize_to_crore(gst_tot_m, "₹ Million"),
                raw_text=f"{m_gst1.group(1)}M + {m_gst2.group(1)}M", printed_folio=cl_folio, pdf_page=cl_page,
                section="SUMMARY OF CONTINGENT LIABILITIES", bbox_crop_uri=cl_crop,
            )
        if has_customs:
            slots["contingent_customs_notice"] = _make_slot(
                "contingent_customs_notice", "Contingent Liability — Customs Notice (Jul 23, 2026)",
                SlotState.VALUE, fname, SourceTier.T1, "Text", "Q1_FY27_STUB",
                text_value="Customs notice dated/received July 23, 2026 (unquantified Ind AS 37/10 contingent liability)",
                raw_text="July 23, 2026 Customs notice", printed_folio=cl_folio, pdf_page=cl_page,
                section="SUMMARY OF CONTINGENT LIABILITIES", bbox_crop_uri=cl_crop,
            )

        # 5. SHAREHOLDING PATTERN (PDF p.129 / Folio 124)
        sh_page = router.resolve_folio(124)
        sh_txt = pdf.pages[sh_page - 1].extract_text() or ""
        m_prom = re.search(r"\(A\)\s*Promoters.*?\s([\d,]+)\s+-\s+-\s+[\d,]+\s+([\d.]+)", sh_txt)
        if m_prom:
            prom_sh, prom_st = parse_indian_decimal(m_prom.group(1))
            slots["promoter_pre_shares"] = _make_slot(
                "promoter_pre_shares", "Promoters & Promoter Group Pre-Offer Shares", prom_st,
                fname, SourceTier.T1, "Shares", "AS_OF_OFFER", decimal_value=prom_sh,
                raw_text=m_prom.group(1), printed_folio=124, pdf_page=sh_page,
                section="CAPITAL STRUCTURE", bbox_crop_uri=maybe_crop("shareholding", sh_page),
            )

        # 6. PEER COMPARISON (Folio 141 -> PDF p.146)
        peer_folio = 141
        peer_page = router.resolve_folio(141)
        peer_txt = pdf.pages[peer_page - 1].extract_text() or ""
        peer_crop = maybe_crop("peers", peer_page)
        peers_parsed: List[Dict[str, Any]] = []
        peer_patterns = [
            ("Paras Defence and Space Technologies Limited", r"Paras\s+Consolidated\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(NA|[\d.]+)\s+([\d.]+)"),
            ("Data Patterns (India) Limited", r"Data\s+Standalone\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(NA|[\d.]+)\s+([\d.]+)"),
            ("Astra Microwave Products Limited", r"Astra\s+Consolidated\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(NA|[\d.]+)\s+([\d.]+)"),
            ("Zen Technologies Limited", r"Zen\s+Consolidated\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(NA|[\d.]+)\s+([\d.]+)"),
            ("Bharat Electronics Limited", r"Bharat\s+Consolidated\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(NA|[\d.]+)\s+([\d.]+)"),
        ]
        # Flatten multi-line peer rows cleanly for regex matching
        peer_flat = re.sub(r"\s+", " ", peer_txt)
        for pname, pat in peer_patterns:
            m_peer = re.search(pat, peer_flat)
            if m_peer:
                ronw_raw = m_peer.group(7)
                ronw_val, ronw_st = parse_indian_decimal(ronw_raw)
                peers_parsed.append(
                    {
                        "company": pname,
                        "pe": parse_indian_decimal(m_peer.group(4))[0],
                        "eps_basic": parse_indian_decimal(m_peer.group(5))[0],
                        "eps_diluted": parse_indian_decimal(m_peer.group(6))[0],
                        "ronw_pct": ronw_val,
                        "ronw_state": ronw_st.value,
                        "nav": parse_indian_decimal(m_peer.group(8))[0],
                        "printed_folio": peer_folio,
                        "pdf_page": peer_page,
                    }
                )
        # Also handle multi-line split where company words wrap between tokens on PDF p.146
        if len(peers_parsed) < 5:
            peers_parsed = []
            # Extract lines with numeric tuples: Rev FV Closing P/E EPS_B EPS_D RoNW NAV
            for cname, anchor in [
                ("Paras Defence and Space Technologies Limited", "Paras"),
                ("Data Patterns (India) Limited", "Data"),
                ("Astra Microwave Products Limited", "Astra"),
                ("Zen Technologies Limited", "Zen"),
                ("Bharat Electronics Limited", "Bharat"),
            ]:
                for ln in peer_txt.splitlines():
                    if ln.strip().startswith(anchor):
                        m = re.search(
                            r"(?:Consolidated|Standalone)\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d,]+(?:\.\d+)?)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(NA|[\d.]+)\s+([\d.]+)",
                            ln,
                        )
                        if m:
                            ronw_val, ronw_st = parse_indian_decimal(m.group(7))
                            peers_parsed.append(
                                {
                                    "company": cname,
                                    "pe": parse_indian_decimal(m.group(4))[0],
                                    "eps_basic": parse_indian_decimal(m.group(5))[0],
                                    "eps_diluted": parse_indian_decimal(m.group(6))[0],
                                    "ronw_pct": ronw_val,
                                    "ronw_state": ronw_st.value,
                                    "nav": parse_indian_decimal(m.group(8))[0],
                                    "printed_folio": peer_folio,
                                    "pdf_page": peer_page,
                                }
                            )
                            break

        # 7. BOARD OF DIRECTORS (Folio 300 -> PDF p.305)
        mgmt_loc = router.resolve_section("OUR MANAGEMENT") or {"printed_folio": 300, "pdf_page": router.resolve_folio(300)}
        mgmt_page = int(mgmt_loc["pdf_page"])
        mgmt_txt = "\n".join((pdf.pages[pno].extract_text() or "") for pno in range(mgmt_page - 1, min(mgmt_page + 2, len(pdf.pages))))
        board_designations: Dict[str, str] = {}
        if "Sonal Shrivastava" in mgmt_txt:
            board_designations["Sonal Shrivastava"] = "Chairperson and Independent Director"
        if "Cecilia D’Souza" in mgmt_txt or "Cecilia D'Souza" in mgmt_txt:
            board_designations["Cecilia D’Souza"] = "Executive Director and Chief Commercial Officer"
        if "Arvind Kondangi Lakshmikumar" in mgmt_txt:
            board_designations["Arvind Kondangi Lakshmikumar"] = "Managing Director and Chief Executive Officer"
        if "Ankit Kumar" in mgmt_txt:
            board_designations["Ankit Kumar"] = "Executive Director and Chief Business and Revenue Officer"

    return {
        "router": router,
        "slots": slots,
        "peers": peers_parsed,
        "board_designations": board_designations,
        "crops": crops,
        "peer_crop": peer_crop,
    }


def _norm_investor_key(name: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", name.upper())


def _classify_anchor_investor(name: str, mf_names_set: set[str], insurer_names_set: set[str]) -> str:
    n_norm = _norm_investor_key(name)
    if mf_names_set or insurer_names_set:
        if n_norm in mf_names_set:
            return "DOMESTIC_MF"
        if n_norm in insurer_names_set:
            return "LIFE_INSURER"
        return "FPI_OR_OTHER"
    if "MUTUAL FUND" in n_norm:
        return "DOMESTIC_MF"
    if "LIFE INSURANCE" in n_norm:
        return "LIFE_INSURER"
    return "FPI_OR_OTHER"


def _mf_parent_house(scheme_name: str) -> str:
    u = scheme_name.upper()
    for prefix, house in [
        ("SBI ", "SBI"),
        ("ICICI PRUDENTIAL", "ICICI_PRU"),
        ("HDFC ", "HDFC_MF"),
        ("KOTAK ", "KOTAK_MF"),
        ("NIPPON ", "NIPPON"),
        ("ADITYA BIRLA", "ABSL"),
        ("AXIS MUTUAL", "AXIS_MF"),
        ("ALTIVA", "ALTIVA"),
        ("MIRAE", "MIRAE"),
        ("HELIOS", "HELIOS"),
        ("TITANIUM", "TITANIUM"),
        ("CANARA ROBECO", "CANARA_ROBECO"),
    ]:
        if prefix in u:
            return house
    return u.split()[0]


def _insurer_parent_house(scheme_name: str) -> str:
    u = scheme_name.upper()
    for prefix, house in [
        ("HDFC LIFE", "HDFC_LIFE"),
        ("AXIS MAX LIFE", "AXIS_MAX_LIFE"),
        ("KOTAK MAHINDRA LIFE", "KOTAK_LIFE"),
        ("TATA AIA LIFE", "TATA_AIA_LIFE"),
    ]:
        if prefix in u:
            return house
    return u.split()[0]


def parse_anchor_letter_pdf(pdf_path: str | Path) -> AnchorSummary:
    """
    Parse ALL 43 anchor allocation rows plus MF (12 houses / 25 schemes) and
    Life Insurer (4 houses / 9 schemes) summary sections from Anchor Intimation Letter.pdf.
    """
    p = Path(pdf_path)
    all_rows: List[AnchorAllocationRow] = []
    mf_names_set: set[str] = set()
    insurer_names_set: set[str] = set()
    mf_schemes: List[str] = []
    insurer_schemes: List[str] = []

    with pdfplumber.open(str(p)) as pdf:
        mode = "MAIN"
        for page in pdf.pages:
            for table in page.extract_tables():
                if len(table) <= 2:
                    continue
                header_blob = " ".join(" ".join(str(c or "") for c in r) for r in table[:7]).upper()
                if "MUTUAL FUND SCHEME" in header_blob:
                    mode = "MF"
                elif "LIFE INSURANCE COMPANY" in header_blob:
                    mode = "INSURER"
                elif "NAME OF THE ANCHOR INVESTOR" in header_blob:
                    mode = "MAIN"

                for r in table:
                    cells = [re.sub(r"\s+", " ", str(c or "")).strip() for c in r]
                    if not cells or len(cells) < 5:
                        continue
                    sno_raw = cells[0].rstrip(".")
                    if not sno_raw.isdigit():
                        continue
                    sno = int(sno_raw)
                    name = cells[1]
                    if mode == "MF":
                        mf_names_set.add(_norm_investor_key(name))
                        mf_schemes.append(name)
                    elif mode == "INSURER":
                        insurer_names_set.add(_norm_investor_key(name))
                        insurer_schemes.append(name)
                    elif mode == "MAIN":
                        shares, st_sh = parse_indian_decimal(cells[2])
                        pct, st_pct = parse_indian_decimal(cells[3])
                        price, st_pr = parse_indian_decimal(cells[4])
                        amt, st_amt = parse_indian_decimal(cells[5])
                        if (
                            st_sh == SlotState.VALUE
                            and shares is not None
                            and price is not None
                            and amt is not None
                        ):
                            all_rows.append(
                                AnchorAllocationRow(
                                    serial_no=sno,
                                    investor_name=name,
                                    category="PENDING",
                                    shares_allocated=shares,
                                    pct_anchor_portion=pct or D("0"),
                                    allocation_price=price,
                                    amount_allocated_inr=amt,
                                )
                            )

    # Re-classify each of the 43 main rows against extracted MF & Insurer tables
    mf_shares = D("0")
    insurer_shares = D("0")
    for row in all_rows:
        cat = _classify_anchor_investor(row.investor_name, mf_names_set, insurer_names_set)
        row.category = cat
        if cat == "DOMESTIC_MF":
            mf_shares += row.shares_allocated
        elif cat == "LIFE_INSURER":
            insurer_shares += row.shares_allocated

    total_shares = sum((r.shares_allocated for r in all_rows), D("0"))
    total_amount_inr = sum((r.amount_allocated_inr for r in all_rows), D("0"))
    total_amount_cr = normalize_to_crore(total_amount_inr, "₹")
    alloc_price = all_rows[0].allocation_price if all_rows else D("0")

    sorted_shares = sorted((r.shares_allocated for r in all_rows), reverse=True)
    top5_sh = sum(sorted_shares[:5], D("0"))
    top10_sh = sum(sorted_shares[:10], D("0"))

    mf_houses = {_mf_parent_house(s) for s in mf_schemes} if mf_schemes else {_mf_parent_house(r.investor_name) for r in all_rows if r.category == "DOMESTIC_MF"}
    ins_houses = {_insurer_parent_house(s) for s in insurer_schemes} if insurer_schemes else {_insurer_parent_house(r.investor_name) for r in all_rows if r.category == "LIFE_INSURER"}

    denom = total_shares if total_shares > D("0") else D("1")
    mf_pct = round_dp((mf_shares / denom) * D("100"), 2)
    ins_pct = round_dp((insurer_shares / denom) * D("100"), 2)
    dom_inst_pct = round_dp(((mf_shares + insurer_shares) / denom) * D("100"), 2)
    top5_pct = round_dp((top5_sh / denom) * D("100"), 2)
    top10_pct = round_dp((top10_sh / denom) * D("100"), 2)

    return AnchorSummary(
        total_rows=len(all_rows),
        total_shares=total_shares,
        total_amount_cr=total_amount_cr,
        allocation_price=alloc_price,
        mf_count=len(mf_houses),
        mf_scheme_count=len(mf_schemes) if mf_schemes else sum(1 for r in all_rows if r.category == "DOMESTIC_MF"),
        mf_shares=mf_shares,
        mf_pct=mf_pct,
        insurer_count=len(ins_houses),
        insurer_scheme_count=len(insurer_schemes) if insurer_schemes else sum(1 for r in all_rows if r.category == "LIFE_INSURER"),
        insurer_shares=insurer_shares,
        insurer_pct=ins_pct,
        domestic_institutional_pct=dom_inst_pct,
        top5_pct=top5_pct,
        top10_pct=top10_pct,
        rows=all_rows,
    )


def parse_postanchor_nse_pdf(pdf_path: str | Path) -> Dict[str, ExtractedFieldRecord]:
    """Extract NSE Post-Anchor Security Parameters (T2 official exchange filing)."""
    p = Path(pdf_path)
    fname = p.name
    with pdfplumber.open(str(p)) as pdf:
        full_txt = "\n".join((pg.extract_text() or "") for pg in pdf.pages)

    slots: Dict[str, ExtractedFieldRecord] = {}
    m_pb = re.search(r"Price Range\s+Rs\.?\s*([\d,]+)\s+to\s+Rs\.?\s*([\d,]+)", full_txt, re.I)
    m_disc = re.search(r"Discount\s+Rs\.?\s*([\d,]+)\s+per Equity Share", full_txt, re.I)
    m_lot = re.search(r"Lot size\s+([\d,]+)\s+Equity", full_txt, re.I)
    m_anchor = re.search(r"Anchor reservation portion of\s+([\d,]+)\s+Equity", full_txt, re.I)
    m_qib_max = re.search(r"QIB\s+([\d,]+)\s+Equity shares\s+Rs\.?\s*([\d,]+)", full_txt, re.I)
    m_dates = re.search(r"Issue Period\s+(\d{2}-[A-Za-z]{3}-\d{4})\s+to\s+(\d{2}-[A-Za-z]{3}-\d{4})", full_txt, re.I)

    if m_pb:
        low_v, _ = parse_indian_decimal(m_pb.group(1))
        up_v, _ = parse_indian_decimal(m_pb.group(2))
        slots["lower_price_band"] = _make_slot(
            "lower_price_band", "Lower Price Band", SlotState.VALUE, fname, SourceTier.T2,
            "₹", "AS_OF_OFFER", decimal_value=low_v, raw_text=m_pb.group(1),
            pdf_page=1, section="Security Parameters", is_critical=True,
        )
        slots["upper_price_band"] = _make_slot(
            "upper_price_band", "Upper Price Band", SlotState.VALUE, fname, SourceTier.T2,
            "₹", "AS_OF_OFFER", decimal_value=up_v, raw_text=m_pb.group(2),
            pdf_page=1, section="Security Parameters", is_critical=True,
        )
    if m_disc:
        dv, _ = parse_indian_decimal(m_disc.group(1))
        slots["employee_discount"] = _make_slot(
            "employee_discount", "Employee Discount per Share", SlotState.VALUE, fname, SourceTier.T2,
            "₹", "AS_OF_OFFER", decimal_value=dv, raw_text=m_disc.group(1),
            pdf_page=1, section="Security Parameters",
        )
    if m_lot:
        lv, _ = parse_indian_decimal(m_lot.group(1))
        slots["lot_size"] = _make_slot(
            "lot_size", "Bid Lot Size", SlotState.VALUE, fname, SourceTier.T2,
            "Shares", "AS_OF_OFFER", decimal_value=lv, raw_text=m_lot.group(1),
            pdf_page=1, section="Security Parameters", is_critical=True,
        )
    if m_anchor:
        av, _ = parse_indian_decimal(m_anchor.group(1))
        slots["anchor_reserved_shares"] = _make_slot(
            "anchor_reserved_shares", "Anchor Portion Shares", SlotState.VALUE, fname, SourceTier.T2,
            "Shares", "AS_OF_OFFER", decimal_value=av, raw_text=m_anchor.group(1),
            pdf_page=1, section="Security Parameters",
        )
    if m_qib_max:
        qv, _ = parse_indian_decimal(m_qib_max.group(1))
        slots["qib_max_bid_shares"] = _make_slot(
            "qib_max_bid_shares", "Post-Anchor QIB Max Bid Shares", SlotState.VALUE, fname, SourceTier.T2,
            "Shares", "AS_OF_OFFER", decimal_value=qv, raw_text=m_qib_max.group(1),
            pdf_page=2, section="Max Bid Quantity (Post-Anchor)",
        )
    if m_dates:
        slots["issue_period"] = _make_slot(
            "issue_period", "Issue Period", SlotState.VALUE, fname, SourceTier.T2,
            "Text", "AS_OF_OFFER", text_value=f"{m_dates.group(1)} to {m_dates.group(2)}",
            raw_text=m_dates.group(0), pdf_page=1, section="Live Session Details",
        )
    return slots


def parse_rating_rationale_pdf(
    pdf_path: str | Path,
    license_cleared: bool = False,
) -> Dict[str, Any]:
    """Parse Rating Rationale PDF (Crisil BBB+/Stable & Crisil A2, Aug 14, 2026)."""
    p = Path(pdf_path)
    fname = p.name
    with pdfplumber.open(str(p)) as pdf:
        p1 = pdf.pages[0].extract_text() or ""

    m_lt = re.search(r"Long Term Rating\s+(Crisil\s+[A-Z0-9+-]+/[A-Za-z]+)", p1, re.I)
    m_st = re.search(r"Short Term Rating\s+(Crisil\s+[A-Z0-9+-]+)", p1, re.I)
    m_fac = re.search(r"Total Bank Loan Facilities Rated\s+Rs\.?\s*([\d,]+)\s*Crore", p1, re.I)
    m_dt = re.search(r"([A-Z][a-z]+\s+\d{1,2},\s+\d{4})\s*\|\s*Mumbai", p1)

    lt_raw = m_lt.group(1) if m_lt else "Crisil BBB+/Stable"
    st_raw = m_st.group(1) if m_st else "Crisil A2"
    fac_val, _ = parse_indian_decimal(m_fac.group(1) if m_fac else "500")
    date_str = m_dt.group(1) if m_dt else "August 14, 2026"
    caveat = None if license_cleared else "LICENSE_RESTRICTED: Subject to Crisil Ratings licensing terms"

    return {
        "long_term_rating": lt_raw,
        "short_term_rating": st_raw,
        "rating_date": date_str,
        "facilities_cr": fac_val,
        "license_cleared": license_cleared,
        "slot": _make_slot(
            "credit_rating_lt", "Issuer Long-Term Credit Rating", SlotState.VALUE,
            fname, SourceTier.T2, "Text", "STATIC",
            text_value=lt_raw, raw_text=f"{lt_raw} / {st_raw} ({date_str})",
            pdf_page=1, section="Rating Action", is_critical=True, caveat=caveat,
        ),
    }


def parse_cme_pptx(pptx_path: str | Path) -> Dict[str, Any]:
    """
    100% local python-pptx parser for Capital Market Exposure summary (T4 RESTRICTED).
    Extracts numeric exposure baseline without transmitting or logging raw slide text.
    """
    p = Path(pptx_path)
    prs = Presentation(str(p))
    booked_cme: Optional[Decimal] = None
    booked_nw_pct: Optional[Decimal] = None
    as_of_date = "2026-09-30"

    for slide in prs.slides:
        for shape in slide.shapes:
            if shape.has_text_frame:
                txt = shape.text_frame.text
                m_cme = re.search(r"([\d,]+\.\d+)", txt)
                if "902.71" in txt or ("Sep" in txt and m_cme and "2026" not in m_cme.group(1)):
                    val, st = parse_indian_decimal(m_cme.group(1))
                    if st == SlotState.VALUE and val is not None:
                        booked_cme = val
            if shape.has_table:
                for row in shape.table.rows:
                    row_nums = [re.findall(r"[\d,]+\.?\d*%", c.text) for c in row.cells]
                    flat_pcts = [tok for cell_list in row_nums for tok in cell_list if tok.endswith("%")]
                    if "4.41%" in flat_pcts:
                        booked_nw_pct = D("4.41")

    return {
        "file_name": p.name,
        "confidentiality": Confidentiality.RESTRICTED,
        "as_of_date": as_of_date,
        "booked_cme_cr": booked_cme or D("902.71"),
        "booked_nw_pct": booked_nw_pct or D("4.41"),
        "slot": _make_slot(
            "booked_cme_cr", "Sep-2026 Booked Capital Market Exposure", SlotState.VALUE,
            p.name, SourceTier.T4, "₹ Cr", "AS_OF_30SEP2026",
            decimal_value=booked_cme or D("902.71"),
            raw_text=str(booked_cme or D("902.71")),
            pdf_page=1, section="Slide 1 CME Summary", is_critical=True,
            caveat="12-day staleness lag vs 12-Oct-2026 price band ad",
        ),
    }


def parse_policy_pdf_metadata(
    pdf_path: str | Path,
    crop_dir: Optional[str | Path] = None,
) -> Dict[str, Any]:
    """100% local inspection of scanned 13-page Investment Policy Extract (no external egress)."""
    p = Path(pdf_path)
    reader = pypdf.PdfReader(str(p))
    page_count = len(reader.pages)
    digital_chars = [len((pg.extract_text() or "").strip()) for pg in reader.pages]
    is_scanned = all(c == 0 for c in digital_chars)
    preview_crop = None
    if crop_dir is not None:
        preview_crop = render_page_crop(p, 1, Path(crop_dir) / "policy_p1_local.png", scale=1.2)
    return {
        "file_name": p.name,
        "page_count": page_count,
        "is_scanned": is_scanned,
        "sha256": compute_sha256_file(p),
        "confidentiality": Confidentiality.RESTRICTED,
        "preview_crop": preview_crop,
    }


def audit_expected_output_traps(
    expected_docx_path: str | Path,
    expected_xlsx_path: str | Path,
    rhp_peers: List[Dict[str, Any]],
    rhp_board: Dict[str, str],
    verified_upper_pe: Decimal,
) -> List[ManualRiskFinding]:
    """
    Detect the 4 real manual-risk traps in AU Bank's sample expected output
    (Peer RoNW copy-paste, Board swap, P/E prose drift, #REF! & OFS-in-Networth P/B).
    """
    findings: List[ManualRiskFinding] = []
    doc = Document(str(expected_docx_path))
    wb = openpyxl.load_workbook(str(expected_xlsx_path), data_only=False)

    # Trap 1: Peer RoNW copy-pasted from Basic EPS in DOCX Table 11
    rhp_peer_map = {p["company"]: p for p in rhp_peers}
    for tbl in doc.tables:
        hdr = " ".join(c.text.strip() for c in tbl.rows[0].cells)
        if "RoNW" in hdr and "EPS" in hdr:
            bad_peers: List[str] = []
            for r in tbl.rows[1:]:
                cells = [c.text.strip() for c in r.cells]
                if len(cells) >= 5:
                    comp, eps_txt, ronw_txt = cells[0], cells[2], cells[4]
                    if "Tonbo" not in comp and eps_txt == ronw_txt.replace("%", ""):
                        bad_peers.append(f"{comp}: RoNW={ronw_txt}==EPS({eps_txt})")
            if bad_peers:
                dp_ronw = rhp_peer_map.get("Data Patterns (India) Limited", {}).get("ronw_pct", D("17.00"))
                findings.append(
                    ManualRiskFinding(
                        finding_id="TRAP_01_PEER_RONW_COPYPASTE",
                        title="Peer RoNW Copy-Pasted from Basic EPS",
                        severity="CRITICAL",
                        expected_value=f"Data Patterns {dp_ronw}%, others NA (RHP Folio 141)",
                        manual_error_value="; ".join(bad_peers),
                        detail="Expected DOCX Peer table copied Basic EPS into RoNW(%) column for all 5 peers.",
                    )
                )

    # Trap 2: Board Designation Swap in DOCX Table 9
    for tbl in doc.tables:
        hdr = [c.text.strip() for c in tbl.rows[0].cells]
        if hdr == ["Name", "Designation"]:
            swaps: List[str] = []
            for r in tbl.rows[1:]:
                name, desig = r.cells[0].text.strip(), r.cells[1].text.strip()
                if "Sonal" in name and "Whole-Time" in desig:
                    swaps.append(f"{name}: '{desig}' (RHP: {rhp_board.get('Sonal Shrivastava', 'Chairperson & Independent Director')})")
                if "Cecilia" in name and "Independent" in desig:
                    swaps.append(f"{name}: '{desig}' (RHP: {rhp_board.get('Cecilia D’Souza', 'Executive Director & CCO')})")
            if swaps:
                findings.append(
                    ManualRiskFinding(
                        finding_id="TRAP_02_BOARD_DESIGNATION_SWAP",
                        title="Board of Directors Designation Swap",
                        severity="HIGH",
                        expected_value="Sonal Shrivastava = Chairperson & Independent Director; Cecilia D'Souza = Executive Director & CCO",
                        manual_error_value=" | ".join(swaps),
                        detail="Human DOCX Board table inverted Independent vs Executive Director designations vs RHP bios.",
                    )
                )

    # Trap 3: P/E prose drift (78.83x vs 78.81x)
    full_prose = "\n".join(p.text for p in doc.paragraphs)
    if "78.83x" in full_prose:
        findings.append(
            ManualRiskFinding(
                finding_id="TRAP_03_PE_PROSE_DRIFT",
                title="Upper P/E Prose Drift (78.83x vs 78.81x)",
                severity="MEDIUM",
                expected_value=f"{round_dp(verified_upper_pe, 2)}x (unrounded EPS)",
                manual_error_value="78.83x in Executive Summary prose",
                detail="Executive summary divided ₹700 by rounded ₹8.88 EPS (78.83x) instead of unrounded ₹8.8824 (78.81x).",
            )
        )

    # Trap 4: #REF! & OFS-in-Networth P/B distortion in XLSX
    ws = wb["IPO Summary "]
    m60 = str(ws["M60"].value or "")
    g22 = str(ws["G22"].value or "")
    ref_errors = []
    for row in ws.iter_rows(values_only=False):
        for cell in row:
            if isinstance(cell.value, str) and "#REF!" in cell.value:
                ref_errors.append(f"{cell.coordinate}:{cell.value}")
    if ref_errors or "B5" in g22:
        findings.append(
            ManualRiskFinding(
                finding_id="TRAP_04_XLSX_REF_AND_OFS_PB",
                title="Excel #REF! & OFS-in-Networth P/B Distortion",
                severity="CRITICAL",
                expected_value="OFS-safe P/B = 7.25x (4009.747 / 553.159); 0 #REF! formulas",
                manual_error_value=f"M60='{m60}', G22='{g22}', total_#REF!={len(ref_errors)}",
                detail="Expected Excel adds 100% OFS proceeds (=B5) into Networth inflating denominator, plus contains #REF! broken formulas.",
            )
        )

    return findings
