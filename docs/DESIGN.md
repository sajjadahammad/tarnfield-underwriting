# Design System — Tarnfield Commercial Insurance Workbench

## 1. Aesthetic Direction: _"Daylight Editorial Workbench"_

The visual identity blends three complementary qualities drawn from our reference aesthetics:

1. **Editorial Prestige & Calm Atmosphere** _(Home Vision)_ — High-contrast serif display headings, airy daylight-sky accents, crisp obsidian CTAs with subtle status dots, and dotted-grid workflow traces.
2. **Frosted 3-Pane Operational Clarity** _(Nixtio)_ — Soft sky-blue to warm champagne ambient shell backdrop framing frosted-glass outer panels, pure white inner work cards, warm honey-amber status pills, and an effortless inbox/thread/context-rail layout.
3. **Tactile Bento Hierarchy** _(Cognify)_ — Generous rounded card radii (`20px–24px`), clean pill navigation, scannable KPI bento tiles with circular icon badges, subtle trend indicators, and striped/segmented progress visuals for executive and compliance views.

**Guiding Principle:** Calm, daylight-lit institutional precision. **90% neutral white, frosted glass, and deep ink**, with warm amber, soft sage, muted rose, and sky-blue reserved strictly for semantic underwriting signals, source citations, and status badges.

---

## 2. Color Tokens & Surface Hierarchy

### Ambient Backdrop & Frosted Surfaces

| Token                | Value                                                                         | Usage                                                                          |
| -------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `--bg-ambient`       | `linear-gradient(115deg, #D9E8F6 0%, #EEF4F8 42%, #F6EFE0 78%, #EFE0BE 100%)` | Outer app shell canvas (soft daylight sky fading into warm champagne)          |
| `--bg-canvas-subtle` | `#F6F6F4`                                                                     | Alternate solid warm alabaster canvas for dense tables / print / audit exports |
| `--surface-glass`    | `rgba(255, 255, 255, 0.72)` + `backdrop-filter: blur(20px)`                   | Outer 3-pane panels, floating top nav pill container, inspector shells         |
| `--surface-card`     | `#FFFFFF`                                                                     | Inner work cards, inbox rows, SOV tables, PDF/source viewer, forms             |
| `--surface-subtle`   | `#F4F5F7`                                                                     | Inactive segmented tabs, hover tints, muted pill chips, input backgrounds      |
| `--surface-dotted`   | Radial dot grid (`1px` `#D4D8E0` every `16px` on `#FCFCFD`)                   | Agent pipeline trace strip & workflow status visualization                     |

### Borders & Hairlines

| Token             | Value                       | Usage                                           |
| ----------------- | --------------------------- | ----------------------------------------------- |
| `--border-glass`  | `rgba(255, 255, 255, 0.85)` | Outer specular rim on frosted glass containers  |
| `--border-subtle` | `rgba(15, 23, 42, 0.08)`    | Standard crisp hairline card & table borders    |
| `--border-strong` | `rgba(15, 23, 42, 0.16)`    | Active inputs, focused cards, secondary buttons |

### Ink & Text Scale

| Token             | Value     | Usage                                                      |
| ----------------- | --------- | ---------------------------------------------------------- |
| `--ink-primary`   | `#111318` | Primary headlines, figures, table values, obsidian buttons |
| `--ink-secondary` | `#4B5260` | Body copy, email bodies, rationale text                    |
| `--ink-muted`     | `#838B99` | Captions, timestamps, column headers, helper labels        |
| `--ink-inverse`   | `#FFFFFF` | Text on obsidian primary buttons & dark active pills       |

### Semantic Underwriting Status Palette

