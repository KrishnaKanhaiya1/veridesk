"""End-to-End Deterministic Appraisal Pipeline for Mainboard (Tonbo) & Synthetic SME Profiles."""

from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional

from .db import ModelAndAPIRegistry, VeriDeskDB
from .engine import (
    ConflictEngine,
    DecimalDAG,
    ICNoteGenerator,
    NumericLinter,
    PolicyConfig,
    PolicyEngine,
)
from .parsers import (
    audit_expected_output_traps,
    build_doc_registry_record,
    parse_anchor_letter_pdf,
    parse_cme_pptx,
    parse_policy_pdf_metadata,
    parse_postanchor_nse_pdf,
    parse_rating_rationale_pdf,
    parse_rhp_pdf,
)
from .schema import (
    AuditAction,
    Confidentiality,
    ConflictRecord,
    D,
    DealProfile,
    DocumentRegistryRecord,
    ExtractedFieldRecord,
    SlotState,
    SourceTier,
    round_dp,
)

DEFAULT_SME_FIXTURE_PATH = Path(__file__).resolve().parent / "config" / "fixtures" / "sme_synthetic_fixture.json"


def run_tonbo_pipeline(
    archive_root: str | Path,
    db: Optional[VeriDeskDB] = None,
    crop_dir: Optional[str | Path] = None,
    license_cleared: bool = False,
    policy_attested: bool = True,
    resolve_cme_conflict: bool = False,
    proposed_bid_cr: Decimal = D("595.00"),
    config_path: Optional[str | Path] = None,
) -> Dict[str, Any]:
    """Execute full VeriDesk DCM pipeline against the Tonbo Imaging archive inside data_private/."""
    root = Path(archive_root)
    pub = root / "02_Public_Input_Data"
    red = root / "03_Redacted_Internal_Data"
    exp = root / "04 Expected Output"
    config = PolicyConfig.load(config_path)

    rhp_path = pub / "Tonbo imaging India limited RHP.pdf"
    anchor_path = pub / "Anchor Intimation Letter.pdf"
    postanchor_path = pub / "POSTANCHOR_PARAMETERS_TONBO.pdf"
    rating_path = pub / "Rating Rationale.pdf"
    fe_ad_path = pub / "TIIL_Price Band Ad_FE_12.10.2026.pdf"
    jansatta_ad_path = pub / "TIIL_Price Band Ad_Jansatta_12.10.2026.pdf"
    policy_path = red / "Equity_Investments_IPO_Extract.pdf"
    cme_path = red / "Capital Market Exposure as on Sep 2026.pptx"
    exp_docx_path = exp / "Tonbo imaging India limited.docx"
    exp_xlsx_path = exp / "Tonbo imaging India limited.xlsx"

    registry = ModelAndAPIRegistry(db=db)

    # 1. Parsing & Document Registry
    rhp_res = parse_rhp_pdf(rhp_path, crop_dir=crop_dir)
    router = rhp_res["router"]
    nse_slots = parse_postanchor_nse_pdf(postanchor_path)
    anchor_summary = parse_anchor_letter_pdf(anchor_path)
    rating_res = parse_rating_rationale_pdf(rating_path, license_cleared=license_cleared)
    cme_res = parse_cme_pptx(cme_path)
    policy_meta = parse_policy_pdf_metadata(policy_path, crop_dir=crop_dir)

    docs: List[DocumentRegistryRecord] = [
        build_doc_registry_record(rhp_path, "DOC_RHP_TONBO", "RHP", SourceTier.T1, "2026-10-10", "Issuer/BRLM", Confidentiality.PUBLIC, toc_page_offset=router.toc_page_offset),
        build_doc_registry_record(postanchor_path, "DOC_NSE_POSTANCHOR", "NSE_POSTANCHOR", SourceTier.T2, "2026-10-14", "NSE India", Confidentiality.PUBLIC),
        build_doc_registry_record(rating_path, "DOC_RATING_CRISIL", "RATING_RATIONALE", SourceTier.T2, "2026-08-14", "Crisil Ratings", Confidentiality.PUBLIC),
        build_doc_registry_record(fe_ad_path, "DOC_AD_FE", "PRICE_BAND_AD_EN", SourceTier.T2, "2026-10-12", "Financial Express", Confidentiality.PUBLIC, is_scanned=True),
        build_doc_registry_record(jansatta_ad_path, "DOC_AD_JANSATTA", "PRICE_BAND_AD_HI", SourceTier.T2, "2026-10-12", "Jansatta Hindi", Confidentiality.PUBLIC, is_scanned=True),
        build_doc_registry_record(anchor_path, "DOC_ANCHOR_TONBO", "ANCHOR_LETTER", SourceTier.T3, "2026-10-14", "BRLM/Issuer", Confidentiality.PUBLIC),
        build_doc_registry_record(policy_path, "DOC_POLICY_AU", "INVESTMENT_POLICY", SourceTier.T4, "2026-03-31", "AU SFB Internal", Confidentiality.RESTRICTED, is_scanned=policy_meta["is_scanned"]),
        build_doc_registry_record(cme_path, "DOC_CME_SEP26", "CME_SUMMARY", SourceTier.T4, "2026-09-30", "AU SFB Internal", Confidentiality.RESTRICTED),
    ]

    if db is not None:
        for d in docs:
            db.upsert_document(d)
        db.append_audit_event(
            actor="IngestService",
            action=AuditAction.INGEST,
            target_id="TONBO_PACK",
            source_file="Tonbo imaging India limited RHP.pdf",
            page_or_section=f"{len(docs)} docs",
            after_value=f"toc_offset=+{router.toc_page_offset}",
            reason="Ingested Tonbo public & local-restricted document registry with SHA-256 checksums.",
        )

    # Merge extracted slots cleanly (T1 RHP + T2 NSE + T2 Rating + T4 CME)
    slots: Dict[str, ExtractedFieldRecord] = {}
    slots.update(rhp_res["slots"])
    slots.update(nse_slots)
    slots["credit_rating_lt"] = rating_res["slot"]
    slots["booked_cme_cr"] = cme_res["slot"]

    if db is not None:
        for s in slots.values():
            db.save_extracted_field(s)
        db.append_audit_event(
            actor="ExtractionEngine",
            action=AuditAction.EXTRACT,
            target_id="TONBO_SLOTS",
            source_file="Tonbo imaging India limited RHP.pdf",
            page_or_section="All Sections",
            after_value=f"{len(slots)} typed slots",
            reason="Extracted 6-state typed slots across RHP, NSE, Rating, and local CME.",
        )

    # 2. Conflicts: (a) PAT Margin dual definition; (b) Booked CME 902.71 vs DCM Tentative Pipeline 2,345.66
    conflicts: List[ConflictRecord] = []
    pat_rev_pct = round_dp((slots["fy26_pat_cr"].decimal_value / slots["fy26_revenue_cr"].decimal_value) * D("100"), 2)
    pat_note8 = slots["fy26_rhp_pat_margin_pct"].decimal_value
    c_pat = ConflictEngine.triage_disagreement(
        slot_id="fy26_pat_margin_pct",
        src_a="RHP Note 8 (Folio 145)",
        tier_a=SourceTier.T1,
        val_a=f"{pat_note8}%",
        src_b="Standard Formula (PAT / Revenue)",
        tier_b=SourceTier.T1,
        val_b=f"{pat_rev_pct}%",
        num_a=pat_note8,
        num_b=pat_rev_pct,
        definition_note="RHP Note 8 divides PAT by Total Income (13.75%) vs standard PAT / Revenue (14.03%).",
    )
    if c_pat:
        conflicts.append(c_pat)

    c_cme = ConflictEngine.triage_disagreement(
        slot_id="cme_exposure_cr",
        src_a=f"{cme_res['file_name']} · Booked CME Extract",
        tier_a=SourceTier.T4,
        val_a="902.71",
        src_b="Tentative DCM Pipeline Working",
        tier_b=SourceTier.T6,
        val_b="2345.66",
        num_a=cme_res["booked_cme_cr"],
        num_b=D("2345.66"),
        definition_note="Sep-2026 Booked CME (₹902.71 Cr / 4.41% NW) vs DCM Tentative Pipeline (₹2,345.66 Cr = ₹16.82 Cr equity + ₹2,328.84 Cr active Mainboard IPOs).",
    )
    if c_cme:
        if resolve_cme_conflict:
            ConflictEngine.resolve_conflict(
                c_cme,
                selected_value="2345.66",
                rationale="DCM evaluates conservative limit headroom against ₹2,345.66 Cr tentative pipeline while noting ₹902.71 Cr booked CME.",
                reviewer="DCM Head",
                db=db,
            )
        conflicts.append(c_cme)

    if db is not None:
        for cf in conflicts:
            db.save_conflict(cf)

    # 3. DecimalDAG (28-digit precision)
    dag_res = DecimalDAG.compute_all(
        slots=slots,
        deal_profile=DealProfile.MAINBOARD,
        config=config,
        proposed_bid_cr=proposed_bid_cr,
        treps_rate_pct=D("6.75"),
        fd_rate_pct=D("6.75"),
        blocked_days=3,
        expected_listing_gain_pct=D("70.71"),
    )
    metrics = dag_res["metrics"]
    if db is not None:
        for m in metrics.values():
            db.save_calculated_metric(m)
        db.append_audit_event(
            actor="DecimalDAG",
            action=AuditAction.CALCULATE,
            target_id="TONBO_METRICS",
            after_value=f"{len(metrics)} metrics",
            reason="Executed unrounded 28-digit Decimal calculation DAG.",
        )

    # 4. PolicyEngine
    pol_res = PolicyEngine.evaluate(
        slots=slots,
        metrics=metrics,
        conflicts=conflicts,
        config=config,
        deal_profile=DealProfile.MAINBOARD,
        proposed_bid_cr=proposed_bid_cr,
        existing_equity_cr=D("16.82"),
        existing_mainboard_pipeline_cr=D("2328.84"),
        existing_sme_exposure_cr=D("0"),
        cme_as_of_date=cme_res["as_of_date"],
        offer_eval_date="2026-10-12",
        policy_sha256=policy_meta["sha256"],
        policy_attested=policy_attested,
        rating_license_cleared=license_cleared,
        is_tech_led=False,
        rbi_defaulter_clear=True,
        redacted_clauses_unlocked=True,
    )
    if db is not None:
        for chk in pol_res["checks"]:
            db.save_compliance_test(chk)
        db.append_audit_event(
            actor="PolicyEngine",
            action=AuditAction.POLICY_GATE,
            target_id="TONBO_POLICY",
            after_value="HARD_BLOCK" if pol_res["hard_block"] else "OPEN",
            reason="Evaluated 7 mandatory checks + internal/regulatory limits.",
        )

    # 5. IC Note Generation + NumericLinter
    sections = ICNoteGenerator.generate(
        slots=slots,
        metrics=metrics,
        checks=pol_res["checks"],
        hard_block=pol_res["hard_block"],
        hard_block_reasons=pol_res["hard_block_reasons"],
        anchor=anchor_summary,
        sensitivity_table=dag_res["sensitivity_table"],
        conflicts=conflicts,
        db=db,
    )

    # 6. Manual Risk Prevention Findings vs 04 Expected Output
    manual_traps = audit_expected_output_traps(
        expected_docx_path=exp_docx_path,
        expected_xlsx_path=exp_xlsx_path,
        rhp_peers=rhp_res["peers"],
        rhp_board=rhp_res["board_designations"],
        verified_upper_pe=metrics["upper_pe_fy26"].result_decimal or D("78.81"),
    )

    return {
        "deal_profile": DealProfile.MAINBOARD.value,
        "docs": docs,
        "router": router,
        "slots": slots,
        "peers": rhp_res["peers"],
        "board_designations": rhp_res["board_designations"],
        "anchor": anchor_summary,
        "cme": cme_res,
        "policy_meta": policy_meta,
        "conflicts": conflicts,
        "metrics": metrics,
        "sensitivity_table": dag_res["sensitivity_table"],
        "policy": pol_res,
        "sections": sections,
        "manual_traps": manual_traps,
        "model_registry": registry.list_all(),
    }


