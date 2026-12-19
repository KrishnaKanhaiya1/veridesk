"""Bank-Grade 5-Tab Excel Workbook Generator & Headless LibreOffice Formula Parity Verifier."""

from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import openpyxl
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from backend.veridesk_core.schema import (
    AnchorSummary,
    CalculatedMetricRecord,
    ComplianceStatus,
    ComplianceTestRecord,
    ConflictRecord,
    D,
    DealProfile,
    DocumentRegistryRecord,
    ExceptionStatus,
    ExtractedFieldRecord,
    ReviewerOverride,
    SlotState,
    round_dp,
)

# Institutional Palette
NAVY_HEX = "1A1B3A"
PLUM_HEX = "5B2C6F"
SLATE_SUB_HEX = "E2E8F0"
ZEBRA_HEX = "F8FAFC"
WHITE_HEX = "FFFFFF"
BORDER_HEX = "CBD5E1"
PASS_BG, PASS_FG = "DCFCE7", "166534"
WARN_BG, WARN_FG = "FEF3C7", "92400E"
FAIL_BG, FAIL_FG = "FEE2E2", "991B1B"
INFO_BG, INFO_FG = "DBEAFE", "1E40AF"

FILL_NAVY = PatternFill("solid", fgColor=NAVY_HEX)
FILL_PLUM = PatternFill("solid", fgColor=PLUM_HEX)
FILL_SUB = PatternFill("solid", fgColor=SLATE_SUB_HEX)
FILL_ZEBRA = PatternFill("solid", fgColor=ZEBRA_HEX)
FILL_WHITE = PatternFill("solid", fgColor=WHITE_HEX)
FILL_PASS = PatternFill("solid", fgColor=PASS_BG)
FILL_WARN = PatternFill("solid", fgColor=WARN_BG)
FILL_FAIL = PatternFill("solid", fgColor=FAIL_BG)
FILL_INFO = PatternFill("solid", fgColor=INFO_BG)

FONT_TITLE = Font(name="Calibri", size=13, bold=True, color=WHITE_HEX)
FONT_HDR = Font(name="Calibri", size=10, bold=True, color=WHITE_HEX)
FONT_SEC = Font(name="Calibri", size=10, bold=True, color=WHITE_HEX)
FONT_SUB = Font(name="Calibri", size=10, bold=True, color=NAVY_HEX)
FONT_BODY = Font(name="Calibri", size=10, bold=False, color="0F172A")
FONT_BOLD = Font(name="Calibri", size=10, bold=True, color="0F172A")
FONT_INPUT = Font(name="Calibri", size=10, bold=False, color="1D4ED8")
FONT_PASS = Font(name="Calibri", size=10, bold=True, color=PASS_FG)
FONT_WARN = Font(name="Calibri", size=10, bold=True, color=WARN_FG)
FONT_FAIL = Font(name="Calibri", size=10, bold=True, color=FAIL_FG)

THIN_SIDE = Side(border_style="thin", color=BORDER_HEX)
BORDER_CELL = Border(left=THIN_SIDE, right=THIN_SIDE, top=THIN_SIDE, bottom=THIN_SIDE)

FMT_INR_CR = '"₹"#,##,##0.00;("₹"#,##,##0.00);"-"'
FMT_INR_CR_5 = '"₹"#,##,##0.00000;("₹"#,##,##0.00000);"-"'
FMT_INR_SH = '"₹"#,##,##0.00;("₹"#,##,##0.00);"-"'
FMT_INR_EPS = '"₹"#,##,##0.0000;("₹"#,##,##0.0000);"-"'
FMT_INT_IND = "#,##,##0"
FMT_PCT = '0.00"%"'
FMT_MULT = '0.00"x"'
FMT_DAYS = "#,##0"

EXCEL_ERROR_TOKENS = ("#REF!", "#VALUE!", "#DIV/0!", "#NAME?", "#N/A", "#NUM!", "Err:")


def _slot_excel_val(slots: Dict[str, ExtractedFieldRecord], key: str) -> Any:
    rec = slots.get(key)
    if rec is None:
        return "NOT_FOUND"
    if rec.state == SlotState.VALUE:
        if rec.decimal_value is not None:
            return rec.decimal_value
        return rec.text_value or rec.raw_text
    if rec.state == SlotState.NIL:
        return "Nil"
    return rec.state.value


def _slot_src(slots: Dict[str, ExtractedFieldRecord], key: str) -> str:
    rec = slots.get(key)
    if rec is None:
        return "Not Available"
    loc = f"Folio {rec.printed_folio}" if rec.printed_folio else (f"p.{rec.pdf_page}" if rec.pdf_page else rec.section)
    return f"[{rec.source_tier.value}] {rec.source_file} ({loc})"


def _style_banner(ws: Any, max_col: int, title: str, subtitle: str) -> int:
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max_col)
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=max_col)
    c1 = ws.cell(row=1, column=1, value=title)
    c1.fill = FILL_NAVY
    c1.font = FONT_TITLE
    c1.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 28

    c2 = ws.cell(row=2, column=1, value=subtitle)
    c2.fill = FILL_NAVY
    c2.font = Font(name="Calibri", size=9, italic=True, color="CBD5E1")
    c2.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 18
    return 3


def _write_section_band(ws: Any, row: int, max_col: int, label: str) -> int:
    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=max_col)
    for col in range(1, max_col + 1):
        cell = ws.cell(row=row, column=col)
        cell.fill = FILL_PLUM
        cell.border = BORDER_CELL
    c = ws.cell(row=row, column=1, value=label)
    c.font = FONT_SEC
    c.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[row].height = 21
    return row + 1


def _write_table_header(ws: Any, row: int, headers: List[str]) -> int:
    for col, text in enumerate(headers, start=1):
        cell = ws.cell(row=row, column=col, value=text)
        cell.fill = FILL_NAVY
        cell.font = FONT_HDR
        cell.alignment = Alignment(horizontal="center" if col > 1 else "left", vertical="center", wrap_text=True)
        cell.border = BORDER_CELL
    ws.row_dimensions[row].height = 22
    return row + 1


def _style_row(
    ws: Any,
    row: int,
    values: List[Any],
    formats: Optional[List[Optional[str]]] = None,
    zebra: bool = False,
    bold_cols: Optional[set[int]] = None,
    input_cols: Optional[set[int]] = None,
    right_align_from: int = 2,
) -> int:
    fill = FILL_ZEBRA if zebra else FILL_WHITE
    bold_cols = bold_cols or set()
    input_cols = input_cols or set()
    for col, val in enumerate(values, start=1):
        cell = ws.cell(row=row, column=col, value=val)
        cell.fill = fill
        cell.border = BORDER_CELL
        if col in bold_cols:
            cell.font = FONT_BOLD
        elif col in input_cols and not (isinstance(val, str) and val.startswith("=")):
            cell.font = FONT_INPUT
        else:
            cell.font = FONT_BODY
        if formats and col - 1 < len(formats) and formats[col - 1]:
            cell.number_format = formats[col - 1]
        is_num_or_formula = isinstance(val, (int, Decimal, float)) or (isinstance(val, str) and val.startswith("="))
        horiz = "right" if (col >= right_align_from and is_num_or_formula) else "left"
        cell.alignment = Alignment(horizontal=horiz, vertical="center", wrap_text=True)
    ws.row_dimensions[row].height = 19
    return row + 1


def _auto_fit_columns(ws: Any, min_width: int = 12, max_width: int = 52) -> None:
    for col_idx in range(1, ws.max_column + 1):
        col_letter = get_column_letter(col_idx)
        max_len = 0
        for row in ws.iter_rows(min_col=col_idx, max_col=col_idx, values_only=False):
            cell = row[0]
            # Skip merged banner/section rows spanning column 1
            if cell.row in {1, 2}:
                continue
            v = cell.value
            if v is None:
                continue
            s = str(v)
            if s.startswith("="):
                # Estimate formatted width for formulas
                max_len = max(max_len, 16)
            else:
                lines = s.splitlines() or [s]
                max_len = max(max_len, max(len(ln) for ln in lines))
        ws.column_dimensions[col_letter].width = max(min_width, min(max_width, max_len + 4))


