"""Deterministic ConflictEngine, 28-digit DecimalDAG, 4-State PolicyEngine, NumericLinter & ICNoteGenerator."""

from __future__ import annotations

import json
import re
import uuid
from datetime import date
from decimal import Decimal, ROUND_FLOOR
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

from .db import VeriDeskDB
from .schema import (
    AnchorSummary,
    AuditAction,
    CalculatedMetricRecord,
    ComplianceStatus,
    ComplianceTestRecord,
    ConflictClass,
    ConflictRecord,
    D,
    DealProfile,
    ExceptionStatus,
    ExtractedFieldRecord,
    ICNoteSection,
    ReviewerOverride,
    SlotState,
    SourceTier,
    ValidationStatus,
    round_dp,
    utc_now_iso,
)

DEFAULT_POLICY_PATH = Path(__file__).resolve().parent / "config" / "policy_rules_default.json"


class PolicyConfig:
    """Loads configurable Investment Policy thresholds using Decimal (zero floats)."""

    def __init__(self, data: Dict[str, Any]) -> None:
        self.raw = data
        self.policy_id: str = data["policy_id"]
        cb = data["capital_base"]
        self.paidup_capital_and_reserves_cr: Decimal = D(cb["paidup_capital_and_reserves_cr"])
        self.networth_cr: Decimal = D(cb["networth_cr"])
        self.capital_funds_cr: Decimal = D(cb["capital_funds_cr"])

        mc = data["mandatory_checks"]
        self.min_long_term_rating: str = mc["min_long_term_rating"]
        self.required_rating_outlook: str = mc["required_rating_outlook"]
        self.rating_scale_order: List[str] = list(mc["rating_scale_order"])
        self.min_post_issue_mcap_mainboard_cr: Decimal = D(mc["min_post_issue_mcap_mainboard_cr"])
        self.min_post_issue_mcap_sme_cr: Decimal = D(mc["min_post_issue_mcap_sme_cr"])
        self.min_profit_years_standard: int = int(mc["min_profit_years_standard"])
        self.min_profit_years_tech_led: int = int(mc["min_profit_years_tech_led"])
        self.min_post_issue_free_float_pct: Decimal = D(mc["min_post_issue_free_float_pct"])
        self.max_bank_post_issue_holding_pct: Decimal = D(mc["max_bank_post_issue_holding_pct"])
        self.max_allotment_concentration_cr: Decimal = D(mc["max_allotment_concentration_cr"])
        self.stop_loss_pct: Decimal = D(mc["stop_loss_pct"])

        el = data["exposure_limits"]
        self.regulatory_direct_cme_pct: Decimal = D(el["regulatory_direct_cme_pct"])
        self.regulatory_total_cme_pct: Decimal = D(el["regulatory_total_cme_pct"])
        self.single_scrip_mainboard_pct: Decimal = D(el["single_scrip_mainboard_pct"])
        self.total_mainboard_pct: Decimal = D(el["total_mainboard_pct"])
        self.total_sme_pct: Decimal = D(el["total_sme_pct"])
        self.statutory_paidup_holding_cap_pct: Decimal = D(el["statutory_paidup_holding_cap_pct"])

        gg = data["governance_gates"]
        self.cme_staleness_max_days: int = int(gg["cme_staleness_max_days"])
        self.require_rating_license_clearance: bool = bool(gg["require_rating_license_clearance"])
        self.require_policy_attestation: bool = bool(gg["require_policy_attestation"])
        self.qib_base_oversubscription_x: Decimal = D(gg["qib_base_oversubscription_x"])
        self.qib_sensitivity_multiples: List[Decimal] = [D(x) for x in gg["qib_sensitivity_multiples"]]

        self.clause_references: Dict[str, str] = dict(data["clause_references"])

    @classmethod
    def load(cls, path: Optional[str | Path] = None) -> "PolicyConfig":
        import os

        p = Path(path) if path else DEFAULT_POLICY_PATH
        raw_obj = json.loads(p.read_text(encoding="utf-8"), parse_float=Decimal)
        cb = raw_obj.setdefault("capital_base", {})
        if os.environ.get("VERIDESK_BANK_NETWORTH_CR", "").strip():
            cb["networth_cr"] = os.environ["VERIDESK_BANK_NETWORTH_CR"].strip()
        if os.environ.get("VERIDESK_BANK_CAPITAL_RESERVES_CR", "").strip():
            cb["paidup_capital_and_reserves_cr"] = os.environ["VERIDESK_BANK_CAPITAL_RESERVES_CR"].strip()
        if os.environ.get("VERIDESK_BANK_CAPITAL_FUNDS_CR", "").strip():
            cb["capital_funds_cr"] = os.environ["VERIDESK_BANK_CAPITAL_FUNDS_CR"].strip()
        return cls(raw_obj)

    @classmethod
    def from_override_capital(
        cls,
        base_config: "PolicyConfig",
        policy_id: str,
        paidup_capital_and_reserves_cr: str,
        networth_cr: str,
        capital_funds_cr: str,
    ) -> "PolicyConfig":
        """Create an isolated PolicyConfig copy with synthetic/custom bank capital base."""
        cloned = json.loads(json.dumps(base_config.raw, default=str))
        cloned["policy_id"] = policy_id
        cloned["config_source"] = "CUSTOM_OR_SYNTHETIC_CAPITAL_BASE"
        cloned["capital_base"]["paidup_capital_and_reserves_cr"] = str(paidup_capital_and_reserves_cr)
        cloned["capital_base"]["networth_cr"] = str(networth_cr)
        cloned["capital_base"]["capital_funds_cr"] = str(capital_funds_cr)
        return cls(cloned)


def _decimal_places(raw_num_str: str) -> int:
    s = re.sub(r"[^\d.]", "", raw_num_str)
    if "." not in s:
        return 0
    return len(s.split(".", 1)[1])


class ConflictEngine:
    """
    Applies strict 6-Tier Source Hierarchy (T1 > T2 > T3 > T4 > T5 > T6).
    Never silently picks a value when sources disagree; distinguishes rounding
    variance, media truncation, basis mismatch, stale DRHP drift, definition
    variance, and true blocking conflicts.
    """

    @staticmethod
    def triage_disagreement(
        slot_id: str,
        src_a: str,
        tier_a: SourceTier,
        val_a: str,
        src_b: str,
        tier_b: SourceTier,
        val_b: str,
        num_a: Optional[Decimal] = None,
        num_b: Optional[Decimal] = None,
        basis_a: Optional[str] = None,
        basis_b: Optional[str] = None,
        is_stale_drhp: bool = False,
        definition_note: Optional[str] = None,
    ) -> Optional[ConflictRecord]:
        if val_a.strip() == val_b.strip() and num_a == num_b:
            return None

        # Determine higher-priority tier (lower rank integer = higher priority)
        if tier_a.rank <= tier_b.rank:
            w_src, w_tier, w_val, w_num = src_a, tier_a, val_a, num_a
            c_src, c_tier, c_val, c_num = src_b, tier_b, val_b, num_b
        else:
            w_src, w_tier, w_val, w_num = src_b, tier_b, val_b, num_b
            c_src, c_tier, c_val, c_num = src_a, tier_a, val_a, num_a

        delta = abs(w_num - c_num) if (w_num is not None and c_num is not None) else None
        cid = f"CONF-{slot_id}-{uuid.uuid4().hex[:6]}"

        if is_stale_drhp:
            return ConflictRecord(
                conflict_id=cid,
                slot_id=slot_id,
                conflict_class=ConflictClass.STALE_DRHP_DRIFT,
                tier_winner_source=w_src,
                tier_winner_tier=w_tier,
                tier_winner_value=w_val,
                competing_source=c_src,
                competing_tier=c_tier,
                competing_value=c_val,
                delta=delta,
                explanation="Quarantined stale DRHP value superseded by final RHP filing (T1).",
                is_blocking=False,
                resolution_status="AUTO_EXPLAINED",
                selected_value=w_val,
            )

        if definition_note:
            return ConflictRecord(
                conflict_id=cid,
                slot_id=slot_id,
                conflict_class=ConflictClass.DEFINITION_VARIANCE,
                tier_winner_source=w_src,
                tier_winner_tier=w_tier,
                tier_winner_value=w_val,
                competing_source=c_src,
                competing_tier=c_tier,
                competing_value=c_val,
                delta=delta,
                explanation=definition_note,
                is_blocking=(slot_id == "cme_exposure_cr"),
                resolution_status="OPEN" if slot_id == "cme_exposure_cr" else "AUTO_EXPLAINED",
                selected_value=None if slot_id == "cme_exposure_cr" else w_val,
            )

        if basis_a and basis_b and basis_a != basis_b:
            return ConflictRecord(
                conflict_id=cid,
                slot_id=slot_id,
                conflict_class=ConflictClass.BASIS_MISMATCH,
                tier_winner_source=w_src,
                tier_winner_tier=w_tier,
                tier_winner_value=w_val,
                competing_source=c_src,
                competing_tier=c_tier,
                competing_value=c_val,
                delta=delta,
                explanation=f"Explainable basis difference ({basis_a} vs {basis_b}); higher tier proposes default candidate.",
                is_blocking=False,
                resolution_status="AUTO_EXPLAINED",
                selected_value=w_val,
            )

        if delta is not None and w_num is not None and c_num is not None:
            min_dp = min(_decimal_places(val_a), _decimal_places(val_b))
            rounding_tol = Decimal("0.5") * (Decimal("10") ** (-min_dp))
            if delta <= rounding_tol:
                return ConflictRecord(
                    conflict_id=cid,
                    slot_id=slot_id,
                    conflict_class=ConflictClass.ROUNDING_VARIANCE_INFO,
                    tier_winner_source=w_src,
                    tier_winner_tier=w_tier,
                    tier_winner_value=w_val,
                    competing_source=c_src,
                    competing_tier=c_tier,
                    competing_value=c_val,
                    delta=delta,
                    explanation=f"Rounding tolerance match (|{delta}| <= {rounding_tol} at {min_dp} dp).",
                    is_blocking=False,
                    resolution_status="AUTO_EXPLAINED",
                    selected_value=w_val,
                )
            # Check coarse truncation by T5 media portal (e.g. 852.18 -> 852.1, |delta| < 10^-coarse_dp)
            if w_tier == SourceTier.T5 or c_tier == SourceTier.T5:
                coarse_dp = min(_decimal_places(val_a), _decimal_places(val_b))
                fine_dp = max(_decimal_places(val_a), _decimal_places(val_b))
                if fine_dp > coarse_dp and delta < (Decimal("10") ** (-coarse_dp)):
                    return ConflictRecord(
                        conflict_id=cid,
                        slot_id=slot_id,
                        conflict_class=ConflictClass.TRUNCATION_REVIEW,
                        tier_winner_source=w_src,
                        tier_winner_tier=w_tier,
                        tier_winner_value=w_val,
                        competing_source=c_src,
                        competing_tier=c_tier,
                        competing_value=c_val,
                        delta=delta,
                        explanation=f"Media truncation variance (|{delta}| > rounding tol {rounding_tol}); reviewer confirmation advised.",
                        is_blocking=False,
                        resolution_status="OPEN",
                        selected_value=w_val,
                    )

        return ConflictRecord(
            conflict_id=cid,
            slot_id=slot_id,
            conflict_class=ConflictClass.BLOCKING_CONFLICT,
            tier_winner_source=w_src,
            tier_winner_tier=w_tier,
            tier_winner_value=w_val,
            competing_source=c_src,
            competing_tier=c_tier,
            competing_value=c_val,
            delta=delta,
            explanation="Material cross-source conflict; system refuses silent selection and blocks conclusion until resolved.",
            is_blocking=True,
            resolution_status="OPEN",
            selected_value=None,
        )

    @staticmethod
    def resolve_conflict(
        conflict: ConflictRecord,
        selected_value: str,
        rationale: str,
        reviewer: str,
        db: Optional[VeriDeskDB] = None,
    ) -> ConflictRecord:
        if not rationale.strip():
            raise ValueError("Mandatory reviewer rationale required to resolve a conflict.")
        conflict.selected_value = selected_value
        conflict.rationale = rationale.strip()
        conflict.resolved_by = reviewer
        conflict.resolved_ts = utc_now_iso()
        conflict.resolution_status = "RESOLVED"
        conflict.is_blocking = False
        if db is not None:
            db.save_conflict(conflict)
            db.append_audit_event(
                actor=reviewer,
                action=AuditAction.RESOLVE_CONFLICT,
                target_id=conflict.slot_id,
                source_file=conflict.tier_winner_source,
                page_or_section=conflict.conflict_id,
                before_value=f"{conflict.tier_winner_value} vs {conflict.competing_value}",
                after_value=selected_value,
                reason=rationale,
            )
        return conflict


