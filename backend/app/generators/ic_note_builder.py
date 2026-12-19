"""Board-Ready 10-Section Word (.docx) IC Note Generator with Provenance Tags, NumericLinter Gate & EgressGuard."""

from __future__ import annotations

import json
import os
import urllib.request
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor

from backend.veridesk_core.db import EgressGuard, VeriDeskDB
from backend.veridesk_core.engine import NumericLinter
from backend.veridesk_core.schema import (
    AnchorSummary,
    AuditAction,
    CalculatedMetricRecord,
    ComplianceStatus,
    ComplianceTestRecord,
    Confidentiality,
    ConflictRecord,
    D,
    DealProfile,
    DocumentRegistryRecord,
    ExtractedFieldRecord,
    ManualRiskFinding,
    SlotState,
    round_dp,
)

# Institutional Palette
RGB_NAVY = RGBColor(0x1A, 0x1B, 0x3A)
RGB_PLUM = RGBColor(0x5B, 0x2C, 0x6F)
RGB_BLUE_TAG = RGBColor(0x1D, 0x4E, 0xD8)
RGB_SLATE_TAG = RGBColor(0x33, 0x41, 0x55)
RGB_AMBER_TAG = RGBColor(0xB4, 0x53, 0x09)
RGB_RED_BLOCK = RGBColor(0xB9, 0x1C, 0x1C)
RGB_GREEN = RGBColor(0x16, 0x65, 0x34)
RGB_BODY = RGBColor(0x0F, 0x17, 0x2A)
RGB_MUTED = RGBColor(0x47, 0x55, 0x69)

HEX_NAVY = "1A1B3A"
HEX_PLUM = "5B2C6F"
HEX_ZEBRA = "F8FAFC"
HEX_RED_BG = "FEE2E2"
HEX_RED_BORDER = "DC2626"
HEX_BLUE_BG = "EFF6FF"
HEX_AMBER_BG = "FFFBEB"
HEX_GREEN_BG = "DCFCE7"

MANDATORY_SECTION_TITLES: List[str] = [
    "1. Executive Summary",
    "2. Company and Industry Profile",
    "3. Issue Details",
    "4. Financial Analysis",
    "5. Competitive Strengths",
    "6. Key Risks & Contingent Liabilities",
    "7. Valuation & Peer Comparison",
    "8. Anchor Book Assessment",
    "9. Policy Compliance & Exposure Limits Status",
    "10. Recommendation & Governance Sign-Off",
]


class NumericLinterExportError(ValueError):
    """Raised when any AI narrative block fails NumericLinter pre-save verification."""


def _set_cell_bg(cell: Any, hex_color: str) -> None:
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def _set_cell_margins(cell: Any, top: int = 80, bottom: int = 80, left: int = 120, right: int = 120) -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for edge, val in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
        node = OxmlElement(f"w:{edge}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def _set_table_borders(table: Any, color: str = "CBD5E1", sz: str = "4") -> None:
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:right w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:insideH w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:insideV w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f"</w:tblBorders>"
    )
    tblPr.append(borders)


def _add_styled_table(
    doc: Document,
    headers: List[str],
    rows: List[List[str]],
    header_hex: str = HEX_NAVY,
) -> Any:
    tbl = doc.add_table(rows=1 + len(rows), cols=len(headers))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    _set_table_borders(tbl)

    for col_idx, htext in enumerate(headers):
        cell = tbl.rows[0].cells[col_idx]
        _set_cell_bg(cell, header_hex)
        _set_cell_margins(cell)
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(2)
        run = p.add_run(htext)
        run.bold = True
        run.font.name = "Calibri"
        run.font.size = Pt(9)
        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)

    for r_idx, row_vals in enumerate(rows):
        for col_idx, val in enumerate(row_vals):
            cell = tbl.rows[r_idx + 1].cells[col_idx]
            if r_idx % 2 == 1:
                _set_cell_bg(cell, HEX_ZEBRA)
            _set_cell_margins(cell)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(1)
            p.paragraph_format.space_after = Pt(1)
            run = p.add_run(str(val))
            run.font.name = "Calibri"
            run.font.size = Pt(8.5)
            s_val = str(val).strip()
            if s_val in {"PASS", "OPEN", "RESOLVED"}:
                run.bold = True
                run.font.color.rgb = RGB_GREEN
            elif s_val in {"CONDITIONAL", "MANUAL_REVIEW"}:
                run.bold = True
                run.font.color.rgb = RGB_AMBER_TAG
            elif s_val in {"FAIL", "HARD_BLOCK"}:
                run.bold = True
                run.font.color.rgb = RGB_RED_BLOCK
            else:
                run.font.color.rgb = RGB_BODY

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(2)
    spacer.paragraph_format.space_after = Pt(4)
    return tbl


def _add_section_heading(doc: Document, title: str) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    pPr = p._p.get_or_add_pPr()
    pBdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'<w:bottom w:val="single" w:sz="8" w:space="2" w:color="{HEX_PLUM}"/>'
        f"</w:pBdr>"
    )
    pPr.append(pBdr)
    run = p.add_run(title)
    run.bold = True
    run.font.name = "Calibri"
    run.font.size = Pt(13)
    run.font.color.rgb = RGB_NAVY


