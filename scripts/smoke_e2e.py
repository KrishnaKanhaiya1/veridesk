"""Unified End-to-End Verification & Clean-Clone Simulation Suite for VeriDesk DCM."""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_PYTHON = str(REPO_ROOT / "backend" / ".venv" / "Scripts" / "python.exe")
if not Path(BACKEND_PYTHON).exists():
    BACKEND_PYTHON = sys.executable


def _run_step(name: str, cmd: list[str], cwd: Path = REPO_ROOT, env: dict[str, str] | None = None) -> Dict[str, Any]:
    t0 = time.perf_counter()
    proc = subprocess.run(
        cmd,
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
    )
    elapsed = round(time.perf_counter() - t0, 2)
    if proc.returncode != 0:
        print(f"[FAIL] {name} ({elapsed}s)\nSTDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}", file=sys.stderr)
        raise RuntimeError(f"Step failed: {name} (exit {proc.returncode})")
    print(f"[PASS] {name} ({elapsed}s)")
    return {"step": name, "elapsed_sec": elapsed, "stdout": proc.stdout.strip()}


def _run_clean_clone_simulation() -> Dict[str, Any]:
    """
    Copy ONLY clean-clone tracked/unignored backend files into a temporary directory
    (strictly excluding data_private/, crops_private/, backend/data/) and execute
    full API, crop, export, and benchmark checks inside that isolated working tree.
    """
    t0 = time.perf_counter()
    with tempfile.TemporaryDirectory() as tmpdir:
        clone_root = Path(tmpdir) / "veridesk_clean_clone"
        clone_root.mkdir(parents=True, exist_ok=True)
        for sub in ("app", "veridesk_core", "benchmarks", "tests"):
            shutil.copytree(
                REPO_ROOT / "backend" / sub,
                clone_root / "backend" / sub,
                ignore=shutil.ignore_patterns("__pycache__", "*.pyc", ".pytest_cache"),
            )
        shutil.copytree(
            REPO_ROOT / "backend" / "static" / "crops_public",
            clone_root / "backend" / "static" / "crops_public",
        )
        # Ensure __init__.py if needed and zero private dirs exist
        assert not (clone_root / "data_private").exists()
        assert not (clone_root / "backend" / "static" / "crops_private").exists()
        assert not (clone_root / "backend" / "data").exists()

        probe_script = r"""
import json
from decimal import Decimal
from fastapi.testclient import TestClient
from backend.app.main import app

with TestClient(app) as client:
    h = client.get("/api/health")
    assert h.status_code == 200, h.text
    hd = h.json()
    assert hd["archive_present"] is False, hd
    assert hd["deals_cached"] >= 3, hd

    for profile in ("tonbo_mainboard", "synthetic_sme", "adversarial_hard_block"):
        r = client.post(f"/api/deals/demo/{profile}")
        assert r.status_code == 200, f"{profile} failed: {r.text}"
        d = r.json()
        did = d["deal_id"]
        checked_crops = 0
        for s in d["slots"].values():
            uri = s.get("bbox_crop_uri")
            if uri and s.get("source_tier") != "T4":
                rc = client.get(uri)
                assert rc.status_code == 200, f"Crop failed for {profile}/{s['slot_id']}: {uri}"
                assert rc.headers["content-type"] == "image/png"
                checked_crops += 1
        assert checked_crops >= 10, f"Too few working crops for {profile}: {checked_crops}"

        if profile == "tonbo_mainboard":
            assert d["excel_formula_count"] == 431, f"Expected 431 formulas in clean-clone Tonbo, got {d['excel_formula_count']}"
            assert d["anchor_category_breakdown"]["total_rows"] == 43, d["anchor_category_breakdown"]
            assert len(d["manual_risk_audit_items"]) == 4, len(d["manual_risk_audit_items"])
            peer_by_name = {p["company"]: p for p in d["peer_comparison_table"]}
            assert peer_by_name["Paras Defence and Space Technologies Limited"]["pe"] == "117.74"
            assert peer_by_name["Data Patterns (India) Limited"]["pe"] == "87.29"
            assert peer_by_name["Astra Microwave Products Limited"]["pe"] == "83.92"
            assert peer_by_name["Zen Technologies Limited"]["pe"] == "73.44"
            assert peer_by_name["Bharat Electronics Limited"]["pe"] == "45.70"
            c_cme = next(c for c in d["conflicts"] if c["slot_id"] == "cme_exposure_cr")
            assert c_cme["tier_winner_tier"] == "T4" and c_cme["competing_tier"] == "T6", c_cme
            # Bare-integer NumericLinter attack must FAIL
            atk_r = client.post(
                f"/api/deals/{did}/lint-narrative",
                json={"text": "FY26 PAT grew 43% to Rs 100 Cr across 95 schemes at a 150x P/E and 30% margin."},
            )
            assert atk_r.status_code == 200 and atk_r.json()["status"] == "FAIL", atk_r.json()
            assert {"43", "100", "95", "150", "30"} <= {t["token"] for t in atk_r.json()["offending_tokens"]}
            res = client.post(
                f"/api/deals/{did}/resolve-conflict",
                json={"slot_id": "cme_exposure_cr", "selected_value": "2345.66", "rationale": "Clean-clone test unlock", "reviewer": "CI"},
            )
            assert res.status_code == 200 and res.json()["hard_block"] is False

        if profile in {"tonbo_mainboard", "synthetic_sme"}:
            import io, openpyxl
            for art in ("excel", "word", "exceptions_json", "exceptions_csv", "audit_json", "audit_csv"):
                rx = client.get(f"/api/deals/{did}/export/{art}")
                assert rx.status_code == 200, f"Export {art} failed for {profile}: {rx.text}"
                assert len(rx.content) > 100
                if art == "excel":
                    wb = openpyxl.load_workbook(io.BytesIO(rx.content), data_only=False)
                    fc = sum(1 for ws in wb.worksheets for row in ws.iter_rows(values_only=True) for v in row if isinstance(v, str) and v.startswith("="))
                    if profile == "tonbo_mainboard":
                        assert fc == 431, f"Clean-clone Tonbo XLSX formulas={fc}"
                    for ws in wb.worksheets:
                        for row in ws.iter_rows(values_only=True):
                            for v in row:
                                if isinstance(v, str):
                                    assert v not in {"Col9", "Col10", "Col11", "Col12"}, f"Found {v} in {profile}/{ws.title}"
                                    if profile == "synthetic_sme":
                                        assert "78.83x" not in v, f"78.83x leaked in SME XLSX: {v}"

    rb = client.get("/api/benchmark/run")
    assert rb.status_code == 200, rb.text
    bd = rb.json()
    assert bd["archive_present"] is False
    assert bd["adversarial_pass_ratio"] == "5/5", bd
    assert bd["numeric_linter_12_attacks"]["blocked"] == 12, bd
    assert bd["numeric_linter_12_attacks"]["escape_rate_pct"] == 0.0, bd
    assert "Naive_Regex_Float_Baseline" in bd["baseline_comparison"]
    assert "VeriDesk_Hybrid_Deterministic_Core" in bd["baseline_comparison"]
    print(json.dumps({"clean_clone_ok": True, "archive_present": hd["archive_present"], "adversarial": bd["adversarial_pass_ratio"], "linter_12": bd["numeric_linter_12_attacks"]["hallucination_blocked_ratio"], "sme_mcap": bd["sme_generalization"]["post_issue_mcap_cr"], "sme_headroom": bd["sme_generalization"]["sme_headroom_cr"]}))
"""
        env = dict(os.environ)
        env["PYTHONPATH"] = str(clone_root)
        env.pop("VERIDESK_DISABLE_PRIVATE_ARCHIVE", None)
        proc = subprocess.run(
            [BACKEND_PYTHON, "-c", probe_script],
            cwd=str(clone_root),
            env=env,
            capture_output=True,
            text=True,
        )
        elapsed = round(time.perf_counter() - t0, 2)
        if proc.returncode != 0:
            print(f"[FAIL] Clean-Clone Simulation ({elapsed}s)\nSTDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}", file=sys.stderr)
            raise RuntimeError("Clean-Clone Simulation failed")
        print(f"[PASS] Clean-Clone Simulation without data_private/ or crops_private/ ({elapsed}s) -> {proc.stdout.strip()}")
        return json.loads(proc.stdout.strip())


