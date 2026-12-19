export type SlotState =
  | "VALUE"
  | "NIL"
  | "NOT_APPLICABLE"
  | "NOT_FOUND"
  | "REDACTED"
  | "CONFLICT";

export type SourceTier = "T1" | "T2" | "T3" | "T4" | "T5" | "T6";

export type Confidentiality =
  | "PUBLIC"
  | "INTERNAL"
  | "CONFIDENTIAL"
  | "RESTRICTED";

export type ConfidenceBucket = "HIGH" | "MEDIUM" | "LOW_REVIEW";

export type ValidationStatus =
  | "VERIFIED"
  | "CRITICAL_MISSING"
  | "NON_CRITICAL_MISSING"
  | "LOW_CONFIDENCE_REVIEW"
  | "CONFLICTING"
  | "FLAGGED"
  | "OVERRIDDEN";

export type ExceptionStatus =
  | "OK"
  | "DIV_BY_ZERO"
  | "NEG_DENOMINATOR"
  | "STUB_NON_COMPARABLE"
  | "MISSING_INPUT"
  | "NOT_APPLICABLE"
  | "DEFINITION_VARIANCE"
  | "IDENTITY_DRIFT";

export type ComplianceStatus = "PASS" | "FAIL" | "CONDITIONAL" | "MANUAL_REVIEW";

export type ConflictClass =
  | "ROUNDING_VARIANCE_INFO"
  | "TRUNCATION_REVIEW"
  | "BASIS_MISMATCH"
  | "STALE_DRHP_DRIFT"
  | "DEFINITION_VARIANCE"
  | "BLOCKING_CONFLICT";

export type DealProfile = "MAINBOARD" | "SME";
export type UserRole = "IC_APPROVER" | "ANALYST" | "AUDITOR";
export type DemoProfile =
  | "tonbo_mainboard"
  | "synthetic_sme"
  | "adversarial_hard_block";

export type TabKey =
  | "ingestion"
  | "facts"
  | "analytics"
  | "conflicts"
  | "deliverables";

export interface DocumentRegistryRecord {
  doc_id: string;
  file_name: string;
  doc_type: string;
  source_tier: SourceTier;
  version_or_date: string;
  source_owner: string;
  confidentiality: Confidentiality;
  sha256_checksum: string;
  ingestion_ts: string;
  page_count: number;
  toc_page_offset: number;
  is_scanned: boolean;
  role_masked?: boolean;
}

export interface ExtractedFieldRecord {
  slot_id: string;
  field_name: string;
  state: SlotState;
  decimal_value: string | null;
  text_value: string | null;
  raw_text: string;
  unit: string;
  period: string;
  source_file: string;
  source_tier: SourceTier;
  printed_folio: number | null;
  pdf_page: number | null;
  section: string;
  bbox_crop_uri: string | null;
  empirical_conf: string;
  confidence_bucket: ConfidenceBucket;
  validation_status: ValidationStatus;
  is_critical: boolean;
  retrieval_ts: string | null;
  caveat: string | null;
  role_masked?: boolean;
}

export interface LineageInput {
  slot_id?: string;
  state: SlotState;
  value: string | null;
  source_file?: string;
  pdf_page?: number | null;
}

export interface CalculatedMetricRecord {
  metric_id: string;
  metric: string;
  result_decimal: string | null;
  display_value: string;
  formula_expr: string;
  excel_formula: string;
  inputs_lineage: Record<string, LineageInput>;
  period: string;
  unit: string;
  exception_status: ExceptionStatus;
  exception_detail: string | null;
  lo_parity: string | null;
}

export interface SensitivityRow {
  oversubscription_x: string;
  expected_allotment_cr: string;
  expected_allotment_shares: string;
  post_issue_holding_pct: string;
  net_funding_cost_cr: string;
  expected_listing_gain_cr: string;
  net_return_cr: string;
  annualized_return_pct: string;
}

export interface ComplianceTestRecord {
  rule_id: string;
  rule: string;
  policy_clause: string;
  threshold: string;
  actual_value: string;
  actual_decimal: string | null;
  utilization_pct: string | null;
  headroom: string | null;
  status: ComplianceStatus;
  blocks_conclusion: boolean;
  reviewer_note: string;
}

export interface ConflictRecord {
  conflict_id: string;
  slot_id: string;
  conflict_class: ConflictClass;
  tier_winner_source: string;
  tier_winner_tier: SourceTier;
  tier_winner_value: string;
  competing_source: string;
  competing_tier: SourceTier;
  competing_value: string;
  delta: string | null;
  explanation: string;
  is_blocking: boolean;
  resolution_status: "OPEN" | "AUTO_EXPLAINED" | "RESOLVED" | string;
  selected_value: string | null;
  rationale: string | null;
  resolved_by: string | null;
  resolved_ts: string | null;
}

