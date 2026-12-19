# VeriDesk DCM — Editorial Design System (`docs/DESIGN.md`)

## 1. Aesthetic Direction — *Financial Times × Linear Editorial Desk*

VeriDesk DCM is an institutional IPO due diligence and Investment Committee operating desk for AU Small Finance Bank's ECM & Treasury teams. The interface rejects neon fintech clichés, purple/cyan gradients, glowing box-shadows, and nested SaaS card walls in favor of a calm, authoritative editorial workspace anchored by matte ink, warm bone typography, burnished brass accents, and crisp `1px` architectural hairlines.

- **Default Theme:** Warm Matte Ink (`#0A0B0E`)
- **Alternate Theme:** Executive Paper Light (`#F8F7F4`) via 1-click toggle
- **Primary Mode:** Operate & Read (high scanability, exact numeric clarity, calm verification states)

## 2. Core Palette Tokens

### Dark — Warm Matte Ink (Default)
| Token | Value | Role |
|---|---|---|
| `--vd-canvas` | `#0A0B0E` | Primary page ground (no decorative grid lines) |
| `--vd-surface` | `#12141A` | Subtle tonal elevation for split panes, modals, and tables |
| `--vd-surface-hover` | `#181B23` | Active row, hover row, and selected item fill |
| `--vd-hairline` | `rgba(242, 240, 234, 0.09)` | Single-pixel structural dividers |
| `--vd-hairline-strong` | `rgba(242, 240, 234, 0.18)` | Focused input rings and active rule borders |
| `--vd-ink` | `#F2F0EA` | Warm Bone primary copy and primary CTA fill |
| `--vd-ink-2` | `#9EA3AE` | Secondary prose, table labels, and metadata (~7.8:1 AA/AAA) |
| `--vd-ink-muted` | `#7D8494` | Muted captions and hints (~5.1:1 on canvas, ~4.6:1 on surface) |
| `--vd-brass` | `#C99A5B` | Single institutional accent (focus rings, active underline, PAT line) |
| `--vd-sage` | `#3F9E72` | Verified / pass / positive state |
| `--vd-ochre` | `#C9923B` | Conditional / manual review / caution state |
| `--vd-vermilion` | `#D94B57` | Hard block / limit breach / loss stub / hallucination token |

### Light — Executive Paper
| Token | Value | Role |
|---|---|---|
| `--vd-canvas` | `#F8F7F4` | Warm archival paper ground |
| `--vd-surface` | `#FFFFFF` | Elevated sheet surface |
| `--vd-surface-hover` | `#F1EFE9` | Hover and active row fill |
| `--vd-hairline` | `rgba(20, 22, 27, 0.10)` | Single-pixel structural rules |
| `--vd-ink` | `#14161B` | Primary ink and primary CTA fill |
| `--vd-ink-2` | `#434957` | Secondary prose |
| `--vd-ink-muted` | `#5B6372` | Muted metadata (~5.7:1 AA) |
| `--vd-brass` | `#9B6F33` | Accessible darkened brass for paper ground |

## 3. Typography (`next/font/google`)

| Role | Face | Weights / Size | Usage Rules |
|---|---|---|---|
| Deal headline only | `Instrument Serif` | `400`, `32px–38px`, leading `1.08` | Issuer legal name in deal header only; no italicizing/coloring one word |
| UI, tables, charts, KPIs | `IBM Plex Sans` | `400 / 500 / 600`, `12px–14px` body, tabular figures | Normal tracking, sentence case labels, `font-variant-numeric: tabular-nums` |
| Hashes, formulas, folios | `IBM Plex Mono` | `400 / 500`, `12px` | Strictly SHA-256 digests, Excel formulas, slot IDs, and PDF folio coordinates |

## 4. Layout & Wireframes (All 5 Tabs)

