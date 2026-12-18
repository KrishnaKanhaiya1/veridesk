# VeriDesk DCM — Persistent Engineering & Domain Specification

**Use Case:** AUreka 2026 by AU Small Finance Bank — Problem Statement #2: *AI-Powered IPO Note & Investment Working Automation*  
**Primary Reference Case:** Tonbo Imaging India Limited (`TONBO`, Mainboard, 100% Offer for Sale)  
**Secondary Generalization Profile:** Synthetic SME IPO (`backend/config/fixtures/sme_synthetic_fixture.json`)  
**Decision-Support Boundary:** Humans review and approve every output. The system never makes, approves, or executes an investment decision.

---

## 1. Non-Negotiable Engineering & InfoSec Invariants

1. **Zero Float in Financial Math:** All monetary values, share counts, percentages, multiples, ratios, and tolerances MUST use Python `decimal.Decimal` with 28-digit precision (`getcontext().prec = 28`). No IEEE-754 `float` in financial calculations.
2. **Zero Silent Placeholders:** No `# TODO`, placeholder stubs, mock math, or hardcoded pass results.
3. **Zero LLM Arithmetic or Policy Decisions:** LLMs never compute financial formulas, conflict outcomes, or policy pass/fail statuses.
4. **Zero Raw Dump of Redacted Internal Data:** Files under `data_private/03_Redacted_Internal_Data/` are strictly processed locally and never printed raw in logs/chat or transmitted to external APIs.
5. **100% Unrounded Intermediate Calculations:** Display values may round (2 dp / 4 dp), while every downstream formula consumes exact unrounded `Decimal` values.

---

## 2. Official PS2 Data Objects (`veridesk_core/schema.py`)

All models use Pydantic v2 (`ConfigDict(strict=False, validate_assignment=True)`) and support JSON-safe `Decimal` serialization.