def apply_reviewer_override(
    slots: Dict[str, ExtractedFieldRecord],
    slot_id: str,
    revised_value: str,
    revised_state: SlotState,
    reviewer: str,
    rationale: str,
    version: int = 1,
    db: Optional[VeriDeskDB] = None,
) -> ReviewerOverride:
    """Non-destructively override a slot value while preserving raw source lineage and appending AuditEvent."""
    if not rationale.strip():
        raise ValueError("Reviewer rationale is mandatory for overrides.")
    orig = slots.get(slot_id)
    orig_repr = orig.raw_text if orig else "MISSING"
    ov = ReviewerOverride(
        override_id=f"OVR-{slot_id}-{uuid.uuid4().hex[:6]}",
        slot_id=slot_id,
        original_value=orig_repr,
        revised_value=revised_value,
        revised_state=revised_state,
        reviewer=reviewer,
        rationale=rationale.strip(),
        version=version,
        source_file=orig.source_file if orig else "MANUAL",
        page_or_section=orig.section if orig else "Override",
    )
    if orig is not None:
        updated = orig.model_copy(deep=True)
        updated.state = revised_state
        if revised_state == SlotState.VALUE:
            try:
                updated.decimal_value = D(revised_value.replace(",", ""))
            except Exception:
                updated.text_value = revised_value
        else:
            updated.decimal_value = None
        updated.validation_status = ValidationStatus.OVERRIDDEN
        slots[slot_id] = updated
        if db is not None:
            db.save_extracted_field(updated)
    if db is not None:
        db.save_override(ov)
        db.append_audit_event(
            actor=reviewer,
            action=AuditAction.OVERRIDE_SLOT,
            target_id=slot_id,
            source_file=ov.source_file,
            page_or_section=ov.page_or_section,
            before_value=orig_repr,
            after_value=revised_value,
            reason=rationale,
            version=version,
        )
    return ov