| Meaning                                                   | Background | Text      | Dot / Accent | Usage                                                                            |
| --------------------------------------------------------- | ---------- | --------- | ------------ | -------------------------------------------------------------------------------- |
| **In Appetite / Quote / Pass**                            | `#ECFDF3`  | `#166534` | `#22C55E`    | Quote recommendations, passed evals, synced policy status                        |
| **Refer / Incomplete / Pending** _(Signature Warm Amber)_ | `#FEF3C7`  | `#92400E` | `#F59E0B`    | Referral tier, missing info (40% incomplete), drafts awaiting assistant approval |
| **Decline / Exception / High Risk**                       | `#FEF2F2`  | `#991B1B` | `#EF4444`    | Out-of-appetite declines, appetite guide exceptions, cross-doc mismatches        |
| **Source Provenance / Citation**                          | `#E0F2FE`  | `#075985` | `#0EA5E9`    | Clickable extracted figure citations, active PDF/SOV highlight ring              |
| **Authority Tier: CUO / Senior**                          | `#F3E8FF`  | `#6B21A8` | `#9333EA`    | Elevated authority badges (`Senior UW $10M–$50M`, `CUO >$50M`)                   |

---

## 3. Typography System

Load via `next/font/google` in Next.js:

1. **Display / Editorial Serif — `Instrument Serif`**
   - Used for page titles (_"Underwriting Queue"_, _"Delmar Print Works"_, _"Audit Inspector"_), section titles, and hero executive numbers.
   - Weight: `400` (Regular), tight tracking `-0.025em`, crisp line-height `1.08–1.15`.
   - _Rule:_ Never use serif for dense tables, form labels, or buttons.

2. **Primary UI & Data Sans — `Plus Jakarta Sans`** _(or `Inter`)_
   - Used for all navigation, buttons, inbox rows, tables, badges, and body text.
   - **Mandatory `font-variant-numeric: tabular-nums`** (`tabular-nums` in Tailwind) on all TIV dollar figures, claim totals, effective dates, percentages, and SOV rows.

3. **Technical / Provenance Mono — `JetBrains Mono`**
   - Used for source citations (`SOV.xlsx · R14:F`, `ACORD_125.pdf · p.2`), Policy System IDs (`POL-2026-0412`), prompt versions (`v1.4`), and timestamps in audit logs.

### Type Scale

| Role                          | Font                     | Size                              | Weight  | Tracking                   |
| ----------------------------- | ------------------------ | --------------------------------- | ------- | -------------------------- |
| Page Title                    | Instrument Serif         | `32px–38px` (`2rem–2.375rem`)     | 400     | `-0.025em`                 |
| Dossier / Entity Title        | Instrument Serif         | `26px–30px` (`1.625rem–1.875rem`) | 400     | `-0.02em`                  |
| Bento KPI Figure              | Plus Jakarta Sans        | `32px–36px` (`2rem–2.25rem`)      | 600     | `-0.03em` (`tabular-nums`) |
| Card Title                    | Plus Jakarta Sans        | `15px–16px`                       | 600     | `-0.01em`                  |
| Body / Table Cell             | Plus Jakarta Sans        | `13px–14px`                       | 400–500 | `0`                        |
| Micro Label / Pill / Citation | Plus Jakarta Sans / Mono | `11px–12px`                       | 500–600 | `+0.01em`                  |

---

## 4. Radii, Spacing & Elevation

Every custom value is a named token in `src/app/globals.css`. Components use those names and Tailwind's own utilities, never bracket values. `npm run lint:ui` enforces this.

- **Outer Glass Shell Panels:** `glass` (`rounded-panel` 24px, `shadow-panel`), `p-4` or `p-5`
- **Inner Solid Cards & Bento Tiles:** `card` (`rounded-card` 18px, `shadow-card`), `p-4` or `p-5`
- **List Items / Nested Rows / Composer:** `rounded-item` (`14px`)
- **Buttons, Nav Tabs, Status Badges:** `rounded-full` (pills) or `rounded-control` (`12px`) (tactile soft rectangles)
- **Spacing Rhythm:** Base `4px` scale. Generous outer breathing room (`16px` gap between major glass columns) paired with tight, scannable density inside data tables (`py-2.5 px-3`).

