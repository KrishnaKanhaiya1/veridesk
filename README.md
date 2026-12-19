# VeriDesk DCM — Policy-Gated, Deterministic IPO Note & Investment Working Workbench

> **Live Hosted Demo URL:** [https://veridesk-sigma.vercel.app](https://veridesk-sigma.vercel.app) *(Backend API: `https://veridesk-dcm-api.onrender.com` — allow ~30–50s on first wake-up if Render free tier is sleeping)*  
> **AUreka 2026 by AU Small Finance Bank · Problem Statement #2:** *AI-Powered IPO Note & Investment Working Automation*  
> **Decision-Support Boundary:** Humans review and approve every output. VeriDesk DCM never makes, approves, or executes an investment decision.

---

## Executive Architecture: AI-Driven Layer vs. Deterministic Banking Core

VeriDesk DCM isolates probabilistic AI capabilities behind a **Dual-Firewall Governance Architecture** so an LLM can neither leak bank-confidential capital limits nor fabricate or round a single financial numeral:

| Layer | Responsibility | Implementation & Guarantee |
|---|---|---|
| **AI-Driven Components** *(Bounded & Swappable)* | 1. Unstructured RHP/narrative field extraction fallback<br>2. Scanned price-band ad & policy OCR interpretation<br>3. Citation-bound IC narrative prose synthesis | Swappable OpenRouter / Groq / local LLM strictly bounded to **PUBLIC** filings (`EgressGuard` enforces `0` restricted bytes transmitted). Local on-box OCR handles scanned `T4` bank policy & `T2` vernacular ads. |
| **Deterministic Banking Core** *(100% Bank-Owned)* | 1. Indian/Devanagari & 6-state slot parser<br>2. 28-digit `decimal.Decimal` Valuation & Exposure DAG<br>3. 6-tier `ConflictEngine` & 4-state `PolicyEngine` (`HARD_BLOCK`)<br>4. Post-gen `NumericLinter` & LibreOffice Excel Parity<br>5. Trigger-locked SQLite WAL + SHA-256 Audit Ledger | Zero IEEE-754 `float` in financial math (`getcontext().prec = 28`), unrounded intermediate precision (`78.81x` P/E, `7.25x` OFS-safe P/B), physical Section 10 suppression on `HARD_BLOCK`, `0.0%` hallucination escape across 10 attacks, and append-only cryptographic audit chain. |

---

## Dual-Firewall Architecture

```mermaid
flowchart LR
    subgraph PUBLIC["PUBLIC ZONE (T1 RHP, T2 NSE/Rating/Ads, T3 Anchor, T5 Snapshot)"]
        PD["Public Filings & Custom Uploads"] --> LLM["Swappable AI Extractor & IC Narrative Composer (PUBLIC Only)"]
    end

    subgraph FIREWALL["DUAL GOVERNANCE FIREWALL"]
        FG1["Firewall 1: 6-State Slot Parser & NumericLinter (Zero Uncited Numerals)"]
        EG["Firewall 2: EgressGuard (Blocks INTERNAL/CONFIDENTIAL/RESTRICTED Egress)"]
    end

    subgraph VPC["LOCAL BANK VPC ZONE (T4 Policy & Sep-2026 CME)"]
        TD["T4 Bank Policy (13p Scanned) & CME (.pptx)"] --> OCR["On-Box OCR / Local Parser (0 B Egress)"]
        OCR --> DAG["28-Digit DecimalDAG + 6-Tier ConflictEngine"]
        FG1 --> DAG
        LLM -.->|"EgressGuard Checked"| EG
        EG -.->|"Blocks Non-PUBLIC"| TD
        DAG --> POL["4-State PolicyEngine & HARD_BLOCK Gate"]
        POL --> OUT["5-Tab XLSX (431+ Formulas) + 10-Sec DOCX + Exceptions + SHA-256 SQLite WAL"]
    end
```

---

## Verbatim Executed Benchmark & Controlled Offline Baselines

Executed via `backend/.venv/Scripts/python.exe -m backend.benchmarks.eval_benchmark` (`archive_present: true`):

> **`benchmark_scope`:** `Controlled deterministic benchmark suite (offline Tonbo + synthetic adversarial fixtures; not an unseen held-out IPO)`  
> **Baseline Clarification:** The `Simulated Rules-Only Regex` and `Simulated Unchecked LLM-RAG` baselines below are **controlled deterministic offline simulations** modeling standard regex and unchecked LLM-RAG failure modes over the exact same 15 extraction samples, 8 formula checks, 4 non-blocking conflict pairs, 10 NumericLinter hallucination attacks, and 2 uncertainty triggers—not live cloud LLM API calls.

| System Profile | Extraction Recall | Formula Parity | Hallucination Escape | Conflict False Positive | Unflagged Uncertainty |
|---|---|---|---|---|---|
| **Simulated Rules-Only Regex Baseline** *(offline simulation)* | `80.0%` (`12/15`) | `37.5%` (`3/8`) | `100.0%` (blocked `0/10`) | `100.0%` (`4/4`) | `100.0%` (`2/2`) |
| **Simulated Unchecked LLM-RAG Baseline** *(offline simulation)* | `80.0%` (`12/15`) | `37.5%` (`3/8`) | `100.0%` (blocked `0/10`) | `50.0%` (`2/4`) | `100.0%` (`2/2`) |
| **VeriDesk Hybrid Deterministic Core** *(live execution)* | **`100.0%`** (`15/15`) | **`100.0%`** (`8/8`) | **`0.0%`** (blocked `10/10`) | **`0.0%`** (`0/4`) | **`0.0%`** (`0/2`) |

### Verified Ground-Truth & Adversarial Telemetry (`eval_benchmark.py`)
- **Tonbo Mainboard Verification:** 554-page bookmark-less RHP auto-calibrated at `toc_page_offset = +5`; `fresh_issue_shares = NIL`, `net_proceeds_cr = NOT_APPLICABLE`, Gross Issue `₹852.18322 Cr`, Net Issue `₹852.09222 Cr` (`identity_drift_cr = 0.00000`), Post-Issue MCap `₹4,009.747 Cr` (`21.25%` free float), FY26 EPS `₹8.8824` -> Upper P/E **`78.81x`** / Lower P/E `74.87x`, EV `₹4,087.179 Cr`, EV/EBITDA `39.07x`, OFS-safe P/B **`7.25x`**, Q1 FY27 Stub P/E `NOT_APPLICABLE`, 3-period negative OCF alert, Anchor Book `43` rows (`36,48,013` sh, `₹255.36091 Cr`, `65.55%` domestic institutional), Mainboard 15% cap headroom `₹20.20 Cr` after `₹595 Cr` bid, 25x QIB allotment `₹23.80 Cr` (`0.59%` holding), 5% stop-loss `₹665.00`.
- **4 Manual Reference Traps Audited & Prevented:** `TRAP_01_PEER_RONW_COPYPASTE`, `TRAP_02_BOARD_DESIGNATION_SWAP`, `TRAP_03_PE_PROSE_DRIFT` (`78.83x` vs `78.81x`), `TRAP_04_XLSX_REF_AND_OFS_PB` (`#REF!` and OFS-in-Networth distortion).
- **Table-11 Adversarial Suite (`5/5` PASS):**
  - `ADV_01_MISSING_FY26_PAT`: `hard_block=true`, `chk3_status=MANUAL_REVIEW`, `9/10` non-conclusion sections populated.
  - `ADV_02_CONFLICT_VS_ROUNDING`: `ROUNDING_VARIANCE_INFO` (`4009.75` vs `4009.8`), `TRUNCATION_REVIEW` (`852.18` vs `852.1`), `BASIS_MISMATCH` (`14700` vs `13965`), `BLOCKING_CONFLICT` (`BSE` vs `BSE, NSE`).
  - `ADV_03_SCANNED_VERNACULAR`: Devanagari `१,२१,७४,०४६` -> `12174046`, Indian commas `2,55,36,09,100.00`, accounting negative `(₹177.37)` -> `-177.37`, `Nil` -> `NIL`.
  - `ADV_04_AMENDED_PRICE_BAND_750`: Gross `913.05345 Cr`, MCap `4296.1575 Cr`, Upper P/E `84.44x`, Stop-Loss `₹712.50`.
  - `ADV_05_POLICY_BREACH_700CR`: `LIM_MAINBOARD_15` flips `FAIL` (`headroom=-84.80 Cr`), `hard_block=true`.
- **Synthetic SME Generalization (`Precision Aero Components SME Limited`):** `gross_fresh_cr = 45.00`, `market_maker_cr = 2.25`, `post_issue_mcap_cr = 165.00`, `LIM_SME_1_5 = PASS` (`headroom = ₹279.40 Cr`), zero hardcoded Tonbo leakage across Excel/Word.
- **Security & Tamper-Resistance:** `egress_guard_blocked_external = true`, `sqlite_update_trigger_blocked = true`, `sqlite_delete_trigger_blocked = true`, `sha256_chain_valid = true`, `numeric_linter_10_attacks = 10/10` (`0.0%` escape rate).

---

## 4-Tier Enterprise Capability Maturity

| Tier | Scope Delivered in VeriDesk DCM |
|---|---|
| **Tier 1: MVP** | End-to-end RHP + Anchor + Rating + Policy/CME ingestion, 6-state slot typing (`Nil` / `NA` / `NOT_FOUND` / `REDACTED` / `CONFLICT`), 28-digit `DecimalDAG`, 5-tab `.xlsx` & 10-section `.docx` export. |
| **Tier 2: Advanced Prototype** | Bookmark-less `RHPTocRouter` auto-calibrating `+5` folio offset, Devanagari/lakh-crore parser, 6-tier `ConflictEngine` (rounding vs truncation vs basis vs blocking), `EgressGuard` + RBAC role masking (`IC_APPROVER` / `ANALYST` / `AUDITOR`), high-DPI PDF visual evidence crop drawer (`1x/1.5x/2x`). |
| **Tier 3: Differentiated Intelligence** | Live What-If Bid & Price-Band Simulator (`HeadroomGauge`, 25x–200x TREPS/FD ROE table), post-gen `NumericLinter` playground with offset highlighting, physical `HARD_BLOCK` suppression of Section 10, automated catching of 4 real analyst spreadsheet/DOCX traps, SME + custom deal pack generalization. |
| **Tier 4: Enterprise-Ready** | Headless LibreOffice formula parity (`<= 1e-9` drift, `0` errors), trigger-locked SQLite WAL + SHA-256 hash chain, `ModelAndAPIRegistry`, Docker + Compose + Vercel + Render configs, AWS `ap-south-1` SAM template, strict pre-push InfoSec audit, and clean-clone cloud compatibility. |

---

## 90-Second Judge Demo Guide (5 Checkpoints)

Click **`90s Judge Walkthrough`** in the top-right header (or step through the 5 tabs directly):

1. **Tab 2 (`Cited Facts & Crops`) — Table Validation & Visual Crop Verifier:** Filter by `CRITICAL` or `NIL / NOT_APPLICABLE` (`fresh_issue_shares = NIL`), click `fy26_pat_cr` to slide open `EvidenceCropDrawer` with `Folio 89 / PDF p.94` bounding-box crop and `1x / 1.5x / 2x` zoom.
2. **Tab 3 (`Analytics & Policy`) — Valuation DAG & What-If Simulator:** Inspect the Q1 FY27 loss bar, 43-row Anchor Donut (`65.55%` domestic institutional), and drag **`Upper Price Band`** to `₹750` (live recompute to `84.44x` P/E & `₹712.50` stop-loss).
3. **Tab 3 (`Analytics & Policy`) — Policy Limit Breach (15% Cap):** Click **`Breach Cap (₹700 Cr)`** to push utilization past `100%`, flipping `LIM_MAINBOARD_15` to `FAIL` and triggering deal-level `HARD_BLOCK`.
4. **Tab 4 (`Conflicts & Override`) — Non-Silent Conflict & `HARD_BLOCK` Theater:** Switch to **`Adversarial HARD_BLOCK`** (or click **`Inject Adversarial Conflict`**) to view side-by-side tier candidates and missing-slot override gates; commit resolution with mandatory rationale to unlock `HARD_BLOCK` and bump `calc_version`.
5. **Tab 5 (`Deliverables & Audit`) — Linter, Artifacts & SHA-256 Seal:** Click **`Inject Hallucination (₹855 Cr & 78.83x)`** in the `NumericLinter` Playground to see inline token interception, download the 4 deliverables (`.xlsx`, `.docx`, Exceptions, Audit Trail), click **`Verify Cryptographic Chain`**, and inspect the live `5/5` Adversarial + Offline Baseline Scorecard.

---

## Local Run Commands

### Option A: One-Command Docker Compose
```bash
docker compose up --build
```
- Frontend UI: `http://localhost:3000`
- FastAPI Docs & Health: `http://localhost:8000/docs` · `http://localhost:8000/api/health`

### Option B: Local Development (Backend + Frontend)
```bash
# 1. Backend (Windows PowerShell)
backend\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000

# 2. Frontend (separate terminal)
cd frontend
npm ci
npm run dev
```

### Verification Suite
```bash
backend\.venv\Scripts\python.exe scripts/infosec_audit.py
backend\.venv\Scripts\python.exe scripts/smoke_e2e.py
```

---

## Cloud Deployment (Vercel + Render + AWS `ap-south-1`)

- **Frontend (Vercel):** Set Root Directory to `frontend/`, framework `Next.js` (`frontend/vercel.json` included), and env var `NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com`.
- **Backend (Render via `render.yaml`):** Deploys `backend/Dockerfile` (`healthCheckPath: /api/health`) using public tracked fallback crops (`backend/static/crops_public/`) with zero private bank files. Set `CORS_ORIGINS=https://<your-vercel-app>.vercel.app,http://localhost:3000` and `ENABLE_LIBREOFFICE_RUNTIME=false` on 512 MB free-tier containers (`true` on 2 GB+ Docker hosts / Railway / HF Spaces).
- **AUreka Finale AWS Serverless Stack (`infra/aws-ap-south-1-sam.yaml`):** Constrained strictly to **`ap-south-1` (Mumbai)** using ARM64 Lambda (`1024 MB`, `30s` timeout), HTTP API Gateway, private AES256 S3 bucket (`BlockPublicAccess` all `true`, 7-day lifecycle expiry), Secrets Manager/SSM refs, 7-day CloudWatch retention, and `Owner=KrishnaKanhaiya` / `Project=VeriDesk-DCM` tags (zero NAT Gateway, EKS, OpenSearch, or EC2/GPU).

---

## Known Limitations, Model/API Registry & Security Controls

- **Public vs. Local Privacy Boundary:** External LLMs (`OPENROUTER_API_KEY` / `GROQ_API_KEY`) are **disabled by default** (`VERIDESK_ENABLE_LLM_NARRATIVE=0`) and strictly gated by `EgressGuard` (`PUBLIC` filings only). Restricted bank files (`data_private/`, `crops_private/`, `backend/data/`, `*.db*`, `docs/ppt_screenshots/`) are gitignored and excluded from Docker/cloud builds.
- **T5 Market Data & Rating Licensing:** T5 grey-market indicators require UTC timestamps and carry mandatory non-reliance caveats excluded from policy suitability; Crisil ratings default to `CONDITIONAL` unless licensing clearance is attested.
- **Runtime Trade-Offs:** On 512 MB RAM containers (`ENABLE_LIBREOFFICE_RUNTIME=false`), Excel exports still generate all 5 tabs and 431+ whitelisted formulas (`fullCalcOnLoad=True`), while headless LibreOffice parity recalculation reports `SKIPPED_RUNTIME_DISABLED`.
- **Registry Manifest:** Full component metadata (`LIB_DECIMAL`, `LIB_PDFPLUMBER`, `LIB_OFFICE_IO`, `OCR_ONBOX`, `LLM_PUBLIC_NARRATIVE`, datasets) is served live via `GET /api/governance/model-registry` and embedded in every `Audit_Trail` export.
