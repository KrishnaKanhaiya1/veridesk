# VeriDesk DCM — Policy-Gated, Deterministic IPO Note & Investment Working Workbench

> **Live Hosted Demo URL:** [https://veridesk-sigma.vercel.app](https://veridesk-sigma.vercel.app) *(Backend API: `https://veridesk-dcm-api.onrender.com` — allow ~30–50s on first wake-up if Render free tier is sleeping)*  
> **AUreka 2026 by AU Small Finance Bank · Problem Statement #2:** *AI-Powered IPO Note & Investment Working Automation*  
> **Decision-Support Boundary:** Humans review and approve every output. VeriDesk DCM never makes, approves, or executes an investment decision.

---

## Executive Architecture: AI-Driven Layer vs. Deterministic Banking Core

VeriDesk DCM isolates probabilistic AI capabilities behind a **Dual-Firewall Governance Architecture** so an LLM can neither leak bank-confidential capital limits nor fabricate or round a single financial numeral:

| Layer | Responsibility | Implementation & Guarantee |
|---|---|---|
| **AI-Driven Components** *(Optional, Bounded & Swappable)* | 1. Optional PUBLIC-only structured raw-token extraction fallback (`backend/veridesk_core/llm_extractor.py`)<br>2. Optional PUBLIC-only IC narrative prose polish (`ic_note_builder.py`, gated via `use_llm` & `VERIDESK_ENABLE_LLM_NARRATIVE=1`)<br>3. Plug-in local OCR adapter for scanned T4 policy PDFs | Swappable OpenRouter / Groq LLM strictly bounded to **PUBLIC** filings (`EgressGuard` enforces `0` restricted bytes transmitted, Pydantic JSON-schema validated, zero LLM arithmetic). **OCR status:** Plug-in local OCR adapter for T4 scans; digital PDF extraction + rasterized bounding-box / dark-framed archival crop evidence are active in MVP. |
| **Deterministic Banking Core** *(100% Bank-Owned)* | 1. Indian/Devanagari & 6-state slot parser<br>2. 28-digit `decimal.Decimal` Valuation & Exposure DAG (`REG_6_1` & `REG_6_2`)<br>3. 6-tier `ConflictEngine` (`T4` vs `T6`) & 4-state `PolicyEngine` (`HARD_BLOCK`)<br>4. Context-scoped `NumericLinter` & LibreOffice Excel Parity<br>5. Trigger-locked SQLite WAL + SHA-256 Audit Ledger | Zero IEEE-754 `float` in financial math (`getcontext().prec = 28`), unrounded intermediate precision (`78.81x` P/E, `7.25x` OFS-safe P/B), physical Section 10 suppression on `HARD_BLOCK`, `12/12` curated hallucination & bare-integer bypass attacks blocked, and append-only cryptographic audit chain. |

---

## Dual-Firewall Architecture

```mermaid
flowchart LR
    subgraph PUBLIC["PUBLIC ZONE (T1 RHP, T2 NSE/Rating/Ads, T3 Anchor, T5 Snapshot)"]
        PD["Public Filings & Custom Uploads"] --> LLM["Optional Swappable AI Extractor & IC Narrative (PUBLIC Only)"]
    end

    subgraph FIREWALL["DUAL GOVERNANCE FIREWALL"]
        FG1["Firewall 1: 6-State Slot Parser & Context-Scoped NumericLinter"]
        EG["Firewall 2: EgressGuard (Blocks INTERNAL/CONFIDENTIAL/RESTRICTED Egress)"]
    end

    subgraph VPC["LOCAL BANK VPC ZONE (T4 Policy & Exposure Config)"]
        TD["T4 Bank Policy (Plug-In Local OCR) & CME (.pptx)"] --> LOCAL["On-Box Local Parser (0 B Egress)"]
        LOCAL --> DAG["28-Digit DecimalDAG + 6-Tier ConflictEngine (T4 vs T6)"]
        FG1 --> DAG
        LLM -.->|"EgressGuard Checked"| EG
        EG -.->|"Blocks Non-PUBLIC"| TD
        DAG --> POL["4-State PolicyEngine & HARD_BLOCK Gate"]
        POL --> OUT["5-Tab XLSX (431 Formulas on Tonbo) + 10-Sec DOCX + Exceptions + SHA-256 SQLite WAL"]
    end
```

---

## Verbatim Executed Benchmark & Naive Baseline Comparison

Executed via `backend/.venv/Scripts/python.exe -m backend.benchmarks.eval_benchmark` (`archive_present: true`, `real_pdf_parsed: true`):

> **`benchmark_scope`:** `Executed benchmark split across in-sample Tonbo reference, synthetic SME generalization, 5 adversarial perturbations, 12 context-scoped NumericLinter attacks, and a real executed Naive Regex/Float Python baseline (no hardcoded outcome arrays; no live cloud LLM calls).`  
> **Live Cloud Parity Disclosure:** In clean-clone/cloud mode (`archive_present: false`, `real_pdf_parsed: false`), Render serves the **exact public Tonbo RHP Folio 141 peers, 43-row public Anchor Intimation Letter fixture (`36,48,013` sh, `₹255.36091 Cr`), 4 structural manual-trap disclosures, 431 live Excel formulas, and dark-framed archival folio crop PNGs** — with zero confidential bank PDFs/PPTXs in Git.

| System Profile | Extraction Recall | Formula Parity | Curated Linter Attacks Blocked | Conflict False Positive | Unflagged Uncertainty |
|---|---|---|---|---|---|
| **Naive Regex/Float Baseline** *(real executed Python; no hardcoded arrays)* | `80.0%` (`12/15`) | `37.5%` (`3/8` — `78.83x` P/E, `2.85x` OFS-in-NW P/B, `-226.07x` Q1 P/E) | `0/12` (`100.0%` escape) | `100.0%` (`4/4`) | `100.0%` (`2/2`) |
| **VeriDesk Hybrid Deterministic Core** *(live execution)* | **`100.0%`** (`15/15`) | **`100.0%`** (`8/8`) | **`12/12`** (`0.0%` escape on curated suite) | **`0.0%`** (`0/4`) | **`0.0%`** (`0/2`) |

### Split Benchmark Telemetry (`eval_benchmark.py`)
- **In-Sample Reference (`Tonbo Imaging India Limited`, Mainboard 100% OFS):**
  - 554-page bookmark-less RHP auto-calibrated at `toc_page_offset = +5`; `fresh_issue_shares = NIL`, `net_proceeds_cr = NOT_APPLICABLE`, Gross `₹852.18322 Cr`, Net `₹852.09222 Cr` (`identity_drift_cr = 0.00000`), Post-Issue MCap `₹4,009.747 Cr` (`21.25%` free float), FY26 EPS `₹8.8824` → Upper P/E **`78.81x`** / Lower P/E `74.87x`, EV `₹4,087.179 Cr`, EV/EBITDA `39.07x`, OFS-safe P/B **`7.25x`**, Q1 FY27 Stub P/E `NOT_APPLICABLE`, 3-period negative OCF alert.
  - Verified RHP Folio 141 Peers: `Paras 117.74x / ₹90.02`, `Data Patterns 87.29x / ₹310.08 (17.00% RoNW)`, `Astra 83.92x / ₹138.46 (EPS D 20.27)`, `Zen 73.44x / ₹209.22`, `Bharat Electronics 45.70x / ₹32.82`. Tonbo RoNW basis explicitly disclosed: `PAT/Closing NW = 9.20%` vs `RHP Folio 141 Avg NW = 9.75%`.
  - Public Anchor Book: **`43` rows** (`36,48,013` sh, `₹255.36091 Cr`, 12 MFs/25 schemes `57.72%`, 4 Life Insurers/9 schemes `7.83%`, Domestic Inst. `65.55%`, Top 5 `31.69%`, Top 10 `51.37%`). **Live Excel Export: `431` formulas, `0` `#REF!` / `#VALUE!`, zero `Col9..Col12` placeholders, `REG_6_1` (`50/15/35`) & `REG_6_2` (`75/15/10`) supported.**
  - Conflict Hierarchy: `T4` Booked CME Extract (`₹902.71 Cr`) vs `T6` Tentative DCM Pipeline Working (`₹2,345.66 Cr`); Mainboard 15% cap headroom `₹20.20 Cr` after `₹595 Cr` bid; 25x QIB allotment `₹23.80 Cr` (`0.59%`); 5% stop-loss `₹665.00`.
- **4 Manual Reference Traps Audited & Prevented:** `TRAP_01_PEER_RONW_COPYPASTE`, `TRAP_02_BOARD_DESIGNATION_SWAP`, `TRAP_03_PE_PROSE_DRIFT` (`78.83x` vs `78.81x`), `TRAP_04_XLSX_REF_AND_OFS_PB` (`#REF!` and OFS-in-Networth distortion).
- **Context-Scoped `NumericLinter` (`12/12` Curated Attacks Blocked):** Bare financial integers are **never** globally whitelisted; structural tokens are masked strictly by citation context (`Section N`, `Folio N`, `p.N`, `FY26`, `Note 8`, `Reg 6(1)`, dates). Regression attack `"FY26 PAT grew 43% to Rs 100 Cr across 95 schemes at a 150x P/E and 30% margin."` (`ATK_11_BARE_INT_BYPASS`) triggers **`FAIL` with all 5 fabricated tokens flagged**. *(Note: `12/12` reflects the curated adversarial suite; deterministic post-gen linting guarantees zero uncited numerals outside verified slot/DAG/citation context.)*
- **Table-11 Adversarial Perturbations (`5/5` PASS):** `ADV_01_MISSING_FY26_PAT`, `ADV_02_CONFLICT_VS_ROUNDING`, `ADV_03_SCANNED_VERNACULAR` (Devanagari/Indian commas/accounting neg/`Nil`), `ADV_04_AMENDED_PRICE_BAND_750` (`84.44x`, `₹712.50` stop-loss), `ADV_05_POLICY_BREACH_700CR` (`LIM_MAINBOARD_15=FAIL`, `-₹84.80 Cr`, `hard_block=true`).
- **Synthetic SME Generalization (`Precision Aero Components SME Limited` — Zero Bank-Figure Leakage):** Uses an isolated synthetic capital base (`₹10,000 Cr` Net Worth, `₹150 Cr` SME 1.5% limit, `₹120 Cr` booked CME) — `gross_fresh_cr = 45.00`, `market_maker_cr = 2.25`, `post_issue_mcap_cr = 165.00`, `LIM_SME_1_5 = PASS` (`headroom = ₹135.00 Cr`), zero Tonbo/`78.83x` leakage across Excel/Word.
- **Measured Productivity (`eval_benchmark.py`):** Full cold PDF-to-IC-Note wall-clock execution = **`18.99s`** vs `240–360 min` manual first-draft baseline (`99.9%` raw draft speedup; conservatively **`≥ 75%` end-to-end reduction** even budgeting 45–60 min of human analyst/IC review — exceeding the 60% PS #2 acceptance bar).
- **Security & Tamper-Resistance:** `egress_guard_blocked_external = true`, `sqlite_update_trigger_blocked = true`, `sqlite_delete_trigger_blocked = true`, `sha256_chain_valid = true`.

---

## Official PS #2 Evaluation Criteria Alignment

| Evaluation Area (`UC2...pdf` p.4) | Weight | VeriDesk DCM Verified Mechanism |
|---|---|---|
| **Extraction Accuracy** (`≥95%` mandatory) | **20%** | 6-state slot typing, `RHPTocRouter` `+5` auto-offset, 43-row Anchor sum match, expanded unseen PDF parser + optional `PUBLIC`-only LLM extractor. |
| **Numerical Accuracy** (`100%` formula) | **20%** | 28-digit `DecimalDAG`, `431` live Excel formulas (`0` errors, LibreOffice parity `≤ 1e-9` locally), `REG_6_1`/`REG_6_2` splits. |
| **Source Traceability** (`100%` linked) | **15%** | Every slot & IC claim linked to source file, tier, Folio/PDF page, and evidence crop PNG (real PDF crops locally; dark-framed archival folio excerpts on cloud). |
| **Policy Compliance** (limits & flags) | **15%** | 7 mandatory checks + 15%/10%/20%/1.5% limits + Crisil license gate + CME lag check + physical Section 10 `HARD_BLOCK`. |
| **Output Completeness** (`≥90%` sections) | **10%** | All 10 standard IC Note sections (9/10 populated even under `HARD_BLOCK`), 5-tab `.xlsx`, Exception Report, Audit Trail. |
| **Productivity** (`≥60%` time cut) | **10%** | `18.99s` cold automated run (`≥ 75%` total reduction incl. 45–60 min review vs `240–360 min` manual baseline). |
| **Usability & Auditability** | **10%** | Non-destructive conflict overrides, RBAC masking (`IC_APPROVER` / `ANALYST` / `AUDITOR`), trigger-locked SQLite WAL + SHA-256 chain. |

---

## Local Run & Verification Commands

```bash
# One-command Docker Compose
docker compose up --build

# Or local dev (Windows PowerShell)
backend\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
cd frontend && npm ci && npm run dev

# Full Verification Gate
backend\.venv\Scripts\python.exe -m pytest -v backend/tests/
backend\.venv\Scripts\python.exe scripts/infosec_audit.py
backend\.venv\Scripts\python.exe scripts/smoke_e2e.py
```

---

## Cloud Deployment & Security Posture

- **Frontend (Vercel):** Root directory `frontend/`, env var `NEXT_PUBLIC_API_URL=https://veridesk-dcm-api.onrender.com`.
- **Backend (Render via `render.yaml`):** Docker Web Service (`backend/Dockerfile`, `healthCheckPath: /api/health`), `CORS_ORIGINS=https://veridesk-sigma.vercel.app,http://localhost:3000`, `ENABLE_LIBREOFFICE_RUNTIME=false` on 512 MB free tier (`true` on 2 GB+ Docker hosts). Optional env overrides for production bank capital bases: `VERIDESK_BANK_NETWORTH_CR`, `VERIDESK_BANK_CAPITAL_RESERVES_CR`, `VERIDESK_BANK_CAPITAL_FUNDS_CR`, `VERIDESK_BOOKED_CME_CR`.
- **AUreka Finale AWS Serverless Stack (`infra/aws-ap-south-1-sam.yaml`):** `ap-south-1` (Mumbai), ARM64 Lambda + HTTP API Gateway, private AES256 S3 bucket (`BlockPublicAccess` all `true`, 7-day expiry), Secrets Manager/SSM refs, 7-day CloudWatch logs.
- **InfoSec Clean-Clone Hygiene:** Default bank capital values in `policy_rules_default.json` are tagged `DEFAULT_CASE_PACK_DEMO_CONFIG` (overridable via env vars); `sme_synthetic_fixture.json` uses round synthetic bank figures (`₹10,000 Cr` NW / `₹150 Cr` cap); `data_private/`, `crops_private/`, `backend/data/`, `*.db*`, `.env`, and `docs/ppt_screenshots/` are strictly gitignored and verified clean by `scripts/infosec_audit.py`.
- **Optional AI Flags:** External LLMs (`OPENROUTER_API_KEY` / `GROQ_API_KEY`) are disabled by default (`VERIDESK_ENABLE_LLM_NARRATIVE=0`, `VERIDESK_ENABLE_LLM_EXTRACTION=0`) and strictly enforced `PUBLIC`-only by `EgressGuard`.