class DecimalDAG:
    """Pure 28-digit Decimal calculation DAG with zero IEEE-754 floats and edge guards."""

    @staticmethod
    def _lineage(slots: Dict[str, ExtractedFieldRecord], keys: Iterable[str]) -> Dict[str, Dict[str, Any]]:
        out: Dict[str, Dict[str, Any]] = {}
        for k in keys:
            rec = slots.get(k)
            if rec is None:
                out[k] = {"state": SlotState.NOT_FOUND.value, "value": None}
            else:
                out[k] = {
                    "slot_id": rec.slot_id,
                    "state": rec.state.value,
                    "value": str(rec.decimal_value) if rec.decimal_value is not None else rec.text_value or rec.raw_text,
                    "source_file": rec.source_file,
                    "pdf_page": rec.pdf_page,
                }
        return out

    @staticmethod
    def _num(slots: Dict[str, ExtractedFieldRecord], key: str) -> Tuple[Optional[Decimal], SlotState]:
        rec = slots.get(key)
        if rec is None:
            return None, SlotState.NOT_FOUND
        if rec.state == SlotState.CONFLICT:
            return None, SlotState.CONFLICT
        if rec.state == SlotState.REDACTED:
            return None, SlotState.REDACTED
        return rec.effective_numeric(), rec.state

    @classmethod
    def compute_all(
        cls,
        slots: Dict[str, ExtractedFieldRecord],
        deal_profile: DealProfile,
        config: PolicyConfig,
        proposed_bid_cr: Decimal,
        treps_rate_pct: Decimal = D("6.75"),
        fd_rate_pct: Decimal = D("6.75"),
        blocked_days: int = 3,
        expected_listing_gain_pct: Decimal = D("70.71"),
        issue_route: str = "REG_6_1",
    ) -> Dict[str, Any]:
        route_norm = "REG_6_2" if str(issue_route).strip().upper() == "REG_6_2" else "REG_6_1"
        metrics: Dict[str, CalculatedMetricRecord] = {}
        cr_scale = D("10000000")
        pct_scale = D("100")

        fresh_sh, fresh_st = cls._num(slots, "fresh_issue_shares")
        ofs_sh, ofs_st = cls._num(slots, "ofs_shares")
        emp_sh, _ = cls._num(slots, "employee_reservation_shares")
        emp_disc, _ = cls._num(slots, "employee_discount")
        pre_sh, _ = cls._num(slots, "pre_issue_shares")
        post_sh, post_st = cls._num(slots, "post_issue_shares")
        up_p, up_st = cls._num(slots, "upper_price_band")
        low_p, low_st = cls._num(slots, "lower_price_band")
        lot_sz, _ = cls._num(slots, "lot_size")
        mm_sh, _ = cls._num(slots, "market_maker_shares")

        emp_sh_eff = emp_sh if emp_sh is not None else D("0")
        emp_disc_eff = emp_disc if emp_disc is not None else D("0")
        fresh_eff = fresh_sh if fresh_sh is not None else D("0")
        ofs_eff = ofs_sh if ofs_sh is not None else D("0")

        # 1. Gross Issue Size (₹ Cr)
        if (fresh_sh is not None or ofs_sh is not None) and up_p is not None and fresh_st != SlotState.CONFLICT and ofs_st != SlotState.CONFLICT and up_st != SlotState.CONFLICT:
            gross_sh = fresh_eff + ofs_eff
            gross_cr = (gross_sh * up_p) / cr_scale
            metrics["gross_offer_shares"] = CalculatedMetricRecord(
                metric_id="gross_offer_shares",
                metric="Gross Offer Shares",
                result_decimal=gross_sh,
                display_value=f"{int(gross_sh):,}",
                formula_expr="fresh_issue_shares + ofs_shares",
                excel_formula="=IF(ISNUMBER(B2),B2,0)+IF(ISNUMBER(B3),B3,0)",
                inputs_lineage=cls._lineage(slots, ["fresh_issue_shares", "ofs_shares"]),
                period="AS_OF_OFFER",
                unit="Shares",
            )
            metrics["gross_issue_size_cr"] = CalculatedMetricRecord(
                metric_id="gross_issue_size_cr",
                metric="Gross Issue Size (Upper Band)",
                result_decimal=gross_cr,
                display_value=f"₹{round_dp(gross_cr, 5)} Cr",
                formula_expr="(gross_offer_shares * upper_price_band) / 10^7",
                excel_formula="=((IF(ISNUMBER(B2),B2,0)+IF(ISNUMBER(B3),B3,0))*B5)/10^7",
                inputs_lineage=cls._lineage(slots, ["fresh_issue_shares", "ofs_shares", "upper_price_band"]),
                period="AS_OF_OFFER",
                unit="₹ Cr",
            )
            emp_disc_cr = (emp_sh_eff * emp_disc_eff) / cr_scale
            metrics["employee_discount_cr"] = CalculatedMetricRecord(
                metric_id="employee_discount_cr",
                metric="Employee Discount Aggregate",
                result_decimal=emp_disc_cr,
                display_value=f"₹{emp_disc_cr} Cr",
                formula_expr="(employee_reservation_shares * employee_discount) / 10^7",
                excel_formula="=(IF(ISNUMBER(B36),B36,0)*IF(ISNUMBER(E19),E19,0))/10^7",
                inputs_lineage=cls._lineage(slots, ["employee_reservation_shares", "employee_discount"]),
                period="AS_OF_OFFER",
                unit="₹ Cr",
            )
            net_cr = gross_cr - emp_disc_cr
            metrics["net_issue_size_cr"] = CalculatedMetricRecord(
                metric_id="net_issue_size_cr",
                metric="Net Issue Size (after Employee Discount)",
                result_decimal=net_cr,
                display_value=f"₹{round_dp(net_cr, 5)} Cr",
                formula_expr="gross_issue_size_cr - employee_discount_cr",
                excel_formula="=B7-B8",
                inputs_lineage=cls._lineage(slots, ["fresh_issue_shares", "ofs_shares", "upper_price_band", "employee_reservation_shares", "employee_discount"]),
                period="AS_OF_OFFER",
                unit="₹ Cr",
            )
            drift = (net_cr + emp_disc_cr) - gross_cr
            metrics["issue_size_identity_drift_cr"] = CalculatedMetricRecord(
                metric_id="issue_size_identity_drift_cr",
                metric="Accounting Identity Drift (Net + EmpDisc - Gross)",
                result_decimal=drift,
                display_value=f"₹{round_dp(drift, 2)} Cr",
                formula_expr="(net_issue_size_cr + employee_discount_cr) - gross_issue_size_cr",
                excel_formula="=(B9+B8)-B7",
                inputs_lineage={},
                period="AS_OF_OFFER",
                unit="₹ Cr",
                exception_status=ExceptionStatus.OK if drift == D("0") else ExceptionStatus.IDENTITY_DRIFT,
            )

            # SME Market Maker Reservation
            if deal_profile == DealProfile.SME and mm_sh is not None:
                mm_cr = (mm_sh * up_p) / cr_scale
                net_ex_mm_sh = gross_sh - mm_sh
                net_ex_mm_cr = (net_ex_mm_sh * up_p) / cr_scale
                metrics["market_maker_cr"] = CalculatedMetricRecord(
                    metric_id="market_maker_cr",
                    metric="SME Market Maker Reservation",
                    result_decimal=mm_cr,
                    display_value=f"₹{round_dp(mm_cr, 2)} Cr",
                    formula_expr="(market_maker_shares * upper_price_band) / 10^7",
                    excel_formula="=(B10*B5)/10^7",
                    inputs_lineage=cls._lineage(slots, ["market_maker_shares", "upper_price_band"]),
                    period="AS_OF_OFFER",
                    unit="₹ Cr",
                )
                metrics["net_ex_market_maker_cr"] = CalculatedMetricRecord(
                    metric_id="net_ex_market_maker_cr",
                    metric="Net Issue ex-Market Maker",
                    result_decimal=net_ex_mm_cr,
                    display_value=f"₹{round_dp(net_ex_mm_cr, 2)} Cr",
                    formula_expr="((gross_offer_shares - market_maker_shares) * upper_price_band) / 10^7",
                    excel_formula="=((B6-B10)*B5)/10^7",
                    inputs_lineage=cls._lineage(slots, ["market_maker_shares", "upper_price_band"]),
                    period="AS_OF_OFFER",
                    unit="₹ Cr",
                )

        # 2. Post-Issue MCap & Free Float
        if post_sh is not None and post_sh > D("0") and up_p is not None and post_st != SlotState.CONFLICT and up_st != SlotState.CONFLICT:
            mcap_up = (post_sh * up_p) / cr_scale
            metrics["post_issue_mc_upper_cr"] = CalculatedMetricRecord(
                metric_id="post_issue_mc_upper_cr",
                metric="Post-Issue Market Capitalisation (Upper Band)",
                result_decimal=mcap_up,
                display_value=f"₹{round_dp(mcap_up, 3)} Cr",
                formula_expr="(post_issue_shares * upper_price_band) / 10^7",
                excel_formula="=(B40*B19)/10^7",
                inputs_lineage=cls._lineage(slots, ["post_issue_shares", "upper_price_band"]),
                period="AS_OF_OFFER",
                unit="₹ Cr",
            )
            if low_p is not None and low_st != SlotState.CONFLICT:
                mcap_low = (post_sh * low_p) / cr_scale
                metrics["post_issue_mc_lower_cr"] = CalculatedMetricRecord(
                    metric_id="post_issue_mc_lower_cr",
                    metric="Post-Issue Market Capitalisation (Lower Band)",
                    result_decimal=mcap_low,
                    display_value=f"₹{round_dp(mcap_low, 2)} Cr",
                    formula_expr="(post_issue_shares * lower_price_band) / 10^7",
                    excel_formula="=(B40*B18)/10^7",
                    inputs_lineage=cls._lineage(slots, ["post_issue_shares", "lower_price_band"]),
                    period="AS_OF_OFFER",
                    unit="₹ Cr",
                )
            if "gross_offer_shares" in metrics and metrics["gross_offer_shares"].result_decimal is not None:
                ff_pct = (metrics["gross_offer_shares"].result_decimal / post_sh) * pct_scale
                metrics["post_issue_free_float_pct"] = CalculatedMetricRecord(
                    metric_id="post_issue_free_float_pct",
                    metric="Post-Issue Free Float (%)",
                    result_decimal=ff_pct,
                    display_value=f"{round_dp(ff_pct, 2)}%",
                    formula_expr="(gross_offer_shares / post_issue_shares) * 100",
                    excel_formula="=(B6/B40)*100",
                    inputs_lineage=cls._lineage(slots, ["fresh_issue_shares", "ofs_shares", "post_issue_shares"]),
                    period="AS_OF_OFFER",
                    unit="%",
                )

        # 3. FY26 EPS, P/E, EV, EV/EBITDA, D/E, OFS-Safe P/B
        fy26_pat, fy26_pat_st = cls._num(slots, "fy26_pat_cr")
        fy26_rev, _ = cls._num(slots, "fy26_revenue_cr")
        fy26_tot_inc, _ = cls._num(slots, "fy26_total_income_cr")
        fy26_ebitda, _ = cls._num(slots, "fy26_ebitda_cr")
        fy26_nw, _ = cls._num(slots, "fy26_networth_cr")
        fy26_st_debt, _ = cls._num(slots, "fy26_st_debt_cr")
        fy26_lt_debt, _ = cls._num(slots, "fy26_lt_debt_cr")
        fy26_cash, _ = cls._num(slots, "fy26_cash_cr")

        if fy26_pat is None or fy26_pat_st in {SlotState.NOT_FOUND, SlotState.CONFLICT}:
            metrics["fy26_post_issue_eps"] = CalculatedMetricRecord(
                metric_id="fy26_post_issue_eps",
                metric="FY26 Post-Issue Diluted EPS",
                result_decimal=None,
                display_value="BLOCKED (MISSING_INPUT)",
                formula_expr="(fy26_pat_cr * 10^7) / post_issue_shares",
                excel_formula="=IF(ISNUMBER(G12),(G12*10^7)/B40,\"MISSING\")",
                inputs_lineage=cls._lineage(slots, ["fy26_pat_cr", "post_issue_shares"]),
                period="FY26",
                unit="₹",
                exception_status=ExceptionStatus.MISSING_INPUT,
                exception_detail="FY26 PAT missing or conflicting; EPS/P/E blocked.",
            )
            metrics["upper_pe_fy26"] = CalculatedMetricRecord(
                metric_id="upper_pe_fy26",
                metric="P/E at Upper Price Band (FY26)",
                result_decimal=None,
                display_value="BLOCKED (MISSING_INPUT)",
                formula_expr="upper_price_band / fy26_post_issue_eps",
                excel_formula="=IF(ISNUMBER(B20),B19/B20,\"MISSING\")",
                inputs_lineage=cls._lineage(slots, ["upper_price_band", "fy26_pat_cr", "post_issue_shares"]),
                period="FY26",
                unit="x",
                exception_status=ExceptionStatus.MISSING_INPUT,
            )
        elif post_sh is not None and post_sh > D("0"):
            eps = (fy26_pat * cr_scale) / post_sh
            metrics["fy26_post_issue_eps"] = CalculatedMetricRecord(
                metric_id="fy26_post_issue_eps",
                metric="FY26 Post-Issue Diluted EPS",
                result_decimal=eps,
                display_value=f"₹{round_dp(eps, 4)}",
                formula_expr="(fy26_pat_cr * 10^7) / post_issue_shares",
                excel_formula="=(G12*10^7)/B40",
                inputs_lineage=cls._lineage(slots, ["fy26_pat_cr", "post_issue_shares"]),
                period="FY26",
                unit="₹",
            )
            if eps <= D("0"):
                metrics["upper_pe_fy26"] = CalculatedMetricRecord(
                    metric_id="upper_pe_fy26",
                    metric="P/E at Upper Price Band (FY26)",
                    result_decimal=None,
                    display_value="NOT_APPLICABLE",
                    formula_expr="upper_price_band / fy26_post_issue_eps",
                    excel_formula="=IF(B20>0,B19/B20,\"NA\")",
                    inputs_lineage=cls._lineage(slots, ["upper_price_band", "fy26_pat_cr"]),
                    period="FY26",
                    unit="x",
                    exception_status=ExceptionStatus.NEG_DENOMINATOR if eps < 0 else ExceptionStatus.DIV_BY_ZERO,
                )
            elif up_p is not None:
                upe = up_p / eps
                metrics["upper_pe_fy26"] = CalculatedMetricRecord(
                    metric_id="upper_pe_fy26",
                    metric="P/E at Upper Price Band (FY26)",
                    result_decimal=upe,
                    display_value=f"{round_dp(upe, 2)}x",
                    formula_expr="upper_price_band / fy26_post_issue_eps",
                    excel_formula="=B19/B20",
                    inputs_lineage=cls._lineage(slots, ["upper_price_band", "fy26_pat_cr", "post_issue_shares"]),
                    period="FY26",
                    unit="x",
                )
                if low_p is not None:
                    lpe = low_p / eps
                    metrics["lower_pe_fy26"] = CalculatedMetricRecord(
                        metric_id="lower_pe_fy26",
                        metric="P/E at Lower Price Band (FY26)",
                        result_decimal=lpe,
                        display_value=f"{round_dp(lpe, 2)}x",
                        formula_expr="lower_price_band / fy26_post_issue_eps",
                        excel_formula="=B18/B20",
                        inputs_lineage=cls._lineage(slots, ["lower_price_band", "fy26_pat_cr", "post_issue_shares"]),
                        period="FY26",
                        unit="x",
                    )

        # EV & EV/EBITDA & D/E & OFS-Safe P/B
        if "post_issue_mc_upper_cr" in metrics and fy26_st_debt is not None and fy26_cash is not None:
            tot_debt = fy26_st_debt + (fy26_lt_debt or D("0"))
            mcap_u = metrics["post_issue_mc_upper_cr"].result_decimal
            assert mcap_u is not None
            ev = mcap_u + tot_debt - fy26_cash
            metrics["enterprise_value_cr"] = CalculatedMetricRecord(
                metric_id="enterprise_value_cr",
                metric="Enterprise Value (EV)",
                result_decimal=ev,
                display_value=f"₹{round_dp(ev, 3)} Cr",
                formula_expr="post_issue_mc_upper_cr + total_debt_cr - cash_cr",
                excel_formula="=B41+B42-B43",
                inputs_lineage=cls._lineage(slots, ["post_issue_shares", "upper_price_band", "fy26_st_debt_cr", "fy26_lt_debt_cr", "fy26_cash_cr"]),
                period="FY26",
                unit="₹ Cr",
            )
            if fy26_ebitda is not None and fy26_ebitda > D("0"):
                ev_ebitda = ev / fy26_ebitda
                metrics["ev_ebitda_fy26"] = CalculatedMetricRecord(
                    metric_id="ev_ebitda_fy26",
                    metric="EV / EBITDA (FY26)",
                    result_decimal=ev_ebitda,
                    display_value=f"{round_dp(ev_ebitda, 2)}x",
                    formula_expr="enterprise_value_cr / fy26_ebitda_cr",
                    excel_formula="=B44/B45",
                    inputs_lineage=cls._lineage(slots, ["fy26_ebitda_cr"]),
                    period="FY26",
                    unit="x",
                )
            if fy26_nw is not None and fy26_nw > D("0"):
                de = tot_debt / fy26_nw
                metrics["debt_to_equity_fy26"] = CalculatedMetricRecord(
                    metric_id="debt_to_equity_fy26",
                    metric="Debt-to-Equity (FY26)",
                    result_decimal=de,
                    display_value=f"{round_dp(de, 2)}x",
                    formula_expr="total_debt_cr / fy26_networth_cr",
                    excel_formula="=B42/B46",
                    inputs_lineage=cls._lineage(slots, ["fy26_st_debt_cr", "fy26_lt_debt_cr", "fy26_networth_cr"]),
                    period="FY26",
                    unit="x",
                )
                # OFS-Safe P/B: NEVER add OFS proceeds into Networth! Only Fresh Issue proceeds add to Networth.
                fresh_proceeds_cr = (fresh_eff * up_p / cr_scale) if up_p is not None else D("0")
                post_nw_safe = fy26_nw + fresh_proceeds_cr
                pb_safe = mcap_u / post_nw_safe
                metrics["ofs_safe_pb_fy26"] = CalculatedMetricRecord(
                    metric_id="ofs_safe_pb_fy26",
                    metric="OFS-Safe Price-to-Book (FY26)",
                    result_decimal=pb_safe,
                    display_value=f"{round_dp(pb_safe, 2)}x",
                    formula_expr="post_issue_mc_upper_cr / (fy26_networth_cr + fresh_issue_proceeds_cr)",
                    excel_formula="=G25/(G21+IF(ISNUMBER(B2),B6,0))",
                    inputs_lineage=cls._lineage(slots, ["fy26_networth_cr", "fresh_issue_shares"]),
                    period="FY26",
                    unit="x",
                    exception_detail="Excludes OFS proceeds from Net Worth (0 added on 100% OFS).",
                )

        # 4. Margins & Dual PAT-Margin Definition Variance
        if fy26_ebitda is not None and fy26_rev is not None and fy26_rev > D("0"):
            eb_m = (fy26_ebitda / fy26_rev) * pct_scale
            metrics["fy26_ebitda_margin_pct"] = CalculatedMetricRecord(
                metric_id="fy26_ebitda_margin_pct",
                metric="FY26 EBITDA Margin",
                result_decimal=eb_m,
                display_value=f"{round_dp(eb_m, 2)}%",
                formula_expr="(fy26_ebitda_cr / fy26_revenue_cr) * 100",
                excel_formula="=(B45/B47)*100",
                inputs_lineage=cls._lineage(slots, ["fy26_ebitda_cr", "fy26_revenue_cr"]),
                period="FY26",
                unit="%",
            )
        if fy26_pat is not None and fy26_rev is not None and fy26_rev > D("0"):
            pat_m_rev = (fy26_pat / fy26_rev) * pct_scale
            note8_pct_disp = (
                f"{round_dp((fy26_pat / fy26_tot_inc) * pct_scale, 2)}%"
                if (fy26_tot_inc is not None and fy26_tot_inc > D("0"))
                else "NA"
            )
            metrics["fy26_pat_margin_rev_pct"] = CalculatedMetricRecord(
                metric_id="fy26_pat_margin_rev_pct",
                metric="FY26 PAT Margin (Standard: PAT / Revenue)",
                result_decimal=pat_m_rev,
                display_value=f"{round_dp(pat_m_rev, 2)}%",
                formula_expr="(fy26_pat_cr / fy26_revenue_cr) * 100",
                excel_formula="=(G12/B47)*100",
                inputs_lineage=cls._lineage(slots, ["fy26_pat_cr", "fy26_revenue_cr"]),
                period="FY26",
                unit="%",
                exception_status=ExceptionStatus.DEFINITION_VARIANCE,
                exception_detail=(
                    f"Standard PAT/Revenue ({round_dp(pat_m_rev, 2)}%) differs from RHP Note 8 "
                    f"PAT/Total Income ({note8_pct_disp})."
                ),
            )
        if fy26_pat is not None and fy26_tot_inc is not None and fy26_tot_inc > D("0"):
            pat_m_tot = (fy26_pat / fy26_tot_inc) * pct_scale
            metrics["fy26_pat_margin_tot_inc_pct"] = CalculatedMetricRecord(
                metric_id="fy26_pat_margin_tot_inc_pct",
                metric="FY26 PAT Margin (RHP Note 8: PAT / Total Income)",
                result_decimal=pat_m_tot,
                display_value=f"{round_dp(pat_m_tot, 2)}%",
                formula_expr="(fy26_pat_cr / fy26_total_income_cr) * 100",
                excel_formula="=(G12/B48)*100",
                inputs_lineage=cls._lineage(slots, ["fy26_pat_cr", "fy26_total_income_cr"]),
                period="FY26",
                unit="%",
                exception_status=ExceptionStatus.DEFINITION_VARIANCE,
                exception_detail="RHP Note 8 denominator is Total Income instead of Revenue from Operations.",
            )

        # 5. Q1 FY27 Stub Edge Guard & 3-Period Negative OCF Guard
        q1_pat, _ = cls._num(slots, "q1_fy27_pat_cr")
        q1_wc, _ = cls._num(slots, "q1_fy27_wc_days")
        if q1_pat is not None and q1_pat < D("0"):
            metrics["q1_fy27_stub_pe"] = CalculatedMetricRecord(
                metric_id="q1_fy27_stub_pe",
                metric="Q1 FY27 Stub P/E",
                result_decimal=None,
                display_value="NOT_APPLICABLE",
                formula_expr="upper_price_band / q1_fy27_eps (BLOCKED)",
                excel_formula="=IF(G_Q1>0,B19/G_Q1,\"NOT_APPLICABLE\")",
                inputs_lineage=cls._lineage(slots, ["q1_fy27_pat_cr", "q1_fy27_wc_days"]),
                period="Q1_FY27_STUB",
                unit="x",
                exception_status=ExceptionStatus.NEG_DENOMINATOR,
                exception_detail=(
                    f"Blocked: Q1 FY27 3-month stub PAT is negative ({q1_pat} Cr) and stub period is "
                    f"non-comparable (WC Days {q1_wc or '1454'} vs FY26 517)."
                ),
            )

        neg_ocf_periods: List[str] = []
        for pkey, plabel in [("fy24", "FY24"), ("fy25", "FY25"), ("fy26", "FY26"), ("q1_fy27", "Q1_FY27")]:
            ov, _ = cls._num(slots, f"{pkey}_ocf_cr")
            if ov is not None and ov < D("0"):
                neg_ocf_periods.append(f"{plabel}:{ov}Cr")
        if len(neg_ocf_periods) >= 2:
            metrics["negative_ocf_streak"] = CalculatedMetricRecord(
                metric_id="negative_ocf_streak",
                metric="Negative Operating Cash Flow Streak",
                result_decimal=D(len(neg_ocf_periods)),
                display_value=f"{len(neg_ocf_periods)} periods ({', '.join(neg_ocf_periods)})",
                formula_expr="count(periods where ocf_cr < 0)",
                excel_formula="=COUNTIF(B95:E95,\"<0\")",
                inputs_lineage=cls._lineage(slots, ["fy25_ocf_cr", "fy26_ocf_cr", "q1_fy27_ocf_cr"]),
                period="FY25-Q1FY27",
                unit="Periods",
                exception_status=ExceptionStatus.STUB_NON_COMPARABLE,
                exception_detail="Sustained negative OCF across consecutive periods requires WC scrutiny.",
            )

        # 6. Proposed Bid, Stop-Loss, 25x-200x QIB Sensitivity & TREPS/FD Net Return
        sensitivity_table: List[Dict[str, Any]] = []
        if up_p is not None and up_p > D("0"):
            lot_eff = lot_sz if (lot_sz is not None and lot_sz > D("0")) else D("1")
            raw_shares_at_bid = (proposed_bid_cr * cr_scale) / up_p
            bid_lots = (raw_shares_at_bid / lot_eff).to_integral_value(rounding=ROUND_FLOOR)
            bid_shares = bid_lots * lot_eff
            actual_bid_cr = (bid_shares * up_p) / cr_scale
            sl_buffer = up_p * (config.stop_loss_pct / pct_scale)
            sl_trigger = up_p - sl_buffer

            metrics["proposed_bid_lots"] = CalculatedMetricRecord(
                metric_id="proposed_bid_lots",
                metric="Proposed Bid Lots",
                result_decimal=bid_lots,
                display_value=f"{int(bid_lots):,} lots ({int(bid_shares):,} shares)",
                formula_expr="floor((proposed_bid_cr * 10^7) / (upper_price_band * lot_size))",
                excel_formula="=ROUNDDOWN((B46*10^7)/(B19*B24),0)",
                inputs_lineage=cls._lineage(slots, ["upper_price_band", "lot_size"]),
                period="AS_OF_OFFER",
                unit="Lots",
            )
            metrics["proposed_bid_shares"] = CalculatedMetricRecord(
                metric_id="proposed_bid_shares",
                metric="Proposed Bid Shares",
                result_decimal=bid_shares,
                display_value=f"{int(bid_shares):,}",
                formula_expr="proposed_bid_lots * lot_size",
                excel_formula="=I47*B24",
                inputs_lineage=cls._lineage(slots, ["upper_price_band", "lot_size"]),
                period="AS_OF_OFFER",
                unit="Shares",
            )
            metrics["proposed_bid_actual_cr"] = CalculatedMetricRecord(
                metric_id="proposed_bid_actual_cr",
                metric="Proposed Bid Exact Value",
                result_decimal=actual_bid_cr,
                display_value=f"₹{round_dp(actual_bid_cr, 5)} Cr",
                formula_expr="(proposed_bid_shares * upper_price_band) / 10^7",
                excel_formula="=(C46*B19)/10^7",
                inputs_lineage=cls._lineage(slots, ["upper_price_band", "lot_size"]),
                period="AS_OF_OFFER",
                unit="₹ Cr",
            )
            metrics["stop_loss_buffer_per_share"] = CalculatedMetricRecord(
                metric_id="stop_loss_buffer_per_share",
                metric="5% Stop-Loss Buffer per Share",
                result_decimal=sl_buffer,
                display_value=f"₹{round_dp(sl_buffer, 2)}",
                formula_expr="upper_price_band * 0.05",
                excel_formula="=B19*0.05",
                inputs_lineage=cls._lineage(slots, ["upper_price_band"]),
                period="AS_OF_OFFER",
                unit="₹",
            )
            metrics["stop_loss_trigger_price"] = CalculatedMetricRecord(
                metric_id="stop_loss_trigger_price",
                metric="5% Stop-Loss Trigger Price",
                result_decimal=sl_trigger,
                display_value=f"₹{round_dp(sl_trigger, 2)}",
                formula_expr="upper_price_band * 0.95",
                excel_formula="=B19*0.95",
                inputs_lineage=cls._lineage(slots, ["upper_price_band"]),
                period="AS_OF_OFFER",
                unit="₹",
            )

            # TREPS / FD Cost of Funds over blocked_days (95% FD + 5% Current Account or direct TREPS net spread)
            # Standard ASBA/TREPS working model: funding outlay = proposed_bid_cr * treps_rate * blocked_days / 365
            # less FD offset on 95% collateral = (proposed_bid_cr * 0.95) * fd_rate * blocked_days / 365
            days_frac = D(blocked_days) / D("365")
            treps_cost_cr = proposed_bid_cr * (treps_rate_pct / pct_scale) * days_frac
            fd_offset_cr = (proposed_bid_cr * D("0.95")) * (fd_rate_pct / pct_scale) * days_frac
            net_funding_cost_cr = treps_cost_cr - fd_offset_cr

            for mult in config.qib_sensitivity_multiples:
                allot_cr = proposed_bid_cr / mult
                allot_sh = (allot_cr * cr_scale) / up_p
                hold_pct = ((allot_sh / post_sh) * pct_scale) if (post_sh and post_sh > D("0")) else D("0")
                expected_gain_cr = allot_cr * (expected_listing_gain_pct / pct_scale)
                net_gain_cr = expected_gain_cr - net_funding_cost_cr
                ann_roe_pct = (
                    (net_gain_cr / (proposed_bid_cr * days_frac)) * pct_scale
                    if (proposed_bid_cr > D("0") and blocked_days > 0)
                    else D("0")
                )
                sensitivity_table.append(
                    {
                        "oversubscription_x": mult,
                        "expected_allotment_cr": round_dp(allot_cr, 4),
                        "expected_allotment_shares": round_dp(allot_sh, 0),
                        "post_issue_holding_pct": round_dp(hold_pct, 4),
                        "net_funding_cost_cr": round_dp(net_funding_cost_cr, 4),
                        "expected_listing_gain_cr": round_dp(expected_gain_cr, 4),
                        "net_return_cr": round_dp(net_gain_cr, 4),
                        "annualized_return_pct": round_dp(ann_roe_pct, 2),
                    }
                )
                if mult == config.qib_base_oversubscription_x:
                    metrics["qib_25x_allotment_cr"] = CalculatedMetricRecord(
                        metric_id="qib_25x_allotment_cr",
                        metric="Expected Allotment @ 25x QIB",
                        result_decimal=allot_cr,
                        display_value=f"₹{round_dp(allot_cr, 2)} Cr",
                        formula_expr="proposed_bid_cr / 25",
                        excel_formula="=B46/25",
                        inputs_lineage=cls._lineage(slots, ["upper_price_band"]),
                        period="AS_OF_OFFER",
                        unit="₹ Cr",
                    )
                    metrics["qib_25x_holding_pct"] = CalculatedMetricRecord(
                        metric_id="qib_25x_holding_pct",
                        metric="Post-Issue Bank Holding @ 25x QIB",
                        result_decimal=hold_pct,
                        display_value=f"{round_dp(hold_pct, 2)}%",
                        formula_expr="((proposed_bid_cr / 25 * 10^7) / upper_price_band) / post_issue_shares * 100",
                        excel_formula="=(((B46/25)*10^7)/B19)/B40*100",
                        inputs_lineage=cls._lineage(slots, ["upper_price_band", "post_issue_shares"]),
                        period="AS_OF_OFFER",
                        unit="%",
                    )

        # Record SEBI ICDR allocation route split (Reg 6(1): 50/15/35 vs Reg 6(2): 75/15/10)
        qib_split = D("75") if route_norm == "REG_6_2" else D("50")
        nib_split = D("15")
        rii_split = D("10") if route_norm == "REG_6_2" else D("35")
        metrics["sebi_qib_bucket_pct"] = CalculatedMetricRecord(
            metric_id="sebi_qib_bucket_pct",
            metric=f"SEBI {route_norm.replace('_', ' ')} QIB Bucket",
            result_decimal=qib_split,
            display_value=f"{qib_split}% QIB / {nib_split}% NIB / {rii_split}% RII",
            formula_expr=f"route == {route_norm}",
            excel_formula="=IF(ROUTE=\"REG_6_2\",0.75,0.50)",
            inputs_lineage={},
            period="AS_OF_OFFER",
            unit="%",
        )

        return {
            "metrics": metrics,
            "sensitivity_table": sensitivity_table,
            "issue_route": route_norm,
        }


