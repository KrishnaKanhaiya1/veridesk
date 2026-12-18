"""Exception Report (JSON + CSV) & Tamper-Evident Audit Trail (JSON + CSV) Builders."""

from __future__ import annotations

import csv
import io
from typing import Any, Dict, List, Tuple

from backend.veridesk_core.db import ModelAndAPIRegistry, VeriDeskDB
from backend.veridesk_core.schema import (
    ComplianceStatus,
    ComplianceTestRecord,
    ConflictRecord,
    DocumentRegistryRecord,
    ExceptionStatus,
    ExtractedFieldRecord,
    ManualRiskFinding,
    ReviewerOverride,
    SlotState,
    ValidationStatus,
    utc_now_iso,
)


def build_exception_report(deal_bundle: Dict[str, Any]) -> Tuple[Dict[str, Any], str]:
    """
    Build structured `Exception_Report` (JSON dict + CSV string) covering conflicts,
    missing/conflicting/redacted/low-confidence slots, calculation exceptions,
    non-PASS policy checks, reviewer overrides, and manual risk traps.
    """
    deal_id = str(deal_bundle.get("deal_id", "DEAL"))
    calc_version = int(deal_bundle.get("calc_version", 1))
    hard_block = bool(deal_bundle["policy"]["hard_block"])
    hard_block_reasons = list(deal_bundle["policy"]["hard_block_reasons"])
    slots: Dict[str, ExtractedFieldRecord] = deal_bundle["slots"]
    metrics = deal_bundle["metrics"]
    checks: List[ComplianceTestRecord] = deal_bundle["policy"]["checks"]
    conflicts: List[ConflictRecord] = deal_bundle.get("conflicts", [])
    overrides: List[ReviewerOverride] = deal_bundle.get("overrides", [])
    manual_traps: List[ManualRiskFinding] = deal_bundle.get("manual_traps", [])

    items: List[Dict[str, Any]] = []

    # 1. Source Conflicts
    for c in conflicts:
        items.append(
            {
                "category": "CONFLICT",
                "item_id": c.conflict_id,
                "slot_or_rule": c.slot_id,
                "severity_or_status": c.conflict_class.value,
                "blocks_conclusion": c.is_blocking,
                "primary_value": f"[{c.tier_winner_tier.value}] {c.tier_winner_source}: {c.tier_winner_value}",
                "competing_or_threshold": f"[{c.competing_tier.value}] {c.competing_source}: {c.competing_value}",
                "delta": str(c.delta) if c.delta is not None else "",
                "resolution_status": c.resolution_status,
                "selected_value": c.selected_value or "",
                "rationale": c.rationale or c.explanation,
                "actor": c.resolved_by or "",
                "timestamp": c.resolved_ts or "",
            }
        )

    # 2. Slot Extraction Exceptions (NOT_FOUND, CONFLICT, REDACTED, LOW_CONFIDENCE, or Caveats)
    for s in slots.values():
        if (
            s.state in {SlotState.NOT_FOUND, SlotState.CONFLICT, SlotState.REDACTED}
            or s.validation_status in {
                ValidationStatus.CRITICAL_MISSING,
                ValidationStatus.LOW_CONFIDENCE_REVIEW,
                ValidationStatus.CONFLICTING,
                ValidationStatus.FLAGGED,
            }
            or s.caveat
        ):
            items.append(
                {
                    "category": "SLOT_EXCEPTION",
                    "item_id": s.slot_id,
                    "slot_or_rule": s.field_name,
                    "severity_or_status": f"{s.state.value} / {s.validation_status.value}",
                    "blocks_conclusion": bool(s.is_critical and s.state in {SlotState.NOT_FOUND, SlotState.CONFLICT, SlotState.REDACTED}),
                    "primary_value": str(s.decimal_value) if s.decimal_value is not None else (s.text_value or s.raw_text or s.state.value),
                    "competing_or_threshold": f"Conf={s.empirical_conf} ({s.confidence_bucket.value})",
                    "delta": "",
                    "resolution_status": "OPEN" if s.state in {SlotState.NOT_FOUND, SlotState.CONFLICT, SlotState.REDACTED} else "ADVISORY",
                    "selected_value": "",
                    "rationale": s.caveat or f"Slot state {s.state.value} from {s.source_file}",
                    "actor": "ExtractionEngine",
                    "timestamp": "",
                }
            )

    # 3. Metric Calculation Exceptions
    for m in metrics.values():
        if m.exception_status != ExceptionStatus.OK:
            items.append(
                {
                    "category": "CALC_EXCEPTION",
                    "item_id": m.metric_id,
                    "slot_or_rule": m.metric,
                    "severity_or_status": m.exception_status.value,
                    "blocks_conclusion": m.exception_status == ExceptionStatus.MISSING_INPUT,
                    "primary_value": m.display_value,
                    "competing_or_threshold": m.formula_expr,
                    "delta": "",
                    "resolution_status": "GUARDED",
                    "selected_value": "",
                    "rationale": m.exception_detail or f"Metric exception {m.exception_status.value}",
                    "actor": "DecimalDAG",
                    "timestamp": "",
                }
            )

    # 4. Non-PASS Policy Checks
    for chk in checks:
        if chk.status != ComplianceStatus.PASS:
            items.append(
                {
                    "category": "POLICY_EXCEPTION",
                    "item_id": chk.rule_id,
                    "slot_or_rule": chk.rule,
                    "severity_or_status": chk.status.value,
                    "blocks_conclusion": chk.blocks_conclusion,
                    "primary_value": chk.actual_value,
                    "competing_or_threshold": chk.threshold,
                    "delta": str(chk.headroom) if chk.headroom is not None else "",
                    "resolution_status": "BLOCKED" if chk.blocks_conclusion else "CONDITIONAL_WATCH",
                    "selected_value": "",
                    "rationale": chk.reviewer_note or chk.policy_clause,
                    "actor": "PolicyEngine",
                    "timestamp": "",
                }
            )

    # 5. Manual Risk Prevention Traps (if present)
    for trap in manual_traps:
        items.append(
            {
                "category": "MANUAL_RISK_TRAP",
                "item_id": trap.finding_id,
                "slot_or_rule": trap.title,
                "severity_or_status": trap.severity,
                "blocks_conclusion": False,
                "primary_value": trap.expected_value,
                "competing_or_threshold": trap.manual_error_value,
                "delta": "",
                "resolution_status": "PREVENTED",
                "selected_value": trap.expected_value,
                "rationale": trap.detail,
                "actor": "ManualTrapAuditor",
                "timestamp": "",
            }
        )

    # 6. Reviewer Overrides Log
    for ov in overrides:
        items.append(
            {
                "category": "REVIEWER_OVERRIDE",
                "item_id": ov.override_id,
                "slot_or_rule": ov.slot_id,
                "severity_or_status": f"v{ov.version} ({ov.revised_state.value})",
                "blocks_conclusion": False,
                "primary_value": ov.revised_value,
                "competing_or_threshold": ov.original_value,
                "delta": "",
                "resolution_status": "APPLIED",
                "selected_value": ov.revised_value,
                "rationale": ov.rationale,
                "actor": ov.reviewer,
                "timestamp": ov.timestamp,
            }
        )

    blocking_count = sum(1 for it in items if it["blocks_conclusion"])
    resolved_count = sum(1 for it in items if it["resolution_status"] in {"RESOLVED", "APPLIED", "PREVENTED", "AUTO_EXPLAINED"})

    report_json: Dict[str, Any] = {
        "report_type": "VeriDesk_Exception_Report",
        "generated_ts": utc_now_iso(),
        "deal_id": deal_id,
        "deal_profile": deal_bundle.get("deal_profile"),
        "calc_version": calc_version,
        "hard_block": hard_block,
        "hard_block_reasons": hard_block_reasons,
        "summary": {
            "total_items": len(items),
            "blocking_count": blocking_count,
            "resolved_or_mitigated_count": resolved_count,
            "open_conflicts": sum(1 for c in conflicts if c.resolution_status == "OPEN"),
            "manual_traps_prevented": len(manual_traps),
        },
        "exceptions": items,
    }

    buf = io.StringIO()
    fieldnames = [
        "category", "item_id", "slot_or_rule", "severity_or_status", "blocks_conclusion",
        "primary_value", "competing_or_threshold", "delta", "resolution_status",
        "selected_value", "rationale", "actor", "timestamp",
    ]
    writer = csv.DictWriter(buf, fieldnames=fieldnames)
    writer.writeheader()
    for row in items:
        writer.writerow(row)
    return report_json, buf.getvalue()