export interface ReviewerOverride {
  override_id: string;
  slot_id: string;
  original_value: string;
  revised_value: string;
  revised_state: SlotState;
  reviewer: string;
  rationale: string;
  timestamp: string;
  version: number;
  source_file: string;
  page_or_section: string;
}

export interface FinancialTimeseriesRow {
  period: string;
  period_key: string;
  is_stub: boolean;
  revenue_cr: string | null;
  total_income_cr: string | null;
  ebitda_cr: string | null;
  ebitda_margin_pct: string | null;
  pat_cr: string | null;
  pat_margin_rev_pct: string | null;
  pat_margin_tot_inc_pct: string | null;
  networth_cr: string | null;
  total_debt_cr: string | null;
  cash_cr: string | null;
  ocf_cr: string | null;
  wc_days: string | null;
}

export interface AnchorCategorySlice {
  category: string;
  label: string;
  houses: number;
  schemes_or_rows: number;
  shares: string;
  pct: string;
  amount_cr: string;
}

export interface AnchorAllocationRow {
  serial_no: number;
  investor_name: string;
  category: string;
  shares_allocated: string;
  pct_anchor_portion: string;
  allocation_price: string;
  amount_allocated_inr: string;
}

export interface AnchorCategoryBreakdown {
  present: boolean;
  total_rows: number;
  total_shares?: string;
  total_amount_cr?: string;
  allocation_price?: string;
  mf_count?: number;
  mf_scheme_count?: number;
  insurer_count?: number;
  insurer_scheme_count?: number;
  domestic_institutional_pct?: string;
  top5_pct?: string;
  top10_pct?: string;
  categories: AnchorCategorySlice[];
  rows: AnchorAllocationRow[];
}

export interface PeerComparisonRow {
  company: string;
  is_issuer: boolean;
  pe: string | null;
  eps_basic: string | null;
  eps_diluted: string | null;
  ronw_pct: string;
  ronw_state: string;
  ronw_basis_note?: string | null;
  nav: string | null;
  printed_folio: number | null;
  pdf_page: number | null;
}

export interface ManualRiskFinding {
  finding_id: string;
  title: string;
  severity: string;
  expected_value: string;
  manual_error_value: string;
  detail: string;
}

export interface ConfidenceCalibrationSummary {
  total_slots: number;
  by_bucket: Record<ConfidenceBucket, number>;
  by_state: Record<SlotState, number>;
  avg_empirical_conf: string;
  critical_slots_total: number;
  critical_slots_verified: number;
}

export interface ICNoteSection {
  section_index: number;
  section_name: string;
  verified_facts: Array<Record<string, unknown>>;
  calculated_facts: Array<Record<string, unknown>>;
  ai_narrative: string;
  sources_with_page: string[];
  linter_status: "PASS" | "FAIL" | "SUPPRESSED" | string;
  linter_violations: string[];
  reviewer_status: string;
  conclusion_gate: "OPEN" | "HARD_BLOCK" | string;
}

export interface AuditEvent {
  event_id: string;
  seq_no: number;
  actor: string;
  action: string;
  timestamp: string;
  target_id: string;
  source_file: string;
  page_or_section: string;
  before_value: string | null;
  after_value: string | null;
  reason: string;
  version: number;
  prev_hash: string;
  event_hash: string;
}

export interface RolePermissions {
  can_resolve_conflicts: boolean;
  can_override_slots: boolean;
  can_approve_ic_note: boolean;
  can_inject_conflict: boolean;
  can_simulate_bid: boolean;
  can_view_restricted_capital_base: boolean;
  can_export_artifacts: boolean;
}

export interface RoleContext {
  role: UserRole;
  permissions: RolePermissions;
  capital_base: {
    paidup_capital_and_reserves_cr: string;
    networth_cr: string;
    capital_funds_cr: string;
    masked: boolean;
  };
}

export interface GmpInfo {
  gmp_inr: string;
  implied_gain_pct: string;
  source: string;
  retrieval_ts: string;
  caveat: string;
}

export interface DealState {
  deal_id: string;
  deal_profile: DealProfile;
  issue_route?: "REG_6_1" | "REG_6_2" | string;
  real_pdf_parsed?: boolean;
  excel_formula_count?: number;
  calc_version: number;
  role_context: RoleContext;
  hard_block: boolean;
  hard_block_reasons: string[];
  cme_lag_days: number | null;
  bid_params: {
    proposed_bid_cr: string;
    treps_rate_pct: string;
    fd_rate_pct: string;
    blocked_days: number;
    expected_listing_gain_pct: string;
  };
  exposure_params: {
    existing_equity_cr: string;
    existing_mainboard_pipeline_cr: string;
    existing_sme_exposure_cr: string;
    cme_as_of_date: string;
    offer_eval_date: string;
  };
  gmp_info: GmpInfo | null;
  document_registry: DocumentRegistryRecord[];
  slots: Record<string, ExtractedFieldRecord>;
  metrics: Record<string, CalculatedMetricRecord>;
  sensitivity_table: SensitivityRow[];
  compliance_checks: ComplianceTestRecord[];
  conflicts: ConflictRecord[];
  overrides: ReviewerOverride[];
  board_designations: Record<string, string>;
  financial_timeseries: FinancialTimeseriesRow[];
  anchor_category_breakdown: AnchorCategoryBreakdown;
  peer_comparison_table: PeerComparisonRow[];
  manual_risk_audit_items: ManualRiskFinding[];
  confidence_calibration_summary: ConfidenceCalibrationSummary;
  stage_timings_ms: Record<string, number | boolean>;
  ic_note_sections_preview: ICNoteSection[];
  audit_summary: {
    valid: boolean;
    event_count: number;
    error: string | null;
    chain_head_hash: string;
    recent_events: AuditEvent[];
  };
}

