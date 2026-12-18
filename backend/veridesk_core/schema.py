"""Pydantic v2 Domain Schema for VeriDesk DCM (PS2 Official Objects + Governance)."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP, getcontext
from enum import Enum
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

getcontext().prec = 28


def D(value: Decimal | int | str) -> Decimal:
    """Construct a 28-digit precision Decimal; never accepts float directly."""
    if isinstance(value, float):
        raise TypeError(f"IEEE-754 float forbidden in financial math: {value!r}")
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value).strip())


def round_dp(value: Decimal, places: int = 2) -> Decimal:
    """Deterministic banker-standard half-up rounding for display only."""
    q = Decimal("1") if places == 0 else Decimal(f"1e-{places}")
    return value.quantize(q, rounding=ROUND_HALF_UP)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class SlotState(str, Enum):
    """Strict 6-state slot semantics preventing silent N/A or #VALUE! masking."""

    VALUE = "VALUE"
    NIL = "NIL"
    NOT_APPLICABLE = "NOT_APPLICABLE"
    NOT_FOUND = "NOT_FOUND"
    REDACTED = "REDACTED"
    CONFLICT = "CONFLICT"


class SourceTier(str, Enum):
    """Strict 6-tier source hierarchy (T1 highest priority)."""

    T1 = "T1"
    T2 = "T2"
    T3 = "T3"
    T4 = "T4"
    T5 = "T5"
    T6 = "T6"

    @property
    def rank(self) -> int:
        return int(self.value[1])


class Confidentiality(str, Enum):
    """Information-security classification enforcing Firewall 2 EgressGuard."""

    PUBLIC = "PUBLIC"
    INTERNAL = "INTERNAL"
    CONFIDENTIAL = "CONFIDENTIAL"
    RESTRICTED = "RESTRICTED"

    @property
    def requires_local_only(self) -> bool:
        return self in {
            Confidentiality.INTERNAL,
            Confidentiality.CONFIDENTIAL,
            Confidentiality.RESTRICTED,
        }


