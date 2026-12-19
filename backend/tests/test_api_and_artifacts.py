"""Comprehensive Phase 2 API, Artifact Generator, LibreOffice Parity & Evidence Cropper Tests."""

from __future__ import annotations

import csv
import io
import json
import re
import time
from decimal import Decimal
from pathlib import Path

import openpyxl
import pytest
from docx import Document
from fastapi.testclient import TestClient

from backend.app.deal_store import DealStore, session_to_generator_bundle
from backend.app.evidence_cropper import CROPS_PRIVATE_DIR, CROPS_PUBLIC_DIR
from backend.app.generators.excel_builder import (
    EXCEL_ERROR_TOKENS,
    generate_excel_workbook,
    verify_excel_with_libreoffice,
)
from backend.app.generators.ic_note_builder import (
    MANDATORY_SECTION_TITLES,
    NumericLinterExportError,
    generate_ic_note_docx,
)
from backend.app.main import app, store
from backend.veridesk_core.schema import D, round_dp

WHITELISTED_EXCEL_FUNCS = {"SUM", "IF", "IFERROR", "ISNUMBER", "ROUND", "ROUNDDOWN"}
EXCEL_FUNC_CALL_RE = re.compile(r"\b([A-Z][A-Z0-9_]*)\s*\(")


def _extract_docx_all_text(docx_path: Path) -> str:
    doc = Document(str(docx_path))
    parts = [p.text for p in doc.paragraphs]
    for tbl in doc.tables:
        for row in tbl.rows:
            for cell in row.cells:
                parts.append(cell.text)
    return "\n".join(parts)


def _assert_valid_5tab_excel(xlsx_path: Path) -> None:
    wb = openpyxl.load_workbook(str(xlsx_path), data_only=False)
    assert wb.sheetnames == [
        "IPO Summary",
        "IPO Working",
        "Policy & Limits",
        "Anchor Analysis",
        "Sources & Exceptions",
    ]
    assert wb.calculation.fullCalcOnLoad is True

    formula_count = 0
    for ws in wb.worksheets:
        for row in ws.iter_rows(values_only=False):
            for cell in row:
                v = cell.value
                if isinstance(v, str):
                    for err in EXCEL_ERROR_TOKENS:
                        assert err not in v, f"Excel error token {err} found at {ws.title}!{cell.coordinate}: {v}"
                    if v.startswith("="):
                        formula_count += 1
                        funcs = set(EXCEL_FUNC_CALL_RE.findall(v))
                        disallowed = funcs - WHITELISTED_EXCEL_FUNCS
                        assert not disallowed, f"Disallowed Excel function(s) {disallowed} in {ws.title}!{cell.coordinate}: {v}"
    assert formula_count >= 40, f"Expected >= 40 live Excel formulas, got {formula_count}"