---

## 5. Signature Component Recipes

### A. Floating Top Navigation Bar _(Nixtio + Cognify)_

- Full-width translucent header (`h-16 px-6`) over the ambient sky-to-champagne backdrop.
- **Left:** Minimal geometric monochrome Tarnfield mark + `Tarnfield` wordmark.
- **Center:** Frosted pill container (`bg-white/60 backdrop-blur-md p-1 rounded-full border border-white/80`) housing main views: `Inbox` · `Queue` · `Policy System` · `Audit & Evals`. Active tab uses crisp solid `#111318` (obsidian) or elevated `#FFFFFF` pill with soft shadow.
- **Right:**
  - Compact **Account Pill** (name and role), with change password and sign out
  - Primary **Obsidian CTA Pill**: `+ New Submission` (`bg-ink text-white rounded-full px-4 py-2 text-xs font-medium`)

### B. Signature Obsidian Buttons with Status Dot _(Home Vision)_

- **Primary Action:** `bg-ink hover:bg-ink-soft text-white rounded-control px-4 py-2.5 text-ui font-medium shadow-sm inline-flex items-center gap-2` with a subtle `5px` leading dot (`• Quote`, `• Approve & Send`, `• Sync to Policy System`).
- **Secondary Action:** `bg-white hover:bg-slate-50 text-ink border border-line-strong rounded-control px-4 py-2.5 text-ui font-medium shadow-control`.

### C. Bento KPI Cards _(Cognify + Nixtio)_

- Crisp white `rounded-card` tiles used in the Queue overview strip and Compliance/CUO summary:
  - Top row: Soft circular tinted icon badge (`36px`) + metric title on left, subtle circular `↗` drill-down button (`32px`) on right.
  - Middle: Oversized `tabular-nums` value (`$18.4M`, `42%`, `4.2 hrs`) paired with compact warm-amber or sage delta pill (`↓ 78% vs 3d avg`).
  - Bottom: Subtle context label or mini striped progress bar.

### D. Click-to-Source Provenance Chips _(Core Underwriter Trust Feature)_

- Every extracted field (Insured Value, Year Built, Construction Type, Claims Count, Effective Date) renders as an interactive value with a subtle mono source chip beside it (e.g., `SOV.xlsx · R14:F` or `LossRun.pdf · p.2`).
- Hovering shows a soft sky-blue tint (`bg-sky-50 border-sky-200 text-sky-900`); clicking locks the active state (`ring-2 ring-sky-400/50`) and immediately scrolls & highlights the exact cell or quoted passage in the right-hand Source Viewer pane.

### E. Dotted-Grid Agent Pipeline Strip _(Home Vision Workflows)_

- Compact horizontal trace bar inside the Submission Workbench & Audit Inspector on `--surface-dotted`:
  - `1. Extraction & SOV` → `2. Clearance API` → `3. Completeness` → `4. Appetite Triage`
  - Completed nodes show crisp white pills with green check; active/flagged nodes show obsidian or warm-amber pill; clicking any node opens its exact prompt version, model ID, latency, and tool calls.

### F. Broker Email Thread & Composer _(Nixtio)_

- Incoming broker emails appear in crisp white rounded cards (`rounded-2xl`) with attachment chips (`PDF`, `XLSX`).
- Agent-drafted missing-info emails appear with a warm amber `Pending Assistant Approval` pill, editable body, and obsidian `• Approve & Send` action.
- Sent messages render in Nixtio's crisp **obsidian dark message bubble** (`bg-ink text-white rounded-2xl`) aligned right, followed by a subtle secondary button `Simulate Broker Reply` on incomplete files.

### G. Sticky Human Decision Bar

