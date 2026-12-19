"""Comprehensive Pytest Suite for VeriDesk DCM Core."""

from __future__ import annotations

import sqlite3
from decimal import Decimal
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.benchmarks.eval_benchmark import _build_10_hallucination_attacks, run_benchmark
from backend.veridesk_core.api import app
from backend.veridesk_core.db import EgressGuard, ModelAndAPIRegistry, SecurityEgressViolation, VeriDeskDB
from backend.veridesk_core.engine import (
    ConflictEngine,
    DecimalDAG,
    ICNoteGenerator,
    NumericLinter,
    PolicyConfig,
    PolicyEngine,
    apply_reviewer_override,
)
from backend.veridesk_core.parsers import parse_indian_decimal
from backend.veridesk_core.pipeline import run_sme_pipeline, run_tonbo_pipeline
from backend.veridesk_core.schema import (
    AuditAction,
    ComplianceStatus,
    Confidentiality,
    ConflictClass,
    D,
    DealProfile,
    DocumentRegistryRecord,
    ExtractedFieldRecord,
    SlotState,
    SourceTier,
    round_dp,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
ARCHIVE_ROOT = REPO_ROOT / "data_private" / "usecase 2_IPO Working Note"


def test_decimal_forbids_float() -> None:
    with pytest.raises(TypeError):
        D(852.18)


def test_indian_decimal_and_vernacular_parser() -> None:
    assert parse_indian_decimal("1,21,74,046") == (D("12174046"), SlotState.VALUE)
    assert parse_indian_decimal("१,२१,७४,०४६") == (D("12174046"), SlotState.VALUE)
    assert parse_indian_decimal("(₹177.37)") == (D("-177.37"), SlotState.VALUE)
    assert parse_indian_decimal("Nil") == (None, SlotState.NIL)
    assert parse_indian_decimal("[REDACTED]") == (None, SlotState.REDACTED)
    assert parse_indian_decimal("NA") == (None, SlotState.NOT_APPLICABLE)
    assert parse_indian_decimal("[●]") == (None, SlotState.NOT_FOUND)


def test_sqlite_triggers_and_sha256_audit_chain(tmp_path: Path) -> None:
    db = VeriDeskDB(tmp_path / "audit.db")
    db.append_audit_event("analyst", AuditAction.INGEST, "DOC1", "Initial ingest", after_value="sha1")
    db.append_audit_event("reviewer", AuditAction.OVERRIDE_SLOT, "slot1", "Fix value", before_value="10", after_value="12")
    ok, count, err = db.verify_audit_chain()
    assert ok is True
    assert count == 2
    assert err is None

    with pytest.raises(sqlite3.DatabaseError):
        db.conn.execute("UPDATE audit_event SET after_value='999' WHERE seq_no=1")
    with pytest.raises(sqlite3.DatabaseError):
        db.conn.execute("DELETE FROM audit_event WHERE seq_no=2")
    db.close()


def test_egress_guard_blocks_restricted_and_allows_public(tmp_path: Path) -> None:
    db = VeriDeskDB(tmp_path / "sec.db")
    pub_doc = DocumentRegistryRecord(
        doc_id="D_PUB", file_name="rhp.pdf", doc_type="RHP", source_tier=SourceTier.T1,
        version_or_date="2026-10-10", source_owner="Issuer", confidentiality=Confidentiality.PUBLIC,
        sha256_checksum="a" * 64,
    )
    priv_doc = DocumentRegistryRecord(
        doc_id="D_PRIV", file_name="policy.pdf", doc_type="POLICY", source_tier=SourceTier.T4,
        version_or_date="2026-09-30", source_owner="AU Bank", confidentiality=Confidentiality.RESTRICTED,
        sha256_checksum="b" * 64,
    )
    # Public docs allowed on external endpoint; private docs allowed ONLY locally
    EgressGuard.assert_egress_allowed([pub_doc], "https://openrouter.ai/api/v1/chat/completions", db=db)
    EgressGuard.assert_egress_allowed([priv_doc], "http://127.0.0.1:8000/ocr", db=db)
    with pytest.raises(SecurityEgressViolation):
        EgressGuard.assert_egress_allowed([pub_doc, priv_doc], "https://api.groq.com/openai/v1/chat/completions", db=db)
    ok, count, _ = db.verify_audit_chain()
    assert ok is True and count == 1
    db.close()


def test_conflict_triage_and_non_silent_resolution(tmp_path: Path) -> None:
    db = VeriDeskDB(tmp_path / "conf.db")
    r_info = ConflictEngine.triage_disagreement(
        "mcap", "Chittorgarh", SourceTier.T5, "4009.75", "Inc42", SourceTier.T5, "4009.8", D("4009.75"), D("4009.8")
    )
    assert r_info is not None and r_info.conflict_class == ConflictClass.ROUNDING_VARIANCE_INFO and not r_info.is_blocking

    c_block = ConflictEngine.triage_disagreement(
        "listing", "INDmoney", SourceTier.T5, "BSE", "5paisa", SourceTier.T5, "BSE, NSE"
    )
    assert c_block is not None and c_block.conflict_class == ConflictClass.BLOCKING_CONFLICT and c_block.is_blocking

    with pytest.raises(ValueError):
        ConflictEngine.resolve_conflict(c_block, "BSE, NSE", "", "Reviewer")

    resolved = ConflictEngine.resolve_conflict(c_block, "BSE, NSE", "Confirmed per RHP cover page", "Reviewer", db=db)
    assert resolved.is_blocking is False and resolved.resolution_status == "RESOLVED"
    db.close()


def test_sme_synthetic_generalization_and_api(tmp_path: Path) -> None:
    db = VeriDeskDB(tmp_path / "sme.db")
    res = run_sme_pipeline(db=db)
    m = res["metrics"]
    assert res["deal_profile"] == "SME"
    assert m["gross_issue_size_cr"].result_decimal == D("45")
    assert m["market_maker_cr"].result_decimal == D("2.25")
    assert m["post_issue_mc_upper_cr"].result_decimal == D("165")
    assert res["policy"]["hard_block"] is False
    sme_lim = next(c for c in res["policy"]["checks"] if c.rule_id == "LIM_SME_1_5")
    assert sme_lim.status == ComplianceStatus.PASS
    assert sme_lim.headroom == D("135.00")
    chk_mcap_sme = next(c for c in res["policy"]["checks"] if c.rule_id == "CHK_02_MCAP")
    assert chk_mcap_sme.status == ComplianceStatus.PASS
    assert "SME" in chk_mcap_sme.threshold and "Mainboard" in chk_mcap_sme.reviewer_note
    assert len(res["sections"]) == 10
    assert all(s.linter_status == "PASS" for s in res["sections"])
    db.close()

    client = TestClient(app)
    r_health = client.get("/health")
    assert r_health.status_code == 200 and r_health.json()["precision"] == "Decimal-28"
    r_sme = client.post("/evaluate/sme")
    assert r_sme.status_code == 200 and r_sme.json()["hard_block"] is False


@pytest.mark.skipif(not ARCHIVE_ROOT.exists(), reason="data_private archive not present")
def test_tonbo_real_archive_ground_truth_and_adversarial(tmp_path: Path) -> None:
    db = VeriDeskDB(tmp_path / "tonbo.db")
    res = run_tonbo_pipeline(ARCHIVE_ROOT, db=db, crop_dir=tmp_path / "crops", license_cleared=False, policy_attested=True)
    m = res["metrics"]

    # RHP TOC auto-calibration (+5)
    assert res["router"].page_count == 554
    assert res["router"].toc_page_offset == 5
    assert res["router"].resolve_folio(86) == 91
    assert res["router"].resolve_folio(92) == 97
    assert res["router"].resolve_folio(138) == 143

    # Exact 100% OFS Offer & Valuation Math
    assert res["slots"]["fresh_issue_shares"].state == SlotState.NIL
    assert res["slots"]["net_proceeds_cr"].state == SlotState.NOT_APPLICABLE
    assert m["gross_offer_shares"].result_decimal == D("12174046")
    assert m["gross_issue_size_cr"].result_decimal == D("852.18322")
    assert m["net_issue_size_cr"].result_decimal == D("852.09222")
    assert m["issue_size_identity_drift_cr"].result_decimal == D("0")
    assert m["post_issue_mc_upper_cr"].result_decimal == D("4009.747")
    assert round_dp(m["post_issue_free_float_pct"].result_decimal, 2) == D("21.25")
    assert round_dp(m["fy26_post_issue_eps"].result_decimal, 4) == D("8.8824")
    assert round_dp(m["upper_pe_fy26"].result_decimal, 2) == D("78.81")
    assert round_dp(m["lower_pe_fy26"].result_decimal, 2) == D("74.87")
    assert m["enterprise_value_cr"].result_decimal == D("4087.179")
    assert round_dp(m["ev_ebitda_fy26"].result_decimal, 2) == D("39.07")
    assert round_dp(m["debt_to_equity_fy26"].result_decimal, 2) == D("0.21")
    assert round_dp(m["ofs_safe_pb_fy26"].result_decimal, 2) == D("7.25")

    # Critical Traps & Anchor Book (43 rows)
    assert m["q1_fy27_stub_pe"].result_decimal is None
    assert m["q1_fy27_stub_pe"].display_value == "NOT_APPLICABLE"
    assert round_dp(m["fy26_pat_margin_rev_pct"].result_decimal, 2) == D("14.03")
    assert round_dp(m["fy26_pat_margin_tot_inc_pct"].result_decimal, 2) == D("13.75")
    anc = res["anchor"]
    assert anc.total_rows == 43
    assert anc.total_shares == D("3648013")
    assert anc.total_amount_cr == D("255.36091")
    assert anc.mf_count == 12 and anc.mf_scheme_count == 25 and anc.mf_pct == D("57.72")
    assert anc.insurer_count == 4 and anc.insurer_scheme_count == 9 and anc.insurer_pct == D("7.83")
    assert anc.domestic_institutional_pct == D("65.55")
    assert anc.top5_pct == D("31.69") and anc.top10_pct == D("51.37")

    # Rating conditional + CME headroom + 4 Manual traps
    chk_rating = next(c for c in res["policy"]["checks"] if c.rule_id == "CHK_01_RATING")
    assert chk_rating.status == ComplianceStatus.CONDITIONAL
    lim_mb = next(c for c in res["policy"]["checks"] if c.rule_id == "LIM_MAINBOARD_15")
    assert lim_mb.headroom == D("20.20")
    assert len(res["manual_traps"]) == 4

    # Non-destructive reviewer override preserves audit trail & hash chain
    ov = apply_reviewer_override(
        res["slots"], "contingent_bg_cr", "789.34", SlotState.VALUE, "DCM Reviewer", "Verified BG folio 92", version=2, db=db
    )
    assert ov.version == 2
    chain_ok, _, _ = db.verify_audit_chain()
    assert chain_ok is True

    # 12-attack NumericLinter + 5 Adversarial + Executed Naive Baseline
    bench = run_benchmark(ARCHIVE_ROOT)
    assert bench["numeric_linter_12_attacks"]["blocked"] == 12
    assert bench["numeric_linter_12_attacks"]["escape_rate_pct"] == 0.0
    assert all(v["pass"] for v in bench["adversarial_5_cases"].values())
    assert bench["security_and_audit"]["egress_guard_blocked_external"] is True
    assert bench["security_and_audit"]["sqlite_update_trigger_blocked"] is True
    assert bench["security_and_audit"]["sqlite_delete_trigger_blocked"] is True
    assert bench["security_and_audit"]["sha256_chain_valid"] is True
    assert "Naive_Regex_Float_Baseline" in bench["baseline_comparison"]
    assert "executed_trap_outputs" in bench["baseline_comparison"]["Naive_Regex_Float_Baseline"]
    vd_cmp = bench["baseline_comparison"]["VeriDesk_Hybrid_Deterministic_Core"]
    assert vd_cmp["hallucination_escape_rate_pct"] == 0.0
    assert vd_cmp["unflagged_uncertainty_rate_pct"] == 0.0
    assert vd_cmp["formula_parity_ratio"] == "8/8"
    assert vd_cmp["hallucination_blocked_ratio"] == "12/12"
    assert "measured_productivity" in bench
    assert "methodology_note" in bench["baseline_comparison"]["Naive_Regex_Float_Baseline"]
    db.close()


def test_numeric_linter_blocks_bare_integer_bypass() -> None:
    """Permanent regression test proving bare financial integers cannot bypass NumericLinter."""
    from backend.app.deal_store import _build_tonbo_public_cloud_template

    tpl = _build_tonbo_public_cloud_template()
    config = PolicyConfig.load()
    dag_res = DecimalDAG.compute_all(tpl["slots"], DealProfile.MAINBOARD, config, D("595.00"))
    pol_res = PolicyEngine.evaluate(
        tpl["slots"], dag_res["metrics"], [], config, DealProfile.MAINBOARD, D("595.00"),
        D("16.82"), D("2328.84"), D("0"), "2026-09-30", "2026-10-12", "SHA", True, False,
    )
    allowed = NumericLinter.build_allowed_number_set(
        tpl["slots"], dag_res["metrics"], pol_res["checks"], tpl["anchor"], dag_res["sensitivity_table"]
    )
    attack = "FY26 PAT grew 43% to Rs 100 Cr across 95 schemes at a 150x P/E and 30% margin."
    report = NumericLinter.lint_with_offsets(attack, allowed)
    assert report["status"] == "FAIL"
    assert report["passed"] is False
    flagged = {t["token"] for t in report["offending_tokens"]}
    assert {"43", "100", "95", "150", "30"} <= flagged, f"Expected all 5 bare ints flagged, got {flagged}"
    for tok in report["offending_tokens"]:
        assert attack[tok["start"]:tok["end"]] == tok["token"]


def test_public_cloud_template_exact_folio_141_peers_and_anchor_parity() -> None:
    """Verify public cloud fallback carries exact RHP Folio 141 peers, 43-row Anchor & 4 traps."""
    from backend.app.deal_store import _build_tonbo_public_cloud_template

    tpl = _build_tonbo_public_cloud_template()
    peer_map = {p["company"]: p for p in tpl["peers"]}
    assert peer_map["Paras Defence and Space Technologies Limited"]["pe"] == D("117.74")
    assert peer_map["Paras Defence and Space Technologies Limited"]["nav"] == D("90.02")
    assert peer_map["Data Patterns (India) Limited"]["pe"] == D("87.29")
    assert peer_map["Data Patterns (India) Limited"]["nav"] == D("310.08")
    assert peer_map["Astra Microwave Products Limited"]["pe"] == D("83.92")
    assert peer_map["Astra Microwave Products Limited"]["eps_diluted"] == D("20.27")
    assert peer_map["Astra Microwave Products Limited"]["nav"] == D("138.46")
    assert peer_map["Zen Technologies Limited"]["pe"] == D("73.44")
    assert peer_map["Zen Technologies Limited"]["nav"] == D("209.22")
    assert peer_map["Bharat Electronics Limited"]["pe"] == D("45.70")
    assert peer_map["Bharat Electronics Limited"]["nav"] == D("32.82")
    assert tpl["anchor"] is not None and tpl["anchor"].total_rows == 43
    assert tpl["anchor"].total_shares == D("3648013")
    assert tpl["anchor"].total_amount_cr == D("255.36091")
    assert len(tpl["manual_traps"]) == 4