def _add_tagged_block(doc: Document, tag_kind: str, tag_label: str, body: str) -> None:
    """
    Visually separate every block with color-coded provenance tags:
      - FACT: Blue   [EXTRACTED FACT | Source, p.X]
      - CALC: Slate  [SYSTEM CALCULATION | Formula]
      - AI:   Amber  [AI NARRATIVE | Linter PASS]
      - BLOCK: Red   [AUTOMATED CONCLUSION BLOCKED | HARD_BLOCK]
    """
    color_map = {
        "FACT": RGB_BLUE_TAG,
        "CALC": RGB_SLATE_TAG,
        "AI": RGB_AMBER_TAG,
        "BLOCK": RGB_RED_BLOCK,
    }
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(4)
    r_tag = p.add_run(f"[{tag_label}] ")
    r_tag.bold = True
    r_tag.font.name = "Calibri"
    r_tag.font.size = Pt(9.5)
    r_tag.font.color.rgb = color_map.get(tag_kind, RGB_SLATE_TAG)

    r_body = p.add_run(body)
    r_body.font.name = "Calibri"
    r_body.font.size = Pt(10)
    r_body.font.color.rgb = RGB_BODY


def _slot_disp(slots: Dict[str, ExtractedFieldRecord], key: str, prefix: str = "", suffix: str = "") -> str:
    rec = slots.get(key)
    if rec is None:
        return "NOT_FOUND"
    if rec.state == SlotState.VALUE:
        core = str(rec.decimal_value) if rec.decimal_value is not None else (rec.text_value or rec.raw_text)
        return f"{prefix}{core}{suffix}"
    return rec.state.value


def _slot_cite(slots: Dict[str, ExtractedFieldRecord], key: str) -> str:
    rec = slots.get(key)
    if rec is None:
        return "Filing Pending"
    if rec.printed_folio:
        return f"{rec.source_file}, Folio {rec.printed_folio} (p.{rec.pdf_page})"
    if rec.pdf_page:
        return f"{rec.source_file}, p.{rec.pdf_page}"
    return rec.source_file


def _metric_disp(metrics: Dict[str, CalculatedMetricRecord], key: str) -> str:
    m = metrics.get(key)
    return m.display_value if m else "NOT_COMPUTED"


def _extend_allowed_for_doc(
    allowed: Set[str],
    deal_bundle: Dict[str, Any],
) -> Set[str]:
    out = set(allowed)
    # Add verified peer figures & board/doc years cleanly if present
    for peer in deal_bundle.get("peers", []):
        for k in ("pe", "eps_basic", "eps_diluted", "ronw_pct", "nav", "printed_folio", "pdf_page"):
            val = peer.get(k)
            if val is not None:
                s = str(val)
                out.add(s)
                if "." in s:
                    out.add(s.rstrip("0").rstrip("."))
    for docrec in deal_bundle.get("docs", []):
        for part in str(docrec.version_or_date).replace("-", " ").split():
            if part.isdigit():
                out.add(part)
                out.add(str(int(part)))
        out.add(str(docrec.page_count))
        out.add(str(docrec.toc_page_offset))
    for k in ("proposed_bid_cr", "treps_rate_pct", "fd_rate_pct", "expected_listing_gain_pct"):
        if k in deal_bundle.get("bid_params", {}):
            s = str(deal_bundle["bid_params"][k])
            out.add(s)
            if "." in s:
                out.add(s.rstrip("0").rstrip("."))
    return out


