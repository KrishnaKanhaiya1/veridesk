"""Optional PUBLIC-Only LLM Structured Field Extraction Adapter (Zero LLM Arithmetic, EgressGuard Enforced)."""

from __future__ import annotations

import json
import os
import re
import urllib.request
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field

from .db import EgressGuard, VeriDeskDB
from .parsers import parse_indian_decimal
from .schema import (
    AuditAction,
    Confidentiality,
    D,
    DocumentRegistryRecord,
    ExtractedFieldRecord,
    SlotState,
    SourceTier,
)


class PublicRHPExtractionDraft(BaseModel):
    """Pydantic schema constraining LLM output strictly to raw quoted PUBLIC text tokens (no math)."""

    model_config = ConfigDict(extra="ignore")

    issuer_name: Optional[str] = None
    face_value: Optional[str] = None
    lower_price_band: Optional[str] = None
    upper_price_band: Optional[str] = None
    lot_size: Optional[str] = None
    fresh_issue_shares: Optional[str] = None
    ofs_shares: Optional[str] = None
    pre_issue_shares: Optional[str] = None
    fy26_revenue_raw: Optional[str] = None
    fy26_revenue_unit: Optional[str] = Field(default=None, description="'million' or 'crore'")
    fy26_pat_raw: Optional[str] = None
    fy26_pat_unit: Optional[str] = Field(default=None, description="'million' or 'crore'")
    fy26_networth_raw: Optional[str] = None
    fy26_networth_unit: Optional[str] = Field(default=None, description="'million' or 'crore'")
    brlm: Optional[str] = None
    registrar: Optional[str] = None


def is_llm_extraction_configured() -> bool:
    """Return True only when explicitly enabled AND a supported API key is present."""
    flag = os.environ.get("VERIDESK_ENABLE_LLM_EXTRACTION", os.environ.get("VERIDESK_ENABLE_LLM_NARRATIVE", "0")).strip()
    if flag != "1":
        return False
    return bool(os.environ.get("OPENROUTER_API_KEY") or os.environ.get("GROQ_API_KEY"))


def _extract_json_object(raw_text: str) -> Dict[str, Any]:
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.I)
        text = re.sub(r"\s*```$", "", text)
    m = re.search(r"\{.*\}", text, flags=re.S)
    if not m:
        raise ValueError("LLM response did not contain a JSON object.")
    obj = json.loads(m.group(0))
    if not isinstance(obj, dict):
        raise ValueError("Parsed LLM extraction payload is not a JSON object.")
    return obj


def _to_crore_if_needed(raw: str, unit_hint: Optional[str]):
    dec, st = parse_indian_decimal(raw)
    if st != SlotState.VALUE or dec is None:
        return dec, st
    if unit_hint and "mill" in unit_hint.lower():
        return dec / D("10"), SlotState.VALUE
    return dec, SlotState.VALUE