### 2.1 Five Official PS2 Output Objects
1. **`ExtractedFieldRecord` (PS2 Object #1)**
   - `slot_id`: canonical slot key (e.g., `fresh_issue_shares`, `fy26_pat_cr`)
   - `field_name`: human-readable label
   - `state`: 6-state enum `SlotState` (`VALUE | NIL | NOT_APPLICABLE | NOT_FOUND | REDACTED | CONFLICT`)
   - `decimal_value`: `Optional[Decimal]` (present iff `state == VALUE`, else `None`; `NIL` represents explicit `"Nil"`/`0` in text without `#VALUE!` crashes)
   - `raw_text`: verbatim source string (e.g., `"Nil"`, `"1,21,74,046"`, `"(177.37)"`)
   - `unit`: `₹` | `₹ Cr` | `₹ Million` | `Shares` | `%` | `x` | `Days` | `Text`
   - `period`: `FY24` | `FY25` | `FY26` | `Q1_FY27_STUB` | `AS_OF_OFFER` | `AS_OF_30SEP2026` | `STATIC`
   - `source_file`: exact filename (e.g., `Tonbo imaging India limited RHP.pdf`)
   - `source_tier`: `T1 | T2 | T3 | T4 | T5 | T6`
   - `printed_folio`: optional printed page number (e.g., `89`, `141`)
   - `pdf_page`: 1-based physical PDF page index (e.g., `94` = printed folio `89 + 5`)
   - `section`: RHP/document section title (e.g., `SUMMARY FINANCIAL INFORMATION`)
   - `bbox_crop_uri`: path to PNG evidence crop rendered via `pypdfium2` + Pillow
   - `empirical_conf`: `Decimal` in `[0, 1]` derived from cross-check agreement (digital text vs OCR / accounting identities) — never LLM self-rated
   - `confidence_bucket`: `ConfidenceBucket` (`HIGH` ≥ 0.90, `MEDIUM` 0.70–0.8999, `LOW_REVIEW` < 0.70)
   - `validation_status`: `VERIFIED | CRITICAL_MISSING | NON_CRITICAL_MISSING | LOW_CONFIDENCE_REVIEW | CONFLICTING | FLAGGED`
   - `is_critical`: `bool` (whether missing/uncertain value triggers `HARD_BLOCK`)
   - `retrieval_ts`: optional ISO-8601 UTC timestamp (mandatory for T5 snapshots)
   - `caveat`: optional non-reliance / licensing / stub caveat

2. **`CalculatedMetricRecord` (PS2 Object #2)**
   - `metric_id`: canonical ID (e.g., `gross_issue_size_cr`, `post_issue_mc_cr`, `ev_ebitda_fy26`)
   - `metric`: display name
   - `result_decimal`: `Optional[Decimal]` (unrounded `Decimal`, `None` if blocked)
   - `display_value`: formatted string (or `NOT_APPLICABLE` / `BLOCKED`)
   - `formula_expr`: human/Python formula expression
   - `excel_formula`: whitelisted Excel formula (no macros, Nil-safe `IF(ISNUMBER(...),...,0)`)
   - `inputs_lineage`: dict mapping input variable name → `{slot_id, value, state, source_file, pdf_page}`
   - `period`: evaluation period
   - `unit`: target unit (`₹ Cr`, `₹`, `Shares`, `%`, `x`, `Days`)
   - `exception_status`: `OK | DIV_BY_ZERO | NEG_DENOMINATOR | STUB_NON_COMPARABLE | MISSING_INPUT | NOT_APPLICABLE | DEFINITION_VARIANCE | IDENTITY_DRIFT`
   - `exception_detail`: optional explanation (e.g., Q1 FY27 negative PAT `-₹17.737 Cr` blocks P/E)
   - `lo_parity`: optional `Decimal` absolute drift vs LibreOffice headless recompute (`≤ 1e-9`)

3. **`ComplianceTestRecord` (PS2 Object #3)**
   - `rule_id`: e.g., `CHK_01_RATING`, `CHK_02_MCAP`, `CHK_03_PROFITABILITY`, `CHK_04_FREE_FLOAT`, `CHK_05_BANK_HOLDING`, `CHK_06_CONCENTRATION`, `CHK_07_STOP_LOSS`, `LIM_REG_CME_20`, `LIM_SINGLE_SCRIP_10`, `LIM_MAINBOARD_15`, `LIM_SME_1_5`, `GATE_CME_STALENESS`, `GATE_POLICY_VERSION`
   - `rule`: rule name
   - `policy_clause`: exact Investment Policy clause / RBI statutory citation
   - `threshold`: configured threshold (e.g., `≥ BBB- Stable`, `≥ ₹2,000 Cr`, `≤ 15% NW`)
   - `actual_value`: computed unrounded `Decimal` or status text
   - `utilization_pct`: `Optional[Decimal]` (`actual / limit * 100`)
   - `headroom`: `Optional[Decimal]` (`limit - proposed - existing`)
   - `status`: `ComplianceStatus` (`PASS | FAIL | CONDITIONAL | MANUAL_REVIEW`)
   - `blocks_conclusion`: `bool` (whether this record triggers deal-level `HARD_BLOCK`)
   - `reviewer_note`: mandatory explanation / attestation text

4. **`ICNoteSection` (PS2 Object #4 — All 10 Standard Sections)**
   - Canonical 10 sections:
     1. `Executive Summary`
     2. `Company & Industry Profile`
     3. `Issue Details`
     4. `Financial Analysis`
     5. `Strengths`
     6. `Risks`
     7. `Valuation`
     8. `Anchor Assessment`
     9. `Compliance Status`
     10. `Recommendation`
   - Fields: `section_index`, `section_name`, `verified_facts`, `calculated_facts`, `ai_narrative`, `sources_with_page`, `linter_status` (`PASS | FAIL | SUPPRESSED`), `linter_violations`, `reviewer_status` (`PENDING_REVIEW | APPROVED | REJECTED | SUPPRESSED_BY_HARD_BLOCK`), `conclusion_gate` (`OPEN | HARD_BLOCK`).
   - **HARD_BLOCK Invariant:** On deal-level `HARD_BLOCK`, `Recommendation` narrative prose is physically suppressed and replaced with a structured Blocker Table while the remaining 9/10 sections remain fully populated.

5. **`AuditEvent` (PS2 Object #5 — Tamper-Evident Ledger)**
   - `event_id`, `seq_no`, `actor`, `action` (`INGEST | EXTRACT | DETECT_CONFLICT | RESOLVE_CONFLICT | OVERRIDE_SLOT | CALCULATE | POLICY_GATE | LINT_CHECK | EXPORT | APPROVE | REGENERATE`), `timestamp`, `target_id`, `source_file`, `page_or_section`, `before_value`, `after_value`, `reason`, `version`, `prev_hash`, `event_hash` (SHA-256 over canonical event payload + `prev_hash`).

### 2.2 Supporting Governance Models
- **`DocumentRegistryRecord`**: `doc_id`, `file_name`, `doc_type`, `source_tier`, `version_or_date`, `source_owner`, `confidentiality` (`PUBLIC | INTERNAL | CONFIDENTIAL | RESTRICTED`), `sha256_checksum`, `ingestion_ts`, `page_count`, `toc_page_offset`.
- **`ConflictRecord`**: `conflict_id`, `slot_id`, `conflict_class` (`ROUNDING_VARIANCE_INFO | TRUNCATION_REVIEW | BASIS_MISMATCH | STALE_DRHP_DRIFT | BLOCKING_CONFLICT | DEFINITION_VARIANCE`), `tier_winner_source`, `tier_winner_value`, `competing_source`, `competing_value`, `delta`, `is_blocking`, `resolution_status` (`OPEN | AUTO_EXPLAINED | RESOLVED`), `selected_value`, `rationale`, `resolved_by`, `resolved_ts`.
- **`ReviewerOverride`**: `override_id`, `slot_id`, `original_value`, `revised_value`, `revised_state`, `reviewer`, `rationale`, `timestamp`, `version`, `source_file`, `page_or_section`.

---

## 3. Strict 6-State Slot Enum & 6-Tier Source Hierarchy

### 3.1 Strict 6-State Slot Enum (`SlotState`)
- `VALUE`: Valid parsed numeric or textual value (`decimal_value` populated for numeric fields).
- `NIL`: Explicit issuer/filing disclosure of `"Nil"` or `0` (e.g., Fresh Issue = `"Nil"` in 100% OFS). Evaluated as `Decimal("0")` in arithmetic sums without `#VALUE!` failure.
- `NOT_APPLICABLE`: Field does not apply to the deal structure or metric math is invalid (e.g., Net Proceeds on 100% OFS; P/E on negative Q1 FY27 PAT; SME limit on a Mainboard IPO).
- `NOT_FOUND`: Mandatory or optional field absent from available documents. Never silently coerced to `0` or `"N/A"`. Critical missing slots trigger `HARD_BLOCK`.
- `REDACTED`: Content masked/redacted in bank internal files (`[REDACTED]`). Triggers `MANUAL_REVIEW` / `HARD_BLOCK` until signed threshold override is recorded.
- `CONFLICT`: Active unresolved disagreement across sources. Blocks automated conclusion until resolved with rationale.

### 3.2 Strict 6-Tier Source Hierarchy (Never Silent)
| Tier | Priority | Source Category | Usage & Resolution Rule |
|---|---|---|---|
| `T1` | 1 (Highest) | Final Regulatory Offer Document (RHP) | Primary authority for issuer, financials, shareholding, offer structure, risks, peers. |
| `T2` | 2 | Official Exchange, Issuer, LM Filings & Price Band Ads | NSE Issue Info, Post-Anchor Parameters, FE/Jansatta Price Band Ads, Credit Rating Rationale (with licensing check). |
| `T3` | 3 | Anchor Intimation Letter | Primary authority for anchor investor list, share counts, category mix, scheme counts. |
| `T4` | 4 | Latest Approved Investment Policy & Internal CME | Only source for internal rules, limits, capital base, and Sep-2026 booked CME. |
| `T5` | 5 | Timestamped Public Snapshots | Chittorgarh, InvestorGain, media portals. Requires `retrieval_ts`; GMP carries mandatory non-reliance caveat. |
| `T6` | 6 (Lowest) | Prior Notes & Expected Workings | Format and logic reference only — NEVER primary factual evidence. |

**Conflict Classification Rules (Never-Silent Resolution):**
- Higher tier proposes the default candidate **only**; never silently discards a disagreement.
- `ROUNDING_VARIANCE_INFO`: numeric difference $|\Delta| \le 0.5 \times 10^{-p}$ where $p$ is the minimum decimal precision reported across the two sources (e.g., `4009.75` [p=2] vs `4009.8` [p=1], $|\Delta| = 0.05 \le 0.05$) → informational log, non-blocking.
- `TRUNCATION_REVIEW`: numeric difference exceeds rounding tolerance at coarse precision due to media truncation (e.g., `852.18` vs `852.1`, $|\Delta| = 0.08 > 0.05$) → flagged for review.
- `BASIS_MISMATCH`: values differ explainably by price band or basis (e.g., Retail Min Inv `₹14,700` = `21 × ₹700` upper band vs `₹13,965` = `21 × ₹665` lower band) → auto-explained with formula proof, requires confirmation.
- `STALE_DRHP_DRIFT`: prior DRHP values (e.g., Dec 2025 DRHP `~1.81 Cr` shares) differing from final RHP (`1,21,74,046` shares) → quarantined, never merged.
- `DEFINITION_VARIANCE`: e.g., `RHP Note 8` `PAT / Total Income = 13.75%` vs `PAT / Revenue = 14.03%`, or `Booked CME ₹902.71 Cr` vs `DCM Tentative Pipeline ₹2,345.66 Cr`.
- `BLOCKING_CONFLICT`: irreconcilable disagreement (e.g., Listing Exchange `'BSE'` vs `'BSE, NSE'`, or conflicting CME/share counts across authoritative sources) → sets slot to `SlotState.CONFLICT` and triggers `HARD_BLOCK`.

---

## 4. Dual Firewalls, Privacy Boundary & Clear AI-vs-Deterministic Separation

### 4.1 Firewall 1: Probabilistic → Deterministic Gatekeeper
| Responsibility | Mode | Components |
|---|---|---|
| Unstructured RHP/narrative field extraction | **AI-Driven** (swappable OpenRouter/Groq or local LLM, **PUBLIC docs only**) | Extracts candidate spans/fields from RHP prose (e.g., Risk Factors, Business Overview, Management Bios). |
| Scanned Ad & Policy OCR interpretation | **AI / Local OCR** (`pypdfium2` + local OCR/VLM on-box for T4) | Reads scanned FE/Jansatta ads (T2) and 13-page Policy Extract (T4 strictly offline). |
| Citation-bound IC Narrative Synthesis | **AI-Driven** (strictly on public/masked context) | Drafts readable IC prose using verified slot tokens only. |
| Indian Numeral & Unit Compiler | **Deterministic** (`parsers.py`) | Parses Indian lakh/crore commas (`1,21,74,046`), accounting negatives `(177.37)`, Devanagari digits `०-९`, and `"Nil"`. |
| 28-digit Decimal DAG & Identities | **Deterministic** (`engine.py`) | Computes margins, EV, P/E, P/B, anchor share, CME headroom, QIB 25x–200x sensitivity, TREPS/FD net return. |
| Conflict Triage & 4-State Policy Gate | **Deterministic** (`engine.py`) | Classifies rounding vs basis vs blocking conflicts; computes 7 checks + limits + `HARD_BLOCK`. |
| Post-Gen `NumericLinter` | **Deterministic** (`engine.py`) | Regex/AST scan rejecting ANY uncited or fabricated numeral in AI narrative prose before export. |
| Tamper-Evident Audit Ledger | **Deterministic** (`db.py`) | SQLite WAL + `BEFORE UPDATE`/`BEFORE DELETE` triggers + SHA-256 `prev_hash -> event_hash` chain. |

### 4.2 Firewall 2: Privacy & `EgressGuard` + `ModelAndAPIRegistry`
- **`EgressGuard`**: Every outbound AI/API call passes through `EgressGuard.assert_egress_allowed(doc_records, endpoint)`. If ANY document in the context has `confidentiality in {INTERNAL, CONFIDENTIAL, RESTRICTED}` and the endpoint is non-local (not `localhost` / `127.0.0.1` / `local-onbox`), it immediately raises `SecurityEgressViolation` and logs an `AuditEvent`.
- **`ModelAndAPIRegistry`** (`05_Read_Me.docx` Section 6): Records every model, API endpoint, Python library, and dataset with version, locality (`LOCAL_ONBOX | SWAPPABLE_PUBLIC_ONLY`), and permitted confidentiality ceiling.
- **SQLite WAL Tamper Resistance:**
  - `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;`
  - Triggers `block_audit_update` (`BEFORE UPDATE ON audit_event`) and `block_audit_delete` (`BEFORE DELETE ON audit_event`) raise `ABORT` on any SQL mutation attempt.
  - `verify_audit_chain()` recomputes SHA-256 hashes sequentially from genesis (`"0"*64`) and raises/returns failure on any hash break or tampering.

---

## 5. Exact Verified Ground-Truth Vectors (Tonbo Imaging India Limited)

### 5.1 RHP Structure & `RHPTocRouter`
- File: `Tonbo imaging India limited RHP.pdf` — **554 pages**, **0 PDF bookmarks**.
- `RHPTocRouter` parses `TABLE OF CONTENTS` (PDF p.5) and auto-calibrates `toc_page_offset = +5` (`pdf_page = printed_folio + 5`, verified against printed folio 1 on PDF p.6):
  - `THE OFFER`: printed folio `84` → PDF p.`89`
  - `SUMMARY FINANCIAL INFORMATION`: printed folios `86–91` → PDF pp.`91–96` (all figures in `₹ million`)
  - `SUMMARY OF CONTINGENT LIABILITIES`: printed folio `92` → PDF p.`97` (`Bank Guarantee ₹789.34M`; `GST 2018-19 ₹5.78M` at J&K State High Court; `GST FY17–FY22 ₹2.54M` at Commissioner of CGST Appeal; Customs notice dated/received `July 23, 2026`, unquantified Ind AS 37/10 contingent liability; Capital commitments `₹36.67M`; Other contractual commitments `₹906.01M`)
  - `CAPITAL STRUCTURE`: printed folio `106` → PDF p.`111` (Shareholding Pattern on PDF p.`129`: Promoters & Promoter Group Pre-Offer `1,06,42,300` shares = `18.57%`)
  - `OBJECTS OF THE OFFER`: printed folio `134` → PDF p.`139` (100% OFS; company receives zero proceeds)
  - `BASIS FOR OFFER PRICE` & Peer Comparison / KPIs: printed folios `138–152` → PDF pp.`143–157` (Peers on folio `141` = PDF p.`146`; KPIs on folios `144–149` = PDF pp.`149–154`)

### 5.2 Offer Structure & Exact Unrounded Math
- **Issue Type:** 100% Book Built Offer for Sale (`Fresh Issue = "Nil"` → `SlotState.NIL`, `Net Proceeds = SlotState.NOT_APPLICABLE`).
- **Share Counts:**
  - Pre-Offer = Post-Offer Paid-Up Equity Shares = `5,72,82,100` (`Face Value = ₹2`)
  - Gross Offer Shares = `1,21,74,046`
  - Employee Reservation Shares = `14,000` (Employee Discount = `₹65/sh`, effective employee price `₹635`)
  - Net Offer ex-Employee Shares = `1,21,60,046`
  - Price Band = `₹665 – ₹700`; Lot Size = `21` shares (`Min Retail = ₹14,700` at upper band, `₹13,965` at lower band)
- **Exact Unrounded Calculation Identities (`Decimal`, 28-digit precision):**
  - `Gross OFS (₹ Cr)` = $12,174,046 \times 700 / 10^7$ = **`852.18322`** (`₹852.18322 Cr`)
  - `Employee Discount (₹ Cr)` = $14,000 \times 65 / 10^7$ = **`0.091`** (`₹0.091 Cr`)
  - `Net Issue Size (₹ Cr)` = $852.18322 - 0.091$ = **`852.09222`** (`₹852.09222 Cr`)
  - `Accounting Identity Check`: `Net Issue Size + Employee Discount == Gross OFS` → **`852.09222 + 0.091 == 852.18322`** (`drift = ₹0.00`).
  - `Post-Issue MCap (Upper, ₹ Cr)` = $57,282,100 \times 700 / 10^7$ = **`4009.747`** (`₹4,009.747 Cr`, display `₹4,009.75 Cr`)
  - `Post-Issue MCap (Lower, ₹ Cr)` = $57,282,100 \times 665 / 10^7$ = **`3809.25965`** (`₹3,809.26 Cr`)
  - `Post-Issue Free Float (%)` = $12,174,046 / 57,282,100 \times 100$ = `21.25279...%` → **`21.25%`**
  - `FY26 Post-Issue Diluted EPS (₹)` = $50.880 \times 10^7 / 57,282,100$ = `8.8823559...` → **`₹8.8824`** (RHP reported `₹8.88`)
  - `Upper P/E (x)` = $700 / (50.880 \times 10^7 / 57,282,100)$ = `78.80794...` → **`78.81x`**
  - `Lower P/E (x)` = $665 / (50.880 \times 10^7 / 57,282,100)$ = `74.86754...` → **`74.87x`**
  - `Enterprise Value (EV, ₹ Cr)` = `MCap + Total Debt - Cash` = $4009.747 + 116.064 - 38.632$ = **`4087.179`** (`₹4,087.179 Cr`)
  - `EV / FY26 EBITDA (x)` = $4087.179 / 104.618$ = `39.06764...` → **`39.07x`**
  - `Debt-to-Equity (FY26)` = $116.064 / 553.159$ = `0.20982...` → **`0.21x`**
  - `OFS-Safe P/B (x)` = $4009.747 / 553.159$ = `7.24881...` → **`7.25x`** (explicitly does **NOT** add OFS proceeds into Net Worth)

### 5.3 Verified Restated Financials (converted from RHP `₹ Million` → `₹ Crore`)
| Metric (₹ Cr) | FY24 | FY25 | FY26 | Q1 FY27 (3M Stub Jun 30, 2026) |
|---|---|---|---|---|
| Revenue from Operations | `428.189` | `469.080` | `362.648` | `36.008` |
| Total Income | `431.896` | `474.390` | `369.939` | `37.324` |
| EBITDA (RHP KPI / Note 5) | `112.324` | `139.064` | `104.618` | `-13.037` (disp `-13.03` / `(130.37)M`) |
| PAT | `68.543` | `72.757` | `50.880` | `-17.737` |
| Net Worth (Total Equity) | `230.130` | `490.138` | `553.159` | `538.537` |
| Short-Term Debt | `81.086` | `78.135` | `116.064` | `129.716` |
| Long-Term Debt | `15.272` | `0.000` | `0.000` | `0.000` |
| Cash & Bank + Other Bank Balances | `115.673` | `101.924` | `38.632` | `28.774` |
| Operating Cash Flow (OCF) | `+78.333` | `-136.119` | `-63.216` | `-14.683` |
| Working Capital Days | `152` | `280` | `517` | `1,454` (91-day stub) |

### 5.4 Critical Real Traps Flagged Automatically
1. **Dual PAT-Margin Definition Variance:** `RHP Note 8` computes `PAT Margin = PAT / Total Income` (`50.880 / 369.939 = 13.75%`), whereas standard analysis uses `PAT / Revenue from Operations` (`50.880 / 362.648 = 14.03%`). Both must be computed and tagged `DEFINITION_VARIANCE` (`0.28%` gap).
2. **Q1 FY27 3-Month Stub Loss & Working Capital Spike:** Q1 FY27 (`Rev ₹36.008 Cr`, `EBITDA -₹13.037 Cr`, `PAT -₹17.737 Cr`, `WC Days 1,454` vs `517` FY26) → block Q1 annualised/stub P/E (`NOT_APPLICABLE` / `NEG_DENOMINATOR`), tag `STUB_NON_COMPARABLE`, and flag **3 consecutive negative OCF periods** (`FY25 -136.119`, `FY26 -63.216`, `Q1 FY27 -14.683`).
3. **Anchor Book (`Anchor Intimation Letter.pdf`, 43 rows):**
   - Exact sum of 43 allocations = `36,48,013` shares at `₹700` = `₹2,55,36,09,100.00` = **`₹255.36091 Cr`** (exact match to printed TOTAL row).
   - 12 Domestic Mutual Funds across 25 schemes = `21,05,565` shares = **`57.72%`** (`57.7181%`).
   - 4 Life Insurers across 9 schemes = `2,85,810` shares = **`7.83%`** (`7.8347%`).
   - Domestic Institutional Total = **`65.55%`** (`23,91,375 / 36,48,013 = 65.5528%`).
   - Top 5 Allocation Share = **`31.69%`** (`11,55,903 / 36,48,013`).
   - Top 10 Allocation Share = **`51.37%`** (`18,74,078 / 36,48,013`).
4. **Credit Rating & Licensing Caveat (`Rating Rationale.pdf`):** `Crisil BBB+/Stable` (Long-Term) & `Crisil A2` (Short-Term), dated `August 14, 2026`, `₹500 Cr` bank loan facilities → satisfies minimum `BBB- Stable`, BUT maps to `CONDITIONAL` whenever the Crisil licensing caveat flag is active (never fake `PASS`).
5. **CME Conflict & Capital Allocation Math (`Capital Market Exposure as on Sep 2026.pptx` vs DCM Tentative Pipeline):**
   - Booked CME (Sep-2026 `.pptx`): `₹902.71 Cr` (`4.41%` of NW).
   - DCM Tentative Pipeline: `₹2,345.66 Cr` = `₹16.82 Cr` Existing Equity (`0.49 + 15.45 + 0.88`) + `₹2,328.84 Cr` Mainboard IPO Pipeline (`1.84 + 1,771.00 + 356.00 + 200.00`).
   - Against 15% Mainboard Cap (`15% × ₹19,626.95 Cr` NW = `₹2,944.0425 Cr`, disp `₹2,944.04 Cr`):
     - Available Headroom before Bid = `2,944.0425 - 2,328.84` = `₹615.2025 Cr` (`₹615.20 Cr`).
     - Proposed Bid = `₹595.00 Cr` (`4,04,761` lots × `21` = `84,99,981` shares at `₹700` = `₹594.99867 Cr` rounded; ≤ Post-Anchor QIB Max `85,12,014` shares).
     - Remaining Headroom after Bid = `615.2025 - 595.00` = **`₹20.2025 Cr`** (`₹20.20 Cr`).
   - Against 10% Single Scrip Cap (`₹1,962.695 Cr`) and 20% Direct Regulatory CME (`20% × ₹19,973 Cr = ₹3,994.60 Cr`): headroom positive (`₹1,367.70 Cr` and `₹1,053.94 Cr` after pipeline + bid).
   - 25x QIB Oversubscription Sensitivity: `595.00 / 25` = **`₹23.80 Cr`** (`3,40,000` shares = **`0.59%`** post-issue holding `< 1%`, `< ₹50 Cr` allotment concentration cap). Sensitivity table computed for `25x, 50x, 75x, 100x, 150x, 200x` + TREPS vs 7-day FD cost-of-funds net return.
   - 5% Stop-Loss: `₹700 × 0.05` = `₹35/sh` → Stop-Loss Trigger = **`₹665.00`**.
   - **CME Staleness Lag:** `30-Sep-2026` CME vs `12-Oct-2026` Price Band Ad = **12-day staleness lag** (exceeds 7-day threshold → `CONDITIONAL` / stale warning).
6. **4 Manual Risk Prevention Findings (Audited vs Expected Sample Output):**
   1. **Peer RoNW Copy-Paste Error:** Human DOCX `Table 11` copied Basic EPS (`10.93, 48.47, 20.32, 21.52, 8.29`) into `RoNW (%)`; RHP Folio `141` actually reports Data Patterns `17.00%` and `NA` for the other 4 peers.
   2. **Board Designation Swap:** Human DOCX `Table 9` swapped `Sonal Shrivastava` (`Chairperson & Independent Director`) as `Whole-Time Director` and `Cecilia D'Souza` (`Executive Director & CCO`) as `Independent Director`.
   3. **P/E Prose Drift (`78.83x` vs `78.81x`):** Human DOCX Executive Summary states `78.83x` (using rounded `₹8.88` EPS: `700/8.88 = 78.8288`), whereas Valuation table & unrounded `Decimal` math yield `78.81x` (`700/8.882356`).
   4. **`#REF!` & OFS-in-Networth P/B Distortion:** Human XLSX `IPO Summary` `M60` contains `=I60-#REF!`, and `G22` adds `=B5` (`₹852.09 Cr` OFS Issue Size) to Networth (`₹610.84 Cr`) distorting P/B (`2.74x` instead of true OFS-safe `7.25x` = `4,009.747 / 553.159`).

---

## 6. Seven Mandatory Policy Checks, Internal/Regulatory Limits & HARD_BLOCK Gate

| ID | Rule | Threshold | Tonbo Evaluation & Status |
|---|---|---|---|
| `CHK_01_RATING` | Credit Rating Floor | `≥ BBB- Stable` | `Crisil BBB+/Stable` → `CONDITIONAL` when licensing caveat active (`PASS` only if licensed & attested) |
| `CHK_02_MCAP` | Post-Issue Market Cap | `≥ ₹2,000 Cr` | `₹4,009.747 Cr` (T1 shares × T2 price) → `PASS`; `CONDITIONAL` if pending T1 share count |
| `CHK_03_PROFITABILITY` | Preceding 3-Year Profitability | Profit in FY24, FY25, FY26 (Tech-led ≥2 yrs; standard 3 yrs) | FY24 `₹68.543 Cr`, FY25 `₹72.757 Cr`, FY26 `₹50.880 Cr` → `PASS` (with Q1 FY27 loss advisory); `MANUAL_REVIEW` + `HARD_BLOCK` if FY26 PAT missing/unverified |
| `CHK_04_FREE_FLOAT` | Post-Issue Free Float | `≥ 10%` of Post-Issue Shares | `21.25%` (`1,21,74,046 / 5,72,82,100`) → `PASS` |
| `CHK_05_BANK_HOLDING` | Bank Holding Cap | `< 1%` Post-Issue Paid-Up Capital | `0.59%` at 25x QIB allotment (`3,40,000 / 5,72,82,100`) → `PASS` (fails if max-allotment/1x exceeds 1% without scaling) |
| `CHK_06_CONCENTRATION` | Industry/Group Allotment Concentration | `≤ ₹50 Cr` allotted | `₹23.80 Cr` expected at 25x + `₹0` existing group → `PASS` (fails if `> ₹50 Cr`) |
| `CHK_07_STOP_LOSS` | 5% Stop-Loss Rule | `Acquisition Price × 0.95` (`5%` buffer) | `₹700 × 0.95 = ₹665.00` (`₹35.00/sh` buffer) → `PASS` when defined & enforced |
| `LIM_REG_CME_20` | RBI Direct CME Limit | `≤ 20%` of Paid-Up Capital & Reserves (`₹19,973 Cr` = `₹3,994.60 Cr`) | Pipeline `2,345.66 + 595.00 = 2,940.66 Cr` (`73.59%` util, `₹1,053.94 Cr` headroom) → `PASS` / `CONDITIONAL` on lag |
| `LIM_MAINBOARD_15` | Internal Mainboard Total Cap | `≤ 15%` of Networth (`₹19,626.95 Cr` = `₹2,944.0425 Cr`) | Pipeline `2,328.84 + 595.00 = 2,923.84 Cr` (`99.31%` util, `₹20.20 Cr` headroom) → `PASS` / `CONDITIONAL` on CME conflict/lag |
| `LIM_SME_1_5` | Internal SME Total Cap | `≤ 1.5%` of Networth (`₹19,626.95 Cr` = `₹294.40425 Cr`) | `NOT_APPLICABLE` for Mainboard; enforced on SME profile |

**Deal-Level `HARD_BLOCK` Triggers:**
1. Any critical `ExtractedFieldRecord` in `NOT_FOUND`, `CONFLICT`, or `REDACTED` (unapproved).
2. Any unresolved blocking `ConflictRecord`.
3. Any unattested/uncertain Policy Version (missing Policy SHA-256 + Reviewer Attestation + Effective Date).
4. Any `ComplianceTestRecord` with `status == FAIL` or blocking `MANUAL_REVIEW`.
5. `NumericLinter` violation in generated prose.

---

## 7. Secondary Generalization Profile (`sme_synthetic_fixture.json`)

To verify zero hardcoded Tonbo assumptions across Mainboard and SME issuances:
- **Issuer:** Synthetic Precision SME Ltd. (`SYNTHSME`, SME Platform)
- **Structure:** 100% Fresh Issue: `30,00,000` shares at `₹150/share` (`Price Band ₹142–₹150`), Gross Fresh Issue = `₹45.00 Cr`, Pre-Issue Shares = `80,00,000`, Post-Issue Shares = `1,10,00,000`, Lot Size = `1,000` shares, Face Value = `₹10`.
- **SME Market Maker Reservation:** `5.00%` of Gross Issue (`1,50,000` shares = `₹2.25 Cr`), Net Issue ex-Market Maker = `28,50,000` shares (`₹42.75 Cr`).
- **Policy Limits:** Evaluated against `1.5% NW SME Cap = ₹294.40425 Cr` (and Mainboard `≥ ₹2,000 Cr` MCap check appropriately switched/assessed under SME profile rules: MCap `₹165.00 Cr` fails Mainboard ₹2,000 Cr threshold if Mainboard gate applied, and passes SME eligibility when SME profile is selected while capping bid vs `₹294.40 Cr` SME envelope).