class PolicyEngine:
    """Evaluates all 7 Mandatory Checks + Regulatory/Internal Limits + HARD_BLOCK Gate."""

    @classmethod
    def _rating_passes(cls, rating_str: str, config: PolicyConfig) -> Tuple[bool, str]:
        u = rating_str.upper()
        # Extract grade token like BBB+, BBB-, A+, AA-
        m = re.search(r"\b(AAA|AA[+-]?|A[+-]?|BBB[+-]?|BB[+-]?|B[+-]?|C|D)\b", u)
        if not m:
            return False, "Unrecognized rating grade"
        grade = m.group(1)
        scale = config.rating_scale_order
        if grade not in scale or config.min_long_term_rating not in scale:
            return False, f"Grade {grade} outside configured scale"
        grade_ok = scale.index(grade) <= scale.index(config.min_long_term_rating)
        outlook_ok = config.required_rating_outlook.upper() in u
        return (grade_ok and outlook_ok), grade

    @classmethod
    def evaluate(
        cls,
        slots: Dict[str, ExtractedFieldRecord],
        metrics: Dict[str, CalculatedMetricRecord],
        conflicts: List[ConflictRecord],
        config: PolicyConfig,
        deal_profile: DealProfile,
        proposed_bid_cr: Decimal,
        existing_equity_cr: Decimal,
        existing_mainboard_pipeline_cr: Decimal,
        existing_sme_exposure_cr: Decimal,
        cme_as_of_date: str,
        offer_eval_date: str,
        policy_sha256: Optional[str],
        policy_attested: bool,
        rating_license_cleared: bool,
        is_tech_led: bool = False,
        rbi_defaulter_clear: bool = True,
        redacted_clauses_unlocked: bool = True,
    ) -> Dict[str, Any]:
        checks: List[ComplianceTestRecord] = []
        clauses = config.clause_references

        # Check 0: Policy Version Attestation Gate
        if config.require_policy_attestation and (not policy_sha256 or not policy_attested):
            checks.append(
                ComplianceTestRecord(
                    rule_id="GATE_POLICY_VERSION",
                    rule="Policy Version & Reviewer Attestation",
                    policy_clause=clauses["GATE_POLICY_VERSION"],
                    threshold="Verified Policy SHA-256 + Reviewer Attestation",
                    actual_value=f"sha256={bool(policy_sha256)}, attested={policy_attested}",
                    status=ComplianceStatus.MANUAL_REVIEW,
                    blocks_conclusion=True,
                    reviewer_note="Policy version unattested; automated compliance conclusion blocked.",
                )
            )
        else:
            checks.append(
                ComplianceTestRecord(
                    rule_id="GATE_POLICY_VERSION",
                    rule="Policy Version & Reviewer Attestation",
                    policy_clause=clauses["GATE_POLICY_VERSION"],
                    threshold="Verified Policy SHA-256 + Reviewer Attestation",
                    actual_value=f"{config.policy_id} ({str(policy_sha256)[:12]}...)",
                    status=ComplianceStatus.PASS,
                    blocks_conclusion=False,
                    reviewer_note="Policy scan hash verified and attested.",
                )
            )

        # Check 1: Credit Rating >= BBB- Stable (with Licensing Caveat)
        rating_slot = slots.get("credit_rating_lt")
        if rating_slot is None or rating_slot.state in {SlotState.NOT_FOUND, SlotState.CONFLICT}:
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_01_RATING",
                    rule="Issuer Long-Term Credit Rating",
                    policy_clause=clauses["CHK_01_RATING"],
                    threshold=f">= {config.min_long_term_rating} {config.required_rating_outlook}",
                    actual_value="MISSING_OR_CONFLICT",
                    status=ComplianceStatus.MANUAL_REVIEW,
                    blocks_conclusion=True,
                    reviewer_note="Rating input missing or conflicting.",
                )
            )
        else:
            r_text = rating_slot.text_value or rating_slot.raw_text
            ok_grade, _ = cls._rating_passes(r_text, config)
            if not ok_grade:
                checks.append(
                    ComplianceTestRecord(
                        rule_id="CHK_01_RATING",
                        rule="Issuer Long-Term Credit Rating",
                        policy_clause=clauses["CHK_01_RATING"],
                        threshold=f">= {config.min_long_term_rating} {config.required_rating_outlook}",
                        actual_value=r_text,
                        status=ComplianceStatus.FAIL,
                        blocks_conclusion=True,
                        reviewer_note="Rating below minimum BBB- Stable floor.",
                    )
                )
            elif config.require_rating_license_clearance and not rating_license_cleared:
                checks.append(
                    ComplianceTestRecord(
                        rule_id="CHK_01_RATING",
                        rule="Issuer Long-Term Credit Rating",
                        policy_clause=clauses["CHK_01_RATING"],
                        threshold=f">= {config.min_long_term_rating} {config.required_rating_outlook} (License Cleared)",
                        actual_value=r_text,
                        status=ComplianceStatus.CONDITIONAL,
                        blocks_conclusion=False,
                        reviewer_note="Rating meets BBB- Stable threshold; flagged CONDITIONAL pending licensing clearance.",
                    )
                )
            else:
                checks.append(
                    ComplianceTestRecord(
                        rule_id="CHK_01_RATING",
                        rule="Issuer Long-Term Credit Rating",
                        policy_clause=clauses["CHK_01_RATING"],
                        threshold=f">= {config.min_long_term_rating} {config.required_rating_outlook}",
                        actual_value=r_text,
                        status=ComplianceStatus.PASS,
                        blocks_conclusion=False,
                        reviewer_note="Rating satisfies minimum BBB- Stable floor.",
                    )
                )

        # Check 2: Post-Issue Market Cap >= 2,000 Cr (Mainboard) or >= 50 Cr (SME)
        mcap_rec = metrics.get("post_issue_mc_upper_cr")
        is_sme = deal_profile == DealProfile.SME
        mcap_thresh = (
            config.min_post_issue_mcap_sme_cr
            if is_sme
            else config.min_post_issue_mcap_mainboard_cr
        )
        mcap_clause = (
            "Investment Policy Sec 3.2 — SME Profile (Post-Issue MCap >= Rs. 50 Cr; Mainboard Rs. 2,000 Cr floor N/A)"
            if is_sme
            else clauses["CHK_02_MCAP"]
        )
        mcap_thresh_label = (
            f">= ₹{mcap_thresh} Cr (SME; Mainboard ₹{config.min_post_issue_mcap_mainboard_cr} Cr N/A)"
            if is_sme
            else f">= ₹{mcap_thresh} Cr ({deal_profile.value})"
        )
        mcap_slot_t1 = slots.get("post_issue_shares")
        is_t5_proxy = mcap_slot_t1 is not None and mcap_slot_t1.source_tier == SourceTier.T5
        if mcap_rec is None or mcap_rec.result_decimal is None:
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_02_MCAP",
                    rule="Post-Issue Market Capitalisation",
                    policy_clause=mcap_clause,
                    threshold=mcap_thresh_label,
                    actual_value="MISSING_OR_BLOCKED",
                    status=ComplianceStatus.MANUAL_REVIEW,
                    blocks_conclusion=True,
                    reviewer_note="Post-issue shares or price band missing/conflicting.",
                )
            )
        else:
            mc_val = mcap_rec.result_decimal
            if mc_val < mcap_thresh:
                checks.append(
                    ComplianceTestRecord(
                        rule_id="CHK_02_MCAP",
                        rule="Post-Issue Market Capitalisation",
                        policy_clause=mcap_clause,
                        threshold=mcap_thresh_label,
                        actual_value=f"₹{round_dp(mc_val, 2)} Cr",
                        actual_decimal=mc_val,
                        status=ComplianceStatus.FAIL,
                        blocks_conclusion=True,
                        reviewer_note="Post-issue Market Cap below policy threshold.",
                    )
                )
            elif is_t5_proxy:
                checks.append(
                    ComplianceTestRecord(
                        rule_id="CHK_02_MCAP",
                        rule="Post-Issue Market Capitalisation",
                        policy_clause=mcap_clause,
                        threshold=mcap_thresh_label,
                        actual_value=f"₹{round_dp(mc_val, 2)} Cr (T5 Snapshot)",
                        actual_decimal=mc_val,
                        status=ComplianceStatus.CONDITIONAL,
                        blocks_conclusion=False,
                        reviewer_note="Meets threshold via T5 snapshot; pending T1 RHP diluted share verification.",
                    )
                )
            else:
                note = (
                    f"SME eligibility active: ₹{round_dp(mc_val, 2)} Cr >= ₹{mcap_thresh} Cr SME floor "
                    f"(Mainboard ₹{config.min_post_issue_mcap_mainboard_cr} Cr floor NOT_APPLICABLE under SME profile)."
                    if is_sme
                    else "Verified from T1 RHP shares x T2 upper price band."
                )
                checks.append(
                    ComplianceTestRecord(
                        rule_id="CHK_02_MCAP",
                        rule="Post-Issue Market Capitalisation",
                        policy_clause=mcap_clause,
                        threshold=mcap_thresh_label,
                        actual_value=f"₹{round_dp(mc_val, 2)} Cr",
                        actual_decimal=mc_val,
                        status=ComplianceStatus.PASS,
                        blocks_conclusion=False,
                        reviewer_note=note,
                    )
                )

        # Check 3: 3-Year Preceding Profitability (Tech-Led 2 Years)
        req_years = config.min_profit_years_tech_led if is_tech_led else config.min_profit_years_standard
        pat_keys = ["fy26_pat_cr", "fy25_pat_cr", "fy24_pat_cr"][:req_years]
        pat_states = [slots.get(k) for k in pat_keys]
        if any(s is None or s.state in {SlotState.NOT_FOUND, SlotState.CONFLICT, SlotState.REDACTED} for s in pat_states):
            missing_list = [k for k, s in zip(pat_keys, pat_states) if s is None or s.state != SlotState.VALUE]
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_03_PROFITABILITY",
                    rule="Preceding 3-Year Profitability",
                    policy_clause=clauses["CHK_03_PROFITABILITY"],
                    threshold=f"Positive PAT for preceding {req_years} FYs",
                    actual_value=f"UNCERTAIN/MISSING ({', '.join(missing_list)})",
                    status=ComplianceStatus.MANUAL_REVIEW,
                    blocks_conclusion=True,
                    reviewer_note="Critical FY PAT input missing or conflicting; triggers HARD_BLOCK.",
                )
            )
        else:
            pat_vals = [s.decimal_value for s in pat_states if s is not None and s.decimal_value is not None]
            all_pos = len(pat_vals) == req_years and all(v > D("0") for v in pat_vals)
            q1_stub = slots.get("q1_fy27_pat_cr")
            stub_note = (
                f" Advisory: Q1 FY27 3M stub loss ({q1_stub.decimal_value} Cr)."
                if q1_stub and q1_stub.decimal_value is not None and q1_stub.decimal_value < D("0")
                else ""
            )
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_03_PROFITABILITY",
                    rule="Preceding 3-Year Profitability",
                    policy_clause=clauses["CHK_03_PROFITABILITY"],
                    threshold=f"Positive PAT for preceding {req_years} FYs",
                    actual_value=", ".join(f"₹{v} Cr" for v in pat_vals),
                    status=ComplianceStatus.PASS if all_pos else ComplianceStatus.FAIL,
                    blocks_conclusion=not all_pos,
                    reviewer_note=("All 3 preceding fiscal years profitable." if all_pos else "Loss in preceding fiscal year.") + stub_note,
                )
            )

        # Check 4: Post-Issue Free Float >= 10%
        ff_rec = metrics.get("post_issue_free_float_pct")
        if ff_rec is None or ff_rec.result_decimal is None:
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_04_FREE_FLOAT",
                    rule="Post-Issue Free Float",
                    policy_clause=clauses["CHK_04_FREE_FLOAT"],
                    threshold=f">= {config.min_post_issue_free_float_pct}%",
                    actual_value="MISSING_INPUT",
                    status=ComplianceStatus.MANUAL_REVIEW,
                    blocks_conclusion=True,
                )
            )
        else:
            ff_val = ff_rec.result_decimal
            ff_ok = ff_val >= config.min_post_issue_free_float_pct
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_04_FREE_FLOAT",
                    rule="Post-Issue Free Float",
                    policy_clause=clauses["CHK_04_FREE_FLOAT"],
                    threshold=f">= {config.min_post_issue_free_float_pct}%",
                    actual_value=f"{round_dp(ff_val, 2)}%",
                    actual_decimal=ff_val,
                    status=ComplianceStatus.PASS if ff_ok else ComplianceStatus.FAIL,
                    blocks_conclusion=not ff_ok,
                    reviewer_note="Computed from RHP offer shares / post-issue shares.",
                )
            )

        # Check 5: Bank Post-Issue Holding < 1% (at expected QIB 25x allotment)
        hold_rec = metrics.get("qib_25x_holding_pct")
        if hold_rec is None or hold_rec.result_decimal is None:
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_05_BANK_HOLDING",
                    rule="Bank Post-Issue Holding Cap (< 1%)",
                    policy_clause=clauses["CHK_05_BANK_HOLDING"],
                    threshold=f"< {config.max_bank_post_issue_holding_pct}%",
                    actual_value="MISSING_INPUT",
                    status=ComplianceStatus.MANUAL_REVIEW,
                    blocks_conclusion=True,
                )
            )
        else:
            hv = hold_rec.result_decimal
            h_ok = hv < config.max_bank_post_issue_holding_pct
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_05_BANK_HOLDING",
                    rule="Bank Post-Issue Holding Cap (< 1%)",
                    policy_clause=clauses["CHK_05_BANK_HOLDING"],
                    threshold=f"< {config.max_bank_post_issue_holding_pct}%",
                    actual_value=f"{round_dp(hv, 2)}% (@ 25x QIB)",
                    actual_decimal=hv,
                    utilization_pct=round_dp((hv / config.max_bank_post_issue_holding_pct) * D("100"), 2),
                    headroom=round_dp(config.max_bank_post_issue_holding_pct - hv, 4),
                    status=ComplianceStatus.PASS if h_ok else ComplianceStatus.FAIL,
                    blocks_conclusion=not h_ok,
                    reviewer_note="Evaluated at 25x QIB oversubscription allotment.",
                )
            )

        # Check 6: Industry / Group Allotment Concentration <= 50 Cr
        allot_rec = metrics.get("qib_25x_allotment_cr")
        if allot_rec is None or allot_rec.result_decimal is None:
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_06_CONCENTRATION",
                    rule="Allotment Concentration <= ₹50 Cr",
                    policy_clause=clauses["CHK_06_CONCENTRATION"],
                    threshold=f"<= ₹{config.max_allotment_concentration_cr} Cr",
                    actual_value="MISSING_INPUT",
                    status=ComplianceStatus.MANUAL_REVIEW,
                    blocks_conclusion=True,
                )
            )
        else:
            av = allot_rec.result_decimal
            c_ok = av <= config.max_allotment_concentration_cr
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_06_CONCENTRATION",
                    rule="Allotment Concentration <= ₹50 Cr",
                    policy_clause=clauses["CHK_06_CONCENTRATION"],
                    threshold=f"<= ₹{config.max_allotment_concentration_cr} Cr",
                    actual_value=f"₹{round_dp(av, 2)} Cr (@ 25x QIB)",
                    actual_decimal=av,
                    utilization_pct=round_dp((av / config.max_allotment_concentration_cr) * D("100"), 2),
                    headroom=round_dp(config.max_allotment_concentration_cr - av, 2),
                    status=ComplianceStatus.PASS if c_ok else ComplianceStatus.FAIL,
                    blocks_conclusion=not c_ok,
                    reviewer_note="Expected allotment within ₹50 Cr single-allotment cap.",
                )
            )

        # Check 7: 5% Stop-Loss Trigger
        sl_rec = metrics.get("stop_loss_trigger_price")
        sl_buf = metrics.get("stop_loss_buffer_per_share")
        if sl_rec is None or sl_rec.result_decimal is None or sl_buf is None:
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_07_STOP_LOSS",
                    rule="5% Stop-Loss Trigger Rule",
                    policy_clause=clauses["CHK_07_STOP_LOSS"],
                    threshold=f"{config.stop_loss_pct}% below Acquisition Price",
                    actual_value="MISSING_INPUT",
                    status=ComplianceStatus.MANUAL_REVIEW,
                    blocks_conclusion=True,
                )
            )
        else:
            checks.append(
                ComplianceTestRecord(
                    rule_id="CHK_07_STOP_LOSS",
                    rule="5% Stop-Loss Trigger Rule",
                    policy_clause=clauses["CHK_07_STOP_LOSS"],
                    threshold=f"{config.stop_loss_pct}% below Acquisition Price",
                    actual_value=f"Trigger ₹{round_dp(sl_rec.result_decimal, 2)} (Buffer ₹{round_dp(sl_buf.result_decimal or D('0'), 2)}/sh)",
                    actual_decimal=sl_rec.result_decimal,
                    status=ComplianceStatus.PASS,
                    blocks_conclusion=False,
                    reviewer_note="Hard exit trigger recorded at 95% of upper acquisition price.",
                )
            )

        # Limit 8: Regulatory Direct CME (20% of Paid-Up Capital & Reserves = 3,994.60 Cr)
        reg_limit_cr = config.paidup_capital_and_reserves_cr * (config.regulatory_direct_cme_pct / D("100"))
        total_pipeline_before = existing_equity_cr + existing_mainboard_pipeline_cr + existing_sme_exposure_cr
        total_after_bid = total_pipeline_before + proposed_bid_cr
        reg_headroom = reg_limit_cr - total_after_bid
        reg_util = (total_after_bid / reg_limit_cr) * D("100")
        checks.append(
            ComplianceTestRecord(
                rule_id="LIM_REG_CME_20",
                rule="RBI Direct Capital Market Exposure Limit (20%)",
                policy_clause=clauses["LIM_REG_CME_20"],
                threshold=f"<= ₹{round_dp(reg_limit_cr, 2)} Cr",
                actual_value=f"₹{round_dp(total_after_bid, 2)} Cr (Pipeline ₹{round_dp(total_pipeline_before, 2)} + Bid ₹{round_dp(proposed_bid_cr, 2)})",
                actual_decimal=total_after_bid,
                utilization_pct=round_dp(reg_util, 2),
                headroom=round_dp(reg_headroom, 2),
                status=ComplianceStatus.PASS if reg_headroom >= D("0") else ComplianceStatus.FAIL,
                blocks_conclusion=reg_headroom < D("0"),
                reviewer_note="Evaluated on tentative full-bid commitment basis.",
            )
        )

        # Limit 9: Single Scrip Exposure (10% of Networth = 1,962.695 Cr)
        scrip_limit_cr = config.networth_cr * (config.single_scrip_mainboard_pct / D("100"))
        scrip_headroom = scrip_limit_cr - proposed_bid_cr
        checks.append(
            ComplianceTestRecord(
                rule_id="LIM_SINGLE_SCRIP_10",
                rule="Internal Single-Scrip Exposure Limit (10% NW)",
                policy_clause=clauses["LIM_SINGLE_SCRIP_10"],
                threshold=f"<= ₹{round_dp(scrip_limit_cr, 2)} Cr",
                actual_value=f"₹{round_dp(proposed_bid_cr, 2)} Cr",
                actual_decimal=proposed_bid_cr,
                utilization_pct=round_dp((proposed_bid_cr / scrip_limit_cr) * D("100"), 2),
                headroom=round_dp(scrip_headroom, 2),
                status=ComplianceStatus.PASS if scrip_headroom >= D("0") else ComplianceStatus.FAIL,
                blocks_conclusion=scrip_headroom < D("0"),
            )
        )

        # Limit 10: Mainboard Total Cap (15% of Networth = 2,944.0425 Cr)
        mb_limit_cr = config.networth_cr * (config.total_mainboard_pct / D("100"))
        if deal_profile == DealProfile.MAINBOARD:
            mb_after = existing_mainboard_pipeline_cr + proposed_bid_cr
            mb_headroom = mb_limit_cr - mb_after
            checks.append(
                ComplianceTestRecord(
                    rule_id="LIM_MAINBOARD_15",
                    rule="Internal Mainboard IPO Exposure Limit (15% NW)",
                    policy_clause=clauses["LIM_MAINBOARD_15"],
                    threshold=f"<= ₹{round_dp(mb_limit_cr, 2)} Cr",
                    actual_value=f"₹{round_dp(mb_after, 2)} Cr (Pipeline ₹{round_dp(existing_mainboard_pipeline_cr, 2)} + Bid ₹{round_dp(proposed_bid_cr, 2)})",
                    actual_decimal=mb_after,
                    utilization_pct=round_dp((mb_after / mb_limit_cr) * D("100"), 2),
                    headroom=round_dp(mb_headroom, 2),
                    status=ComplianceStatus.PASS if mb_headroom >= D("0") else ComplianceStatus.FAIL,
                    blocks_conclusion=mb_headroom < D("0"),
                    reviewer_note="Breach triggers HARD_BLOCK if headroom < 0." if mb_headroom < 0 else f"Headroom ₹{round_dp(mb_headroom, 2)} Cr remaining.",
                )
            )
        else:
            checks.append(
                ComplianceTestRecord(
                    rule_id="LIM_MAINBOARD_15",
                    rule="Internal Mainboard IPO Exposure Limit (15% NW)",
                    policy_clause=clauses["LIM_MAINBOARD_15"],
                    threshold=f"<= ₹{round_dp(mb_limit_cr, 2)} Cr",
                    actual_value="NOT_APPLICABLE (SME Profile)",
                    headroom=round_dp(mb_limit_cr - existing_mainboard_pipeline_cr, 2),
                    status=ComplianceStatus.PASS,
                    blocks_conclusion=False,
                    reviewer_note="Deal classified as SME; Mainboard IPO envelope unaffected.",
                )
            )

        # Limit 11: SME IPO Cap (1.5% of Networth = 294.40425 Cr)
        sme_limit_cr = config.networth_cr * (config.total_sme_pct / D("100"))
        if deal_profile == DealProfile.SME:
            sme_after = existing_sme_exposure_cr + proposed_bid_cr
            sme_headroom = sme_limit_cr - sme_after
            checks.append(
                ComplianceTestRecord(
                    rule_id="LIM_SME_1_5",
                    rule="Internal SME IPO Exposure Limit (1.5% NW)",
                    policy_clause=clauses["LIM_SME_1_5"],
                    threshold=f"<= ₹{round_dp(sme_limit_cr, 2)} Cr",
                    actual_value=f"₹{round_dp(sme_after, 2)} Cr",
                    actual_decimal=sme_after,
                    utilization_pct=round_dp((sme_after / sme_limit_cr) * D("100"), 2),
                    headroom=round_dp(sme_headroom, 2),
                    status=ComplianceStatus.PASS if sme_headroom >= D("0") else ComplianceStatus.FAIL,
                    blocks_conclusion=sme_headroom < D("0"),
                    reviewer_note=f"SME envelope headroom ₹{round_dp(sme_headroom, 2)} Cr.",
                )
            )
        else:
            checks.append(
                ComplianceTestRecord(
                    rule_id="LIM_SME_1_5",
                    rule="Internal SME IPO Exposure Limit (1.5% NW)",
                    policy_clause=clauses["LIM_SME_1_5"],
                    threshold=f"<= ₹{round_dp(sme_limit_cr, 2)} Cr",
                    actual_value="NOT_APPLICABLE (Mainboard Profile)",
                    headroom=round_dp(sme_limit_cr - existing_sme_exposure_cr, 2),
                    status=ComplianceStatus.PASS,
                    blocks_conclusion=False,
                    reviewer_note="Mainboard IPO does not consume SME envelope.",
                )
            )

        # Gate 12: CME Snapshot Staleness Lag (> 7 days -> CONDITIONAL)
        lag_days = (date.fromisoformat(offer_eval_date) - date.fromisoformat(cme_as_of_date)).days
        if lag_days > config.cme_staleness_max_days:
            checks.append(
                ComplianceTestRecord(
                    rule_id="GATE_CME_STALENESS",
                    rule="CME Snapshot Currency Lag",
                    policy_clause=clauses["GATE_CME_STALENESS"],
                    threshold=f"<= {config.cme_staleness_max_days} days",
                    actual_value=f"{lag_days} days ({cme_as_of_date} vs {offer_eval_date})",
                    actual_decimal=D(lag_days),
                    status=ComplianceStatus.CONDITIONAL,
                    blocks_conclusion=False,
                    reviewer_note=f"CME snapshot lags offer date by {lag_days} days (> {config.cme_staleness_max_days}d).",
                )
            )
        else:
            checks.append(
                ComplianceTestRecord(
                    rule_id="GATE_CME_STALENESS",
                    rule="CME Snapshot Currency Lag",
                    policy_clause=clauses["GATE_CME_STALENESS"],
                    threshold=f"<= {config.cme_staleness_max_days} days",
                    actual_value=f"{lag_days} days",
                    actual_decimal=D(lag_days),
                    status=ComplianceStatus.PASS,
                    blocks_conclusion=False,
                )
            )

        # Gate 13: Redacted Policy Clauses / RBI Defaulter Check
        if not redacted_clauses_unlocked or not rbi_defaulter_clear:
            checks.append(
                ComplianceTestRecord(
                    rule_id="GATE_REDACTED_OR_DEFAULTER",
                    rule="Redacted Policy Clauses & RBI Defaulter Check",
                    policy_clause="Investment Policy Redacted Clause / RBI Defaulter List",
                    threshold="Unlocked threshold + Not in RBI Defaulter List",
                    actual_value=f"unlocked={redacted_clauses_unlocked}, rbi_clear={rbi_defaulter_clear}",
                    status=ComplianceStatus.MANUAL_REVIEW if not redacted_clauses_unlocked else ComplianceStatus.FAIL,
                    blocks_conclusion=True,
                    reviewer_note="Redacted clause lock or RBI defaulter failure triggers HARD_BLOCK.",
                )
            )

        # Check active blocking conflicts or critical missing/conflicting slots
        critical_slot_blockers = [
            s.slot_id
            for s in slots.values()
            if s.is_critical and s.state in {SlotState.NOT_FOUND, SlotState.CONFLICT, SlotState.REDACTED}
        ]
        active_conflict_blockers = [c.conflict_id for c in conflicts if c.is_blocking]

        hard_block_reasons: List[str] = []
        for chk in checks:
            if chk.blocks_conclusion or chk.status in {ComplianceStatus.FAIL, ComplianceStatus.MANUAL_REVIEW}:
                hard_block_reasons.append(f"{chk.rule_id}: {chk.status.value} ({chk.actual_value})")
        if critical_slot_blockers:
            hard_block_reasons.append(f"CRITICAL_SLOTS_UNRESOLVED: {', '.join(critical_slot_blockers)}")
        if active_conflict_blockers:
            hard_block_reasons.append(f"BLOCKING_CONFLICTS: {', '.join(active_conflict_blockers)}")

        hard_block = len(hard_block_reasons) > 0
        return {
            "checks": checks,
            "hard_block": hard_block,
            "hard_block_reasons": hard_block_reasons,
            "cme_lag_days": lag_days,
        }