def extract_public_rhp_fields_via_llm(
    excerpt_text: str,
    docs: List[DocumentRegistryRecord],
    source_file: str,
    db: Optional[VeriDeskDB] = None,
) -> Dict[str, ExtractedFieldRecord]:
    """
    Invoke an optional swappable LLM (OpenRouter / Groq) to extract missing raw PUBLIC RHP
    tokens into typed `ExtractedFieldRecord` slots.

    Governance guarantees:
    - Enforces `EgressGuard.assert_egress_allowed(...)` strictly against `PUBLIC` documents only.
    - Never asks the LLM to compute ratios, sums, or policy decisions.
    - Validates JSON against `PublicRHPExtractionDraft` and parses all numbers deterministically
      via `parse_indian_decimal()`.
    - Falls back silently to `{}` when disabled, missing keys, or encountering network/schema errors.
    """
    if not is_llm_extraction_configured() or not excerpt_text.strip():
        return {}

    public_docs = [d for d in docs if d.confidentiality == Confidentiality.PUBLIC]
    if not public_docs:
        return {}

    openrouter_key = os.environ.get("OPENROUTER_API_KEY")
    groq_key = os.environ.get("GROQ_API_KEY")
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

    # Firewall 2: strict EgressGuard check BEFORE any external network call
    EgressGuard.assert_egress_allowed(public_docs, endpoint, db=db, actor="LLMPublicExtractor")

    schema_keys = list(PublicRHPExtractionDraft.model_fields.keys())
    body = json.dumps(
        {
            "model": model_name,
            "temperature": 0.0,
            "max_tokens": 600,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "Extract verbatim raw strings ONLY from the provided PUBLIC IPO filing text into JSON. "
                        "Do NOT compute, round, convert, or invent any number. Use null if absent."
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        f"Return ONLY a JSON object with keys {schema_keys}.\n\n"
                        f"FILING EXCERPT:\n{excerpt_text[:12000]}"
                    ),
                },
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
        with urllib.request.urlopen(req, timeout=20) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        content = payload["choices"][0]["message"]["content"]
        draft = PublicRHPExtractionDraft.model_validate(_extract_json_object(content))
    except Exception:
        return {}

    out: Dict[str, ExtractedFieldRecord] = {}

    def _add_text(sid: str, label: str, val: Optional[str], crit: bool = False) -> None:
        if val and val.strip():
            out[sid] = ExtractedFieldRecord(
                slot_id=sid,
                field_name=label,
                state=SlotState.VALUE,
                text_value=val.strip(),
                raw_text=val.strip(),
                unit="Text",
                period="STATIC",
                source_file=source_file,
                source_tier=SourceTier.T1,
                pdf_page=1,
                section="LLM Public Extraction Fallback",
                empirical_conf=D("0.72"),
                is_critical=crit,
                caveat="Extracted via optional PUBLIC-only LLM fallback; verify against source PDF crop.",
            )

    def _add_num(sid: str, label: str, raw: Optional[str], unit: str, period: str, crit: bool = False, unit_hint: Optional[str] = None) -> None:
        if not raw or not str(raw).strip():
            return
        if unit == "₹ Cr":
            dec, st = _to_crore_if_needed(raw, unit_hint)
        else:
            dec, st = parse_indian_decimal(raw)
        if st not in {SlotState.VALUE, SlotState.NIL}:
            return
        out[sid] = ExtractedFieldRecord(
            slot_id=sid,
            field_name=label,
            state=st,
            decimal_value=dec if st == SlotState.VALUE else None,
            raw_text=str(raw).strip(),
            unit=unit,
            period=period,
            source_file=source_file,
            source_tier=SourceTier.T1,
            pdf_page=1,
            section="LLM Public Extraction Fallback",
            empirical_conf=D("0.72"),
            is_critical=crit,
            caveat="Extracted via optional PUBLIC-only LLM fallback; deterministic Decimal parse applied.",
        )

    _add_text("issuer_name", "Issuer Legal Name", draft.issuer_name, True)
    _add_text("brlm", "Book Running Lead Manager(s)", draft.brlm, False)
    _add_text("registrar", "Registrar to the Offer", draft.registrar, False)
    _add_num("face_value", "Face Value per Share", draft.face_value, "₹", "STATIC", True)
    _add_num("lower_price_band", "Lower Price Band", draft.lower_price_band, "₹", "AS_OF_OFFER", True)
    _add_num("upper_price_band", "Upper Price Band", draft.upper_price_band, "₹", "AS_OF_OFFER", True)
    _add_num("lot_size", "Bid Lot Size", draft.lot_size, "Shares", "AS_OF_OFFER", True)
    _add_num("fresh_issue_shares", "Fresh Issue Shares", draft.fresh_issue_shares, "Shares", "AS_OF_OFFER", True)
    _add_num("ofs_shares", "Offer for Sale Shares", draft.ofs_shares, "Shares", "AS_OF_OFFER", True)
    _add_num("pre_issue_shares", "Pre-Issue Equity Shares", draft.pre_issue_shares, "Shares", "AS_OF_OFFER", True)
    _add_num("fy26_revenue_cr", "FY26 Revenue from Operations", draft.fy26_revenue_raw, "₹ Cr", "FY26", False, draft.fy26_revenue_unit)
    _add_num("fy26_pat_cr", "FY26 PAT", draft.fy26_pat_raw, "₹ Cr", "FY26", True, draft.fy26_pat_unit)
    _add_num("fy26_networth_cr", "FY26 Net Worth", draft.fy26_networth_raw, "₹ Cr", "FY26", False, draft.fy26_networth_unit)

    if db is not None and out:
        db.append_audit_event(
            actor="LLMPublicExtractor",
            action=AuditAction.EXTRACT,
            target_id=source_file,
            source_file=source_file,
            page_or_section="PUBLIC_EXCERPT",
            after_value=f"{len(out)} candidate slots (MEDIUM conf 0.72)",
            reason=f"Extracted raw public tokens via {model_name} under EgressGuard PUBLIC-only policy.",
        )
    return out