def main() -> int:
    parser = argparse.ArgumentParser(description="VeriDesk DCM Unified E2E Smoke Suite")
    parser.add_argument("--skip-frontend", action="store_true", help="Skip frontend tsc/lint/build check")
    args = parser.parse_args()

    summary: Dict[str, Any] = {}

    # 1. InfoSec Pre-Push Audit
    info_res = _run_step("InfoSec Pre-Push Audit", [BACKEND_PYTHON, "scripts/infosec_audit.py"])
    summary["infosec"] = json.loads(info_res["stdout"])

    # 2. Full Pytest Suite
    _run_step("Pytest Core & API/Artifacts Suite", [BACKEND_PYTHON, "-m", "pytest", "backend/tests", "-v"])

    # 3. Cold Benchmark Evaluation (eval_benchmark.py)
    bench_res = _run_step("Benchmark Suite (eval_benchmark.py)", [BACKEND_PYTHON, "-m", "backend.benchmarks.eval_benchmark"])
    bench_json = json.loads(bench_res["stdout"])
    assert bench_json["adversarial_pass_ratio"] == "5/5"
    assert bench_json["numeric_linter_12_attacks"]["blocked"] == 12
    assert bench_json["numeric_linter_12_attacks"]["escape_rate_pct"] == 0.0
    assert bench_json["security_and_audit"]["sha256_chain_valid"] is True
    summary["benchmark_adversarial"] = bench_json["adversarial_pass_ratio"]
    summary["benchmark_linter_12"] = bench_json["numeric_linter_12_attacks"]["hallucination_blocked_ratio"]
    summary["benchmark_linter_escape_pct"] = bench_json["numeric_linter_12_attacks"]["escape_rate_pct"]
    summary["measured_productivity"] = bench_json["measured_productivity"]

    # 4. Direct Live Checks: 5-Tab Excel + LO Parity, 10-Sec Word (HARD_BLOCK vs OPEN), NumericLinter, SHA-256 Chain
    direct_code = r"""
import json, tempfile, sqlite3
from pathlib import Path
from decimal import Decimal
import openpyxl
from docx import Document
from backend.app.deal_store import DealStore, session_to_generator_bundle
from backend.app.generators.excel_builder import generate_excel_workbook, verify_excel_with_libreoffice, EXCEL_ERROR_TOKENS
from backend.app.generators.ic_note_builder import generate_ic_note_docx, NumericLinterExportError, MANDATORY_SECTION_TITLES

store = DealStore()
store.warm_startup_cache()
sess = store.create_demo_deal("tonbo_mainboard")
bundle = session_to_generator_bundle(sess)

with tempfile.TemporaryDirectory() as td:
    tp = Path(td)
    xlsx, cmap = generate_excel_workbook(bundle, tp / "check.xlsx")
    wb = openpyxl.load_workbook(str(xlsx), data_only=False)
    assert len(wb.sheetnames) == 5
    fcount = sum(1 for ws in wb.worksheets for row in ws.iter_rows(values_only=True) for v in row if isinstance(v, str) and v.startswith("="))
    assert fcount >= 40
    lo = verify_excel_with_libreoffice(xlsx, {k: v.result_decimal for k, v in sess.metrics.items() if k in cmap}, cell_map=cmap)
    assert lo["status"] in {"VERIFIED", "SKIPPED_NO_LO", "SKIPPED_RUNTIME_DISABLED"}, lo
    if lo["status"] == "VERIFIED":
        assert lo["verified"] is True and lo["formula_errors"] == []

    # HARD_BLOCK Word
    doc_blk = generate_ic_note_docx(bundle, tp / "blk.docx")
    blk_txt = "\n".join(p.text for p in Document(str(doc_blk)).paragraphs)
    assert "AUTOMATED CONCLUSION BLOCKED" in blk_txt

    # Unlock + OPEN Word
    store.resolve_conflict(sess.deal_id, selected_value="2345.66", rationale="Smoke unlock", reviewer="SmokeTester", slot_id="cme_exposure_cr")
    doc_open = generate_ic_note_docx(session_to_generator_bundle(sess), tp / "open.docx")
    open_txt = "\n".join(p.text for p in Document(str(doc_open)).paragraphs)
    for title in MANDATORY_SECTION_TITLES:
        assert title in open_txt
    assert "DRAFT FOR HUMAN IC APPROVAL ONLY" in open_txt

    # NumericLinter attack
    lint = store.lint_narrative(sess.deal_id, "Issue size is ₹855 Cr and valuation stands at 78.83x.")
    assert lint["passed"] is False and {"855", "78.83"} <= {t["token"] for t in lint["offending_tokens"]}

    # SHA-256 Chain + Trigger lock
    ok, cnt, err = sess.db.verify_audit_chain()
    assert ok is True and cnt >= 3 and err is None
    print(json.dumps({"excel_formulas": fcount, "lo_status": lo["status"], "audit_events": cnt}))
"""
    dir_res = _run_step("Live Excel/LO, Word HARD_BLOCK/OPEN, Linter & SHA-256 Check", [BACKEND_PYTHON, "-c", direct_code])
    summary["direct_artifacts"] = json.loads(dir_res["stdout"])

    # 5. Clean-Clone Simulation (no data_private/, no crops_private/)
    summary["clean_clone"] = _run_clean_clone_simulation()

    # 6. Frontend Production Check (tsc + lint + build)
    if not args.skip_frontend:
        fe_dir = REPO_ROOT / "frontend"
        npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
        npx_cmd = "npx.cmd" if os.name == "nt" else "npx"
        _run_step("Frontend TypeScript Check", [npx_cmd, "tsc", "--noEmit"], cwd=fe_dir)
        _run_step("Frontend ESLint Check", [npm_cmd, "run", "lint"], cwd=fe_dir)
        _run_step("Frontend Production Build", [npm_cmd, "run", "build"], cwd=fe_dir)

    print("=== SMOKE_E2E_SUMMARY ===")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