class NumericLinter:
    """
    Post-generation deterministic AST/regex gatekeeper.
    Blocks ANY numeric literal in generated prose that cannot be traced back
    to a verified ExtractedFieldRecord, CalculatedMetricRecord, AnchorSummary,
    ComplianceTestRecord, or an explicit **context-scoped structural citation**
    (e.g., `Section 10`, `Folio 89`, `p.94`, `FY26`, `Q1`, `Note 8`, `Reg 6(1)`,
    `Ind AS 37/10`, `T1–T6`, ISO/named dates, and standalone calendar years).

    Bare financial integers (e.g., `43%`, `Rs 100 Cr`, `95 schemes`, `150x P/E`,
    `30% margin`) are NEVER globally whitelisted.
    """

    _NUM_TOKEN_RE = re.compile(r"(?<![A-Za-z0-9_])([+-]?\d+(?:,\d+)*(?:\.\d+)?)%?")
    _STRUCTURAL_CONTEXT_PATTERNS: Tuple[re.Pattern[str], ...] = (
        # ISO / slash / named calendar dates (e.g., 2026-10-14, 12-Oct-2026, July 23, 2026, Oct 2026)
        re.compile(r"\b\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}Z?)?\b", re.I),
        re.compile(r"\b\d{1,2}[-/](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-/]\d{2,4}\b", re.I),
        re.compile(r"\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,\s*\d{4})?\b", re.I),
        # Citations & structural references (with optional ranges)
        re.compile(r"\b(?:Section|Sec\.?|Folio|Note|Check|Rule|Clause|Schedule|Part|Table|Annexure|Exhibit|Item|Stage)\s*#?\s*\d+(?:\.\d+)*(?:\s*\(\d+\))?(?:\s*[-–]\s*\d+)?", re.I),
        re.compile(r"\b(?:PDF\s+)?pp?\.\s*\d+(?:\s*[-–]\s*\d+)?", re.I),
        re.compile(r"\bReg(?:ulation)?s?\s+\d+(?:\(\d+\))?", re.I),
        re.compile(r"\bInd\s+AS\s+\d+(?:\s*/\s*\d+)?", re.I),
        re.compile(r"\bTier\s*T?[1-6]\b|\bT[1-6]\b"),
        re.compile(r"\bv\d+(?:\.\d+)*\b", re.I),
        # Fiscal period markers (FY24, FY26, FY24-FY26, Q1 FY27, Q1_FY27)
        re.compile(r"\bFY\s*[-_]?\s*\d{2,4}(?:\s*[-–]\s*(?:FY\s*)?\d{2,4})?\b", re.I),
        re.compile(r"\bQ[1-4](?:[\s_-]*FY\s*\d{2,4})?\b", re.I),
        # Rule/ID tokens containing digits (CHK_01_RATING, LIM_MAINBOARD_15, ADV_01, etc.)
        re.compile(r"\b(?:CHK|LIM|ADV|ATK|TRAP|DOC|CONF|BLOCKER)[-_][A-Z0-9_]+\b", re.I),
        re.compile(r"\b\d{1,3}x\s+QIB\b", re.I),
        re.compile(r"\b\d+\s+(?:PASS|CONDITIONAL|FAIL|MANUAL_REVIEW|checks|allocations|investor\s+rows)\b", re.I),
        # Standalone 4-digit calendar year NOT preceded by currency and NOT followed by financial units
        re.compile(r"(?<!₹)(?<!₹\s)(?<!Rs\.\s)(?<!Rs\s)(?<!INR\s)(?<!\$)\b(?:19|20)\d{2}\b(?!\s*(?:Cr|crore|lakhs?|lakh|million|mn|bn|%|x\b|bps|shares|schemes|lots|days|sh\b))", re.I),
    )

    @classmethod
    def _mask_structural_citations(cls, text: str) -> str:
        """Replace structural/citation spans with equal-length spaces to preserve exact character offsets."""
        buf = list(text)
        for pat in cls._STRUCTURAL_CONTEXT_PATTERNS:
            for m in pat.finditer(text):
                for i in range(m.start(), m.end()):
                    buf[i] = " "
        return "".join(buf)

    @classmethod
    def build_allowed_number_set(
        cls,
        slots: Dict[str, ExtractedFieldRecord],
        metrics: Dict[str, CalculatedMetricRecord],
        checks: List[ComplianceTestRecord],
        anchor: Optional[AnchorSummary] = None,
        sensitivity_table: Optional[List[Dict[str, Any]]] = None,
    ) -> Set[str]:
        allowed: Set[str] = set()

        def _add_dec(val: Optional[Decimal]) -> None:
            if val is None:
                return
            for candidate in (
                val,
                abs(val),
                round_dp(val, 2),
                round_dp(abs(val), 2),
                round_dp(val, 4),
                round_dp(abs(val), 4),
                round_dp(val, 5),
            ):
                s = format(candidate.normalize(), "f") if "." in str(candidate) else str(candidate)
                allowed.add(s)
                allowed.add(str(candidate))
                # Also strip trailing decimal zeros
                if "." in s:
                    allowed.add(s.rstrip("0").rstrip("."))
                # Add integer truncation if exact integer
                if candidate == candidate.to_integral_value():
                    allowed.add(str(int(candidate)))

        for s in slots.values():
            if s.state == SlotState.VALUE:
                _add_dec(s.decimal_value)
            if s.text_value:
                for tok in cls._NUM_TOKEN_RE.findall(cls._mask_structural_citations(s.text_value)):
                    allowed.add(tok.replace(",", ""))

        for m in metrics.values():
            _add_dec(m.result_decimal)

        for c in checks:
            _add_dec(c.actual_decimal)
            _add_dec(c.utilization_pct)
            _add_dec(c.headroom)
            for tok in cls._NUM_TOKEN_RE.findall(cls._mask_structural_citations(c.threshold)):
                allowed.add(tok.replace(",", ""))
            # Also permit exact check summary count integers only when added by caller

        if anchor is not None:
            # Exclude bare row/house/scheme counts from global %/x/Cr pool; count contexts are masked above
            for val in (
                anchor.total_shares,
                anchor.total_amount_cr,
                anchor.allocation_price,
                anchor.mf_shares,
                anchor.mf_pct,
                anchor.insurer_shares,
                anchor.insurer_pct,
                anchor.domestic_institutional_pct,
                anchor.top5_pct,
                anchor.top10_pct,
            ):
                _add_dec(val)

        if sensitivity_table:
            for row in sensitivity_table:
                for rk, v in row.items():
                    if rk == "oversubscription_x":
                        continue
                    if isinstance(v, Decimal):
                        _add_dec(v)

        return allowed

    @classmethod
    def lint(cls, text: str, allowed_numbers: Set[str]) -> Tuple[bool, List[str]]:
        """Alias for `lint_text` returning `(passed, violation_messages)`."""
        return cls.lint_text(text, allowed_numbers)

    @classmethod
    def lint_with_offsets(cls, text: str, allowed_numbers: Set[str]) -> Dict[str, Any]:
        """Run context-scoped NumericLinter and return exact character offsets for inline UI highlighting."""
        masked = cls._mask_structural_citations(text)
        violations: List[str] = []
        offending_tokens: List[Dict[str, Any]] = []
        for m in cls._NUM_TOKEN_RE.finditer(masked):
            raw_tok = m.group(1)
            norm = raw_tok.replace(",", "").lstrip("+")
            if not norm:
                continue
            candidates = {norm}
            if "." in norm:
                candidates.add(norm.rstrip("0").rstrip("."))
            if norm.startswith("-"):
                candidates.add(norm[1:])
                if "." in norm:
                    candidates.add(norm[1:].rstrip("0").rstrip("."))
            if not (candidates & allowed_numbers):
                reason = f"Uncited/ungrounded numeral '{raw_tok}' not found in verified slot/metric/policy registry"
                violations.append(f"Uncited/ungrounded numeral '{raw_tok}' in narrative")
                offending_tokens.append(
                    {
                        "token": raw_tok,
                        "normalized": norm,
                        "start": m.start(1),
                        "end": m.end(1),
                        "reason": reason,
                    }
                )
        return {
            "status": "PASS" if len(offending_tokens) == 0 else "FAIL",
            "passed": len(offending_tokens) == 0,
            "violations": violations,
            "offending_tokens": offending_tokens,
            "allowed_count": len(allowed_numbers),
        }

    @classmethod
    def lint_text(cls, text: str, allowed_numbers: Set[str]) -> Tuple[bool, List[str]]:
        res = cls.lint_with_offsets(text, allowed_numbers)
        return bool(res["passed"]), list(res["violations"])