def _optional_llm_enhance_public_narrative(
    section_title: str,
    fallback_prose: str,
    docs: List[DocumentRegistryRecord],
    public_context: Dict[str, Any],
    allowed_numbers: Set[str],
    db: Optional[VeriDeskDB] = None,
) -> str:
    """
    Optional OpenRouter/Groq narrative polish strictly on PUBLIC/masked slots.
    Always passes `EgressGuard.assert_egress_allowed` over PUBLIC-only docs and
    post-checks with `NumericLinter.lint()`, falling back deterministically if disabled or rejected.
    """
    if os.environ.get("VERIDESK_ENABLE_LLM_NARRATIVE", "0") != "1":
        return fallback_prose

    openrouter_key = os.environ.get("OPENROUTER_API_KEY")
    groq_key = os.environ.get("GROQ_API_KEY")
    if not openrouter_key and not groq_key:
        return fallback_prose

    # Strictly filter to PUBLIC docs ONLY; never touch INTERNAL/CONFIDENTIAL/RESTRICTED docs
    public_docs = [d for d in docs if d.confidentiality == Confidentiality.PUBLIC]
    endpoint = (
        "https://openrouter.ai/api/v1/chat/completions"
        if openrouter_key
        else "https://api.groq.com/openai/v1/chat/completions"
    )
    api_key = openrouter_key or groq_key
    model_name = (
        os.environ.get("OPENROUTER_MODEL", "meta-llama/llama-3.3-70b-instruct:free")
        if openrouter_key
        else os.environ.get("GROQ_MODEL", "llama-3.3-70b-versatile")
    )

    # Firewall 2 EgressGuard check
    EgressGuard.assert_egress_allowed(public_docs, endpoint, db=db, actor="ICNoteLLMComposer")

    prompt_payload = {
        "section": section_title,
        "instruction": "Rewrite the verified institutional IPO note paragraph cleanly using ONLY the exact numbers provided. Do not add any new numbers.",
        "verified_public_context": public_context,
        "draft": fallback_prose,
    }
    body = json.dumps(
        {
            "model": model_name,
            "temperature": 0.1,
            "max_tokens": 260,
            "messages": [
                {"role": "system", "content": "You are a conservative institutional DCM analyst. Never invent or alter any number."},
                {"role": "user", "content": json.dumps(prompt_payload)},
            ],
        }
    ).encode("utf-8")

    try:
        req = urllib.request.Request(
            endpoint,
            data=body,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            parsed = json.loads(resp.read().decode("utf-8"))
        candidate = parsed["choices"][0]["message"]["content"].strip()
        ok, _ = NumericLinter.lint(candidate, allowed_numbers)
        if ok and candidate:
            return candidate
    except Exception:
        pass
    return fallback_prose


def generate_ic_note_docx(
    deal_bundle: Dict[str, Any],
    out_path: str | Path,
    db: Optional[VeriDeskDB] = None,
    use_llm: bool = False,
    narrative_overrides: Optional[Dict[int, str]] = None,
) -> Path:
    """
    Generate a board-ready 10-section `.docx` IC Note with color-coded Fact/Calc/AI tags,
    strict `NumericLinter.lint()` pre-save enforcement, and HARD_BLOCK conclusion suppression.
    """
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    slots: Dict[str, ExtractedFieldRecord] = deal_bundle["slots"]
    metrics: Dict[str, CalculatedMetricRecord] = deal_bundle["metrics"]
    checks: List[ComplianceTestRecord] = deal_bundle["policy"]["checks"]
    hard_block: bool = bool(deal_bundle["policy"]["hard_block"])
    hard_block_reasons: List[str] = list(deal_bundle["policy"]["hard_block_reasons"])
    conflicts: List[ConflictRecord] = deal_bundle.get("conflicts", [])
    docs: List[DocumentRegistryRecord] = deal_bundle.get("docs", [])
    anchor: Optional[AnchorSummary] = deal_bundle.get("anchor")
    peers: List[Dict[str, Any]] = deal_bundle.get("peers", [])
    board_designations: Dict[str, str] = deal_bundle.get("board_designations", {})
    sensitivity_table: List[Dict[str, Any]] = deal_bundle.get("sensitivity_table", [])
    gmp_info: Optional[Dict[str, Any]] = deal_bundle.get("gmp_info")
    deal_profile = str(deal_bundle.get("deal_profile", DealProfile.MAINBOARD.value))
    deal_id = str(deal_bundle.get("deal_id", "DEAL"))
    calc_version = int(deal_bundle.get("calc_version", 1))
    chain_head = str(deal_bundle.get("audit_chain_head", "0" * 64))

    base_allowed = NumericLinter.build_allowed_number_set(slots, metrics, checks, anchor, sensitivity_table)
    allowed = _extend_allowed_for_doc(base_allowed, deal_bundle)
    if anchor is not None:
        for _ac in (anchor.total_rows, anchor.mf_count, anchor.mf_scheme_count, anchor.insurer_count, anchor.insurer_scheme_count):
            allowed.add(str(_ac))

    issuer = _slot_disp(slots, "issuer_name")
    symbol = _slot_disp(slots, "symbol") if "symbol" in slots else deal_id
    exchange = _slot_disp(slots, "listing_exchange") if "listing_exchange" in slots else "NSE / BSE"
    sector = _slot_disp(slots, "sector") if "sector" in slots else "Public Equity Issuance"
    issue_period = _slot_disp(slots, "issue_period") if "issue_period" in slots else "Per RHP"
    bid_params = deal_bundle.get("bid_params", {})
    proposed_bid = str(bid_params.get("proposed_bid_cr", "0.00"))

    doc = Document()
    for sec in doc.sections:
        sec.top_margin = Inches(0.65)
        sec.bottom_margin = Inches(0.65)
        sec.left_margin = Inches(0.7)
        sec.right_margin = Inches(0.7)

    # Cover Header Banner
    title_p = doc.add_paragraph()
    title_p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    title_p.paragraph_format.space_after = Pt(2)
    t_run = title_p.add_run(f"INVESTMENT COMMITTEE APPRAISAL NOTE — {issuer.upper()}")
    t_run.bold = True
    t_run.font.name = "Calibri"
    t_run.font.size = Pt(16)
    t_run.font.color.rgb = RGB_NAVY

    sub_p = doc.add_paragraph()
    sub_p.paragraph_format.space_after = Pt(8)
    s_run = sub_p.add_run(
        f"Deal ID: {deal_id}  |  Profile: {deal_profile}  |  Calc Version: v{calc_version}  |  "
        f"Conclusion Gate: {'HARD_BLOCK ACTIVE' if hard_block else 'OPEN — DRAFT FOR HUMAN IC APPROVAL ONLY'}"
    )
    s_run.bold = True
    s_run.font.name = "Calibri"
    s_run.font.size = Pt(9.5)
    s_run.font.color.rgb = RGB_RED_BLOCK if hard_block else RGB_PLUM

    public_summary_ctx = {
        "issuer": issuer,
        "deal_profile": deal_profile,
        "gross_issue_size": _metric_disp(metrics, "gross_issue_size_cr"),
        "post_issue_mcap": _metric_disp(metrics, "post_issue_mc_upper_cr"),
        "upper_pe": _metric_disp(metrics, "upper_pe_fy26"),
        "ev_ebitda": _metric_disp(metrics, "ev_ebitda_fy26"),
    }

    def _compose_and_lint(sec_idx: int, sec_title: str, default_text: str) -> str:
        candidate = (narrative_overrides or {}).get(sec_idx)
        if candidate is None:
            candidate = default_text
            if use_llm:
                candidate = _optional_llm_enhance_public_narrative(
                    sec_title, default_text, docs, public_summary_ctx, allowed, db=db
                )
        ok, viols = NumericLinter.lint(candidate, allowed)
        if not ok:
            if db is not None:
                db.append_audit_event(
                    actor="NumericLinterGate",
                    action=AuditAction.LINT_CHECK,
                    target_id=f"DOCX_SEC_{sec_idx}",
                    page_or_section=sec_title,
                    after_value="EXPORT_REFUSED",
                    reason="; ".join(viols),
                    version=calc_version,
                )
            raise NumericLinterExportError(
                f"NumericLinter refused DOCX export in Section {sec_idx} ({sec_title}): {'; '.join(viols)}"
            )
        return candidate

    # =========================================================================
    # 1. Executive Summary
    # =========================================================================
    _add_section_heading(doc, MANDATORY_SECTION_TITLES[0])
    meta_rows = [
        ["Issuer / Symbol", f"{issuer} ({symbol})", "Listing Platform / Exchange", f"{deal_profile} ({exchange})"],
        ["Issue Price Band", f"₹{_slot_disp(slots, 'lower_price_band')} – ₹{_slot_disp(slots, 'upper_price_band')}", "Face Value / Lot Size", f"₹{_slot_disp(slots, 'face_value')} / {_slot_disp(slots, 'lot_size')} shares"],
        ["Fresh Issue / OFS Shares", f"{_slot_disp(slots, 'fresh_issue_shares')} / {_slot_disp(slots, 'ofs_shares')}", "Gross Issue Size (Upper)", _metric_disp(metrics, "gross_issue_size_cr")],
        ["Net Issue Size (Upper)", _metric_disp(metrics, "net_issue_size_cr"), "Post-Issue Market Cap", _metric_disp(metrics, "post_issue_mc_upper_cr")],
        ["FY26 Upper P/E / EV-EBITDA", f"{_metric_disp(metrics, 'upper_pe_fy26')} / {_metric_disp(metrics, 'ev_ebitda_fy26')}", "OFS-Safe P/B (FY26)", _metric_disp(metrics, "ofs_safe_pb_fy26")],
        ["Credit Rating", _slot_disp(slots, "credit_rating_lt"), "Issue Period", issue_period],
        ["Proposed Bid Sizing", f"₹{proposed_bid} Cr ({_metric_disp(metrics, 'proposed_bid_lots')})", "5% Stop-Loss Trigger", _metric_disp(metrics, "stop_loss_trigger_price")],
        ["Conclusion Gate Status", "HARD_BLOCK (SUPPRESSED)" if hard_block else "OPEN (DRAFT ONLY)", "Audit Chain Head", chain_head[:16] + "..."],
    ]
    _add_styled_table(doc, ["Metadata Field", "Value", "Metadata Field", "Value"], meta_rows)

    _add_tagged_block(
        doc, "FACT", f"EXTRACTED FACT | {_slot_cite(slots, 'ofs_shares')}",
        f"{issuer} proposes an initial public offering with Fresh Issue {_slot_disp(slots, 'fresh_issue_shares')} and OFS {_slot_disp(slots, 'ofs_shares')} shares at ₹{_slot_disp(slots, 'lower_price_band')}–₹{_slot_disp(slots, 'upper_price_band')} per share."
    )
    _add_tagged_block(
        doc, "CALC", "SYSTEM CALCULATION | DecimalDAG (28-digit)",
        f"Gross Issue Size {_metric_disp(metrics, 'gross_issue_size_cr')}, Net Issue Size {_metric_disp(metrics, 'net_issue_size_cr')}, Post-Issue Market Cap {_metric_disp(metrics, 'post_issue_mc_upper_cr')}, Free Float {_metric_disp(metrics, 'post_issue_free_float_pct')}, FY26 Upper P/E {_metric_disp(metrics, 'upper_pe_fy26')}."
    )
    ai_1 = _compose_and_lint(
        1, MANDATORY_SECTION_TITLES[0],
        f"Transaction appraisal for {issuer} under the {deal_profile} framework yields an implied upper-band market capitalisation of {_metric_disp(metrics, 'post_issue_mc_upper_cr')} and FY26 Upper P/E of {_metric_disp(metrics, 'upper_pe_fy26')}. Automated gate status is {'HARD_BLOCK' if hard_block else 'OPEN'}."
    )
    _add_tagged_block(doc, "AI", "AI NARRATIVE | Linter PASS", ai_1)

    # =========================================================================
    # 2. Company and Industry Profile
    # =========================================================================
    _add_section_heading(doc, MANDATORY_SECTION_TITLES[1])
    _add_tagged_block(
        doc, "FACT", f"EXTRACTED FACT | {_slot_cite(slots, 'issuer_name')}",
        f"{issuer} operates in {sector} with pre-issue paid-up share capital of {_slot_disp(slots, 'pre_issue_shares')} equity shares of face value ₹{_slot_disp(slots, 'face_value')} each."
    )
    if board_designations:
        b_rows = [[name, role, "Verified vs T1 RHP Management Bios"] for name, role in board_designations.items()]
        _add_styled_table(doc, ["Director / KMP Name", "Verified RHP Designation", "Governance Verification"], b_rows)
    ai_2 = _compose_and_lint(
        2, MANDATORY_SECTION_TITLES[1],
        f"Operating within {sector}, {issuer} recorded FY26 Revenue from Operations of ₹{_slot_disp(slots, 'fy26_revenue_cr')} Cr against FY24 Revenue of ₹{_slot_disp(slots, 'fy24_revenue_cr')} Cr."
    )
    _add_tagged_block(doc, "AI", "AI NARRATIVE | Linter PASS", ai_2)

    # =========================================================================
    # 3. Issue Details
    # =========================================================================
    _add_section_heading(doc, MANDATORY_SECTION_TITLES[2])
    issue_rows = [
        ["Fresh Issue Shares", _slot_disp(slots, "fresh_issue_shares"), _slot_cite(slots, "fresh_issue_shares")],
        ["Offer for Sale (OFS) Shares", _slot_disp(slots, "ofs_shares"), _slot_cite(slots, "ofs_shares")],
        ["Gross Offer Shares", _metric_disp(metrics, "gross_offer_shares"), "DecimalDAG: Fresh + OFS"],
        ["Employee Reservation Shares", _slot_disp(slots, "employee_reservation_shares"), _slot_cite(slots, "employee_reservation_shares")],
        ["Employee Discount", f"₹{_slot_disp(slots, 'employee_discount')}/sh ({_metric_disp(metrics, 'employee_discount_cr')})", _slot_cite(slots, "employee_discount")],
        ["Market Maker Reservation", _slot_disp(slots, "market_maker_shares") if "market_maker_shares" in slots else "NOT_APPLICABLE", _slot_cite(slots, "market_maker_shares") if "market_maker_shares" in slots else "Mainboard Profile"],
        ["Net Issue Size (Upper Band)", _metric_disp(metrics, "net_issue_size_cr"), "Accounting Drift: " + _metric_disp(metrics, "issue_size_identity_drift_cr")],
        ["Net Proceeds to Issuer", _slot_disp(slots, "net_proceeds_cr") if "net_proceeds_cr" in slots else _metric_disp(metrics, "gross_issue_size_cr"), _slot_cite(slots, "net_proceeds_cr") if "net_proceeds_cr" in slots else "Fresh Proceeds"],
    ]
    _add_styled_table(doc, ["Offer Parameter", "Value", "Source / Formula"], issue_rows)
    _add_tagged_block(
        doc, "CALC", "SYSTEM CALCULATION | Nil-Safe Issue Identity",
        f"Gross Issue Size {_metric_disp(metrics, 'gross_issue_size_cr')} less Employee Discount {_metric_disp(metrics, 'employee_discount_cr')} equals Net Issue Size {_metric_disp(metrics, 'net_issue_size_cr')} with accounting drift {_metric_disp(metrics, 'issue_size_identity_drift_cr')}."
    )
    ai_3 = _compose_and_lint(
        3, MANDATORY_SECTION_TITLES[2],
        f"At the upper band of ₹{_slot_disp(slots, 'upper_price_band')} per share and lot size of {_slot_disp(slots, 'lot_size')} shares, post-issue free float stands at {_metric_disp(metrics, 'post_issue_free_float_pct')} across {_slot_disp(slots, 'post_issue_shares')} post-issue shares."
    )
    _add_tagged_block(doc, "AI", "AI NARRATIVE | Linter PASS", ai_3)

    # =========================================================================
    # 4. Financial Analysis
    # =========================================================================
    _add_section_heading(doc, MANDATORY_SECTION_TITLES[3])
    has_stub = any(k.startswith("q1_fy27_") for k in slots)
    fin_headers = ["Financial Metric (₹ Cr / % / Days)", "FY24", "FY25", "FY26"] + (["Q1 FY27 (3M Stub)"] if has_stub else [])
    fin_specs = [
        ("Revenue from Operations", "revenue_cr"),
        ("Total Income", "total_income_cr"),
        ("EBITDA", "ebitda_cr"),
        ("Restated PAT", "pat_cr"),
        ("Net Worth (Total Equity)", "networth_cr"),
        ("Short-Term Debt", "st_debt_cr"),
        ("Long-Term Debt", "lt_debt_cr"),
        ("Cash & Bank Balances", "cash_cr"),
        ("Operating Cash Flow (OCF)", "ocf_cr"),
        ("Working Capital Days", "wc_days"),
    ]
    fin_rows: List[List[str]] = []
    for label, suffix in fin_specs:
        row_vals = [label, _slot_disp(slots, f"fy24_{suffix}"), _slot_disp(slots, f"fy25_{suffix}"), _slot_disp(slots, f"fy26_{suffix}")]
        if has_stub:
            row_vals.append(_slot_disp(slots, f"q1_fy27_{suffix}"))
        fin_rows.append(row_vals)
    _add_styled_table(doc, fin_headers, fin_rows)

    _add_tagged_block(
        doc, "CALC", "SYSTEM CALCULATION | Dual PAT Margin & Cash Flow Guard",
        f"FY26 EBITDA Margin {_metric_disp(metrics, 'fy26_ebitda_margin_pct')}. Dual PAT Margin Definition Disclosure: Standard PAT/Revenue = {_metric_disp(metrics, 'fy26_pat_margin_rev_pct')} vs RHP Note 8 PAT/Total Income = {_metric_disp(metrics, 'fy26_pat_margin_tot_inc_pct')}. "
        + (f"Stub Guard: Q1 FY27 PAT ₹{_slot_disp(slots, 'q1_fy27_pat_cr')} Cr and WC Days {_slot_disp(slots, 'q1_fy27_wc_days')} block stub P/E ({_metric_disp(metrics, 'q1_fy27_stub_pe')})." if has_stub else "Annual FY24–FY26 periods audited without stub distortion.")
    )
    neg_streak = _metric_disp(metrics, "negative_ocf_streak") if "negative_ocf_streak" in metrics else "no negative OCF streak detected"
    ai_4_synth = (
        f"Earnings remained positive across FY24–FY26, while operating cash conversion weakened alongside Working Capital Days stretching from {_slot_disp(slots, 'fy24_wc_days')} to {_slot_disp(slots, 'fy26_wc_days')} (and {_slot_disp(slots, 'q1_fy27_wc_days')} in Q1 FY27 stub); receivable realization warrants tight post-listing tracking. "
        if has_stub
        else f"Audited financials show consistent operating cash generation (FY26 OCF ₹{_slot_disp(slots, 'fy26_ocf_cr')} Cr) without stub-period distortion. "
    )
    ai_4 = _compose_and_lint(
        4, MANDATORY_SECTION_TITLES[3],
        f"Restated PAT moved from ₹{_slot_disp(slots, 'fy24_pat_cr')} Cr (FY24) to ₹{_slot_disp(slots, 'fy25_pat_cr')} Cr (FY25) and ₹{_slot_disp(slots, 'fy26_pat_cr')} Cr (FY26), with FY26 Net Worth at ₹{_slot_disp(slots, 'fy26_networth_cr')} Cr and Debt-to-Equity at {_metric_disp(metrics, 'debt_to_equity_fy26')}. "
        + ai_4_synth
        + f"Operating Cash Flow streak status: {neg_streak}."
    )
    _add_tagged_block(doc, "AI", "AI NARRATIVE | Linter PASS", ai_4)

    # =========================================================================
    # 5. Competitive Strengths
    # =========================================================================
    _add_section_heading(doc, MANDATORY_SECTION_TITLES[4])
    _add_tagged_block(
        doc, "FACT", f"EXTRACTED FACT | {_slot_cite(slots, 'credit_rating_lt')}",
        f"Issuer holds credit rating {_slot_disp(slots, 'credit_rating_lt')}, FY26 Cash & Bank balances of ₹{_slot_disp(slots, 'fy26_cash_cr')} Cr, and FY26 EBITDA of ₹{_slot_disp(slots, 'fy26_ebitda_cr')} Cr ({_metric_disp(metrics, 'fy26_ebitda_margin_pct')} margin)."
    )
    ai_5 = _compose_and_lint(
        5, MANDATORY_SECTION_TITLES[4],
        f"Key financial strengths include consistent audited profitability across FY24–FY26 (PAT ₹{_slot_disp(slots, 'fy24_pat_cr')} Cr, ₹{_slot_disp(slots, 'fy25_pat_cr')} Cr, and ₹{_slot_disp(slots, 'fy26_pat_cr')} Cr) and conservative FY26 leverage of {_metric_disp(metrics, 'debt_to_equity_fy26')}."
    )
    _add_tagged_block(doc, "AI", "AI NARRATIVE | Linter PASS", ai_5)

    # =========================================================================
    # 6. Key Risks & Contingent Liabilities
    # =========================================================================
    _add_section_heading(doc, MANDATORY_SECTION_TITLES[5])
    cont_rows: List[List[str]] = []
    if "contingent_bg_cr" in slots:
        cont_rows.append(["Bank Guarantees Outstanding", f"₹{_slot_disp(slots, 'contingent_bg_cr')} Cr", _slot_cite(slots, "contingent_bg_cr")])
    if "contingent_gst_cr" in slots:
        cont_rows.append(["GST Litigations (J&K HC / CGST Appeal)", f"₹{_slot_disp(slots, 'contingent_gst_cr')} Cr", _slot_cite(slots, "contingent_gst_cr")])
    if "contingent_customs_notice" in slots:
        cont_rows.append(["Customs Authorities Notice", _slot_disp(slots, "contingent_customs_notice"), _slot_cite(slots, "contingent_customs_notice")])
    if cont_rows:
        _add_styled_table(doc, ["Contingent Liability / Dispute", "Exposure / Disclosure", "RHP Citation"], cont_rows)
    else:
        _add_tagged_block(doc, "FACT", "EXTRACTED FACT | Contingent Liabilities", "No material unquantified contingent notices extracted outside standard restated notes.")

    if conflicts:
        cf_rows = [
            [c.conflict_id, c.slot_id, c.conflict_class.value, f"{c.tier_winner_value} vs {c.competing_value}", c.resolution_status, "BLOCKING" if c.is_blocking else "NON-BLOCKING"]
            for c in conflicts
        ]
        _add_styled_table(doc, ["Conflict ID", "Slot", "Classification", "Comparison", "Resolution", "Gate Impact"], cf_rows)

    risk_parts: List[str] = []
    if "contingent_bg_cr" in slots:
        risk_parts.append(f"Bank Guarantees of ₹{_slot_disp(slots, 'contingent_bg_cr')} Cr")
    if "contingent_gst_cr" in slots:
        risk_parts.append(f"GST disputes of ₹{_slot_disp(slots, 'contingent_gst_cr')} Cr")
    if "contingent_customs_notice" in slots:
        risk_parts.append("an unquantified Customs notice disclosed in RHP contingent liabilities")
    if has_stub:
        risk_parts.append(f"a Q1 FY27 stub loss of ₹{_slot_disp(slots, 'q1_fy27_pat_cr')} Cr with Working Capital Days at {_slot_disp(slots, 'q1_fy27_wc_days')}")
    risk_summary = ", ".join(risk_parts) if risk_parts else "working capital cycle and post-listing market volatility"
    ai_6 = _compose_and_lint(
        6, MANDATORY_SECTION_TITLES[5],
        f"Material risk factors identified in primary filings include {risk_summary}. Mandatory 5% stop-loss buffer is enforced at {_metric_disp(metrics, 'stop_loss_trigger_price')}."
    )
    _add_tagged_block(doc, "AI", "AI NARRATIVE | Linter PASS", ai_6)

    # =========================================================================
    # 7. Valuation & Peer Comparison
    # =========================================================================
    _add_section_heading(doc, MANDATORY_SECTION_TITLES[6])
    val_rows = [
        ["FY26 Post-Issue Diluted EPS", _metric_disp(metrics, "fy26_post_issue_eps"), "Unrounded (PAT * 10^7) / Post-Issue Shares"],
        ["Upper Price Band P/E", _metric_disp(metrics, "upper_pe_fy26"), "Upper Band / Unrounded EPS"],
        ["Lower Price Band P/E", _metric_disp(metrics, "lower_pe_fy26"), "Lower Band / Unrounded EPS"],
        ["Enterprise Value (EV)", _metric_disp(metrics, "enterprise_value_cr"), "MCap + Total Debt - Cash"],
        ["EV / EBITDA (FY26)", _metric_disp(metrics, "ev_ebitda_fy26"), "EV / FY26 EBITDA"],
        ["OFS-Safe Price-to-Book (P/B)", _metric_disp(metrics, "ofs_safe_pb_fy26"), "Excludes OFS proceeds from Net Worth"],
    ]
    _add_styled_table(doc, ["Valuation Metric", "Computed Result", "Basis / Guard"], val_rows)

    if peers:
        p_rows = []
        for pr in peers:
            ronw_str = f"{pr['ronw_pct']}%" if pr.get("ronw_pct") is not None else "NA"
            p_rows.append([
                pr["company"],
                f"{pr['pe']}x" if pr.get("pe") is not None else "NA",
                str(pr.get("eps_basic", "NA")),
                str(pr.get("eps_diluted", "NA")),
                ronw_str,
                str(pr.get("nav", "NA")),
                f"Folio {pr.get('printed_folio', '-')}/p.{pr.get('pdf_page', '-')}",
            ])
        _add_styled_table(doc, ["Peer Company (Verified RHP)", "P/E (x)", "EPS Basic (₹)", "EPS Diluted (₹)", "RoNW (%)", "NAV (₹)", "Source"], p_rows)

    if gmp_info:
        _add_styled_table(
            doc,
            ["Unregulated Market Indicator (T5)", "Reported Value", "Retrieval Timestamp (UTC)", "Mandatory Non-Reliance Caveat"],
            [[
                gmp_info.get("source", "Public GMP Snapshot (T5)"),
                f"₹{gmp_info.get('gmp_inr', 'N/A')} ({gmp_info.get('implied_gain_pct', bid_params.get('expected_listing_gain_pct', '0'))}%)",
                str(gmp_info.get("retrieval_ts", "TIMESTAMP_REQUIRED")),
                str(gmp_info.get("caveat", "NON-RELIANCE CAVEAT: Unregulated T5 sentiment indicator; excluded from policy valuation and suitability.")),
            ]],
        )

    ai_7 = _compose_and_lint(
        7, MANDATORY_SECTION_TITLES[6],
        f"At the upper band of ₹{_slot_disp(slots, 'upper_price_band')}, {issuer} trades at {_metric_disp(metrics, 'upper_pe_fy26')} FY26 P/E (unrounded EPS {_metric_disp(metrics, 'fy26_post_issue_eps')}), {_metric_disp(metrics, 'ev_ebitda_fy26')} EV/EBITDA, and {_metric_disp(metrics, 'ofs_safe_pb_fy26')} OFS-safe P/B. Excludes OFS proceeds from book value so multiples remain strictly comparable to audited Net Worth. Any T5 GMP indicator carries a strict non-reliance caveat and is excluded from policy suitability."
    )
    _add_tagged_block(doc, "AI", "AI NARRATIVE | Linter PASS", ai_7)

    # =========================================================================
    # 8. Anchor Book Assessment
    # =========================================================================
    _add_section_heading(doc, MANDATORY_SECTION_TITLES[7])
    if anchor is not None and anchor.total_rows > 0:
        anc_rows = [
            ["Total Anchor Investors / Shares", f"{anchor.total_rows} allocations / {int(anchor.total_shares):,} shares", f"₹{anchor.allocation_price}/sh"],
            ["Total Anchor Allocation Amount", f"₹{anchor.total_amount_cr} Cr", "Exact sum of T3 Anchor Letter"],
            ["Domestic Mutual Funds", f"{anchor.mf_count} houses / {anchor.mf_scheme_count} schemes ({anchor.mf_pct}%)", f"{int(anchor.mf_shares):,} shares"],
            ["Life Insurance Companies", f"{anchor.insurer_count} houses / {anchor.insurer_scheme_count} schemes ({anchor.insurer_pct}%)", f"{int(anchor.insurer_shares):,} shares"],
            ["Domestic Institutional Aggregate", f"{anchor.domestic_institutional_pct}%", "MF + Life Insurers"],
            ["Top 5 / Top 10 Concentration", f"{anchor.top5_pct}% / {anchor.top10_pct}%", "Allocation Concentration"],
        ]
        _add_styled_table(doc, ["Anchor Metric", "Verified Outcome", "Notes"], anc_rows)
        ai_8 = _compose_and_lint(
            8, MANDATORY_SECTION_TITLES[7],
            f"The anchor book placed {int(anchor.total_shares)} shares across {anchor.total_rows} investor rows at ₹{anchor.allocation_price} aggregating ₹{anchor.total_amount_cr} Cr, with {anchor.domestic_institutional_pct}% domestic institutional participation and Top 10 concentration of {anchor.top10_pct}%."
        )
    else:
        _add_tagged_block(doc, "FACT", "EXTRACTED FACT | Anchor Book", f"No institutional anchor allocation table is applicable or ingested for this {deal_profile} deal.")
        ai_8 = _compose_and_lint(
            8, MANDATORY_SECTION_TITLES[7],
            f"Anchor investor participation is not applicable or not disclosed for this {deal_profile} appraisal."
        )
    _add_tagged_block(doc, "AI", "AI NARRATIVE | Linter PASS", ai_8)

    # =========================================================================
    # 9. Policy Compliance & Exposure Limits Status
    # =========================================================================
    _add_section_heading(doc, MANDATORY_SECTION_TITLES[8])
    chk_rows = [
        [
            c.rule_id,
            c.rule,
            c.threshold,
            c.actual_value,
            f"₹{c.headroom} Cr" if c.headroom is not None else "-",
            c.status.value,
        ]
        for c in checks
    ]
    _add_styled_table(doc, ["Rule ID", "Policy / Regulatory Check", "Threshold", "Actual", "Headroom", "Status"], chk_rows)

    pass_cnt = sum(1 for c in checks if c.status == ComplianceStatus.PASS)
    cond_cnt = sum(1 for c in checks if c.status == ComplianceStatus.CONDITIONAL)
    fail_cnt = sum(1 for c in checks if c.status in {ComplianceStatus.FAIL, ComplianceStatus.MANUAL_REVIEW})
    for cnt_tok in (len(checks), pass_cnt, cond_cnt, fail_cnt):
        allowed.add(str(cnt_tok))
    ai_9 = _compose_and_lint(
        9, MANDATORY_SECTION_TITLES[8],
        f"Policy Gate evaluated {len(checks)} checks for proposed bid ₹{proposed_bid} Cr: {pass_cnt} PASS, {cond_cnt} CONDITIONAL, and {fail_cnt} FAIL/MANUAL_REVIEW. Expected 25x QIB allotment is {_metric_disp(metrics, 'qib_25x_allotment_cr')} ({_metric_disp(metrics, 'qib_25x_holding_pct')} post-issue holding)."
    )
    _add_tagged_block(doc, "AI", "AI NARRATIVE | Linter PASS", ai_9)

    # =========================================================================
    # 10. Recommendation & Governance Sign-Off (HARD_BLOCK Gate)
    # =========================================================================
    _add_section_heading(doc, MANDATORY_SECTION_TITLES[9])
    if hard_block:
        blocker_rows = [[f"BLOCKER-{idx}", reason, "HARD_BLOCK ACTIVE — RESOLVE BEFORE IC APPROVAL"] for idx, reason in enumerate(hard_block_reasons, start=1)]
        _add_tagged_block(
            doc, "BLOCK", "AUTOMATED CONCLUSION BLOCKED | HARD_BLOCK",
            "Automated investment recommendation prose is PHYSICALLY SUPPRESSED because unresolved blocking conditions remain active."
        )
        _add_styled_table(
            doc,
            ["Blocker ID", "AUTOMATED CONCLUSION BLOCKED — Unresolved Condition", "Required Governance Action"],
            blocker_rows,
            header_hex=HEX_RED_BORDER,
        )
    else:
        _add_tagged_block(
            doc, "CALC", "SYSTEM CALCULATION | Proposed Bid & Risk Guardrails",
            f"Proposed Bid: {_metric_disp(metrics, 'proposed_bid_lots')} ({_metric_disp(metrics, 'proposed_bid_actual_cr')}); 25x QIB Expected Allotment: {_metric_disp(metrics, 'qib_25x_allotment_cr')} ({_metric_disp(metrics, 'qib_25x_holding_pct')} holding); Stop-Loss Trigger: {_metric_disp(metrics, 'stop_loss_trigger_price')}."
        )
        ai_10 = _compose_and_lint(
            10, MANDATORY_SECTION_TITLES[9],
            f"DRAFT FOR HUMAN IC APPROVAL ONLY: Subject to Investment Committee ratification of all conditional disclosures, {issuer} satisfies automated policy gates for a proposed bid of ₹{proposed_bid} Cr ({_metric_disp(metrics, 'proposed_bid_lots')}) with a mandatory 5% stop-loss trigger at {_metric_disp(metrics, 'stop_loss_trigger_price')}."
        )
        _add_tagged_block(doc, "AI", "AI NARRATIVE | Linter PASS — DRAFT FOR HUMAN IC APPROVAL ONLY", ai_10)

    # Sign-off Block (Mandatory in Section 10)
    sign_rows = [
        ["Proposed By (DCM Deal Team)", "Pending Analyst Signature", f"Calc Version v{calc_version}"],
        ["Checked By (Credit / Risk Officer)", "Pending Risk Review", f"Gate: {'HARD_BLOCK' if hard_block else 'OPEN'}"],
        ["Approved By (Investment Committee)", "HUMAN IC DECISION ONLY — SYSTEM NEVER APPROVES", f"Audit Head: {chain_head[:16]}..."],
    ]
    _add_styled_table(doc, ["Governance Role", "Sign-Off Status", "Control Metadata"], sign_rows)

    doc.save(str(out))

    if db is not None:
        db.append_audit_event(
            actor="ICNoteDocxBuilder",
            action=AuditAction.EXPORT,
            target_id=f"{deal_id}_IC_NOTE_DOCX",
            source_file=out.name,
            page_or_section="10 Mandatory Sections",
            after_value="HARD_BLOCK_SUPPRESSED" if hard_block else "DRAFT_FOR_HUMAN_IC_APPROVAL_ONLY",
            reason="Generated board-ready 10-section .docx IC Note after NumericLinter PASS on all narrative blocks.",
            version=calc_version,
        )
    return out