Max workspace width: `1360px` (`px-6`). Unboxed editorial hierarchy with `1px` hairlines (`border-b`, `divide-x`, `divide-y`). Zero nested bordered cards and zero colored side-tab borders (`border-l-2` / `border-l-4` on cards/rows).

### Shared Shell (Top Bar + Editorial Deal Header + Underline Nav)
```
┌────────────────────────────────────────────────────────────────────────────┐
│ [V] VeriDesk  Tonbo · Precision Aero · Adversarial · Upload   [Search ^K]  │  h-14 sticky
│                                       IC · Analyst · Auditor  [Blocked] ◐  │
├────────────────────────────────────────────────────────────────────────────┤
│ Tonbo Imaging India Limited            ₹852.09 Cr │ ₹4,009.75 Cr │ ₹20.20  │  4 unboxed
│ Mainboard · 100% OFS · SEBI Reg 6(1)   Net issue  │ Market cap   │ Headroom│  focal stats
│ · Human sign-off required              (431 live Excel formulas)           │  (divide-x)
├────────────────────────────────────────────────────────────────────────────┤
│ 01 Ingestion   02 Evidence X-Ray   03 Valuation   04 Conflicts   05 IC     │  brass 1.5px
│ ────────────────────                                     7/7 · 0B egress   │  underline
└────────────────────────────────────────────────────────────────────────────┘
```

### Tab 1 — Ingestion & Firewall Blueprint
```
┌────────────────────────────────────────────────────────────────────────────┐
│ Dual-Firewall Blueprint (Minimal SVG vector schematic, live packet pulse)  │
│  [Public filings] ──► [AI extraction] ──‖ EgressGuard ‖── [Local VPC DAG]  │
│                                         [Simulate restricted egress]       │
├────────────────────────────────────────┬───────────────────────────────────┤
│ Multi-file dropzone (Reg 6(1)/6(2))    │ Model & API registry trigger      │
│ Confidentiality toggle + Sample JSON   │ Zone notes & TOC offset readout   │
├────────────────────────────────────────┴───────────────────────────────────┤
│ Document registry (frameless hairline table: Tier · File · Conf · SHA-256) │
└────────────────────────────────────────────────────────────────────────────┘
```

### Tab 2 — Unified Split-Pane Evidence X-Ray Studio
```
┌───────────────────────────────────────────────┬────────────────────────────┐
│ High 66 / Med 0 / Review 0  [thin bar]        │ FY26 Profit After Tax      │
│ [Filter slots, folio, source...] [chips]      │ Folio 89 · PDF p.94 · T1   │
│ ───────────────────────────────────────────── │ ┌────────────────────────┐ │
│ • Issuer legal name        VALUE  Tonbo...    │ │ Archival folio PNG     │ │
│ • Fresh issue shares       NIL    NIL         │ │ 1x  1.5x  2x  [Expand] │ │
│ • FY26 PAT  (selected)     VALUE  50.880 Cr   │ └────────────────────────┘ │
│ • ...                                         │ Raw token → Decimal(28)    │
└───────────────────────────────────────────────┴────────────────────────────┘
```

### Tab 3 — Editorial Valuation Cockpit & Hairline Policy Ledger
```
┌───────────────────────────────────────────────┬────────────────────────────┐
│ Restated Financial Trajectory (₹ Cr)          │ Anchor Allocation          │
│ Bone Rev · Steel EBITDA · Brass PAT ·         │ Thin-ring donut (76%/88%)  │
│ Vermilion Q1 FY27 loss stub (-₹17.74 Cr)      │ ₹255.36 Cr centered        │
│ FY24 +₹78.3 · FY25 −₹136.1 · FY26 −₹63.2      │ Inspect 43 investors       │
├───────────────────────────────────────────────┴────────────────────────────┤
│ Proposed bid / Upper band / GMP sliders   │  99.31%   Calibrated Ruler     │
│ Ochre non-reliance note                   │  0%   50%   85%   100% Limit   │
│ [Commit simulation]  Base · Breach · 750  │  4 hairline sub-metrics        │
│ ────────────────────────────────────────────────────────────────────────── │
│ 25x–200x QIB sensitivity (clean hairline table)                            │
├───────────────────────────────────────────────┬────────────────────────────┤
│ 13 Policy & regulatory checks (expandable)    │ Manual error autopsy       │
│ • status dot · rule · actual vs limit · v     │ strikethrough → verified   │
├───────────────────────────────────────────────┴────────────────────────────┤
│ Peer comparison (Folio 141, NA mono span, RoNW basis caption)              │
│ Tabbed DecimalDAG formula ledger (hairline rows, expandable lineage)       │
└────────────────────────────────────────────────────────────────────────────┘
```

