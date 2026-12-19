"""Unified FastAPI Server Entrypoint for VeriDesk DCM (Mounts Core Router + Phase 2 API + Static Crops)."""

from __future__ import annotations

import json
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Body, FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field

from backend.app.deal_store import (
    DEFAULT_ARCHIVE_ROOT,
    DealStore,
    RUNTIME_DATA_DIR,
    VALID_ROLES,
    is_private_archive_available,
    serialize_deal_state,
    session_to_generator_bundle,
)
from backend.app.evidence_cropper import CROPS_PRIVATE_DIR, CROPS_PUBLIC_DIR
from backend.app.generators.excel_builder import (
    _find_soffice_binary,
    generate_excel_workbook,
    is_libreoffice_runtime_enabled,
)
from backend.app.generators.ic_note_builder import NumericLinterExportError, generate_ic_note_docx
from backend.app.generators.reports_builder import build_audit_trail_report, build_exception_report
from backend.benchmarks.eval_benchmark import run_benchmark
from backend.veridesk_core.api import legacy_router
from backend.veridesk_core.db import ModelAndAPIRegistry
from backend.veridesk_core.schema import AuditAction, Confidentiality

store = DealStore()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    store.warm_startup_cache()
    yield


app = FastAPI(
    title="VeriDesk DCM — Institutional IPO Note & Working Automation API",
    version="2.0.0",
    lifespan=lifespan,
)

cors_origins_env = os.environ.get(
    "CORS_ORIGINS",
    os.environ.get("VERIDESK_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"),
).strip()
if not cors_origins_env:
    cors_origins_env = "http://localhost:3000,http://127.0.0.1:3000"