def test_api_presets_cache_latency_and_rich_payloads() -> None:
    with TestClient(app) as client:
        r_health = client.get("/api/health")
        assert r_health.status_code == 200
        hdata = r_health.json()
        assert hdata["status"] == "ok"
        assert hdata["version"] == "2.0.0"
        assert hdata["precision"] == "Decimal-28"
        assert "archive_present" in hdata
        assert "libreoffice_available" in hdata
        assert hdata["deals_cached"] >= 3
        assert hdata["cache_warmed"] is True

        # Legacy router still mounted cleanly on same FastAPI app
        assert client.get("/health").status_code == 200
        assert client.get("/api/governance/model-registry").json()["count"] >= 7

        # 1. Tonbo Mainboard preset (starts HARD_BLOCK=True due to OPEN cme_exposure_cr conflict)
        t0 = time.perf_counter()
        r_tonbo = client.post("/api/deals/demo/tonbo_mainboard")
        elapsed_ms = (time.perf_counter() - t0) * 1000
        assert r_tonbo.status_code == 200
        assert elapsed_ms < 250.0, f"Warm Tonbo preset took {elapsed_ms:.1f}ms (expected <100ms typical)"
        tonbo = r_tonbo.json()
        assert tonbo["deal_profile"] == "MAINBOARD"
        assert tonbo["hard_block"] is True
        assert len(tonbo["financial_timeseries"]) == 4  # FY24, FY25, FY26, Q1_FY27
        assert len(tonbo["peer_comparison_table"]) == 6  # Issuer + 5 peers
        assert len(tonbo["ic_note_sections_preview"]) == 10
        assert tonbo["confidence_calibration_summary"]["total_slots"] >= 35
        assert "stage_timings_ms" in tonbo

        # Check static evidence crop endpoint serves 200 OK PNG for all key cited folios/pages
        for cname in (
            "tonbo_rhp_folio_87.png",
            "tonbo_rhp_folio_89.png",
            "tonbo_rhp_folio_92.png",
            "tonbo_rhp_folio_141.png",
            "tonbo_anchor_p1.png",
            "tonbo_anchor_p4.png",
            "tonbo_rating_p1.png",
        ):
            r_crop = client.get(f"/static/crops/{cname}")
            assert r_crop.status_code == 200, f"Missing crop {cname}"
            assert r_crop.headers["content-type"] == "image/png"
            assert len(r_crop.content) > 1000
            assert (CROPS_PUBLIC_DIR / cname).exists()
            if (Path(__file__).resolve().parents[2] / "data_private" / "usecase 2_IPO Working Note").exists():
                assert (CROPS_PRIVATE_DIR / cname).exists()

        # 2. Synthetic SME preset
        r_sme = client.post("/api/deals/demo/synthetic_sme")
        assert r_sme.status_code == 200
        sme = r_sme.json()
        assert sme["deal_profile"] == "SME"
        assert sme["hard_block"] is False
        assert sme["metrics"]["post_issue_mc_upper_cr"]["result_decimal"] == "165.00" or Decimal(sme["metrics"]["post_issue_mc_upper_cr"]["result_decimal"]) == Decimal("165")
        assert sme["anchor_category_breakdown"]["present"] is False
        chk_mcap = next(c for c in sme["compliance_checks"] if c["rule_id"] == "CHK_02_MCAP")
        assert chk_mcap["status"] == "PASS"
        assert "SME" in chk_mcap["threshold"]
        r_sme_crop = client.get(sme["slots"]["fy26_pat_cr"]["bbox_crop_uri"])
        assert r_sme_crop.status_code == 200

        # 3. Adversarial Hard Block preset
        r_adv = client.post("/api/deals/demo/adversarial_hard_block")
        assert r_adv.status_code == 200
        adv = r_adv.json()
        assert adv["hard_block"] is True
        assert adv["slots"]["fy26_pat_cr"]["state"] == "NOT_FOUND"
        assert adv["ic_note_sections_preview"][9]["conclusion_gate"] == "HARD_BLOCK"
        assert all(s["ai_narrative"] for s in adv["ic_note_sections_preview"][:9])