### Tab 4 — Calm Incident-Style Conflict Resolution
```
┌────────────────────────────────────────────────────────────────────────────┐
│ Open blockers: 1                      [Inject adversarial conflict]        │
├────────────────────────────────────────────────────────────────────────────┤
│ cme_exposure_cr · Definition variance · Blocking · Raw immutable           │
│ ┌────────────────────────────────────┬───────────────────────────────────┐ │
│ │ ( ) T4 · Booked CME: ₹902.71 Cr    │ (•) T6 · Pipeline: ₹2,345.66 Cr   │ │
│ └────────────────────────────────────┴───────────────────────────────────┘ │
│ Rationale input + Reviewer + [Resolve & unlock]                            │
└────────────────────────────────────────────────────────────────────────────┘
```

### Tab 5 — Unified 3-Column Editorial IC Studio & 7-Weight Rubric
```
┌────────────────────────────────────────────────────────────────────────────┐
│ Exports: IPO_Working.xlsx · IC_Note.docx · Exception_Report · Audit_Trail  │
├──────────┬─────────────────────────────────────┬───────────────────────────┤
│ 01 Exec  │ 01. Executive summary               │ NumericLinter playground  │
│ 02 Co.   │ Linter passed · 4 facts · 4 calcs   │ [Drift] [Bare-int] [Pass] │
│ ...      │ Prose with clean inline citations   │ inline vermilion marks    │
│ 10 Rec.  │ (Sec 10 vermilion blocked plate     │ ───────────────────────── │
│          │  when hard_block is active)         │ SHA-256 chain verifier    │
├──────────┴─────────────────────────────────────┴───────────────────────────┤
│ Official AUreka PS #2 rubric (7 exact weights summing to 100%)             │
│ Executed 5/5 adversarial & 12/12 linter proofs                             │
│ Baseline comparison table (Naive Regex Float vs VeriDesk Hybrid Core)      │
└────────────────────────────────────────────────────────────────────────────┘
```

## 5. Anti-Slop Design Laws & Motion Contract
1. **Zero AI color tells:** No indigo, purple, violet, or cyan gradients; no neon box shadows or glows; no decorative grid-line page background.
2. **Zero nested cards & zero side-tab bars:** Separate content with whitespace and `1px` hairlines (`divide-x` / `divide-y` / `border-b`); encode state with subtle `6px` circular dots (`#3F9E72`, `#C9923B`, `#D94B57`).
3. **Plain active-voice sentence case:** Avoid ALL-CAPS eyebrow labels and developer jargon (`"Commit simulation"` → `"Simulation committed"`, `"Resolve conflict"` → `"Conflict resolved"`).
4. **Restrained motion:** Use `cubic-bezier(0.22, 1, 0.36, 1)` on `transform` and `opacity` only (zero `transition-all`, zero bounce springs). Respect `prefers-reduced-motion`.
5. **Two-Pass Self-Check:** Compared against the prior kinetic-obsidian UI, removing all indigo/violet gradients, boxed KPI cards, 24/32-segment glowing LED bars, and side-tab borders yields a distinct editorial financial desk identity grounded specifically in IPO underwriting memos and institutional print research.