allow_origins = (
    ["*"]
    if cors_origins_env == "*"
    else [o.strip() for o in cors_origins_env.split(",") if o.strip()]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount veridesk_core legacy endpoints cleanly so there is a single unified FastAPI entrypoint
app.include_router(legacy_router)


class ResolveConflictRequest(BaseModel):
    conflict_id: Optional[str] = None
    slot_id: Optional[str] = None
    selected_value: str
    rationale: str = Field(..., min_length=1)
    reviewer: str = "IC Reviewer"


class InjectConflictRequest(BaseModel):
    slot_id: str = "listing_exchange"
    competing_source: str = "Unverified Portal Snapshot (T5)"
    competing_value: str = "BSE Only (Disputed)"
    reason: str = "Live judge demo conflict injection triggering HARD_BLOCK."


class SimulateBidRequest(BaseModel):
    proposed_bid_cr: str | int
    price_band_high: Optional[str | int] = None
    gmp_inr: Optional[str | int] = None
    treps_rate_pct: Optional[str | int] = None
    fd_rate_pct: Optional[str | int] = None
    expected_listing_gain_pct: Optional[str | int] = None
    blocked_days: Optional[int] = None


class LintNarrativeRequest(BaseModel):
    text: str


@app.get("/static/crops/{crop_path:path}")
def serve_evidence_crop(crop_path: str) -> FileResponse:
    """Serve high-DPI real local PDF crops when available, else crisp public fallback excerpt PNGs."""
    for base_dir in (CROPS_PRIVATE_DIR, CROPS_PUBLIC_DIR):
        base_resolved = base_dir.resolve()
        candidate = (base_resolved / crop_path).resolve()
        if str(candidate).startswith(str(base_resolved)) and candidate.is_file():
            return FileResponse(str(candidate), media_type="image/png")
    raise HTTPException(status_code=404, detail=f"Evidence crop not found: {crop_path}")


@app.get("/api/health")
def api_health() -> Dict[str, Any]:
    store.warm_startup_cache()
    lo_binary = _find_soffice_binary() is not None
    lo_enabled = is_libreoffice_runtime_enabled()
    return {
        "status": "ok",
        "version": app.version,
        "engine": "veridesk_core",
        "precision": "Decimal-28",
        "archive_present": is_private_archive_available(DEFAULT_ARCHIVE_ROOT),
        "libreoffice_available": lo_enabled and lo_binary,
        "libreoffice_binary_present": lo_binary,
        "libreoffice_runtime_enabled": lo_enabled,
        "cache_warmed": True,
        "cached_profiles": ["tonbo_mainboard", "synthetic_sme", "adversarial_hard_block"],
        "deals_cached": store.deals_cached_count(),
        "active_sessions": store.active_sessions_count(),
    }


@app.get("/api/governance/model-registry")
def api_model_registry() -> Dict[str, Any]:
    reg = ModelAndAPIRegistry()
    entries = reg.list_all()
    return {
        "count": len(entries),
        "privacy_boundary": {
            "egress_guard": "ACTIVE",
            "restricted_tiers": [Confidentiality.INTERNAL.value, Confidentiality.CONFIDENTIAL.value, Confidentiality.RESTRICTED.value],
            "external_llm_allowed_ceiling": Confidentiality.PUBLIC.value,
        },
        "entries": [e.model_dump(mode="json") for e in entries],
    }


@app.post("/api/deals/demo/{profile}")
def api_create_demo_deal(
    profile: str,
    role: str = Query(default="IC_APPROVER"),
) -> Dict[str, Any]:
    if role.strip().upper() not in VALID_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role '{role}'. Must be one of {sorted(VALID_ROLES)}")
    try:
        session = store.create_demo_deal(profile)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return serialize_deal_state(session, role=role)


@app.post("/api/deals/ingest")
async def api_ingest_deal(
    files: List[UploadFile] = File(default=[]),
    deal_name: Optional[str] = Form(default=None),
    deal_profile: str = Form(default="MAINBOARD"),
    issue_route: str = Form(default="REG_6_1"),
    proposed_bid_cr: str = Form(default="50.00"),
    snapshot_json: Optional[str] = Form(default=None),
    role: str = Query(default="IC_APPROVER"),
) -> Dict[str, Any]:
    if not files and not (snapshot_json and snapshot_json.strip()):
        raise HTTPException(status_code=400, detail="Provide at least one file (PDF/PPTX/JSON) or snapshot_json.")
    uploaded: List[tuple[str, bytes]] = []
    for f in files:
        content = await f.read()
        uploaded.append((f.filename or "upload.bin", content))
    try:
        session = store.ingest_custom_deal(
            uploaded_files=uploaded,
            deal_name=deal_name,
            deal_profile=deal_profile,
            issue_route=issue_route,
            proposed_bid_cr=proposed_bid_cr,
            snapshot_json_str=snapshot_json,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Ingestion failed: {exc}") from exc
    return serialize_deal_state(session, role=role)


@app.get("/api/deals/{deal_id}/state")
def api_get_deal_state(
    deal_id: str,
    role: str = Query(default="IC_APPROVER"),
) -> Dict[str, Any]:
    try:
        session = store.get_session(deal_id)
        return serialize_deal_state(session, role=role)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/deals/{deal_id}/resolve-conflict")
def api_resolve_conflict(
    deal_id: str,
    req: ResolveConflictRequest,
    role: str = Query(default="IC_APPROVER"),
) -> Dict[str, Any]:
    if role.strip().upper() == "AUDITOR":
        raise HTTPException(status_code=403, detail="AUDITOR role is read-only and cannot resolve conflicts.")
    try:
        session = store.resolve_conflict(
            deal_id=deal_id,
            selected_value=req.selected_value,
            rationale=req.rationale,
            reviewer=req.reviewer,
            conflict_id=req.conflict_id,
            slot_id=req.slot_id,
        )
        return serialize_deal_state(session, role=role)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/deals/{deal_id}/inject-conflict")
def api_inject_conflict(
    deal_id: str,
    req: InjectConflictRequest = Body(default_factory=InjectConflictRequest),
    role: str = Query(default="IC_APPROVER"),
) -> Dict[str, Any]:
    if role.strip().upper() == "AUDITOR":
        raise HTTPException(status_code=403, detail="AUDITOR role is read-only.")
    try:
        session = store.inject_conflict(
            deal_id=deal_id,
            slot_id=req.slot_id,
            competing_source=req.competing_source,
            competing_value=req.competing_value,
            reason=req.reason,
        )
        return serialize_deal_state(session, role=role)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/deals/{deal_id}/simulate-bid")
def api_simulate_bid(
    deal_id: str,
    req: SimulateBidRequest,
    role: str = Query(default="IC_APPROVER"),
) -> Dict[str, Any]:
    if role.strip().upper() == "AUDITOR":
        raise HTTPException(status_code=403, detail="AUDITOR role is read-only and cannot simulate bids.")
    try:
        session = store.simulate_bid(
            deal_id=deal_id,
            proposed_bid_cr=req.proposed_bid_cr,
            price_band_high=req.price_band_high,
            gmp_inr=req.gmp_inr,
            treps_rate_pct=req.treps_rate_pct,
            fd_rate_pct=req.fd_rate_pct,
            expected_listing_gain_pct=req.expected_listing_gain_pct,
            blocked_days=req.blocked_days,
        )
        return serialize_deal_state(session, role=role)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/deals/{deal_id}/lint-narrative")
def api_lint_narrative(deal_id: str, req: LintNarrativeRequest) -> Dict[str, Any]:
    try:
        return store.lint_narrative(deal_id, req.text)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/deals/{deal_id}/audit/verify")
def api_verify_audit(deal_id: str) -> Dict[str, Any]:
    try:
        session = store.get_session(deal_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    valid, count, err = session.db.verify_audit_chain()
    events = session.db.list_audit_events()
    return {
        "deal_id": deal_id,
        "valid": valid,
        "event_count": count,
        "error": err,
        "genesis_hash": "0" * 64,
        "chain_head_hash": events[-1].event_hash if events else ("0" * 64),
        "events": [e.model_dump(mode="json") for e in events],
    }


@app.get("/api/deals/{deal_id}/export/{artifact}")
def api_export_artifact(deal_id: str, artifact: str) -> Response:
    try:
        session = store.get_session(deal_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    art = artifact.strip().lower()
    export_dir = RUNTIME_DATA_DIR / "exports"
    export_dir.mkdir(parents=True, exist_ok=True)
    bundle = session_to_generator_bundle(session)

    if art == "excel":
        out_path = export_dir / f"{deal_id}_v{session.calc_version}_working.xlsx"
        generate_excel_workbook(bundle, out_path)
        session.db.append_audit_event(
            actor="ExportService",
            action=AuditAction.EXPORT,
            target_id=f"{deal_id}_EXCEL",
            source_file=out_path.name,
            after_value="5-Tab XLSX",
            reason="Exported bank-grade 5-tab Excel workbook with whitelisted formulas.",
            version=session.calc_version,
        )
        return FileResponse(
            str(out_path),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            filename=out_path.name,
        )

    if art == "word":
        out_path = export_dir / f"{deal_id}_v{session.calc_version}_ic_note.docx"
        use_llm = os.environ.get("VERIDESK_ENABLE_LLM_NARRATIVE", "0").strip() == "1"
        try:
            generate_ic_note_docx(bundle, out_path, db=session.db, use_llm=use_llm)
        except NumericLinterExportError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        return FileResponse(
            str(out_path),
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            filename=out_path.name,
        )

    if art == "exceptions_json":
        session.db.append_audit_event(
            actor="ExportService", action=AuditAction.EXPORT, target_id=f"{deal_id}_EXCEPTIONS_JSON",
            source_file=f"{deal_id}_exceptions.json", after_value="JSON",
            reason="Exported structured Exception Report (JSON).", version=session.calc_version,
        )
        rep_json, _ = build_exception_report(bundle)
        return JSONResponse(
            content=rep_json,
            headers={"Content-Disposition": f'attachment; filename="{deal_id}_v{session.calc_version}_exceptions.json"'},
        )

    if art == "exceptions_csv":
        session.db.append_audit_event(
            actor="ExportService", action=AuditAction.EXPORT, target_id=f"{deal_id}_EXCEPTIONS_CSV",
            source_file=f"{deal_id}_exceptions.csv", after_value="CSV",
            reason="Exported structured Exception Report (CSV).", version=session.calc_version,
        )
        _, rep_csv = build_exception_report(bundle)
        return Response(
            content=rep_csv,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{deal_id}_v{session.calc_version}_exceptions.csv"'},
        )

    if art == "audit_json":
        session.db.append_audit_event(
            actor="ExportService", action=AuditAction.EXPORT, target_id=f"{deal_id}_AUDIT_JSON",
            source_file=f"{deal_id}_audit_trail.json", after_value="JSON",
            reason="Exported tamper-evident SHA-256 Audit Trail (JSON).", version=session.calc_version,
        )
        aud_json, _ = build_audit_trail_report(bundle, session.db)
        return JSONResponse(
            content=aud_json,
            headers={"Content-Disposition": f'attachment; filename="{deal_id}_v{session.calc_version}_audit_trail.json"'},
        )

    if art == "audit_csv":
        session.db.append_audit_event(
            actor="ExportService", action=AuditAction.EXPORT, target_id=f"{deal_id}_AUDIT_CSV",
            source_file=f"{deal_id}_audit_trail.csv", after_value="CSV",
            reason="Exported tamper-evident SHA-256 Audit Trail (CSV).", version=session.calc_version,
        )
        _, aud_csv = build_audit_trail_report(bundle, session.db)
        return Response(
            content=aud_csv,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{deal_id}_v{session.calc_version}_audit_trail.csv"'},
        )

    raise HTTPException(
        status_code=400,
        detail=f"Unsupported artifact '{artifact}'. Valid options: excel, word, exceptions_json, exceptions_csv, audit_json, audit_csv.",
    )


@app.get("/api/benchmark/run")
def api_run_benchmark() -> Dict[str, Any]:
    store.warm_startup_cache()
    return run_benchmark(cached_tonbo=store._tonbo_template)


try:
    from mangum import Mangum

    lambda_handler = Mangum(app)
except ImportError:
    lambda_handler = None