def generate_excel_workbook(
    deal_bundle: Dict[str, Any],
    out_path: str | Path,
) -> Tuple[Path, Dict[str, Tuple[str, str]]]:
    """
    Generate a bank-grade 5-tab institutional Excel workbook using ONLY whitelisted formulas
    (`SUM`, `IF`, `IFERROR`, `ISNUMBER`, `ROUND`, `ROUNDDOWN`, arithmetic) and zero Tonbo shortcuts.

    Returns `(saved_path, metric_cell_map)` mapping canonical metric IDs to `(sheet_name, cell_coord)`.
    """
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    slots: Dict[str, ExtractedFieldRecord] = deal_bundle["slots"]
    metrics: Dict[str, CalculatedMetricRecord] = deal_bundle["metrics"]
    checks: List[ComplianceTestRecord] = deal_bundle["policy"]["checks"]
    conflicts: List[ConflictRecord] = deal_bundle.get("conflicts", [])
    overrides: List[ReviewerOverride] = deal_bundle.get("overrides", [])
    docs: List[DocumentRegistryRecord] = deal_bundle.get("docs", [])
    anchor: Optional[AnchorSummary] = deal_bundle.get("anchor")
    sensitivity_table: List[Dict[str, Any]] = deal_bundle.get("sensitivity_table", [])
    deal_profile = str(deal_bundle.get("deal_profile", DealProfile.MAINBOARD.value))
    deal_id = str(deal_bundle.get("deal_id", "DEAL"))
    calc_version = int(deal_bundle.get("calc_version", 1))
    hard_block = bool(deal_bundle["policy"]["hard_block"])
    chain_head = str(deal_bundle.get("audit_chain_head", "0" * 64))

    cfg = deal_bundle.get("policy_config_dict", {})
    exp_params = deal_bundle.get("exposure_params", {})
    bid_params = deal_bundle.get("bid_params", {})

    issuer_name = str(_slot_excel_val(slots, "issuer_name"))
    symbol = str(_slot_excel_val(slots, "symbol")) if "symbol" in slots else deal_id
    exchange = str(_slot_excel_val(slots, "listing_exchange")) if "listing_exchange" in slots else "NSE / BSE"
    sector = str(_slot_excel_val(slots, "sector")) if "sector" in slots else "IPO Appraisal"
    issue_period = str(_slot_excel_val(slots, "issue_period")) if "issue_period" in slots else "Per RHP"

    wb = openpyxl.Workbook()
    wb.calculation.fullCalcOnLoad = True
    cell_map: Dict[str, Tuple[str, str]] = {}

    # =========================================================================
    # TAB 1: IPO Summary
    # =========================================================================
    ws1 = wb.active
    ws1.title = "IPO Summary"
    ws1.views.sheetView[0].showGridLines = True
    r = _style_banner(
        ws1, 6,
        f"VeriDesk DCM — Institutional IPO Summary ({issuer_name})",
        f"Deal ID: {deal_id} | Profile: {deal_profile} | Calc Version: v{calc_version} | Gate: {'HARD_BLOCK' if hard_block else 'OPEN'}",
    )
    ws1.freeze_panes = "B5"

    # Section A: Deal Profile & Offer Structure
    r = _write_section_band(ws1, r, 6, "SECTION A: DEAL PROFILE, OFFER STRUCTURE & ISSUE SIZE (NIL-SAFE)")
    r = _write_table_header(ws1, r, ["Line Item", "Basis / Rule", "Upper Band / Value", "Lower Band", "Unit", "Provenance"])

    r = _style_row(ws1, r, ["Issuer Legal Name", "T1 RHP / Fixture", issuer_name, "-", "Text", _slot_src(slots, "issuer_name")], zebra=False, bold_cols={1, 3})
    r = _style_row(ws1, r, ["Symbol / Sector / Exchange", "Deal Metadata", f"{symbol} | {sector}", exchange, "Text", "Deal Metadata"], zebra=True)
    r = _style_row(ws1, r, ["Deal Profile & Issue Period", "Regulatory Classification", deal_profile, issue_period, "Text", "Policy Engine"], zebra=False)

    r_fv = r
    r = _style_row(ws1, r, ["Face Value per Share", "Statutory Par Value", _slot_excel_val(slots, "face_value"), "-", "₹", _slot_src(slots, "face_value")], [None, None, FMT_INR_SH], zebra=True, input_cols={3})
    r_pb = r
    r = _style_row(ws1, r, ["Offer Price Band (Upper / Lower)", "T2 Price Band / Filing", _slot_excel_val(slots, "upper_price_band"), _slot_excel_val(slots, "lower_price_band"), "₹", _slot_src(slots, "upper_price_band")], [None, None, FMT_INR_SH, FMT_INR_SH], zebra=False, input_cols={3, 4})
    r_lot = r
    r = _style_row(ws1, r, ["Bid Lot Size", "Exchange Security Params", _slot_excel_val(slots, "lot_size"), "-", "Shares", _slot_src(slots, "lot_size")], [None, None, FMT_INT_IND], zebra=True, input_cols={3})

    r_fresh = r
    r = _style_row(ws1, r, ["Fresh Issue Shares", "6-State Slot (Nil-Safe)", _slot_excel_val(slots, "fresh_issue_shares"), "-", "Shares", _slot_src(slots, "fresh_issue_shares")], [None, None, FMT_INT_IND], zebra=False, input_cols={3})
    r_ofs = r
    r = _style_row(ws1, r, ["Offer for Sale (OFS) Shares", "6-State Slot (Nil-Safe)", _slot_excel_val(slots, "ofs_shares"), "-", "Shares", _slot_src(slots, "ofs_shares")], [None, None, FMT_INT_IND], zebra=True, input_cols={3})

    r_gross_sh = r
    f_gross_sh = f"=IF(ISNUMBER(C{r_fresh}),C{r_fresh},0)+IF(ISNUMBER(C{r_ofs}),C{r_ofs},0)"
    cell_map["gross_offer_shares"] = ("IPO Summary", f"C{r_gross_sh}")
    r = _style_row(ws1, r, ["Gross Offer Shares", "Fresh + OFS", f_gross_sh, "-", "Shares", "DecimalDAG Formula"], [None, None, FMT_INT_IND], zebra=False, bold_cols={1, 3})

    emp_sh_val = _slot_excel_val(slots, "employee_reservation_shares")
    if emp_sh_val == "NOT_FOUND":
        emp_sh_val = D("0")
    r_emp_sh = r
    r = _style_row(ws1, r, ["Employee Reservation Shares", "Employee Quota", emp_sh_val, "-", "Shares", _slot_src(slots, "employee_reservation_shares")], [None, None, FMT_INT_IND], zebra=True, input_cols={3})

    emp_disc_val = _slot_excel_val(slots, "employee_discount")
    if emp_disc_val == "NOT_FOUND":
        emp_disc_val = D("0")
    r_emp_disc = r
    r = _style_row(ws1, r, ["Employee Discount per Share", "T2 Post-Anchor / RHP", emp_disc_val, "-", "₹/sh", _slot_src(slots, "employee_discount")], [None, None, FMT_INR_SH], zebra=False, input_cols={3})

    mm_sh_val = _slot_excel_val(slots, "market_maker_shares")
    if mm_sh_val == "NOT_FOUND":
        mm_sh_val = D("0")
    r_mm_sh = r
    r = _style_row(ws1, r, ["Market Maker Reservation Shares", "SME Mandatory Quota (if applicable)", mm_sh_val, "-", "Shares", _slot_src(slots, "market_maker_shares")], [None, None, FMT_INT_IND], zebra=True, input_cols={3})

    r_net_sh = r
    f_net_sh = f"=C{r_gross_sh}-IF(ISNUMBER(C{r_emp_sh}),C{r_emp_sh},0)-IF(ISNUMBER(C{r_mm_sh}),C{r_mm_sh},0)"
    r = _style_row(ws1, r, ["Net Offer Shares (ex-Emp / MM)", "Public Offer Pool", f_net_sh, "-", "Shares", "DecimalDAG Formula"], [None, None, FMT_INT_IND], zebra=False, bold_cols={1, 3})

    r_gross_cr = r
    f_gross_cr_up = f"=IF(ISNUMBER(C{r_pb}),(C{r_gross_sh}*C{r_pb})/10000000,\"BLOCKED\")"
    f_gross_cr_lo = f"=IF(ISNUMBER(D{r_pb}),(C{r_gross_sh}*D{r_pb})/10000000,\"NA\")"
    cell_map["gross_issue_size_cr"] = ("IPO Summary", f"C{r_gross_cr}")
    r = _style_row(ws1, r, ["Gross Issue Size", "(Gross Shares * Band) / 10^7", f_gross_cr_up, f_gross_cr_lo, "₹ Cr", "DecimalDAG Formula"], [None, None, FMT_INR_CR_5, FMT_INR_CR], zebra=True, bold_cols={1, 3})

    r_emp_cr = r
    f_emp_cr = f"=(IF(ISNUMBER(C{r_emp_sh}),C{r_emp_sh},0)*IF(ISNUMBER(C{r_emp_disc}),C{r_emp_disc},0))/10000000"
    cell_map["employee_discount_cr"] = ("IPO Summary", f"C{r_emp_cr}")
    r = _style_row(ws1, r, ["Employee Discount Aggregate", "(Emp Shares * Discount) / 10^7", f_emp_cr, "-", "₹ Cr", "DecimalDAG Formula"], [None, None, FMT_INR_CR], zebra=False)

    r_net_cr = r
    f_net_cr = f"=IF(ISNUMBER(C{r_gross_cr}),C{r_gross_cr}-C{r_emp_cr},\"BLOCKED\")"
    cell_map["net_issue_size_cr"] = ("IPO Summary", f"C{r_net_cr}")
    r = _style_row(ws1, r, ["Net Issue Size (after Emp Discount)", "Gross Issue - Employee Discount", f_net_cr, "-", "₹ Cr", "DecimalDAG Formula"], [None, None, FMT_INR_CR_5], zebra=True, bold_cols={1, 3})

    r_drift = r
    f_drift = f"=IF(ISNUMBER(C{r_net_cr}),(C{r_net_cr}+C{r_emp_cr})-C{r_gross_cr},0)"
    cell_map["issue_size_identity_drift_cr"] = ("IPO Summary", f"C{r_drift}")
    r = _style_row(ws1, r, ["Accounting Identity Drift", "(Net + EmpDisc) - Gross == 0", f_drift, "-", "₹ Cr", "Zero-Drift Proof"], [None, None, FMT_INR_CR], zebra=False)

    r_fresh_proc = r
    f_fresh_proc = f"=IF(ISNUMBER(C{r_pb}),(IF(ISNUMBER(C{r_fresh}),C{r_fresh},0)*C{r_pb})/10000000,0)"
    r = _style_row(ws1, r, ["Fresh Issue Proceeds to Issuer", "Zero for 100% OFS", f_fresh_proc, "-", "₹ Cr", "OFS-Safe Guard"], [None, None, FMT_INR_CR], zebra=True, bold_cols={1, 3})

    # Section B: Share Capital, MCap & Free Float
    r = _write_section_band(ws1, r, 6, "SECTION B: SHARE CAPITAL, MARKET CAPITALISATION & FREE FLOAT")
    r_pre_sh = r
    r = _style_row(ws1, r, ["Pre-Issue Paid-Up Equity Shares", "T1 RHP Capital Structure", _slot_excel_val(slots, "pre_issue_shares"), "-", "Shares", _slot_src(slots, "pre_issue_shares")], [None, None, FMT_INT_IND], zebra=False, input_cols={3})
    r_post_sh = r
    r = _style_row(ws1, r, ["Post-Issue Paid-Up Equity Shares", "Pre-Issue + Fresh Issue", _slot_excel_val(slots, "post_issue_shares"), "-", "Shares", _slot_src(slots, "post_issue_shares")], [None, None, FMT_INT_IND], zebra=True, input_cols={3})

    r_pre_cap = r
    r = _style_row(ws1, r, ["Pre-Issue Paid-Up Share Capital", "(Pre Shares * FV) / 10^7", f"=IF(ISNUMBER(C{r_pre_sh}),IF(ISNUMBER(C{r_fv}),(C{r_pre_sh}*C{r_fv})/10000000,\"NA\"),\"NA\")", "-", "₹ Cr", "Formula"], [None, None, FMT_INR_CR], zebra=False)
    r_post_cap = r
    r = _style_row(ws1, r, ["Post-Issue Paid-Up Share Capital", "(Post Shares * FV) / 10^7", f"=IF(ISNUMBER(C{r_post_sh}),IF(ISNUMBER(C{r_fv}),(C{r_post_sh}*C{r_fv})/10000000,\"NA\"),\"NA\")", "-", "₹ Cr", "Formula"], [None, None, FMT_INR_CR], zebra=True)

    r_mcap = r
    f_mcap_up = f"=IF(ISNUMBER(C{r_post_sh}),IF(ISNUMBER(C{r_pb}),(C{r_post_sh}*C{r_pb})/10000000,\"BLOCKED\"),\"BLOCKED\")"
    f_mcap_lo = f"=IF(ISNUMBER(C{r_post_sh}),IF(ISNUMBER(D{r_pb}),(C{r_post_sh}*D{r_pb})/10000000,\"NA\"),\"NA\")"
    cell_map["post_issue_mc_upper_cr"] = ("IPO Summary", f"C{r_mcap}")
    cell_map["post_issue_mc_lower_cr"] = ("IPO Summary", f"D{r_mcap}")
    r = _style_row(ws1, r, ["Post-Issue Market Capitalisation", "(Post Shares * Band) / 10^7", f_mcap_up, f_mcap_lo, "₹ Cr", "DecimalDAG Formula"], [None, None, FMT_INR_CR, FMT_INR_CR], zebra=False, bold_cols={1, 3})

    r_ff = r
    f_ff = f"=IF(ISNUMBER(C{r_post_sh}),IF(C{r_post_sh}>0,(C{r_gross_sh}/C{r_post_sh})*100,\"NA\"),\"BLOCKED\")"
    cell_map["post_issue_free_float_pct"] = ("IPO Summary", f"C{r_ff}")
    r = _style_row(ws1, r, ["Post-Issue Free Float (%)", "Gross Offer / Post-Issue Shares", f_ff, "-", "%", "DecimalDAG Formula"], [None, None, FMT_PCT], zebra=True, bold_cols={1, 3})

    # Section C: Restated Financials (₹ Cr)
    has_stub = any(k.startswith("q1_fy27_") for k in slots)
    r = _write_section_band(ws1, r, 6, "SECTION C: RESTATED FINANCIAL SUMMARY (₹ CRORE — STUB NON-COMPARABILITY GUARDED)")
    r = _write_table_header(ws1, r, ["Financial Metric (₹ Cr / % / Days)", "FY24", "FY25", "FY26", "Q1 FY27 (3M Stub)" if has_stub else "Stub Period", "Provenance"])

    def _fin_val(period_prefix: str, suffix: str) -> Any:
        v = _slot_excel_val(slots, f"{period_prefix}_{suffix}")
        return "NA" if (not has_stub and period_prefix == "q1_fy27") else v

    r_rev = r
    r = _style_row(ws1, r, ["Revenue from Operations (₹ Cr)", _fin_val("fy24", "revenue_cr"), _fin_val("fy25", "revenue_cr"), _fin_val("fy26", "revenue_cr"), _fin_val("q1_fy27", "revenue_cr"), _slot_src(slots, "fy26_revenue_cr")], [None, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR], zebra=False, input_cols={2, 3, 4, 5})
    r_tot_inc = r
    r = _style_row(ws1, r, ["Total Income (₹ Cr)", _fin_val("fy24", "total_income_cr"), _fin_val("fy25", "total_income_cr"), _fin_val("fy26", "total_income_cr"), _fin_val("q1_fy27", "total_income_cr"), _slot_src(slots, "fy26_total_income_cr")], [None, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR], zebra=True, input_cols={2, 3, 4, 5})
    r_ebitda = r
    r = _style_row(ws1, r, ["EBITDA (₹ Cr)", _fin_val("fy24", "ebitda_cr"), _fin_val("fy25", "ebitda_cr"), _fin_val("fy26", "ebitda_cr"), _fin_val("q1_fy27", "ebitda_cr"), _slot_src(slots, "fy26_ebitda_cr")], [None, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR], zebra=False, input_cols={2, 3, 4, 5})

    r_eb_m = r
    f_eb_m = [
        f"=IF(ISNUMBER({c}{r_ebitda}),IF(ISNUMBER({c}{r_rev}),IF({c}{r_rev}>0,({c}{r_ebitda}/{c}{r_rev})*100,\"NA\"),\"NA\"),\"NA\")"
        for c in ("B", "C", "D", "E")
    ]
    cell_map["fy26_ebitda_margin_pct"] = ("IPO Summary", f"D{r_eb_m}")
    r = _style_row(ws1, r, ["EBITDA Margin (%)", f_eb_m[0], f_eb_m[1], f_eb_m[2], f_eb_m[3], "EBITDA / Revenue"], [None, FMT_PCT, FMT_PCT, FMT_PCT, FMT_PCT], zebra=True)

    r_pat = r
    r = _style_row(ws1, r, ["Restated PAT (₹ Cr)", _fin_val("fy24", "pat_cr"), _fin_val("fy25", "pat_cr"), _fin_val("fy26", "pat_cr"), _fin_val("q1_fy27", "pat_cr"), _slot_src(slots, "fy26_pat_cr")], [None, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR], zebra=False, bold_cols={1, 4}, input_cols={2, 3, 4, 5})

    r_pat_m_rev = r
    f_pm_rev = [
        f"=IF(ISNUMBER({c}{r_pat}),IF(ISNUMBER({c}{r_rev}),IF({c}{r_rev}>0,({c}{r_pat}/{c}{r_rev})*100,\"NA\"),\"NA\"),\"NA\")"
        for c in ("B", "C", "D", "E")
    ]
    cell_map["fy26_pat_margin_rev_pct"] = ("IPO Summary", f"D{r_pat_m_rev}")
    r = _style_row(ws1, r, ["PAT Margin — Standard (PAT / Revenue %)", f_pm_rev[0], f_pm_rev[1], f_pm_rev[2], f_pm_rev[3], "Definition Basis 1"], [None, FMT_PCT, FMT_PCT, FMT_PCT, FMT_PCT], zebra=True)

    r_pat_m_tot = r
    f_pm_tot = [
        f"=IF(ISNUMBER({c}{r_pat}),IF(ISNUMBER({c}{r_tot_inc}),IF({c}{r_tot_inc}>0,({c}{r_pat}/{c}{r_tot_inc})*100,\"NA\"),\"NA\"),\"NA\")"
        for c in ("B", "C", "D", "E")
    ]
    cell_map["fy26_pat_margin_tot_inc_pct"] = ("IPO Summary", f"D{r_pat_m_tot}")
    r = _style_row(ws1, r, ["PAT Margin — Note 8 (PAT / Total Income %)", f_pm_tot[0], f_pm_tot[1], f_pm_tot[2], f_pm_tot[3], "Definition Basis 2 (RHP Note 8)"], [None, FMT_PCT, FMT_PCT, FMT_PCT, FMT_PCT], zebra=False)

    r_nw = r
    r = _style_row(ws1, r, ["Net Worth / Total Equity (₹ Cr)", _fin_val("fy24", "networth_cr"), _fin_val("fy25", "networth_cr"), _fin_val("fy26", "networth_cr"), _fin_val("q1_fy27", "networth_cr"), _slot_src(slots, "fy26_networth_cr")], [None, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR], zebra=True, input_cols={2, 3, 4, 5})
    r_st_d = r
    r = _style_row(ws1, r, ["Short-Term Borrowings (₹ Cr)", _fin_val("fy24", "st_debt_cr"), _fin_val("fy25", "st_debt_cr"), _fin_val("fy26", "st_debt_cr"), _fin_val("q1_fy27", "st_debt_cr"), _slot_src(slots, "fy26_st_debt_cr")], [None, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR], zebra=False, input_cols={2, 3, 4, 5})
    r_lt_d = r
    r = _style_row(ws1, r, ["Long-Term Borrowings (₹ Cr)", _fin_val("fy24", "lt_debt_cr"), _fin_val("fy25", "lt_debt_cr"), _fin_val("fy26", "lt_debt_cr"), _fin_val("q1_fy27", "lt_debt_cr"), _slot_src(slots, "fy26_lt_debt_cr")], [None, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR], zebra=True, input_cols={2, 3, 4, 5})
    r_tot_d = r
    f_tot_d = [
        f"=IF(ISNUMBER({c}{r_st_d}),{c}{r_st_d},0)+IF(ISNUMBER({c}{r_lt_d}),{c}{r_lt_d},0)"
        for c in ("B", "C", "D", "E")
    ]
    r = _style_row(ws1, r, ["Total Borrowings (₹ Cr)", f_tot_d[0], f_tot_d[1], f_tot_d[2], f_tot_d[3], "ST + LT Debt"], [None, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR], zebra=False, bold_cols={1, 4})

    r_cash = r
    r = _style_row(ws1, r, ["Cash & Bank Balances (₹ Cr)", _fin_val("fy24", "cash_cr"), _fin_val("fy25", "cash_cr"), _fin_val("fy26", "cash_cr"), _fin_val("q1_fy27", "cash_cr"), _slot_src(slots, "fy26_cash_cr")], [None, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR], zebra=True, input_cols={2, 3, 4, 5})
    r_ocf = r
    r = _style_row(ws1, r, ["Operating Cash Flow (OCF, ₹ Cr)", _fin_val("fy24", "ocf_cr"), _fin_val("fy25", "ocf_cr"), _fin_val("fy26", "ocf_cr"), _fin_val("q1_fy27", "ocf_cr"), _slot_src(slots, "fy26_ocf_cr")], [None, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR], zebra=False, input_cols={2, 3, 4, 5})
    r_wc = r
    r = _style_row(ws1, r, ["Working Capital Days", _fin_val("fy24", "wc_days"), _fin_val("fy25", "wc_days"), _fin_val("fy26", "wc_days"), _fin_val("q1_fy27", "wc_days"), _slot_src(slots, "fy26_wc_days")], [None, FMT_DAYS, FMT_DAYS, FMT_DAYS, FMT_DAYS], zebra=True, input_cols={2, 3, 4, 5})

    f_neg_ocf = "+".join(f"IF(ISNUMBER({c}{r_ocf}),IF({c}{r_ocf}<0,1,0),0)" for c in ("B", "C", "D", "E"))
    r = _style_row(ws1, r, ["Negative OCF Periods Count", f"={f_neg_ocf}", "-", "-", "-", "Whitelisted IF-Sum"], [None, FMT_DAYS], zebra=False)

    # Section D: Valuation Multiples (OFS-Safe)
    r = _write_section_band(ws1, r, 6, "SECTION D: VALUATION MULTIPLES & OFS-SAFE PRICE-TO-BOOK")
    r = _write_table_header(ws1, r, ["Valuation Metric", "Formula / Guard", "Upper Band", "Lower Band", "Unit", "Audit / Exception Note"])

    r_eps = r
    f_eps = f"=IF(ISNUMBER(D{r_pat}),IF(ISNUMBER(C{r_post_sh}),IF(C{r_post_sh}>0,(D{r_pat}*10000000)/C{r_post_sh},\"NA\"),\"NA\"),\"BLOCKED\")"
    cell_map["fy26_post_issue_eps"] = ("IPO Summary", f"C{r_eps}")
    r = _style_row(ws1, r, ["FY26 Post-Issue Diluted EPS", "(FY26 PAT * 10^7) / Post Shares", f_eps, f_eps, "₹", "Unrounded Intermediate"], [None, None, FMT_INR_EPS, FMT_INR_EPS], zebra=False, bold_cols={1, 3})

    r_pe = r
    f_pe_up = f"=IF(ISNUMBER(C{r_eps}),IF(C{r_eps}>0,IF(ISNUMBER(C{r_pb}),C{r_pb}/C{r_eps},\"NA\"),\"NOT_APPLICABLE\"),\"BLOCKED\")"
    f_pe_lo = f"=IF(ISNUMBER(C{r_eps}),IF(C{r_eps}>0,IF(ISNUMBER(D{r_pb}),D{r_pb}/C{r_eps},\"NA\"),\"NOT_APPLICABLE\"),\"BLOCKED\")"
    cell_map["upper_pe_fy26"] = ("IPO Summary", f"C{r_pe}")
    cell_map["lower_pe_fy26"] = ("IPO Summary", f"D{r_pe}")
    r = _style_row(ws1, r, ["P/E Multiple (FY26 Post-Issue)", "Price Band / Unrounded EPS", f_pe_up, f_pe_lo, "x", "Unrounded 28-digit Decimal EPS (prevents 2-dp rounding drift)"], [None, None, FMT_MULT, FMT_MULT], zebra=True, bold_cols={1, 3})

    r_q1_pe = r
    f_q1_pe = f"=IF(ISNUMBER(E{r_pat}),IF(E{r_pat}>0,IF(ISNUMBER(C{r_pb}),IF(C{r_post_sh}>0,C{r_pb}/((E{r_pat}*10000000)/C{r_post_sh}),\"NA\"),\"NA\"),\"NOT_APPLICABLE\"),\"NOT_APPLICABLE\")"
    stub_pe_label = "Q1 FY27 Stub P/E" if has_stub else "Stub Period P/E (N/A)"
    r = _style_row(ws1, r, [stub_pe_label, "Negative/Stub Guarded", f_q1_pe, "-", "x", "Blocked when stub loss / non-comparable"], [None, None, FMT_MULT], zebra=False)

    r_ev = r
    f_ev = f"=IF(ISNUMBER(C{r_mcap}),IF(ISNUMBER(D{r_tot_d}),IF(ISNUMBER(D{r_cash}),C{r_mcap}+D{r_tot_d}-D{r_cash},\"NA\"),\"NA\"),\"BLOCKED\")"
    cell_map["enterprise_value_cr"] = ("IPO Summary", f"C{r_ev}")
    r = _style_row(ws1, r, ["Enterprise Value (EV)", "MCap + Total Debt - Cash", f_ev, "-", "₹ Cr", "FY26 Balance Sheet"], [None, None, FMT_INR_CR], zebra=True, bold_cols={1, 3})

    r_ev_eb = r
    f_ev_eb = f"=IF(ISNUMBER(C{r_ev}),IF(ISNUMBER(D{r_ebitda}),IF(D{r_ebitda}>0,C{r_ev}/D{r_ebitda},\"NA\"),\"NA\"),\"BLOCKED\")"
    cell_map["ev_ebitda_fy26"] = ("IPO Summary", f"C{r_ev_eb}")
    r = _style_row(ws1, r, ["EV / EBITDA (FY26)", "EV / FY26 EBITDA", f_ev_eb, "-", "x", "RHP Note 5 / KPI"], [None, None, FMT_MULT], zebra=False, bold_cols={1, 3})

    r_de = r
    f_de = f"=IF(ISNUMBER(D{r_tot_d}),IF(ISNUMBER(D{r_nw}),IF(D{r_nw}>0,D{r_tot_d}/D{r_nw},\"NA\"),\"NA\"),\"NA\")"
    cell_map["debt_to_equity_fy26"] = ("IPO Summary", f"C{r_de}")
    r = _style_row(ws1, r, ["Debt-to-Equity (FY26)", "Total Debt / Net Worth", f_de, "-", "x", "FY26"], [None, None, FMT_MULT], zebra=True)

    r_safe_nw = r
    f_safe_nw = f"=IF(ISNUMBER(D{r_nw}),D{r_nw}+C{r_fresh_proc},\"BLOCKED\")"
    r = _style_row(ws1, r, ["OFS-Safe Post-Issue Net Worth", "Net Worth + Fresh Proceeds ONLY", f_safe_nw, "-", "₹ Cr", "Excludes OFS from Net Worth"], [None, None, FMT_INR_CR], zebra=False)

    r_pb_safe = r
    f_pb_safe = f"=IF(ISNUMBER(C{r_mcap}),IF(ISNUMBER(C{r_safe_nw}),IF(C{r_safe_nw}>0,C{r_mcap}/C{r_safe_nw},\"NA\"),\"NA\"),\"BLOCKED\")"
    cell_map["ofs_safe_pb_fy26"] = ("IPO Summary", f"C{r_pb_safe}")
    r = _style_row(ws1, r, ["OFS-Safe Price-to-Book (P/B)", "MCap / OFS-Safe Net Worth", f_pb_safe, "-", "x", "Eliminates OFS-in-NW distortion"], [None, None, FMT_MULT], zebra=True, bold_cols={1, 3})

    # Section E: Offer Category Allocation Split (supports SEBI Reg 6(1) 50/15/35 vs Reg 6(2) 75/15/10)
    issue_route = str(deal_bundle.get("issue_route", "REG_6_1")).strip().upper()
    if issue_route not in {"REG_6_1", "REG_6_2"}:
        issue_route = "REG_6_1"
    r = _write_section_band(ws1, r, 6, f"SECTION E: OFFER CATEGORY ALLOCATION SPLIT (SEBI ICDR {issue_route.replace('_', ' ')})")
    r = _write_table_header(ws1, r, ["Investor Category", "Statutory / RHP % of Net Offer", "Allocated Shares", "Value at Upper Band (₹ Cr)", "Unit", "Basis"])
    if deal_profile == DealProfile.SME.value:
        cat_specs = [
            ("Market Maker Portion", D("5.00"), f"=IF(ISNUMBER(C{r_mm_sh}),C{r_mm_sh},0)", "SME Mandatory 5% of Gross"),
            ("Qualified Institutional Buyers (QIB)", D("50.00"), f"=ROUND(C{r_net_sh}*0.50,0)", "50% of Net Offer"),
            ("Non-Institutional Investors (NII)", D("15.00"), f"=ROUND(C{r_net_sh}*0.15,0)", "15% of Net Offer"),
            ("Retail Individual Investors (RII)", D("35.00"), f"=C{r_net_sh}-ROUND(C{r_net_sh}*0.50,0)-ROUND(C{r_net_sh}*0.15,0)", "35% of Net Offer"),
        ]
    elif issue_route == "REG_6_2":
        cat_specs = [
            ("Anchor Investor Portion (60% of QIB)", D("45.00"), f"=ROUNDDOWN(C{r_net_sh}*0.75*0.60,0)", "SEBI Reg 6(2) QIB 75% -> 60% Anchor"),
            ("Net QIB Portion ex-Anchor (40% of QIB)", D("30.00"), f"=ROUNDDOWN(C{r_net_sh}*0.75,0)-ROUNDDOWN(C{r_net_sh}*0.75*0.60,0)", "Remaining QIB Pool (Reg 6(2))"),
            ("Non-Institutional Investors (NIB)", D("15.00"), f"=ROUND(C{r_net_sh}*0.15,0)", "15% of Net Offer (Reg 6(2))"),
            ("Retail Individual Investors (RII)", D("10.00"), f"=C{r_net_sh}-ROUNDDOWN(C{r_net_sh}*0.75,0)-ROUND(C{r_net_sh}*0.15,0)", "10% of Net Offer (Reg 6(2))"),
        ]
        if emp_sh_val not in ("Nil", "NOT_FOUND", D("0"), 0):
            cat_specs.append(("Employee Reservation Portion", D("0.00"), f"=IF(ISNUMBER(C{r_emp_sh}),C{r_emp_sh},0)", "Separate Reservation"))
    else:
        cat_specs = [
            ("Anchor Investor Portion (60% of QIB)", D("30.00"), f"=ROUNDDOWN(C{r_net_sh}*0.50*0.60,0)", "SEBI Reg 6(1) QIB 50% -> 60% Anchor"),
            ("Net QIB Portion ex-Anchor (40% of QIB)", D("20.00"), f"=ROUNDDOWN(C{r_net_sh}*0.50,0)-ROUNDDOWN(C{r_net_sh}*0.50*0.60,0)", "Remaining QIB Pool"),
            ("Non-Institutional Investors (NIB)", D("15.00"), f"=ROUND(C{r_net_sh}*0.15,0)", "15% of Net Offer"),
            ("Retail Individual Investors (RII)", D("35.00"), f"=C{r_net_sh}-ROUNDDOWN(C{r_net_sh}*0.50,0)-ROUND(C{r_net_sh}*0.15,0)", "35% of Net Offer"),
        ]
        if emp_sh_val not in ("Nil", "NOT_FOUND", D("0"), 0):
            cat_specs.append(("Employee Reservation Portion", D("0.00"), f"=IF(ISNUMBER(C{r_emp_sh}),C{r_emp_sh},0)", "Separate Reservation"))
    r_cat_start = r
    for idx, (cname, cpct, cform, cbasis) in enumerate(cat_specs):
        f_val_cr = f"=IF(ISNUMBER(C{r_pb}),(C{r}*C{r_pb})/10000000,0)"
        r = _style_row(ws1, r, [cname, cpct, cform, f_val_cr, "Shares / ₹ Cr", cbasis], [None, FMT_PCT, FMT_INT_IND, FMT_INR_CR], zebra=(idx % 2 == 1))
    r_cat_end = r - 1
    r = _style_row(ws1, r, ["Total Offer Allocation Reconciliation", f"=SUM(B{r_cat_start}:B{r_cat_end})", f"=SUM(C{r_cat_start}:C{r_cat_end})", f"=SUM(D{r_cat_start}:D{r_cat_end})", "Shares / ₹ Cr", "Reconciles to Gross Offer"], [None, FMT_PCT, FMT_INT_IND, FMT_INR_CR], zebra=True, bold_cols={1, 3, 4})

    # Section F: Shareholding Pattern
    r = _write_section_band(ws1, r, 6, "SECTION F: SHAREHOLDING PATTERN (PRE-OFFER & POST-OFFER)")
    r = _write_table_header(ws1, r, ["Shareholder Category", "Pre-Offer Shares", "Pre-Offer (%)", "Post-Offer Shares", "Post-Offer (%)", "Provenance"])
    prom_pre = _slot_excel_val(slots, "promoter_pre_shares")
    if isinstance(prom_pre, Decimal):
        r_prom = r
        r_pub = r + 1
        r_tot_sh = r + 2
        r = _style_row(ws1, r, ["Promoters & Promoter Group", prom_pre, f"=IF(B{r_tot_sh}>0,(B{r_prom}/B{r_tot_sh})*100,0)", "Pending Selling Split" if _slot_excel_val(slots, "fresh_issue_shares") == "Nil" else prom_pre, f"=IF(ISNUMBER(D{r_prom}),IF(D{r_tot_sh}>0,(D{r_prom}/D{r_tot_sh})*100,0),\"Pending\")", _slot_src(slots, "promoter_pre_shares")], [None, FMT_INT_IND, FMT_PCT, FMT_INT_IND, FMT_PCT], zebra=False, input_cols={2})
        r = _style_row(ws1, r, ["Public & Other Pre-Offer Shareholders", f"=IF(ISNUMBER(C{r_pre_sh}),C{r_pre_sh}-B{r_prom},\"NA\")", f"=IF(B{r_tot_sh}>0,(B{r_pub}/B{r_tot_sh})*100,0)", f"=IF(ISNUMBER(D{r_prom}),D{r_tot_sh}-D{r_prom},\"Pending\")", f"=IF(ISNUMBER(D{r_pub}),IF(D{r_tot_sh}>0,(D{r_pub}/D{r_tot_sh})*100,0),\"Pending\")", "Derived Balance"], [None, FMT_INT_IND, FMT_PCT, FMT_INT_IND, FMT_PCT], zebra=True)
        r = _style_row(ws1, r, ["Total Paid-Up Equity Shares", f"=SUM(B{r_prom}:B{r_pub})", f"=SUM(C{r_prom}:C{r_pub})", f"=C{r_post_sh}", f"=IF(D{r_tot_sh}>0,100,0)", "T1 Capital Structure"], [None, FMT_INT_IND, FMT_PCT, FMT_INT_IND, FMT_PCT], zebra=False, bold_cols={1, 2, 3, 4, 5})
    else:
        r = _style_row(ws1, r, ["Promoters & Public Aggregate", f"=C{r_pre_sh}", "=IF(ISNUMBER(B" + str(r) + "),100,0)", f"=C{r_post_sh}", "=IF(ISNUMBER(D" + str(r) + "),100,0)", "Detailed split not disclosed in input fixture"], [None, FMT_INT_IND, FMT_PCT, FMT_INT_IND, FMT_PCT], zebra=False, bold_cols={1, 2, 4})

    _auto_fit_columns(ws1)

    # =========================================================================
    # TAB 2: IPO Working
    # =========================================================================
    ws2 = wb.create_sheet(title="IPO Working")
    ws2.views.sheetView[0].showGridLines = True
    r2 = _style_banner(
        ws2, 8,
        f"VeriDesk DCM — Bid Sizing, TREPS/FD Cost of Funds & QIB Sensitivity ({issuer_name})",
        f"All sensitivity cells use live whitelisted formulas linked to 'IPO Summary' | Deal ID: {deal_id}",
    )
    ws2.freeze_panes = "B5"

    proposed_bid_cr = D(str(bid_params.get("proposed_bid_cr", "0.00")))
    treps_rate_pct = D(str(bid_params.get("treps_rate_pct", "6.75")))
    fd_rate_pct = D(str(bid_params.get("fd_rate_pct", "6.75")))
    blocked_days = int(bid_params.get("blocked_days", 3))
    list_gain_pct = D(str(bid_params.get("expected_listing_gain_pct", "0.00")))
    sl_pct = D(str(cfg.get("stop_loss_pct", "5")))

    r2 = _write_section_band(ws2, r2, 8, "SECTION A: PROPOSED BID SIZING, STOP-LOSS & COST OF FUNDS PARAMETERS")
    r2 = _write_table_header(ws2, r2, ["Parameter / Working Line", "Formula / Link", "Value", "Unit", "Notes", "Reference", "Status", "Policy Guard"])

    r2_target = r2
    r2 = _style_row(ws2, r2, ["Target Proposed Bid Amount", "User / Desk Input", proposed_bid_cr, "₹ Cr", "Adjustable bid input", "Treasury Desk", "ACTIVE", "Checked vs 15%/1.5% Caps"], [None, None, FMT_INR_CR], zebra=False, input_cols={3}, bold_cols={1, 3})
    r2_up = r2
    r2 = _style_row(ws2, r2, ["Upper Offer Price Band", "Linked from IPO Summary", f"='IPO Summary'!C{r_pb}", "₹", "T2 Price Band", "IPO Summary", "LINKED", "Upper Band Basis"], [None, None, FMT_INR_SH], zebra=True)
    r2_lot = r2
    r2 = _style_row(ws2, r2, ["Bid Lot Size", "Linked from IPO Summary", f"='IPO Summary'!C{r_lot}", "Shares", "NSE Security Params", "IPO Summary", "LINKED", "Integral Lots Only"], [None, None, FMT_INT_IND], zebra=False)
    r2_post = r2
    r2 = _style_row(ws2, r2, ["Post-Issue Equity Shares", "Linked from IPO Summary", f"='IPO Summary'!C{r_post_sh}", "Shares", "T1 RHP", "IPO Summary", "LINKED", "Denominator for <1% Cap"], [None, None, FMT_INT_IND], zebra=True)

    r2_lots = r2
    f_lots = f"=IF(ISNUMBER(C{r2_up}),IF(C{r2_up}>0,IF(ISNUMBER(C{r2_lot}),IF(C{r2_lot}>0,ROUNDDOWN((C{r2_target}*10000000)/(C{r2_up}*C{r2_lot}),0),0),0),0),0)"
    cell_map["proposed_bid_lots"] = ("IPO Working", f"C{r2_lots}")
    r2 = _style_row(ws2, r2, ["Proposed Bid Lots (Floored)", "ROUNDDOWN((Bid*10^7)/(Price*Lot),0)", f_lots, "Lots", "Exact integer lots", "DecimalDAG", "LIVE", "Integral Lot Compliance"], [None, None, FMT_INT_IND], zebra=False, bold_cols={1, 3})

    r2_bsh = r2
    f_bsh = f"=C{r2_lots}*C{r2_lot}"
    cell_map["proposed_bid_shares"] = ("IPO Working", f"C{r2_bsh}")
    r2 = _style_row(ws2, r2, ["Proposed Bid Shares", "Lots * Lot Size", f_bsh, "Shares", "Actual application qty", "DecimalDAG", "LIVE", "Check <= QIB Max"], [None, None, FMT_INT_IND], zebra=True, bold_cols={1, 3})

    r2_bval = r2
    f_bval = f"=(C{r2_bsh}*C{r2_up})/10000000"
    cell_map["proposed_bid_actual_cr"] = ("IPO Working", f"C{r2_bval}")
    r2 = _style_row(ws2, r2, ["Proposed Bid Exact Value", "(Shares * Price) / 10^7", f_bval, "₹ Cr", "Actual cash/ASBA block", "DecimalDAG", "LIVE", "Zero Rounding Drift"], [None, None, FMT_INR_CR_5], zebra=False, bold_cols={1, 3})

    r2_sl_pct = r2
    r2 = _style_row(ws2, r2, ["Stop-Loss Policy Buffer (%)", "Policy Rule CHK_07", sl_pct, "%", "Mandatory 5% floor", "Policy Sec 3.7", "POLICY", "Hard Exit Rule"], [None, None, FMT_PCT], zebra=True, input_cols={3})
    r2_sl_buf = r2
    f_sl_buf = f"=IF(ISNUMBER(C{r2_up}),C{r2_up}*(C{r2_sl_pct}/100),0)"
    cell_map["stop_loss_buffer_per_share"] = ("IPO Working", f"C{r2_sl_buf}")
    r2 = _style_row(ws2, r2, ["Stop-Loss Buffer per Share", "Price * StopLoss%", f_sl_buf, "₹/sh", "Downside tolerance", "DecimalDAG", "LIVE", "Per-Share Buffer"], [None, None, FMT_INR_SH], zebra=False)

    r2_sl_trig = r2
    f_sl_trig = f"=IF(ISNUMBER(C{r2_up}),C{r2_up}-C{r2_sl_buf},0)"
    cell_map["stop_loss_trigger_price"] = ("IPO Working", f"C{r2_sl_trig}")
    r2 = _style_row(ws2, r2, ["5% Stop-Loss Trigger Price", "Price - Buffer", f_sl_trig, "₹/sh", "Mandatory exit trigger", "CHK_07_STOP_LOSS", "LIVE", "Enforced Post-Listing"], [None, None, FMT_INR_SH], zebra=True, bold_cols={1, 3})

    r2_days = r2
    r2 = _style_row(ws2, r2, ["ASBA / Capital Blocked Days", "Issue Close to Allotment", blocked_days, "Days", "Working capital horizon", "ASBA Schedule", "INPUT", "3-Day Standard"], [None, None, FMT_DAYS], zebra=False, input_cols={3})
    r2_treps = r2
    r2 = _style_row(ws2, r2, ["TREPS Funding Rate (% p.a.)", "Treasury Cost of Funds", treps_rate_pct, "%", "Annualized rate", "Treasury", "INPUT", "Market Rate"], [None, None, FMT_PCT], zebra=True, input_cols={3})
    r2_fdr = r2
    r2 = _style_row(ws2, r2, ["FD Collateral Offset Rate (% p.a.)", "95% FD + 5% CA Assumption", fd_rate_pct, "%", "Annualized offset yield", "Treasury", "INPUT", "Collateral Yield"], [None, None, FMT_PCT], zebra=False, input_cols={3})
    r2_fdcol = r2
    r2 = _style_row(ws2, r2, ["FD Collateral Ratio (%)", "95% Fixed Deposit Backing", D("95.00"), "%", "5% unremunerated buffer", "ASBA Structure", "INPUT", "Standard Ratio"], [None, None, FMT_PCT], zebra=True, input_cols={3})
    r2_gain = r2
    r2 = _style_row(ws2, r2, ["Indicative Listing Gain Assumption (%)", "T5 Non-Reliance / Stress Input", list_gain_pct, "%", "Sensitivity input only", "Non-Reliance", "INPUT", "Excluded from Policy Gate"], [None, None, FMT_PCT], zebra=False, input_cols={3})

    r2_net_cost = r2
    f_net_cost = (
        f"=(C{r2_target}*(C{r2_treps}/100)*(C{r2_days}/365))"
        f"-((C{r2_target}*(C{r2_fdcol}/100))*(C{r2_fdr}/100)*(C{r2_days}/365))"
    )
    r2 = _style_row(ws2, r2, ["Net 3-Day Funding Cost (TREPS - FD)", "TREPS Outlay - 95% FD Offset", f_net_cost, "₹ Cr", "Net carry over blocked days", "DecimalDAG", "LIVE", "Net Carry Cost"], [None, None, FMT_INR_CR_5], zebra=True, bold_cols={1, 3})

    # Sensitivity Table
    r2 = _write_section_band(ws2, r2, 8, "SECTION B: QIB PRO-RATA ALLOTMENT (25x–200x) & ANNUALIZED RETURN SENSITIVITY")
    r2 = _write_table_header(ws2, r2, [
        "QIB Oversubscription (x)", "Expected Allotment (₹ Cr)", "Expected Shares", "Post-Issue Holding (%)",
        "Net Funding Cost (₹ Cr)", "Expected Gain (₹ Cr)", "Net Return (₹ Cr)", "Annualized Return (%)"
    ])
    mults = [row_s["oversubscription_x"] for row_s in sensitivity_table] or [D("25"), D("50"), D("75"), D("100"), D("150"), D("200")]
    for idx, mult in enumerate(mults):
        f_allot_cr = f"=IF(A{r2}>0,C${r2_target}/A{r2},0)"
        f_allot_sh = f"=IF(C${r2_up}>0,ROUND((B{r2}*10000000)/C${r2_up},0),0)"
        f_hold_pct = f"=IF(C${r2_post}>0,(C{r2}/C${r2_post})*100,0)"
        f_fcost = f"=C${r2_net_cost}"
        f_egain = f"=B{r2}*(C${r2_gain}/100)"
        f_nret = f"=F{r2}-E{r2}"
        f_ann = f"=IF(C${r2_target}>0,IF(C${r2_days}>0,(G{r2}/(C${r2_target}*(C${r2_days}/365)))*100,0),0)"
        if mult == D("25"):
            cell_map["qib_25x_allotment_cr"] = ("IPO Working", f"B{r2}")
            cell_map["qib_25x_holding_pct"] = ("IPO Working", f"D{r2}")
        r2 = _style_row(
            ws2, r2,
            [mult, f_allot_cr, f_allot_sh, f_hold_pct, f_fcost, f_egain, f_nret, f_ann],
            [FMT_MULT, FMT_INR_CR, FMT_INT_IND, FMT_PCT, FMT_INR_CR_5, FMT_INR_CR, FMT_INR_CR, FMT_PCT],
            zebra=(idx % 2 == 1),
            bold_cols={1, 8} if mult == D("25") else set(),
            input_cols={1},
            right_align_from=1,
        )

    _auto_fit_columns(ws2)

    # =========================================================================
    # TAB 3: Policy & Limits
    # =========================================================================
    ws3 = wb.create_sheet(title="Policy & Limits")
    ws3.views.sheetView[0].showGridLines = True
    r3 = _style_banner(
        ws3, 11,
        f"VeriDesk DCM — Policy Compliance & Regulatory Exposure Limits ({issuer_name})",
        f"4-State Policy Gate (PASS / CONDITIONAL / MANUAL_REVIEW / FAIL) | Overall Gate: {'HARD_BLOCK' if hard_block else 'OPEN'}",
    )
    ws3.freeze_panes = "B5"

    paidup_cr = D(str(cfg.get("paidup_capital_and_reserves_cr", "0")))
    nw_cr = D(str(cfg.get("networth_cr", "0")))
    cap_funds_cr = D(str(cfg.get("capital_funds_cr", "0")))
    ex_eq = D(str(exp_params.get("existing_equity_cr", "0")))
    ex_mb = D(str(exp_params.get("existing_mainboard_pipeline_cr", "0")))
    ex_sme = D(str(exp_params.get("existing_sme_exposure_cr", "0")))

    r3 = _write_section_band(ws3, r3, 11, "SECTION A: BANK CAPITAL BASE & EXPOSURE BASELINE (T4 LOCAL PARAMETERS)")
    r3 = _write_table_header(ws3, r3, ["Capital / Exposure Input", "Amount (₹ Cr)", "Basis / Source", "Notes", "Parameter Key", "As Of", "Status", "Ceiling", "Check", "Link", "Scope"])
    r3_paidup = r3
    r3 = _style_row(ws3, r3, ["Paid-Up Capital & Reserves", paidup_cr, "RBI CME Base", "T4 Policy Config", "paidup_capital_and_reserves_cr", "2026-03-31", "VERIFIED", "20% / 40% CME", "OK", "-", "Regulatory"], [None, FMT_INR_CR], zebra=False, input_cols={2})
    r3_nw = r3
    r3 = _style_row(ws3, r3, ["Bank Net Worth", nw_cr, "Internal Policy Base", "T4 Policy Config", "networth_cr", "2026-03-31", "VERIFIED", "10% / 15% / 1.5%", "OK", "-", "Internal"], [None, FMT_INR_CR], zebra=True, input_cols={2})
    r3_capf = r3
    r3 = _style_row(ws3, r3, ["Bank Capital Funds", cap_funds_cr, "Single / Group Borrower Base", "T4 Policy Config", "capital_funds_cr", "2026-03-31", "VERIFIED", "10% / 15% Borrower", "OK", "-", "Prudential"], [None, FMT_INR_CR], zebra=False, input_cols={2})
    r3_ex_eq = r3
    r3 = _style_row(ws3, r3, ["Existing Equity Investments", ex_eq, "DCM Tentative Pipeline", "Committed Equity", "existing_equity_cr", "2026-09-30", "VERIFIED", "Part of CME", "OK", "-", "Portfolio"], [None, FMT_INR_CR], zebra=True, input_cols={2})
    r3_ex_mb = r3
    r3 = _style_row(ws3, r3, ["Existing Mainboard IPO Pipeline", ex_mb, "DCM Tentative Pipeline", "Active Mainboard Pipeline", "existing_mainboard_pipeline_cr", "2026-09-30", "VERIFIED", "15% NW Cap", "OK", "-", "Mainboard"], [None, FMT_INR_CR], zebra=False, input_cols={2})
    r3_ex_sme = r3
    r3 = _style_row(ws3, r3, ["Existing SME IPO Exposure", ex_sme, "DCM Tentative Pipeline", "Active SME Exposure", "existing_sme_exposure_cr", "2026-09-30", "VERIFIED", "1.5% NW Cap", "OK", "-", "SME"], [None, FMT_INR_CR], zebra=True, input_cols={2})
    r3_bid = r3
    r3 = _style_row(ws3, r3, ["Proposed Deal Bid Size", f"='IPO Working'!C{r2_target}", "Linked from IPO Working", "Live Simulation Input", "proposed_bid_cr", "LIVE", "ACTIVE", "All Caps", "OK", "IPO Working", "Deal"], [None, FMT_INR_CR], zebra=False, bold_cols={1, 2})

    # Part 1: 7 Mandatory Checks & Governance Gates
    r3 = _write_section_band(ws3, r3, 11, "SECTION B: 7 MANDATORY INVESTMENT POLICY CHECKS & GOVERNANCE GATES")
    r3 = _write_table_header(ws3, r3, ["Rule ID", "Rule Name", "Policy Clause", "Threshold", "Actual Value", "Numeric Actual", "Utilisation (%)", "Headroom", "Status", "Blocks?", "Reviewer Note"])
    r3_chk_start = r3
    for idx, chk in enumerate(checks):
        r3 = _style_row(
            ws3, r3,
            [
                chk.rule_id,
                chk.rule,
                chk.policy_clause,
                chk.threshold,
                chk.actual_value,
                chk.actual_decimal if chk.actual_decimal is not None else "-",
                chk.utilization_pct if chk.utilization_pct is not None else "-",
                chk.headroom if chk.headroom is not None else "-",
                chk.status.value,
                "YES" if chk.blocks_conclusion else "NO",
                chk.reviewer_note,
            ],
            [None, None, None, None, None, FMT_INR_CR, FMT_PCT, FMT_INR_CR, None, None, None],
            zebra=(idx % 2 == 1),
            bold_cols={1, 9},
        )
    r3_chk_end = r3 - 1

    # Part 2: Regulatory & Internal Limits Live Formula Schedule
    r3 = _write_section_band(ws3, r3, 11, "SECTION C: REGULATORY & INTERNAL EXPOSURE LIMITS SCHEDULE (LIVE HEADROOM FORMULAS)")
    r3 = _write_table_header(ws3, r3, ["Limit ID", "Limit Description", "Base Capital (₹ Cr)", "Cap (%)", "Limit Envelope (₹ Cr)", "Existing Exposure (₹ Cr)", "Proposed Deal (₹ Cr)", "Post-Bid Exposure (₹ Cr)", "Utilisation (%)", "Headroom (₹ Cr)", "Live Status"])

    limit_rows_spec = [
        ("LIM_REG_CME_20", "RBI Direct CME Limit (20% Paid-Up + Reserves)", f"=B{r3_paidup}", D("20"), f"=B{r3_ex_eq}+B{r3_ex_mb}+B{r3_ex_sme}", f"=B{r3_bid}", True),
        ("LIM_REG_CME_40", "RBI Total CME Limit (40% Paid-Up + Reserves)", f"=B{r3_paidup}", D("40"), f"=B{r3_ex_eq}+B{r3_ex_mb}+B{r3_ex_sme}", f"=B{r3_bid}", True),
        ("LIM_SINGLE_SCRIP_10", "Internal Single Scrip Cap (10% Net Worth)", f"=B{r3_nw}", D("10"), D("0"), f"=B{r3_bid}", True),
        ("LIM_MAINBOARD_15", "Internal Mainboard IPO Cap (15% Net Worth)", f"=B{r3_nw}", D("15"), f"=B{r3_ex_mb}", f"=B{r3_bid}" if deal_profile == DealProfile.MAINBOARD.value else D("0"), deal_profile == DealProfile.MAINBOARD.value),
        ("LIM_SME_1_5", "Internal SME IPO Cap (1.5% Net Worth)", f"=B{r3_nw}", D("1.5"), f"=B{r3_ex_sme}", f"=B{r3_bid}" if deal_profile == DealProfile.SME.value else D("0"), deal_profile == DealProfile.SME.value),
        ("LIM_SINGLE_BORROWER_10", "Single Borrower Exposure Cap (10% Capital Funds)", f"=B{r3_capf}", D("10"), D("0"), f"=B{r3_bid}", True),
        ("LIM_GROUP_BORROWER_15", "Group Borrower Exposure Cap (15% Capital Funds)", f"=B{r3_capf}", D("15"), D("0"), f"=B{r3_bid}", True),
    ]
    r3_lim_start = r3
    for idx, (lid, ldesc, f_base, cap_pct, f_ex, f_prop, active_flag) in enumerate(limit_rows_spec):
        f_env = f"=C{r3}*(D{r3}/100)"
        f_post = f"=F{r3}+G{r3}"
        f_util = f"=IF(E{r3}>0,(H{r3}/E{r3})*100,0)"
        f_head = f"=E{r3}-H{r3}"
        if lid == "LIM_MAINBOARD_15" and deal_profile == DealProfile.MAINBOARD.value:
            cell_map["mainboard_headroom_cr"] = ("Policy & Limits", f"J{r3}")
        if lid == "LIM_SME_1_5" and deal_profile == DealProfile.SME.value:
            cell_map["sme_headroom_cr"] = ("Policy & Limits", f"J{r3}")
        r3 = _style_row(
            ws3, r3,
            [lid, ldesc, f_base, cap_pct, f_env, f_ex, f_prop, f_post, f_util, f_head],
            [None, None, FMT_INR_CR, FMT_PCT, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_INR_CR, FMT_PCT, FMT_INR_CR],
            zebra=(idx % 2 == 1),
            bold_cols={1, 10},
        )
        # Add Status column in K for conditional formatting
        st_cell = ws3.cell(
            row=r3 - 1,
            column=11,
            value=f'=IF(J{r3-1}>=0,"PASS","FAIL")' if active_flag else "NOT_APPLICABLE",
        )
        st_cell.border = BORDER_CELL
        st_cell.font = FONT_BOLD
        st_cell.alignment = Alignment(horizontal="center", vertical="center")
    ws3.cell(row=r3_lim_start - 1, column=11, value="Live Status").fill = FILL_NAVY
    ws3.cell(row=r3_lim_start - 1, column=11).font = FONT_HDR
    ws3.cell(row=r3_lim_start - 1, column=11).border = BORDER_CELL
    ws3.cell(row=r3_lim_start - 1, column=11).alignment = Alignment(horizontal="center", vertical="center")
    r3_lim_end = r3 - 1

    # Conditional formatting on Status columns (I on checks, K on limits)
    for rng in (f"I{r3_chk_start}:I{r3_chk_end}", f"K{r3_lim_start}:K{r3_lim_end}"):
        ws3.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=['"PASS"'], fill=FILL_PASS, font=FONT_PASS))
        ws3.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=['"CONDITIONAL"'], fill=FILL_WARN, font=FONT_WARN))
        ws3.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=['"MANUAL_REVIEW"'], fill=FILL_WARN, font=FONT_WARN))
        ws3.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=['"FAIL"'], fill=FILL_FAIL, font=FONT_FAIL))
        ws3.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=['"HARD_BLOCK"'], fill=FILL_FAIL, font=FONT_FAIL))

    _auto_fit_columns(ws3)

    # =========================================================================
    # TAB 4: Anchor Analysis
    # =========================================================================
    ws4 = wb.create_sheet(title="Anchor Analysis")
    ws4.views.sheetView[0].showGridLines = True
    r4 = _style_banner(
        ws4, 12,
        f"VeriDesk DCM — Anchor Book Investor & Concentration Analysis ({issuer_name})",
        f"Source: T3 Anchor Intimation Letter | Zero Hardcoded Counts — Dynamically Driven by Extracted Anchor Table",
    )
    ws4.freeze_panes = "B5"

    if anchor is not None and anchor.total_rows > 0:
        r4 = _write_section_band(ws4, r4, 12, "SECTION A: ANCHOR BOOK SUMMARY METRICS (LIVE SUM & CONCENTRATION FORMULAS)")
        r4 = _write_table_header(ws4, r4, ["Anchor Metric", "Live Formula Result", "Unit", "Methodology / Detail", "Category", "Houses", "Schemes", "Benchmark", "", "", "", ""])
        # Clean 8-col summary band; cols I..L left intentionally blank for alignment with 12-col table below
        r4_sum_start = r4
        # Reserve exact row numbers for summary
        r4_tot_sh_row = r4
        r4_tot_cr_row = r4 + 1
        r4_mf_row = r4 + 2
        r4_ins_row = r4 + 3
        r4_dom_row = r4 + 4
        r4_top5_row = r4 + 5
        r4_top10_row = r4 + 6

        r4_tbl_hdr = r4_top10_row + 2
        r4_tbl_start = r4_tbl_hdr + 1
        r4_tbl_end = r4_tbl_start + len(anchor.rows) - 1

        sum_rows = [
            ("Total Anchor Investors & Shares", f"=SUM(D{r4_tbl_start}:D{r4_tbl_end})", "Shares", f"{anchor.total_rows} investor rows at ₹{anchor.allocation_price}/sh", "ALL", anchor.total_rows, anchor.total_rows, "-", "", "", "", ""),
            ("Total Anchor Allocation Amount", f"=SUM(G{r4_tbl_start}:G{r4_tbl_end})/10000000", "₹ Cr", "Sum of individual ₹ amounts / 10^7", "ALL", "-", "-", "-", "", "", "", ""),
            ("Domestic Mutual Funds Share (%)", f"=IF(B{r4_tot_sh_row}>0,(SUM(I{r4_tbl_start}:I{r4_tbl_end})/B{r4_tot_sh_row})*100,0)", "%", f"{anchor.mf_count} houses / {anchor.mf_scheme_count} schemes", "DOMESTIC_MF", anchor.mf_count, anchor.mf_scheme_count, "-", "", "", "", ""),
            ("Life Insurance Companies Share (%)", f"=IF(B{r4_tot_sh_row}>0,(SUM(J{r4_tbl_start}:J{r4_tbl_end})/B{r4_tot_sh_row})*100,0)", "%", f"{anchor.insurer_count} houses / {anchor.insurer_scheme_count} schemes", "LIFE_INSURER", anchor.insurer_count, anchor.insurer_scheme_count, "-", "", "", "", ""),
            ("Domestic Institutional Total (%)", f"=B{r4_mf_row}+B{r4_ins_row}", "%", "Domestic MF + Life Insurers", "DOM_INST", anchor.mf_count + anchor.insurer_count, anchor.mf_scheme_count + anchor.insurer_scheme_count, ">= 33.33% SEBI MF Floor", "", "", "", ""),
            ("Top 5 Anchor Concentration (%)", f"=IF(B{r4_tot_sh_row}>0,(SUM(K{r4_tbl_start}:K{r4_tbl_end})/B{r4_tot_sh_row})*100,0)", "%", "Top 5 ranked allocations", "CONC_5", 5, 5, "-", "", "", "", ""),
            ("Top 10 Anchor Concentration (%)", f"=IF(B{r4_tot_sh_row}>0,(SUM(L{r4_tbl_start}:L{r4_tbl_end})/B{r4_tot_sh_row})*100,0)", "%", "Top 10 ranked allocations", "CONC_10", 10, 10, "-", "", "", "", ""),
        ]
        cell_map["anchor_total_shares"] = ("Anchor Analysis", f"B{r4_tot_sh_row}")
        cell_map["anchor_total_amount_cr"] = ("Anchor Analysis", f"B{r4_tot_cr_row}")
        cell_map["anchor_mf_pct"] = ("Anchor Analysis", f"B{r4_mf_row}")
        cell_map["anchor_insurer_pct"] = ("Anchor Analysis", f"B{r4_ins_row}")
        cell_map["anchor_domestic_inst_pct"] = ("Anchor Analysis", f"B{r4_dom_row}")
        cell_map["anchor_top5_pct"] = ("Anchor Analysis", f"B{r4_top5_row}")
        cell_map["anchor_top10_pct"] = ("Anchor Analysis", f"B{r4_top10_row}")

        for idx, srow in enumerate(sum_rows):
            fmt_b = FMT_INT_IND if idx == 0 else (FMT_INR_CR_5 if idx == 1 else FMT_PCT)
            r4 = _style_row(ws4, r4, list(srow), [None, fmt_b], zebra=(idx % 2 == 1), bold_cols={1, 2})

        # Compute deterministic descending rank by shares_allocated (preserving row order)
        indexed_shares = sorted(
            enumerate(anchor.rows),
            key=lambda item: (-item[1].shares_allocated, item[0]),
        )
        rank_by_idx = {orig_idx: rank_pos for rank_pos, (orig_idx, _) in enumerate(indexed_shares, start=1)}

        r4 = _write_section_band(ws4, r4, 12, f"SECTION B: FULL ANCHOR ALLOCATION SCHEDULE ({anchor.total_rows} INVESTOR ROWS)")
        r4 = _write_table_header(ws4, r4, [
            "S.No.", "Anchor Investor Name", "Category", "Shares Allocated", "% of Anchor",
            "Allocation Price (₹)", "Amount Allocated (₹)", "Rank", "MF Shares", "Insurer Shares", "Top 5 Shares", "Top 10 Shares"
        ])
        for idx, arow in enumerate(anchor.rows):
            rk = rank_by_idx[idx]
            f_pct = f"=IF(B${r4_tot_sh_row}>0,(D{r4}/B${r4_tot_sh_row})*100,0)"
            f_amt = f"=D{r4}*F{r4}"
            f_mf = f'=IF(C{r4}="DOMESTIC_MF",D{r4},0)'
            f_ins = f'=IF(C{r4}="LIFE_INSURER",D{r4},0)'
            f_t5 = f"=IF(H{r4}<=5,D{r4},0)"
            f_t10 = f"=IF(H{r4}<=10,D{r4},0)"
            r4 = _style_row(
                ws4, r4,
                [arow.serial_no, arow.investor_name, arow.category, arow.shares_allocated, f_pct, arow.allocation_price, f_amt, rk, f_mf, f_ins, f_t5, f_t10],
                [FMT_DAYS, None, None, FMT_INT_IND, FMT_PCT, FMT_INR_SH, FMT_INR_SH, FMT_DAYS, FMT_INT_IND, FMT_INT_IND, FMT_INT_IND, FMT_INT_IND],
                zebra=(idx % 2 == 1),
                right_align_from=4,
            )
    else:
        r4 = _write_section_band(ws4, r4, 12, "ANCHOR BOOK STATUS")
        r4 = _style_row(
            ws4, r4,
            ["Anchor Allocation Status", "NOT_APPLICABLE / NOT DISCLOSED FOR THIS DEAL PROFILE", "-", "-", "-", "-", "-", "-", "-", "-", "-", "-"],
            zebra=False, bold_cols={1, 2},
        )
    _auto_fit_columns(ws4)

    # =========================================================================
    # TAB 5: Sources & Exceptions
    # =========================================================================
    ws5 = wb.create_sheet(title="Sources & Exceptions")
    ws5.views.sheetView[0].showGridLines = True
    r5 = _style_banner(
        ws5, 10,
        f"VeriDesk DCM — Field Provenance, Conflict Exceptions & Tamper-Evident Audit Footer ({issuer_name})",
        f"Deal ID: {deal_id} | Version: v{calc_version} | Audit Chain Head SHA-256: {chain_head}",
    )
    ws5.freeze_panes = "B5"

    r5 = _write_section_band(ws5, r5, 10, "SECTION A: EXTRACTED FIELD PROVENANCE REGISTRY (6-STATE SLOT TYPING)")
    r5 = _write_table_header(ws5, r5, ["Slot ID", "Field Name", "State", "Extracted Value", "Raw Text", "Unit / Period", "Source File (Tier)", "Folio / Page", "Empirical Conf", "Validation / Caveat"])
    for idx, s in enumerate(slots.values()):
        val_repr: Any = s.decimal_value if s.decimal_value is not None else (s.text_value or s.state.value)
        loc_str = f"Folio {s.printed_folio} / p.{s.pdf_page}" if s.printed_folio else (f"p.{s.pdf_page}" if s.pdf_page else s.section)
        val_notes = f"{s.validation_status.value}" + (f" | {s.caveat}" if s.caveat else "")
        r5 = _style_row(
            ws5, r5,
            [s.slot_id, s.field_name, s.state.value, val_repr, s.raw_text, f"{s.unit} ({s.period})", f"[{s.source_tier.value}] {s.source_file}", loc_str, s.empirical_conf, val_notes],
            [None, None, None, None, None, None, None, None, "0.00", None],
            zebra=(idx % 2 == 1),
        )

    r5 = _write_section_band(ws5, r5, 10, "SECTION B: CONFLICTS, REVIEWER OVERRIDES & CALCULATION EXCEPTIONS")
    r5 = _write_table_header(ws5, r5, ["Type", "ID / Slot", "Class / Status", "Primary Source / Value", "Competing / Original", "Delta", "Blocks Gate?", "Resolution", "Actor", "Rationale / Detail"])
    exc_idx = 0
    for cf in conflicts:
        r5 = _style_row(
            ws5, r5,
            ["CONFLICT", f"{cf.conflict_id} ({cf.slot_id})", f"{cf.conflict_class.value} / {cf.resolution_status}", f"[{cf.tier_winner_tier.value}] {cf.tier_winner_value}", f"[{cf.competing_tier.value}] {cf.competing_value}", cf.delta if cf.delta is not None else "-", "YES" if cf.is_blocking else "NO", cf.selected_value or "-", cf.resolved_by or "-", cf.rationale or cf.explanation],
            zebra=(exc_idx % 2 == 1), bold_cols={1, 3},
        )
        exc_idx += 1
    for ov in overrides:
        r5 = _style_row(
            ws5, r5,
            ["OVERRIDE", f"{ov.override_id} ({ov.slot_id})", f"v{ov.version} ({ov.revised_state.value})", ov.revised_value, ov.original_value, "-", "NO", "APPLIED", ov.reviewer, ov.rationale],
            zebra=(exc_idx % 2 == 1), bold_cols={1},
        )
        exc_idx += 1
    for m in metrics.values():
        if m.exception_status != ExceptionStatus.OK:
            r5 = _style_row(
                ws5, r5,
                ["METRIC_EXC", m.metric_id, m.exception_status.value, m.display_value, m.formula_expr, "-", "YES" if m.exception_status == ExceptionStatus.MISSING_INPUT else "NO", "FLAGGED", "DecimalDAG", m.exception_detail or m.metric],
                zebra=(exc_idx % 2 == 1),
            )
            exc_idx += 1
    if exc_idx == 0:
        r5 = _style_row(ws5, r5, ["NONE", "-", "CLEAN", "Zero unresolved exceptions", "-", "-", "NO", "OPEN", "System", "All inputs verified"], zebra=False)

    r5 = _write_section_band(ws5, r5, 10, "SECTION C: DOCUMENT REGISTRY & SHA-256 GOVERNANCE FOOTER")
    r5 = _write_table_header(ws5, r5, ["Doc ID", "File Name", "Doc Type", "Tier", "Confidentiality", "Pages", "TOC Offset", "Version / Date", "SHA-256 Checksum", "Owner"])
    for idx, drec in enumerate(docs):
        r5 = _style_row(
            ws5, r5,
            [drec.doc_id, drec.file_name, drec.doc_type, drec.source_tier.value, drec.confidentiality.value, drec.page_count, drec.toc_page_offset, drec.version_or_date, drec.sha256_checksum, drec.source_owner],
            zebra=(idx % 2 == 1),
        )
    r5 = _style_row(
        ws5, r5,
        ["AUDIT_CHAIN_FOOTER", deal_id, f"v{calc_version}", "SHA-256", "HARD_BLOCK=" + str(hard_block), "Chain Head:", chain_head, "Verified", "FullCalcOnLoad=True", "VeriDesk DCM"],
        zebra=True, bold_cols={1, 2, 7},
    )
    _auto_fit_columns(ws5)

    wb.save(str(out))
    return out, cell_map