def test_conflict_resolution_inject_bid_sim_linter_audit_and_roles(tmp_path: Path) -> None:
    with TestClient(app) as client:
        tonbo = client.post("/api/deals/demo/tonbo_mainboard").json()
        deal_id = tonbo["deal_id"]
        assert tonbo["hard_block"] is True
        assert tonbo["calc_version"] == 1

        # 1. Resolve CME conflict -> unlocks HARD_BLOCK and bumps calc_version
        r_res = client.post(
            f"/api/deals/{deal_id}/resolve-conflict",
            json={
                "slot_id": "cme_exposure_cr",
                "selected_value": "2345.66",
                "rationale": "DCM evaluates conservative limit headroom on tentative pipeline ₹2,345.66 Cr.",
                "reviewer": "DCM Head",
            },
        )
        assert r_res.status_code == 200
        unlocked = r_res.json()
        assert unlocked["hard_block"] is False
        assert unlocked["calc_version"] == 2
        assert unlocked["ic_note_sections_preview"][9]["conclusion_gate"] == "OPEN"

        # 2. Export Word IC Note BEFORE and AFTER conflict injection & resolution
        r_doc_open = client.get(f"/api/deals/{deal_id}/export/word")
        assert r_doc_open.status_code == 200
        doc_open_path = tmp_path / "tonbo_open.docx"
        doc_open_path.write_bytes(r_doc_open.content)
        open_txt = _extract_docx_all_text(doc_open_path)
        for sec_title in MANDATORY_SECTION_TITLES:
            assert sec_title in open_txt, f"Missing mandatory section: {sec_title}"
        assert "[EXTRACTED FACT" in open_txt
        assert "[SYSTEM CALCULATION" in open_txt
        assert "[AI NARRATIVE" in open_txt
        assert "DRAFT FOR HUMAN IC APPROVAL ONLY" in open_txt
        assert "AUTOMATED CONCLUSION BLOCKED" not in open_txt

        # 3. Live Inject Conflict -> triggers HARD_BLOCK immediately
        r_inj = client.post(f"/api/deals/{deal_id}/inject-conflict", json={})
        assert r_inj.status_code == 200
        blocked = r_inj.json()
        assert blocked["hard_block"] is True
        assert blocked["calc_version"] == 3

        r_doc_blk = client.get(f"/api/deals/{deal_id}/export/word")
        assert r_doc_blk.status_code == 200
        doc_blk_path = tmp_path / "tonbo_blocked.docx"
        doc_blk_path.write_bytes(r_doc_blk.content)
        blk_txt = _extract_docx_all_text(doc_blk_path)
        assert "AUTOMATED CONCLUSION BLOCKED" in blk_txt
        assert "DRAFT FOR HUMAN IC APPROVAL ONLY" not in blk_txt

        # Re-resolve injected conflict to restore unlocked state
        r_reunlock = client.post(
            f"/api/deals/{deal_id}/resolve-conflict",
            json={
                "slot_id": "listing_exchange",
                "selected_value": "BSE, NSE",
                "rationale": "Confirmed dual listing on RHP Cover Page.",
                "reviewer": "IC Approver",
            },
        )
        assert r_reunlock.status_code == 200
        assert r_reunlock.json()["hard_block"] is False

        # 4. Bid Simulation breaching 15% Mainboard cap at ₹700 Cr
        r_sim700 = client.post(
            f"/api/deals/{deal_id}/simulate-bid",
            json={"proposed_bid_cr": "700.00"},
        )
        assert r_sim700.status_code == 200
        sim700 = r_sim700.json()
        lim_mb = next(c for c in sim700["compliance_checks"] if c["rule_id"] == "LIM_MAINBOARD_15")
        assert lim_mb["status"] == "FAIL"
        assert Decimal(lim_mb["headroom"]) < Decimal("0")
        assert sim700["hard_block"] is True

        # Reset back to ₹595 Cr -> clears breach
        r_sim595 = client.post(
            f"/api/deals/{deal_id}/simulate-bid",
            json={"proposed_bid_cr": "595.00"},
        )
        assert r_sim595.status_code == 200
        assert r_sim595.json()["hard_block"] is False

        # 5. Live Numeric Linter catching ₹855 Cr & 78.83x with exact offsets
        bad_text = "Issue size is ₹855 Cr and valuation stands at 78.83x FY26 EPS."
        r_lint_bad = client.post(f"/api/deals/{deal_id}/lint-narrative", json={"text": bad_text})
        assert r_lint_bad.status_code == 200
        l_bad = r_lint_bad.json()
        assert l_bad["status"] == "FAIL"
        tokens_found = {t["token"] for t in l_bad["offending_tokens"]}
        assert "855" in tokens_found
        assert "78.83" in tokens_found
        for tok in l_bad["offending_tokens"]:
            assert bad_text[tok["start"]:tok["end"]] == tok["token"]

        good_text = "Valuation stands at 78.81x FY26 EPS with 21.25% post-issue free float."
        r_lint_good = client.post(f"/api/deals/{deal_id}/lint-narrative", json={"text": good_text})
        assert r_lint_good.status_code == 200
        assert r_lint_good.json()["status"] == "PASS"

        # 6. Role confidentiality masking differences (IC_APPROVER vs ANALYST vs AUDITOR)
        st_ic = client.get(f"/api/deals/{deal_id}/state?role=IC_APPROVER").json()
        st_an = client.get(f"/api/deals/{deal_id}/state?role=ANALYST").json()
        st_au = client.get(f"/api/deals/{deal_id}/state?role=AUDITOR").json()
        assert st_ic["role_context"]["capital_base"]["masked"] is False
        assert st_ic["role_context"]["permissions"]["can_approve_ic_note"] is True
        assert st_an["role_context"]["capital_base"]["networth_cr"] == "[MASKED_FOR_ANALYST_ROLE]"
        assert st_an["role_context"]["permissions"]["can_approve_ic_note"] is False
        assert st_an["slots"]["booked_cme_cr"]["raw_text"] == "[MASKED_FOR_ANALYST_ROLE]"
        assert st_au["role_context"]["capital_base"]["networth_cr"] == "[AUDITOR_HASH_VERIFIED_ONLY]"
        assert st_au["role_context"]["permissions"]["can_resolve_conflicts"] is False
        # Auditor cannot mutate conflicts
        assert client.post(
            f"/api/deals/{deal_id}/resolve-conflict?role=AUDITOR",
            json={"slot_id": "cme_exposure_cr", "selected_value": "2345.66", "rationale": "Test"},
        ).status_code == 403

        # 7. SHA-256 Audit Chain Verify
        r_aud = client.get(f"/api/deals/{deal_id}/audit/verify")
        assert r_aud.status_code == 200
        aud = r_aud.json()
        assert aud["valid"] is True
        assert aud["event_count"] >= 5

        # 8. All 6 artifact downloads + inspect report payloads
        downloads: dict[str, bytes] = {}
        for art, expected_ct in (
            ("excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            ("word", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
            ("exceptions_json", "application/json"),
            ("exceptions_csv", "text/csv"),
            ("audit_json", "application/json"),
            ("audit_csv", "text/csv"),
        ):
            r_exp = client.get(f"/api/deals/{deal_id}/export/{art}")
            assert r_exp.status_code == 200, f"Export failed for {art}: {r_exp.text}"
            assert expected_ct in r_exp.headers["content-type"]
            downloads[art] = r_exp.content

        exc_data = json.loads(downloads["exceptions_json"].decode("utf-8"))
        assert exc_data["report_type"] == "VeriDesk_Exception_Report"
        assert exc_data["summary"]["total_items"] >= 1
        exc_rows = list(csv.DictReader(io.StringIO(downloads["exceptions_csv"].decode("utf-8"))))
        assert len(exc_rows) == exc_data["summary"]["total_items"]

        aud_data = json.loads(downloads["audit_json"].decode("utf-8"))
        assert aud_data["chain_integrity"]["valid"] is True
        assert len(aud_data["chain_integrity"]["chain_head_hash"]) == 64
        assert len(aud_data["model_and_api_registry"]) >= 7
        aud_rows = list(csv.DictReader(io.StringIO(downloads["audit_csv"].decode("utf-8"))))
        # audit_csv runs after audit_json, appending one additional EXPORT audit event
        assert len(aud_rows) == aud_data["chain_integrity"]["event_count"] + 1

        # Verify Excel workbook structure + LibreOffice formula parity
        xlsx_path = tmp_path / "tonbo_export.xlsx"
        xlsx_path.write_bytes(downloads["excel"])
        _assert_valid_5tab_excel(xlsx_path)


def test_excel_libreoffice_parity_and_no_hardcoded_tonbo_in_sme(tmp_path: Path) -> None:
    store.warm_startup_cache()

    # 1. Tonbo LibreOffice Parity
    tonbo_sess = store.create_demo_deal("tonbo_mainboard")
    tonbo_bundle = session_to_generator_bundle(tonbo_sess)
    tonbo_xlsx, tonbo_cell_map = generate_excel_workbook(tonbo_bundle, tmp_path / "tonbo_lo.xlsx")
    _assert_valid_5tab_excel(tonbo_xlsx)

    expected_tonbo = {
        "gross_offer_shares": D("12174046"),
        "gross_issue_size_cr": D("852.18322"),
        "net_issue_size_cr": D("852.09222"),
        "issue_size_identity_drift_cr": D("0"),
        "post_issue_mc_upper_cr": D("4009.747"),
        "post_issue_free_float_pct": tonbo_sess.metrics["post_issue_free_float_pct"].result_decimal,
        "fy26_post_issue_eps": tonbo_sess.metrics["fy26_post_issue_eps"].result_decimal,
        "upper_pe_fy26": tonbo_sess.metrics["upper_pe_fy26"].result_decimal,
        "ev_ebitda_fy26": tonbo_sess.metrics["ev_ebitda_fy26"].result_decimal,
        "ofs_safe_pb_fy26": tonbo_sess.metrics["ofs_safe_pb_fy26"].result_decimal,
        "proposed_bid_lots": tonbo_sess.metrics["proposed_bid_lots"].result_decimal,
        "stop_loss_trigger_price": D("665"),
        "qib_25x_allotment_cr": D("23.8"),
        "mainboard_headroom_cr": D("20.2025"),
    }
    if tonbo_sess.anchor is not None:
        anc = tonbo_sess.anchor
        sorted_sh = sorted((r.shares_allocated for r in anc.rows), reverse=True)
        expected_tonbo.update(
            {
                "anchor_total_shares": anc.total_shares,
                "anchor_total_amount_cr": anc.total_amount_cr,
                "anchor_mf_pct": (anc.mf_shares / anc.total_shares) * D("100"),
                "anchor_insurer_pct": (anc.insurer_shares / anc.total_shares) * D("100"),
                "anchor_domestic_inst_pct": ((anc.mf_shares + anc.insurer_shares) / anc.total_shares) * D("100"),
                "anchor_top5_pct": (sum(sorted_sh[:5], D("0")) / anc.total_shares) * D("100"),
                "anchor_top10_pct": (sum(sorted_sh[:10], D("0")) / anc.total_shares) * D("100"),
            }
        )
    lo_res = verify_excel_with_libreoffice(tonbo_xlsx, expected_tonbo, cell_map=tonbo_cell_map)
    assert lo_res["status"] in {"VERIFIED", "SKIPPED_NO_LO"}
    if lo_res["status"] == "VERIFIED":
        assert lo_res["verified"] is True
        assert lo_res["formula_errors"] == []
        assert Decimal(lo_res["max_rel_diff"]) <= Decimal("1e-9")

    # 2. SME Excel + Word -> ZERO hardcoded Tonbo shortcuts
    sme_sess = store.create_demo_deal("synthetic_sme")
    sme_bundle = session_to_generator_bundle(sme_sess)
    sme_xlsx, sme_cell_map = generate_excel_workbook(sme_bundle, tmp_path / "sme.xlsx")
    _assert_valid_5tab_excel(sme_xlsx)

    sme_lo = verify_excel_with_libreoffice(
        sme_xlsx,
        {
            "gross_offer_shares": D("3000000"),
            "gross_issue_size_cr": D("45"),
            "post_issue_mc_upper_cr": D("165"),
            "sme_headroom_cr": D("135.00"),
        },
        cell_map=sme_cell_map,
    )
    assert sme_lo["status"] in {"VERIFIED", "SKIPPED_NO_LO"}
    if sme_lo["status"] == "VERIFIED":
        assert sme_lo["verified"] is True

    wb_sme = openpyxl.load_workbook(str(sme_xlsx), data_only=False)
    for ws in wb_sme.worksheets:
        for row in ws.iter_rows(values_only=True):
            for val in row:
                if isinstance(val, str):
                    assert "tonbo" not in val.lower(), f"Hardcoded Tonbo leakage in SME Excel {ws.title}: {val}"
                    assert "78.83x" not in val, f"Hardcoded 78.83x Tonbo EPS note leaked into SME Excel {ws.title}: {val}"
                    assert val not in {"Col9", "Col10", "Col11", "Col12"}, f"Placeholder header {val} in SME Excel {ws.title}"

    # Verify zero Col9..Col12 in Tonbo Excel too
    wb_tonbo = openpyxl.load_workbook(str(tonbo_xlsx), data_only=False)
    for ws in wb_tonbo.worksheets:
        for row in ws.iter_rows(values_only=True):
            for val in row:
                if isinstance(val, str):
                    assert val not in {"Col9", "Col10", "Col11", "Col12"}, f"Placeholder header {val} in Tonbo Excel {ws.title}"

    sme_docx = generate_ic_note_docx(sme_bundle, tmp_path / "sme.docx")
    sme_txt = _extract_docx_all_text(sme_docx)
    assert "tonbo" not in sme_txt.lower(), "Hardcoded Tonbo leakage in SME IC Note DOCX"
    for sec_title in MANDATORY_SECTION_TITLES:
        assert sec_title in sme_txt

    # 3. NumericLinter blocks DOCX export on ungrounded hallucination
    with pytest.raises(NumericLinterExportError):
        generate_ic_note_docx(
            sme_bundle,
            tmp_path / "sme_bad.docx",
            narrative_overrides={1: "Hallucinated target valuation is ₹999.99 Cr at 88.88x."},
        )


def test_custom_multipart_ingest_and_live_benchmark_endpoint(tmp_path: Path) -> None:
    custom_payload = {
        "deal_profile": "MAINBOARD",
        "issuer_name": "AstraNova Custom Defence Limited",
        "symbol": "ASTRANOVA",
        "sector": "Aerospace Avionics",
        "listing_exchange": "NSE, BSE",
        "issue_dates": {"open": "2026-11-02", "close": "2026-11-04"},
        "offer_structure": {
            "fresh_issue_shares": "10000000",
            "ofs_shares": "5000000",
            "employee_reservation_shares": "0",
            "employee_discount": "0",
            "market_maker_shares": "0",
            "pre_issue_shares": "40000000",
            "face_value": "5",
            "lower_price_band": "480",
            "upper_price_band": "500",
            "lot_size": "30",
        },
        "financials_cr": {
            "FY24": {"revenue": "300", "total_income": "305", "ebitda": "60", "pat": "35", "networth": "180", "short_term_debt": "20", "long_term_debt": "10", "cash": "25", "ocf": "28"},
            "FY25": {"revenue": "380", "total_income": "386", "ebitda": "80", "pat": "48", "networth": "228", "short_term_debt": "18", "long_term_debt": "8", "cash": "35", "ocf": "40"},
            "FY26": {"revenue": "460", "total_income": "468", "ebitda": "105", "pat": "65", "networth": "293", "short_term_debt": "15", "long_term_debt": "5", "cash": "50", "ocf": "52"},
        },
        "rating": {"agency": "CRISIL", "long_term_rating": "A-", "outlook": "Stable", "license_cleared": True},
        "exposure_and_bid": {"proposed_bid_cr": "75.00", "cme_as_of_date": "2026-10-29", "existing_equity_cr": "10", "existing_mainboard_pipeline_cr": "500", "existing_sme_exposure_cr": "0"},
    }
    with TestClient(app) as client:
        r_ing = client.post(
            "/api/deals/ingest",
            data={"deal_name": "AstraNova Custom Defence Limited", "deal_profile": "MAINBOARD", "proposed_bid_cr": "75.00"},
            files=[("files", ("custom_deal.json", json.dumps(custom_payload).encode("utf-8"), "application/json"))],
        )
        assert r_ing.status_code == 200
        ing = r_ing.json()
        assert ing["hard_block"] is False
        assert Decimal(ing["metrics"]["gross_issue_size_cr"]["result_decimal"]) == Decimal("750")
        assert Decimal(ing["metrics"]["post_issue_mc_upper_cr"]["result_decimal"]) == Decimal("2500")
        r_xls = client.get(f"/api/deals/{ing['deal_id']}/export/excel")
        assert r_xls.status_code == 200
        p_xls = tmp_path / "custom.xlsx"
        p_xls.write_bytes(r_xls.content)
        _assert_valid_5tab_excel(p_xls)
        r_doc = client.get(f"/api/deals/{ing['deal_id']}/export/word")
        assert r_doc.status_code == 200
        p_doc = tmp_path / "custom.docx"
        p_doc.write_bytes(r_doc.content)
        assert "AstraNova Custom Defence Limited" in _extract_docx_all_text(p_doc)
        assert "tonbo" not in _extract_docx_all_text(p_doc).lower()

        # Live benchmark endpoint
        r_bench = client.get("/api/benchmark/run")
        assert r_bench.status_code == 200
        b = r_bench.json()
        assert "Naive_Regex_Float_Baseline" in b["baseline_comparison"]
        assert b["numeric_linter_12_attacks"]["blocked"] == 12
        assert b["baseline_comparison"]["VeriDesk_Hybrid_Deterministic_Core"]["unflagged_uncertainty_rate_pct"] == 0.0


def test_libreoffice_missing_and_runtime_disabled_skip(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    import backend.app.generators.excel_builder as eb

    dummy = tmp_path / "dummy.xlsx"
    openpyxl.Workbook().save(str(dummy))

    monkeypatch.setenv("ENABLE_LIBREOFFICE_RUNTIME", "false")
    res_disabled = verify_excel_with_libreoffice(dummy, {"gross_issue_size_cr": D("10")})
    assert res_disabled["status"] == "SKIPPED_RUNTIME_DISABLED"
    assert res_disabled["verified"] is None

    monkeypatch.setenv("ENABLE_LIBREOFFICE_RUNTIME", "true")
    monkeypatch.setattr(eb, "_find_soffice_binary", lambda: None)
    res = verify_excel_with_libreoffice(dummy, {"gross_issue_size_cr": D("10")})
    assert res["status"] == "SKIPPED_NO_LO"
    assert res["verified"] is None