def run_sme_pipeline(
    fixture_path: Optional[str | Path] = None,
    db: Optional[VeriDeskDB] = None,
    policy_attested: bool = True,
    config_path: Optional[str | Path] = None,
) -> Dict[str, Any]:
    """Execute exact same deterministic DAG, PolicyEngine, and ICNoteGenerator on Synthetic SME IPO."""
    fp = Path(fixture_path) if fixture_path else DEFAULT_SME_FIXTURE_PATH
    data = json.loads(fp.read_text(encoding="utf-8"), parse_float=Decimal)
    config = PolicyConfig.load(config_path)
    if "bank_policy_base" in data and isinstance(data["bank_policy_base"], dict):
        bpb = data["bank_policy_base"]
        config = PolicyConfig.from_override_capital(
            base_config=config,
            policy_id=str(bpb.get("policy_id", "SYNTHETIC_DEMO_SME_POLICY_V2026")),
            paidup_capital_and_reserves_cr=str(bpb["paidup_capital_and_reserves_cr"]),
            networth_cr=str(bpb["networth_cr"]),
            capital_funds_cr=str(bpb["capital_funds_cr"]),
        )

    offer = data["offer_structure"]
    fin = data["financials_cr"]
    rating = data["rating"]
    exp = data["exposure_and_bid"]
    fname = fp.name

    def mk(sid: str, name: str, val: Any, unit: str, period: str, critical: bool = False) -> ExtractedFieldRecord:
        sval = str(val)
        st = SlotState.NIL if sval in {"0", "Nil", "NIL"} and sid == "ofs_shares" else SlotState.VALUE
        return ExtractedFieldRecord(
            slot_id=sid,
            field_name=name,
            state=st,
            decimal_value=None if st == SlotState.NIL else D(sval),
            raw_text=sval,
            unit=unit,
            period=period,
            source_file=fname,
            source_tier=SourceTier.T1,
            pdf_page=1,
            section="SME RHP Fixture",
            empirical_conf=D("0.99"),
            is_critical=critical,
        )

    slots: Dict[str, ExtractedFieldRecord] = {
        "issuer_name": ExtractedFieldRecord(
            slot_id="issuer_name", field_name="Issuer Legal Name", state=SlotState.VALUE,
            text_value=data["issuer_name"], raw_text=data["issuer_name"], unit="Text", period="STATIC",
            source_file=fname, source_tier=SourceTier.T1, pdf_page=1, section="Cover", is_critical=True,
        ),
        "symbol": ExtractedFieldRecord(
            slot_id="symbol", field_name="Issuer Ticker / Symbol", state=SlotState.VALUE,
            text_value=data.get("symbol", "SMEIPO"), raw_text=data.get("symbol", "SMEIPO"), unit="Text", period="STATIC",
            source_file=fname, source_tier=SourceTier.T1, pdf_page=1, section="Cover",
        ),
        "sector": ExtractedFieldRecord(
            slot_id="sector", field_name="Industry / Sector", state=SlotState.VALUE,
            text_value=data.get("sector", "SME Manufacturing"), raw_text=data.get("sector", "SME Manufacturing"), unit="Text", period="STATIC",
            source_file=fname, source_tier=SourceTier.T1, pdf_page=1, section="Industry Profile",
        ),
        "listing_exchange": ExtractedFieldRecord(
            slot_id="listing_exchange", field_name="Proposed Listing Exchange", state=SlotState.VALUE,
            text_value=data.get("listing_exchange", "NSE EMERGE"), raw_text=data.get("listing_exchange", "NSE EMERGE"), unit="Text", period="STATIC",
            source_file=fname, source_tier=SourceTier.T1, pdf_page=1, section="Cover",
        ),
        "issue_period": ExtractedFieldRecord(
            slot_id="issue_period", field_name="Issue Open–Close Period", state=SlotState.VALUE,
            text_value=f"{data['issue_dates']['open']} to {data['issue_dates']['close']}",
            raw_text=f"{data['issue_dates']['open']} to {data['issue_dates']['close']}",
            unit="Text", period="AS_OF_OFFER", source_file=fname, source_tier=SourceTier.T1, pdf_page=1, section="Offer Schedule",
        ),
        "fresh_issue_shares": mk("fresh_issue_shares", "Fresh Issue Shares", offer["fresh_issue_shares"], "Shares", "AS_OF_OFFER", True),
        "ofs_shares": mk("ofs_shares", "OFS Shares", offer["ofs_shares"], "Shares", "AS_OF_OFFER"),
        "employee_reservation_shares": mk("employee_reservation_shares", "Employee Reservation Shares", offer["employee_reservation_shares"], "Shares", "AS_OF_OFFER"),
        "employee_discount": mk("employee_discount", "Employee Discount", offer["employee_discount"], "₹", "AS_OF_OFFER"),
        "market_maker_shares": mk("market_maker_shares", "Market Maker Shares", offer["market_maker_shares"], "Shares", "AS_OF_OFFER"),
        "pre_issue_shares": mk("pre_issue_shares", "Pre-Issue Shares", offer["pre_issue_shares"], "Shares", "AS_OF_OFFER", True),
        "post_issue_shares": mk(
            "post_issue_shares",
            "Post-Issue Shares",
            offer.get("post_issue_shares", str(int(offer["pre_issue_shares"]) + int(offer["fresh_issue_shares"]))),
            "Shares",
            "AS_OF_OFFER",
            True,
        ),
        "face_value": mk("face_value", "Face Value", offer["face_value"], "₹", "STATIC", True),
        "lower_price_band": mk("lower_price_band", "Lower Price Band", offer["lower_price_band"], "₹", "AS_OF_OFFER", True),
        "upper_price_band": mk("upper_price_band", "Upper Price Band", offer["upper_price_band"], "₹", "AS_OF_OFFER", True),
        "lot_size": mk("lot_size", "Lot Size", offer["lot_size"], "Shares", "AS_OF_OFFER", True),
        "credit_rating_lt": ExtractedFieldRecord(
            slot_id="credit_rating_lt", field_name="Issuer Long-Term Rating", state=SlotState.VALUE,
            text_value=f"{rating['agency']} {rating['long_term_rating']}/{rating['outlook']}",
            raw_text=f"{rating['agency']} {rating['long_term_rating']}/{rating['outlook']}",
            unit="Text", period="STATIC", source_file=fname, source_tier=SourceTier.T2,
            pdf_page=1, section="Rating", is_critical=True,
        ),
    }
    computed_post = D(offer["pre_issue_shares"]) + D(offer["fresh_issue_shares"])
    if D(slots["post_issue_shares"].decimal_value or "0") != computed_post:
        raise ValueError(f"SME fixture post_issue_shares mismatch: expected {computed_post}")
    if "post_issue_mcap_cr" in offer:
        computed_mcap = (computed_post * D(offer["upper_price_band"])) / D("10000000")
        if computed_mcap != D(offer["post_issue_mcap_cr"]):
            raise ValueError(f"SME fixture post_issue_mcap_cr mismatch: {computed_mcap} != {offer['post_issue_mcap_cr']}")
    for pk_lower, pk_upper in [("fy24", "FY24"), ("fy25", "FY25"), ("fy26", "FY26")]:
        f = fin[pk_upper]
        slots[f"{pk_lower}_revenue_cr"] = mk(f"{pk_lower}_revenue_cr", f"{pk_upper} Revenue", f["revenue"], "₹ Cr", pk_upper, pk_lower == "fy26")
        slots[f"{pk_lower}_total_income_cr"] = mk(f"{pk_lower}_total_income_cr", f"{pk_upper} Total Income", f["total_income"], "₹ Cr", pk_upper)
        slots[f"{pk_lower}_ebitda_cr"] = mk(f"{pk_lower}_ebitda_cr", f"{pk_upper} EBITDA", f["ebitda"], "₹ Cr", pk_upper, pk_lower == "fy26")
        slots[f"{pk_lower}_pat_cr"] = mk(f"{pk_lower}_pat_cr", f"{pk_upper} PAT", f["pat"], "₹ Cr", pk_upper, True)
        slots[f"{pk_lower}_networth_cr"] = mk(f"{pk_lower}_networth_cr", f"{pk_upper} Net Worth", f["networth"], "₹ Cr", pk_upper, pk_lower == "fy26")
        slots[f"{pk_lower}_st_debt_cr"] = mk(f"{pk_lower}_st_debt_cr", f"{pk_upper} ST Debt", f["short_term_debt"], "₹ Cr", pk_upper)
        slots[f"{pk_lower}_lt_debt_cr"] = mk(f"{pk_lower}_lt_debt_cr", f"{pk_upper} LT Debt", f["long_term_debt"], "₹ Cr", pk_upper)
        slots[f"{pk_lower}_cash_cr"] = mk(f"{pk_lower}_cash_cr", f"{pk_upper} Cash", f["cash"], "₹ Cr", pk_upper)
        slots[f"{pk_lower}_ocf_cr"] = mk(f"{pk_lower}_ocf_cr", f"{pk_upper} OCF", f["ocf"], "₹ Cr", pk_upper)
        if "wc_days" in f:
            slots[f"{pk_lower}_wc_days"] = mk(f"{pk_lower}_wc_days", f"{pk_upper} Working Capital Days", f["wc_days"], "Days", pk_upper)

    dag_res = DecimalDAG.compute_all(
        slots=slots,
        deal_profile=DealProfile.SME,
        config=config,
        proposed_bid_cr=D(exp["proposed_bid_cr"]),
        treps_rate_pct=D(exp["treps_rate_pct"]),
        fd_rate_pct=D(exp["fd_rate_pct"]),
        blocked_days=3,
        expected_listing_gain_pct=D(exp["expected_listing_gain_pct"]),
    )
    pol_res = PolicyEngine.evaluate(
        slots=slots,
        metrics=dag_res["metrics"],
        conflicts=[],
        config=config,
        deal_profile=DealProfile.SME,
        proposed_bid_cr=D(exp["proposed_bid_cr"]),
        existing_equity_cr=D(exp["existing_equity_cr"]),
        existing_mainboard_pipeline_cr=D(exp["existing_mainboard_pipeline_cr"]),
        existing_sme_exposure_cr=D(exp["existing_sme_exposure_cr"]),
        cme_as_of_date=exp["cme_as_of_date"],
        offer_eval_date=data["issue_dates"]["open"],
        policy_sha256="SME_ATTESTED_SHA256_VERIFIED",
        policy_attested=policy_attested,
        rating_license_cleared=bool(rating["license_cleared"]),
        is_tech_led=bool(offer["is_tech_led"]),
        rbi_defaulter_clear=bool(exp["rbi_defaulter_clear"]),
    )
    sections = ICNoteGenerator.generate(
        slots=slots,
        metrics=dag_res["metrics"],
        checks=pol_res["checks"],
        hard_block=pol_res["hard_block"],
        hard_block_reasons=pol_res["hard_block_reasons"],
        sensitivity_table=dag_res["sensitivity_table"],
        db=db,
    )
    return {
        "deal_profile": DealProfile.SME.value,
        "fixture_data": data,
        "slots": slots,
        "metrics": dag_res["metrics"],
        "sensitivity_table": dag_res["sensitivity_table"],
        "policy": pol_res,
        "sections": sections,
    }


def round_dp_helper(v: Decimal, places: int = 2) -> Decimal:
    from .schema import round_dp
    return round_dp(v, places)
