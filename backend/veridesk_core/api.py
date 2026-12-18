"""FastAPI + Pydantic v2 API Surface for VeriDesk DCM."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import APIRouter, FastAPI, HTTPException
from pydantic import BaseModel

from .db import ModelAndAPIRegistry, VeriDeskDB
from .pipeline import run_sme_pipeline, run_tonbo_pipeline

legacy_router = APIRouter(tags=["VeriDesk Core Legacy"])


class TonboEvalRequest(BaseModel):
    archive_root: str
    license_cleared: bool = False
    policy_attested: bool = True
    resolve_cme_conflict: bool = False


@legacy_router.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "engine": "veridesk_core", "precision": "Decimal-28"}


@legacy_router.get("/registry/models")
def get_model_registry() -> Dict[str, Any]:
    reg = ModelAndAPIRegistry()
    return {"count": len(reg.list_all()), "entries": [r.model_dump(mode="json") for r in reg.list_all()]}


@legacy_router.post("/evaluate/sme")
def evaluate_sme() -> Dict[str, Any]:
    db = VeriDeskDB(":memory:")
    try:
        res = run_sme_pipeline(db=db)
        chain_ok, count, _ = db.verify_audit_chain()
        return {
            "deal_profile": res["deal_profile"],
            "hard_block": res["policy"]["hard_block"],
            "metrics": {k: v.display_value for k, v in res["metrics"].items()},
            "checks": [c.model_dump(mode="json") for c in res["policy"]["checks"]],
            "sections": [s.model_dump(mode="json") for s in res["sections"]],
            "audit_chain_valid": chain_ok,
            "audit_events_count": count,
        }
    finally:
        db.close()


@legacy_router.post("/evaluate/tonbo")
def evaluate_tonbo(req: TonboEvalRequest) -> Dict[str, Any]:
    root = Path(req.archive_root)
    if not root.exists():
        raise HTTPException(status_code=404, detail=f"Archive root not found: {root}")
    db = VeriDeskDB(":memory:")
    try:
        res = run_tonbo_pipeline(
            archive_root=root,
            db=db,
            license_cleared=req.license_cleared,
            policy_attested=req.policy_attested,
            resolve_cme_conflict=req.resolve_cme_conflict,
        )
        chain_ok, count, _ = db.verify_audit_chain()
        return {
            "deal_profile": res["deal_profile"],
            "toc_page_offset": res["router"].toc_page_offset,
            "hard_block": res["policy"]["hard_block"],
            "hard_block_reasons": res["policy"]["hard_block_reasons"],
            "metrics": {k: v.display_value for k, v in res["metrics"].items()},
            "anchor_summary": {
                "total_rows": res["anchor"].total_rows,
                "total_shares": str(res["anchor"].total_shares),
                "total_amount_cr": str(res["anchor"].total_amount_cr),
                "domestic_institutional_pct": str(res["anchor"].domestic_institutional_pct),
            },
            "manual_traps_caught": len(res["manual_traps"]),
            "audit_chain_valid": chain_ok,
            "audit_events_count": count,
        }
    finally:
        db.close()


app = FastAPI(title="VeriDesk DCM Governance API", version="1.0.0")
app.include_router(legacy_router)