- Anchored cleanly at the bottom of the Submission Workbench (for Underwriter / Senior UW / CUO roles):
  - Displays authority check (e.g., `TIV $18.4M · Requires Senior UW` — disables Quote if current role lacks authority, prompting `Refer to Senior UW`).
  - Explicit human decision controls: **Quote** | **Decline** | **Refer** + required rationale input (and mandatory structured override selector when disagreeing with the agent's recommendation).

### H. Loading States

- **Pixel loader:** nine small squares that light up in a scattered order, in the text colour. Use it for all work in progress (`src/components/ui/spinner.tsx`).
- **Agent activity:** the loader beside the current task in the present tense ("Searching the policy system"), with elapsed time. Finished tasks stay above it in quiet past tense ("Read the email and documents").
- **Page outlines:** grey blocks in the layout of the real page, so nothing jumps when it arrives.
- **Buttons:** the loader replaces the status dot, and the label says what is happening ("Sending").

---

## 6. View Layout Blueprints

1. **Intake Inbox _(3-Pane Nixtio Layout)_**
   - **Left (`300px` glass panel):** Filter tabs (`All` / `Incomplete` / `Pending Approval`), incoming submission cards with Broker, Policy Start Date, and warm amber `Missing Info` badges.
   - **Center (`flex-1`):** Selected submission's email thread, attachments, live dotted-grid Agent Pipeline Strip, and draft broker email composer (`Approve & Send` / `Simulate Broker Reply`).
   - **Right (`340px` glass panel):** Extracted quick summary, Clearance check result from Policy System API, and one-click `Sync to Policy System` / `Open Full Workbench`.

2. **Underwriting Queue _(Cognify Bento + Clean Table)_**
   - **Top:** 4 compact Bento KPI tiles (_Ready In-Appetite_, _Urgent Effective Dates_, _Avg Prep Time_, _Pending Referrals_).
   - **Main (`glass panel → solid white table`):** Prioritized table highlighting **Insured**, **Broker**, **Policy Start Date** _(urgency badge)_, **TIV & Authority Tier**, **Appetite Fit** (`Quote` / `Refer` / `Decline`), **Completeness**, and **Status**.

3. **Submission Workbench _(Split-Screen Dossier + Source Viewer)_**
   - **Top Header Card:** Insured Name (`Instrument Serif`), Broker, Policy Start Date, TIV & Authority badge, Policy System Record ID, and Agent Recommendation pill.
   - **Left Pane (`58%`):** Tabbed or stacked cards — _Triage & Appetite Citations_, _Extracted Fields & Multi-Location SOV Table_ (all values clickable!), _Discrepancies & Clearance_, _Broker Comms Thread_ — plus Sticky Human Decision Bar.
   - **Right Pane (`42%`, Sticky):** **Click-to-Source Document Viewer** showing the rendered PDF page or interactive Excel SOV table with the clicked field/row highlighted in sky blue.

4. **Governance, Audit & Policy System _(Compliance Lead + CUO View)_**
   - Clean pill sub-tabs:
     - **Random File Audit Inspector:** Pick any file → full immutable decision snapshot + `Export Audit Packet (JSON/Print)`.
     - **Agent Evals:** Pass/fail regression scorecard table across gold-standard submissions + live `Run Eval Suite` button.
     - **Change Approvals:** Versioned table of Appetite Guide (`v2.1 · 22-page PDF`) and Agent Prompts with `Draft → Approved` sign-off history.
     - **Policy System Ledger:** Live records stored/queried via `/api/policy-system/*`.

---

## 7. Guardrails (Do's & Don'ts)

- **DO** keep all tables, SOV grids, and PDF viewers on **solid `#FFFFFF`** so numbers are effortless to read all day.
- **DO** reserve the sky-to-champagne gradient strictly for the **outer shell background** so frosted panels float with depth.
- **DO** enforce `tabular-nums` on every financial figure, claim amount, and date.
- **DON'T** add neon gradients, heavy drop shadows, or dark-mode themes — commercial underwriting rooms expect calm, high-trust daylight clarity.
- **DON'T** turn the home screen into a passive chart wall; charts stay secondary to queues, SOV tables, citations, and decisions.