def build_audit_trail_report(
    deal_bundle: Dict[str, Any],
    db: VeriDeskDB,
) -> Tuple[Dict[str, Any], str]:
    """
    Build `Audit_Trail` (JSON + CSV) containing the full SHA-256 hash-chained event ledger,
    chain integrity verification status, chain head hash, document SHA-256 registry,
    reviewer overrides, and `ModelAndAPIRegistry` manifest.
    """
    deal_id = str(deal_bundle.get("deal_id", "DEAL"))
    calc_version = int(deal_bundle.get("calc_version", 1))
    events = db.list_audit_events()
    chain_ok, chain_count, chain_err = db.verify_audit_chain()
    chain_head = events[-1].event_hash if events else ("0" * 64)
    docs: List[DocumentRegistryRecord] = deal_bundle.get("docs", [])
    overrides: List[ReviewerOverride] = deal_bundle.get("overrides", [])
    registry_entries = deal_bundle.get("model_registry") or ModelAndAPIRegistry().list_all()

    report_json: Dict[str, Any] = {
        "report_type": "VeriDesk_Audit_Trail",
        "generated_ts": utc_now_iso(),
        "deal_id": deal_id,
        "deal_profile": deal_bundle.get("deal_profile"),
        "calc_version": calc_version,
        "chain_integrity": {
            "valid": chain_ok,
            "event_count": chain_count,
            "error": chain_err,
            "genesis_hash": "0" * 64,
            "chain_head_hash": chain_head,
        },
        "document_registry": [d.model_dump(mode="json") for d in docs],
        "reviewer_overrides": [ov.model_dump(mode="json") for ov in overrides],
        "model_and_api_registry": [
            r.model_dump(mode="json") if hasattr(r, "model_dump") else r for r in registry_entries
        ],
        "events": [e.model_dump(mode="json") for e in events],
    }

    buf = io.StringIO()
    fieldnames = [
        "seq_no", "event_id", "timestamp", "actor", "action", "target_id",
        "source_file", "page_or_section", "before_value", "after_value",
        "reason", "version", "prev_hash", "event_hash",
    ]
    writer = csv.DictWriter(buf, fieldnames=fieldnames)
    writer.writeheader()
    for ev in events:
        writer.writerow(
            {
                "seq_no": ev.seq_no,
                "event_id": ev.event_id,
                "timestamp": ev.timestamp,
                "actor": ev.actor,
                "action": ev.action.value if hasattr(ev.action, "value") else str(ev.action),
                "target_id": ev.target_id,
                "source_file": ev.source_file,
                "page_or_section": ev.page_or_section,
                "before_value": ev.before_value or "",
                "after_value": ev.after_value or "",
                "reason": ev.reason,
                "version": ev.version,
                "prev_hash": ev.prev_hash,
                "event_hash": ev.event_hash,
            }
        )
    return report_json, buf.getvalue()