def is_libreoffice_runtime_enabled() -> bool:
    """Gate headless LibreOffice execution via ENABLE_LIBREOFFICE_RUNTIME (default true)."""
    raw = os.environ.get("ENABLE_LIBREOFFICE_RUNTIME", "true").strip().lower()
    return raw not in {"0", "false", "no", "off"}


def _find_soffice_binary() -> Optional[str]:
    found = shutil.which("soffice")
    if found:
        return found
    for candidate in (
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
        "/usr/bin/soffice",
        "/usr/local/bin/soffice",
    ):
        if Path(candidate).exists():
            return candidate
    return None


def estimate_formula_count(deal_bundle: Dict[str, Any]) -> int:
    """Compute exact live Excel formula count for any deal bundle."""
    import tempfile as _tf

    with _tf.TemporaryDirectory() as _td:
        out_p, _ = generate_excel_workbook(deal_bundle, Path(_td) / "count.xlsx")
        wb = openpyxl.load_workbook(str(out_p), data_only=False)
        return sum(
            1
            for ws in wb.worksheets
            for row in ws.iter_rows(values_only=True)
            for v in row
            if isinstance(v, str) and v.startswith("=")
        )


def verify_excel_with_libreoffice(
    xlsx_path: str | Path,
    expected_decimals: Dict[str, Optional[Decimal]],
    cell_map: Optional[Dict[str, Tuple[str, str]]] = None,
    rel_tol: Decimal = Decimal("1e-9"),
) -> Dict[str, Any]:
    """
    Execute headless LibreOffice recalculation on a disposable temp copy of `xlsx_path`,
    scan all sheets for formula errors (`#REF!`, `#VALUE!`, `#DIV/0!`, etc.), and assert
    <= 1e-9 relative parity against `expected_decimals`. Returns `SKIPPED_RUNTIME_DISABLED`
    when `ENABLE_LIBREOFFICE_RUNTIME=false`, or `SKIPPED_NO_LO` when `soffice` is absent.
    """
    if not is_libreoffice_runtime_enabled():
        return {
            "status": "SKIPPED_RUNTIME_DISABLED",
            "verified": None,
            "reason": "ENABLE_LIBREOFFICE_RUNTIME is false; skipped headless LibreOffice recalculation.",
            "checked_cells": 0,
            "max_rel_diff": None,
            "formula_errors": [],
        }

    soffice = _find_soffice_binary()
    if not soffice:
        return {
            "status": "SKIPPED_NO_LO",
            "verified": None,
            "reason": "LibreOffice (soffice) not found on host; skipped headless recalculation.",
            "checked_cells": 0,
            "max_rel_diff": None,
            "formula_errors": [],
        }

    src = Path(xlsx_path)
    if not src.exists():
        raise FileNotFoundError(f"Workbook not found: {src}")

    timeout_sec = int(os.environ.get("LIBREOFFICE_TIMEOUT_SEC", "60"))
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        copy_in = tmp / f"input_{src.name}"
        shutil.copy2(src, copy_in)
        out_dir = tmp / "recalc_out"
        out_dir.mkdir(parents=True, exist_ok=True)
        lo_profile = (tmp / "lo_profile").as_uri()

        cmd = [
            soffice,
            "--headless",
            "--norestore",
            f"-env:UserInstallation={lo_profile}",
            "--convert-to",
            "xlsx",
            "--outdir",
            str(out_dir),
            str(copy_in),
        ]
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_sec)
        except subprocess.TimeoutExpired:
            return {
                "status": "LO_TIMEOUT",
                "verified": False,
                "reason": f"LibreOffice headless recalculation exceeded {timeout_sec}s timeout.",
                "checked_cells": 0,
                "max_rel_diff": None,
                "formula_errors": [],
            }
        recalc_path = out_dir / copy_in.name
        if proc.returncode != 0 or not recalc_path.exists():
            return {
                "status": "LO_EXEC_ERROR",
                "verified": False,
                "reason": proc.stderr.strip() or proc.stdout.strip() or f"returncode={proc.returncode}",
                "checked_cells": 0,
                "max_rel_diff": None,
                "formula_errors": [],
            }

        wb_eval = openpyxl.load_workbook(str(recalc_path), data_only=True)
        formula_errors: List[str] = []
        for ws in wb_eval.worksheets:
            for row in ws.iter_rows(values_only=False):
                for cell in row:
                    val = cell.value
                    if isinstance(val, str) and any(err in val for err in EXCEL_ERROR_TOKENS):
                        formula_errors.append(f"{ws.title}!{cell.coordinate}={val}")

        checked = 0
        max_rel = D("0")
        mismatches: List[Dict[str, str]] = []
        if cell_map:
            for metric_id, exp_val in expected_decimals.items():
                if exp_val is None or metric_id not in cell_map:
                    continue
                sname, coord = cell_map[metric_id]
                if sname not in wb_eval.sheetnames:
                    continue
                raw_lo = wb_eval[sname][coord].value
                if raw_lo is None or isinstance(raw_lo, str):
                    mismatches.append({"metric_id": metric_id, "coord": f"{sname}!{coord}", "expected": str(exp_val), "actual": str(raw_lo)})
                    continue
                lo_dec = Decimal(str(raw_lo))
                denom = max(abs(exp_val), Decimal("1"))
                rel_diff = abs(lo_dec - exp_val) / denom
                if rel_diff > max_rel:
                    max_rel = rel_diff
                if rel_diff > rel_tol:
                    mismatches.append({"metric_id": metric_id, "coord": f"{sname}!{coord}", "expected": str(exp_val), "actual": str(lo_dec), "rel_diff": str(rel_diff)})
                checked += 1

        passed = len(formula_errors) == 0 and len(mismatches) == 0
        return {
            "status": "VERIFIED" if passed else "PARITY_FAILED",
            "verified": passed,
            "checked_cells": checked,
            "max_rel_diff": str(max_rel),
            "formula_errors": formula_errors,
            "mismatches": mismatches,
        }