export interface HealthResponse {
  status: string;
  engine: string;
  precision: string;
  cache_warmed: boolean;
  cached_profiles: string[];
  libreoffice_available: boolean;
}

export interface ModelRegistryEntry {
  component_id: string;
  name: string;
  kind: "MODEL" | "API" | "LIBRARY" | "DATASET" | string;
  version: string;
  locality: "LOCAL_ONBOX" | "SWAPPABLE_PUBLIC_ONLY" | string;
  max_confidentiality: Confidentiality;
  purpose: string;
}

export interface ModelRegistryResponse {
  count: number;
  privacy_boundary: {
    egress_guard: string;
    restricted_tiers: string[];
    external_llm_allowed_ceiling: string;
  };
  entries: ModelRegistryEntry[];
}

export interface OffendingToken {
  token: string;
  normalized: string;
  start: number;
  end: number;
  reason: string;
}

export interface LintNarrativeResponse {
  status: "PASS" | "FAIL";
  passed: boolean;
  violations: string[];
  offending_tokens: OffendingToken[];
  allowed_count: number;
}

export interface AuditVerifyResponse {
  deal_id: string;
  valid: boolean;
  event_count: number;
  error: string | null;
  genesis_hash: string;
  chain_head_hash: string;
  events: AuditEvent[];
}

export interface BaselineMetrics {
  extraction_recall_pct: number;
  extraction_recall_ratio: string;
  formula_parity_pct: number;
  formula_parity_ratio: string;
  hallucination_escape_rate_pct: number;
  hallucination_blocked_ratio: string;
  conflict_false_positive_rate_pct: number;
  conflict_false_positive_ratio: string;
  unflagged_uncertainty_rate_pct: number;
  unflagged_uncertainty_ratio: string;
  executed_trap_outputs?: {
    rounded_eps_pe?: number;
    ofs_in_nw_pb?: number;
    unguarded_q1_stub_pe?: number;
  };
  methodology_note: string;
}

export interface LinterAttackDetail {
  id: string;
  blocked: boolean;
  violations: number;
}

export interface LinterSuiteSummary {
  blocked: number;
  total: number;
  hallucination_blocked_ratio: string;
  escape_rate_pct: number;
  note?: string;
  attack_details?: LinterAttackDetail[];
}

export interface MeasuredProductivity {
  pipeline_wall_clock_ms: number;
  manual_first_draft_baseline_min: string;
  raw_automation_speedup_pct: number;
  conservative_with_human_review_note: string;
}

export interface BenchmarkResponse {
  archive_present: boolean;
  real_pdf_parsed?: boolean;
  benchmark_scope: string;
  tonbo_verification?: Record<string, unknown>;
  in_sample_reference_tonbo?: Record<string, unknown>;
  security_and_audit?: {
    egress_guard_blocked_external: boolean;
    sqlite_update_trigger_blocked: boolean;
    sqlite_delete_trigger_blocked: boolean;
    sha256_chain_valid: boolean;
    sha256_chain_events: number;
    sha256_chain_error: string | null;
  };
  numeric_linter_10_attacks?: LinterSuiteSummary;
  numeric_linter_12_attacks?: LinterSuiteSummary;
  adversarial_pass_ratio?: string;
  adversarial_5_cases?: Record<
    string,
    {
      pass: boolean;
      [key: string]: unknown;
    }
  >;
  adversarial_perturbations_5?: Record<
    string,
    {
      pass: boolean;
      [key: string]: unknown;
    }
  >;
  baseline_comparison?: Record<string, BaselineMetrics>;
  measured_productivity?: MeasuredProductivity;
  sme_generalization: {
    deal_profile: string;
    gross_fresh_cr: string;
    market_maker_cr: string;
    post_issue_mcap_cr: string;
    sme_limit_status: string;
    sme_headroom_cr: string;
    hard_block: boolean;
    ic_sections_count: number;
  };
  synthetic_generalization_sme?: {
    deal_profile: string;
    gross_fresh_cr: string;
    market_maker_cr: string;
    post_issue_mcap_cr: string;
    sme_limit_status: string;
    sme_headroom_cr: string;
    hard_block: boolean;
    ic_sections_count: number;
  };
}