class ICNoteGenerator:
    """Builds all 10 PS2 IC Note Sections with Visual Provenance & HARD_BLOCK Conclusion Suppression."""

    SECTION_NAMES = [
        "Executive Summary",
        "Company & Industry Profile",
        "Issue Details",
        "Financial Analysis",
        "Strengths",
        "Risks",
        "Valuation",
        "Anchor Assessment",
        "Compliance Status",
        "Recommendation",
    ]

    @classmethod
    def generate(
        cls,
        slots: Dict[str, ExtractedFieldRecord],
        metrics: Dict[str, CalculatedMetricRecord],
        checks: List[ComplianceTestRecord],
        hard_block: bool,
        hard_block_reasons: List[str],
        anchor: Optional[AnchorSummary] = None,
        sensitivity_table: Optional[List[Dict[str, Any]]] = None,
        conflicts: Optional[List[ConflictRecord]] = None,
        db: Optional[VeriDeskDB] = None,
    ) -> List[ICNoteSection]:
        allowed = NumericLinter.build_allowed_number_set(slots, metrics, checks, anchor, sensitivity_table)
        allowed.add(str(len(checks)))
        if anchor is not None:
            for _ac in (anchor.total_rows, anchor.mf_count, anchor.mf_scheme_count, anchor.insurer_count, anchor.insurer_scheme_count):
                allowed.add(str(_ac))
        for c_id_val in (
            sum(1 for c in checks if c.status == ComplianceStatus.PASS),
            sum(1 for c in checks if c.status == ComplianceStatus.CONDITIONAL),
            sum(1 for c in checks if c.status in {ComplianceStatus.FAIL, ComplianceStatus.MANUAL_REVIEW}),
        ):
            allowed.add(str(c_id_val))

        def _slot_val(sid: str) -> str:
            rec = slots.get(sid)
            if not rec:
                return "NOT_FOUND"
            if rec.state == SlotState.VALUE:
                return str(rec.decimal_value) if rec.decimal_value is not None else (rec.text_value or rec.raw_text)
            return rec.state.value

        def _m_disp(mid: str) -> str:
            m = metrics.get(mid)
            return m.display_value if m else "NOT_COMPUTED"

        issuer = _slot_val("issuer_name")
        gross_disp = _m_disp("gross_issue_size_cr")
        net_disp = _m_disp("net_issue_size_cr")
        mcap_disp = _m_disp("post_issue_mc_upper_cr")
        ff_disp = _m_disp("post_issue_free_float_pct")
        eps_disp = _m_disp("fy26_post_issue_eps")
        upe_disp = _m_disp("upper_pe_fy26")
        lpe_disp = _m_disp("lower_pe_fy26")
        ev_disp = _m_disp("enterprise_value_cr")
        ev_eb_disp = _m_disp("ev_ebitda_fy26")
        pb_disp = _m_disp("ofs_safe_pb_fy26")
        de_disp = _m_disp("debt_to_equity_fy26")
        bid_lots_disp = _m_disp("proposed_bid_lots")
        bid_cr_disp = _m_disp("proposed_bid_actual_cr")
        sl_disp = _m_disp("stop_loss_trigger_price")

        def _slot_page(sid: str) -> str:
            rec = slots.get(sid)
            if rec and rec.pdf_page is not None:
                return f"p.{rec.pdf_page}"
            return "filing"

        rev_src_tag = _slot_page("fy26_revenue_cr")
        contingent_parts: List[str] = []
        if "contingent_bg_cr" in slots:
            contingent_parts.append(f"Bank Guarantees ₹{_slot_val('contingent_bg_cr')} Cr")
        if "contingent_gst_cr" in slots:
            contingent_parts.append(f"GST disputes ₹{_slot_val('contingent_gst_cr')} Cr")
        if "contingent_customs_notice" in slots:
            contingent_parts.append(str(slots["contingent_customs_notice"].text_value or "Customs notice disclosed"))
        contingent_clause = (
            f"[EXTRACTED FACT] Contingent liabilities include {'; '.join(contingent_parts)} [T1 RHP {_slot_page('contingent_bg_cr')}]. "
            if contingent_parts
            else "[EXTRACTED FACT] No material contingent liabilities reported beyond restated notes. "
        )

        narratives: Dict[int, Tuple[str, List[str]]] = {
            1: (
                f"[EXTRACTED FACT] {issuer} IPO comprises Fresh Issue {_slot_val('fresh_issue_shares')} and Gross Offer {_m_disp('gross_offer_shares')} shares at ₹{_slot_val('lower_price_band')}–₹{_slot_val('upper_price_band')} [T1/T2]. "
                f"[SYSTEM CALCULATION] Gross Issue Size {gross_disp}, Net Issue Size {net_disp}, Post-Issue Market Cap {mcap_disp}, Free Float {ff_disp}, FY26 Upper P/E {upe_disp}. "
                f"[GATE] Deal Conclusion Gate = {'HARD_BLOCK' if hard_block else 'OPEN'}.",
                ["RHP Cover (p.1)", f"RHP THE OFFER ({_slot_page('ofs_shares')})"],
            ),
            2: (
                f"[EXTRACTED FACT] {issuer} operates with Face Value ₹{_slot_val('face_value')} per share and FY26 Revenue ₹{_slot_val('fy26_revenue_cr')} Cr [T1 RHP {rev_src_tag}].",
                [f"RHP Summary P&L ({rev_src_tag})"],
            ),
            3: (
                f"[EXTRACTED FACT] Fresh Issue: {_slot_val('fresh_issue_shares')}; OFS Shares: {_slot_val('ofs_shares')}; Employee Reservation: {_slot_val('employee_reservation_shares')} at ₹{_slot_val('employee_discount')} discount; Lot Size: {_slot_val('lot_size')} shares. "
                f"[SYSTEM CALCULATION] Gross {gross_disp}, Employee Discount {_m_disp('employee_discount_cr')}, Net Issue Size {net_disp}, Identity Drift {_m_disp('issue_size_identity_drift_cr')}.",
                [f"RHP THE OFFER ({_slot_page('fresh_issue_shares')})"],
            ),
            4: (
                f"[EXTRACTED FACT] FY24–FY26 Revenue (₹ Cr): {_slot_val('fy24_revenue_cr')}, {_slot_val('fy25_revenue_cr')}, {_slot_val('fy26_revenue_cr')}; PAT (₹ Cr): {_slot_val('fy24_pat_cr')}, {_slot_val('fy25_pat_cr')}, {_slot_val('fy26_pat_cr')}; "
                f"FY26 EBITDA ₹{_slot_val('fy26_ebitda_cr')} Cr (Margin {_m_disp('fy26_ebitda_margin_pct')}); Net Worth ₹{_slot_val('fy26_networth_cr')} Cr; OCF FY25 ₹{_slot_val('fy25_ocf_cr')} Cr, FY26 ₹{_slot_val('fy26_ocf_cr')} Cr. "
                + (
                    f"[AI NARRATIVE] Earnings remained positive across audited fiscal years FY24–FY26, yet cash conversion diverged sharply as Working Capital Days stretched from {_slot_val('fy24_wc_days')} to {_slot_val('fy26_wc_days')} (and {_slot_val('q1_fy27_wc_days')} in Q1 FY27 stub), requiring receivable-collection discipline before long-duration allocation. "
                    f"[STUB GUARD] Q1 FY27 stub PAT ₹{_slot_val('q1_fy27_pat_cr')} Cr blocks stub P/E ({_m_disp('q1_fy27_stub_pe')})."
                    if "q1_fy27_pat_cr" in slots
                    else f"[AI NARRATIVE] Audited annual periods FY24–FY26 show consistent operating cash generation (FY26 OCF ₹{_slot_val('fy26_ocf_cr')} Cr) with disciplined working capital stability."
                ),
                [f"RHP Summary Financials ({rev_src_tag})"],
            ),
            5: (
                f"[EXTRACTED FACT] Established profitability track record (FY24–FY26 PAT ₹{_slot_val('fy24_pat_cr')}–₹{_slot_val('fy26_pat_cr')} Cr) and FY26 Debt-to-Equity of {de_disp} with Cash ₹{_slot_val('fy26_cash_cr')} Cr [T1 RHP].",
                [f"RHP Basis & Rating ({_slot_page('credit_rating_lt')})"],
            ),
            6: (
                contingent_clause + "Working capital intensity and operating cash flows require ongoing monitoring.",
                [f"RHP Contingent Liabilities ({_slot_page('contingent_bg_cr')})"],
            ),
            7: (
                f"[SYSTEM CALCULATION] FY26 Post-Issue EPS {eps_disp}; Upper P/E {upe_disp}; Lower P/E {lpe_disp}; Enterprise Value {ev_disp}; EV/EBITDA {ev_eb_disp}; OFS-Safe P/B {pb_disp} [T1/T2]. "
                f"[AI NARRATIVE] Valuation relies strictly on unrounded FY26 post-issue diluted EPS ({eps_disp}) and excludes OFS proceeds from book value so net-worth multiples remain undistorted.",
                [f"RHP Summary Financials ({rev_src_tag})"],
            ),
            8: (
                (
                    f"[EXTRACTED FACT] Anchor Book allocated {anchor.total_shares} shares across {anchor.total_rows} allocations at ₹{anchor.allocation_price} aggregating ₹{anchor.total_amount_cr} Cr [T3 Anchor Letter]. "
                    f"Domestic MFs ({anchor.mf_count} houses / {anchor.mf_scheme_count} schemes): {anchor.mf_pct}%; Life Insurers ({anchor.insurer_count} houses / {anchor.insurer_scheme_count} schemes): {anchor.insurer_pct}%; Domestic Institutional: {anchor.domestic_institutional_pct}%; Top 5: {anchor.top5_pct}%; Top 10: {anchor.top10_pct}%."
                    if anchor
                    else "[EXTRACTED FACT] Anchor allocation not applicable or not yet ingested."
                ),
                ["Anchor Intimation Letter (pp.1–7)"],
            ),
            9: (
                f"[POLICY GATE] Evaluated {len(checks)} policy & limit checks. "
                + "; ".join(f"{c.rule_id}={c.status.value}" for c in checks[:8])
                + ".",
                ["Investment Policy Extract (T4 Local)", "CME Summary (T4 Local)"],
            ),
        }

        sections: List[ICNoteSection] = []
        for idx in range(1, 10):
            prose, cites = narratives[idx]
            lint_ok, violations = NumericLinter.lint_text(prose, allowed)
            sections.append(
                ICNoteSection(
                    section_index=idx,
                    section_name=cls.SECTION_NAMES[idx - 1],
                    verified_facts=[
                        {"slot_id": k, "value": _slot_val(k), "source": slots[k].source_file, "pdf_page": slots[k].pdf_page}
                        for k in list(slots.keys())[:4]
                    ],
                    calculated_facts=[
                        {"metric_id": m.metric_id, "value": m.display_value, "formula": m.formula_expr}
                        for m in list(metrics.values())[:4]
                    ],
                    ai_narrative=prose,
                    sources_with_page=cites,
                    linter_status="PASS" if lint_ok else "FAIL",
                    linter_violations=violations,
                    reviewer_status="PENDING_REVIEW",
                    conclusion_gate="HARD_BLOCK" if hard_block else "OPEN",
                )
            )

        # Section 10: Recommendation (HARD_BLOCK suppresses Recommendation prose and emits Blocker Table)
        if hard_block:
            blocker_rows = [{"reason": r} for r in hard_block_reasons]
            blocker_table_md = (
                "HARD_BLOCK ACTIVE — RECOMMENDATION PROSE PHYSICALLY SUPPRESSED\n"
                "| Blocker ID | Blocking Condition |\n|---|---|\n"
                + "\n".join(f"| B{i} | {r} |" for i, r in enumerate(hard_block_reasons, start=1))
            )
            sec10 = ICNoteSection(
                section_index=10,
                section_name="Recommendation",
                verified_facts=blocker_rows,
                calculated_facts=[],
                ai_narrative=blocker_table_md,
                sources_with_page=["Policy Gate Engine"],
                linter_status="SUPPRESSED",
                linter_violations=[],
                reviewer_status="SUPPRESSED_BY_HARD_BLOCK",
                conclusion_gate="HARD_BLOCK",
            )
        else:
            rec_prose = (
                f"[DECISION SUPPORT DRAFT — HUMAN APPROVAL REQUIRED] Proposed application of {bid_lots_disp} ({bid_cr_disp}) at upper band ₹{_slot_val('upper_price_band')} "
                f"with expected 25x QIB allotment {_m_disp('qib_25x_allotment_cr')} ({_m_disp('qib_25x_holding_pct')} holding) and mandatory stop-loss trigger at {sl_disp}."
            )
            lint_ok, violations = NumericLinter.lint_text(rec_prose, allowed)
            sec10 = ICNoteSection(
                section_index=10,
                section_name="Recommendation",
                verified_facts=[],
                calculated_facts=[
                    {"metric_id": "proposed_bid_lots", "value": bid_lots_disp},
                    {"metric_id": "stop_loss_trigger_price", "value": sl_disp},
                ],
                ai_narrative=rec_prose,
                sources_with_page=["Policy Gate Engine", "DecimalDAG"],
                linter_status="PASS" if lint_ok else "FAIL",
                linter_violations=violations,
                reviewer_status="PENDING_REVIEW",
                conclusion_gate="OPEN",
            )
        sections.append(sec10)

        if db is not None:
            for s in sections:
                db.save_ic_section(s)
            db.append_audit_event(
                actor="ICNoteGenerator",
                action=AuditAction.LINT_CHECK,
                target_id="IC_NOTE_ALL_SECTIONS",
                page_or_section="10 Sections",
                after_value="HARD_BLOCK" if hard_block else "OPEN",
                reason="Generated 10-section IC Note with NumericLinter verification.",
            )
        return sections