class ConfidenceBucket(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW_REVIEW = "LOW_REVIEW"


def calibrate_confidence(score: Decimal) -> ConfidenceBucket:
    """Map empirical confidence score in [0, 1] to calibration bucket."""
    if score >= D("0.90"):
        return ConfidenceBucket.HIGH
    if score >= D("0.70"):
        return ConfidenceBucket.MEDIUM
    return ConfidenceBucket.LOW_REVIEW


class ValidationStatus(str, Enum):
    VERIFIED = "VERIFIED"
    CRITICAL_MISSING = "CRITICAL_MISSING"
    NON_CRITICAL_MISSING = "NON_CRITICAL_MISSING"
    LOW_CONFIDENCE_REVIEW = "LOW_CONFIDENCE_REVIEW"
    CONFLICTING = "CONFLICTING"
    FLAGGED = "FLAGGED"
    OVERRIDDEN = "OVERRIDDEN"


class ExceptionStatus(str, Enum):
    OK = "OK"
    DIV_BY_ZERO = "DIV_BY_ZERO"
    NEG_DENOMINATOR = "NEG_DENOMINATOR"
    STUB_NON_COMPARABLE = "STUB_NON_COMPARABLE"
    MISSING_INPUT = "MISSING_INPUT"
    NOT_APPLICABLE = "NOT_APPLICABLE"
    DEFINITION_VARIANCE = "DEFINITION_VARIANCE"
    IDENTITY_DRIFT = "IDENTITY_DRIFT"


class ComplianceStatus(str, Enum):
    """Official 4-state compliance status enum."""

    PASS = "PASS"
    FAIL = "FAIL"
    CONDITIONAL = "CONDITIONAL"
    MANUAL_REVIEW = "MANUAL_REVIEW"


class ConflictClass(str, Enum):
    ROUNDING_VARIANCE_INFO = "ROUNDING_VARIANCE_INFO"
    TRUNCATION_REVIEW = "TRUNCATION_REVIEW"
    BASIS_MISMATCH = "BASIS_MISMATCH"
    STALE_DRHP_DRIFT = "STALE_DRHP_DRIFT"
    DEFINITION_VARIANCE = "DEFINITION_VARIANCE"
    BLOCKING_CONFLICT = "BLOCKING_CONFLICT"


class DealProfile(str, Enum):
    MAINBOARD = "MAINBOARD"
    SME = "SME"


class AuditAction(str, Enum):
    INGEST = "INGEST"
    EXTRACT = "EXTRACT"
    DETECT_CONFLICT = "DETECT_CONFLICT"
    RESOLVE_CONFLICT = "RESOLVE_CONFLICT"
    OVERRIDE_SLOT = "OVERRIDE_SLOT"
    CALCULATE = "CALCULATE"
    POLICY_GATE = "POLICY_GATE"
    LINT_CHECK = "LINT_CHECK"
    SECURITY_CHECK = "SECURITY_CHECK"
    EXPORT = "EXPORT"
    APPROVE = "APPROVE"
    REGENERATE = "REGENERATE"


class VeriDeskBaseModel(BaseModel):
    model_config = ConfigDict(
        validate_assignment=True,
        str_strip_whitespace=True,
        use_enum_values=False,
    )


class DocumentRegistryRecord(VeriDeskBaseModel):
    """PS2 Task 1 Document Ingestion Registry Record."""

    doc_id: str
    file_name: str
    doc_type: str
    source_tier: SourceTier
    version_or_date: str
    source_owner: str
    confidentiality: Confidentiality
    sha256_checksum: str
    ingestion_ts: str = Field(default_factory=utc_now_iso)
    page_count: int = 1
    toc_page_offset: int = 0
    is_scanned: bool = False


class ExtractedFieldRecord(VeriDeskBaseModel):
    """Official PS2 Data Object #1: Extracted Field Record with 100% Source Lineage."""

    slot_id: str
    field_name: str
    state: SlotState
    decimal_value: Optional[Decimal] = None
    text_value: Optional[str] = None
    raw_text: str = ""
    unit: str = "Text"
    period: str = "STATIC"
    source_file: str
    source_tier: SourceTier
    printed_folio: Optional[int] = None
    pdf_page: Optional[int] = None
    section: str = ""
    bbox_crop_uri: Optional[str] = None
    empirical_conf: Decimal = D("1.00")
    confidence_bucket: ConfidenceBucket = ConfidenceBucket.HIGH
    validation_status: ValidationStatus = ValidationStatus.VERIFIED
    is_critical: bool = False
    retrieval_ts: Optional[str] = None
    caveat: Optional[str] = None

    @field_validator("decimal_value", "empirical_conf", mode="before")
    @classmethod
    def _coerce_decimal(cls, v: Any) -> Optional[Decimal]:
        if v is None:
            return None
        if isinstance(v, float):
            raise TypeError("float is forbidden in ExtractedFieldRecord; pass str or Decimal")
        try:
            return Decimal(str(v))
        except InvalidOperation as exc:
            raise ValueError(f"Invalid Decimal value: {v!r}") from exc

    @model_validator(mode="after")
    def _validate_consistency(self) -> "ExtractedFieldRecord":
        object.__setattr__(self, "confidence_bucket", calibrate_confidence(self.empirical_conf))
        if self.state == SlotState.VALUE and self.decimal_value is None and self.text_value is None:
            raise ValueError(f"Slot '{self.slot_id}' in state VALUE must carry decimal_value or text_value")
        if self.state in {SlotState.NIL, SlotState.NOT_APPLICABLE, SlotState.NOT_FOUND, SlotState.REDACTED}:
            if self.state == SlotState.NOT_FOUND and self.is_critical:
                object.__setattr__(self, "validation_status", ValidationStatus.CRITICAL_MISSING)
            elif self.state == SlotState.NOT_FOUND:
                object.__setattr__(self, "validation_status", ValidationStatus.NON_CRITICAL_MISSING)
        if self.source_tier == SourceTier.T5 and not self.retrieval_ts:
            raise ValueError(f"T5 snapshot slot '{self.slot_id}' requires retrieval_ts")
        return self

    def effective_numeric(self) -> Optional[Decimal]:
        """Returns Decimal(0) for NIL so arithmetic sums never #VALUE!, None otherwise if non-VALUE."""
        if self.state == SlotState.VALUE:
            return self.decimal_value
        if self.state == SlotState.NIL:
            return D("0")
        return None


class CalculatedMetricRecord(VeriDeskBaseModel):
    """Official PS2 Data Object #2: Deterministic Calculated Metric Record."""

    metric_id: str
    metric: str
    result_decimal: Optional[Decimal] = None
    display_value: str
    formula_expr: str
    excel_formula: str
    inputs_lineage: Dict[str, Dict[str, Any]] = Field(default_factory=dict)
    period: str
    unit: str
    exception_status: ExceptionStatus = ExceptionStatus.OK
    exception_detail: Optional[str] = None
    lo_parity: Optional[Decimal] = None

    @field_validator("result_decimal", "lo_parity", mode="before")
    @classmethod
    def _coerce_decimal(cls, v: Any) -> Optional[Decimal]:
        if v is None:
            return None
        if isinstance(v, float):
            raise TypeError("float is forbidden in CalculatedMetricRecord")
        return Decimal(str(v))


class ComplianceTestRecord(VeriDeskBaseModel):
    """Official PS2 Data Object #3: Policy & Regulatory Compliance Test Record."""

    rule_id: str
    rule: str
    policy_clause: str
    threshold: str
    actual_value: str
    actual_decimal: Optional[Decimal] = None
    utilization_pct: Optional[Decimal] = None
    headroom: Optional[Decimal] = None
    status: ComplianceStatus
    blocks_conclusion: bool = False
    reviewer_note: str = ""

    @field_validator("actual_decimal", "utilization_pct", "headroom", mode="before")
    @classmethod
    def _coerce_decimal(cls, v: Any) -> Optional[Decimal]:
        if v is None:
            return None
        if isinstance(v, float):
            raise TypeError("float is forbidden in ComplianceTestRecord")
        return Decimal(str(v))


class ConflictRecord(VeriDeskBaseModel):
    """Non-silent source conflict record with never-silent resolution tracking."""

    conflict_id: str
    slot_id: str
    conflict_class: ConflictClass
    tier_winner_source: str
    tier_winner_tier: SourceTier
    tier_winner_value: str
    competing_source: str
    competing_tier: SourceTier
    competing_value: str
    delta: Optional[Decimal] = None
    explanation: str = ""
    is_blocking: bool = True
    resolution_status: str = "OPEN"  # OPEN | AUTO_EXPLAINED | RESOLVED
    selected_value: Optional[str] = None
    rationale: Optional[str] = None
    resolved_by: Optional[str] = None
    resolved_ts: Optional[str] = None

    @field_validator("delta", mode="before")
    @classmethod
    def _coerce_decimal(cls, v: Any) -> Optional[Decimal]:
        if v is None:
            return None
        if isinstance(v, float):
            raise TypeError("float is forbidden in ConflictRecord")
        return Decimal(str(v))


class ReviewerOverride(VeriDeskBaseModel):
    """Non-destructive reviewer override record without altering raw sources."""

    override_id: str
    slot_id: str
    original_value: str
    revised_value: str
    revised_state: SlotState = SlotState.VALUE
    reviewer: str
    rationale: str
    timestamp: str = Field(default_factory=utc_now_iso)
    version: int = 1
    source_file: str = "REVIEWER_OVERRIDE"
    page_or_section: str = "Reviewer Override"


class ICNoteSection(VeriDeskBaseModel):
    """Official PS2 Data Object #4: IC Note Section with Provenance & Linter Status."""

    section_index: int
    section_name: str
    verified_facts: List[Dict[str, Any]] = Field(default_factory=list)
    calculated_facts: List[Dict[str, Any]] = Field(default_factory=list)
    ai_narrative: str = ""
    sources_with_page: List[str] = Field(default_factory=list)
    linter_status: str = "PASS"  # PASS | FAIL | SUPPRESSED
    linter_violations: List[str] = Field(default_factory=list)
    reviewer_status: str = "PENDING_REVIEW"  # PENDING_REVIEW | APPROVED | SUPPRESSED_BY_HARD_BLOCK
    conclusion_gate: str = "OPEN"  # OPEN | HARD_BLOCK


class AuditEvent(VeriDeskBaseModel):
    """Official PS2 Data Object #5: Trigger-Locked SHA-256 Hash-Chained Audit Event."""

    event_id: str
    seq_no: int
    actor: str
    action: AuditAction
    timestamp: str = Field(default_factory=utc_now_iso)
    target_id: str
    source_file: str = ""
    page_or_section: str = ""
    before_value: Optional[str] = None
    after_value: Optional[str] = None
    reason: str
    version: int = 1
    prev_hash: str = "0" * 64
    event_hash: str = ""


class ModelRegistryRecord(VeriDeskBaseModel):
    """Model & API Registry Entry satisfying 05_Read_Me.docx Section 6."""

    component_id: str
    name: str
    kind: str  # MODEL | API | LIBRARY | DATASET
    version: str
    locality: str  # LOCAL_ONBOX | SWAPPABLE_PUBLIC_ONLY
    max_confidentiality: Confidentiality
    purpose: str


class AnchorAllocationRow(VeriDeskBaseModel):
    """Single row from Anchor Intimation Letter."""

    serial_no: int
    investor_name: str
    category: str  # DOMESTIC_MF | LIFE_INSURER | FPI | AIF_OTHER
    shares_allocated: Decimal
    pct_anchor_portion: Decimal
    allocation_price: Decimal
    amount_allocated_inr: Decimal


class AnchorSummary(VeriDeskBaseModel):
    """Deterministic Anchor Book Aggregation."""

    total_rows: int
    total_shares: Decimal
    total_amount_cr: Decimal
    allocation_price: Decimal
    mf_count: int
    mf_scheme_count: int
    mf_shares: Decimal
    mf_pct: Decimal
    insurer_count: int
    insurer_scheme_count: int
    insurer_shares: Decimal
    insurer_pct: Decimal
    domestic_institutional_pct: Decimal
    top5_pct: Decimal
    top10_pct: Decimal
    rows: List[AnchorAllocationRow] = Field(default_factory=list)


class ManualRiskFinding(VeriDeskBaseModel):
    """Finding caught against manual sample output traps."""

    finding_id: str
    title: str
    severity: str
    expected_value: str
    manual_error_value: str
    detail: str
