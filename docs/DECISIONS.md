# Architecture & Product Decisions Log

This document records the technical, product, agent, and compliance decisions made for **Tarnfield Commercial Insurance — Submission Intake & Underwriting Triage**.

---

## 1. Tech Stack Decisions

| Layer                | Decision                                                                                                                | Rationale                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Framework**        | **Next.js (App Router) + TypeScript** _(Path A: single-repo full-stack)_                                                | Fastest path to ship an enterprise-grade workbench in 3 days with a single Vercel deployment that stays stable for 14+ days.                                                                                                                                                                                                                                                                                                                 |
| **UI & Tables**      | **Tailwind CSS + shadcn/ui + TanStack Table**                                                                           | Clean, scannable underwriting queues, split-screen source verification, and audit views.                                                                                                                                                                                                                                                                                                                                                     |
| **Agent Runtime**    | **Vercel AI SDK (`ai`) + Zod** _(chosen over Pi harness & LangChain)_                                                   | Native Next.js streaming, strict Zod structured outputs for mandatory source provenance, typed tool calling, and `onStepFinish` callbacks for automatic audit logging. Chosen over **Pi (`pi-ai` / `pi-agent-core`)** because Pi is optimized for CLI/coding loops rather than serverless structured web extraction, and over **LangChain** to avoid opaque abstractions and boilerplate that are harder to debug and explain to Compliance. |
| **Document Parsing** | **`xlsx` (SheetJS)** for Excel/CSV SOVs; **`pdfjs-dist` / `pdf-parse` + `react-pdf`** for PDFs                          | Preserves exact `file + page/sheet + row/cell + quoted snippet` coordinates so underwriters can click any extracted figure to verify its origin.                                                                                                                                                                                                                                                                                             |
| **Database & ORM**   | **PostgreSQL (Neon or Supabase) + Drizzle ORM**                                                                         | Relational schema fits immutable decision audit logs, versioned appetite guides, prompt approvals, and the stand-in policy system API.                                                                                                                                                                                                                                                                                                       |
| **Hosting**          | **Vercel**                                                                                                              | Zero-drama public URL for reviewers and 14-day uptime requirement.                                                                                                                                                                                                                                                                                                                                                                           |
| **LLM Provider**     | Set by `LLM_PROVIDER`: Anthropic (default), OpenAI, Google, Mistral or a local model. People can also use their own key | Swappable via Vercel AI SDK; every run logs `model_id`, `prompt_version`, `appetite_guide_version`, `tool_calls`, and `token_usage`.                                                                                                                                                                                                                                                                                                         |

---

## 2. Agent Architecture Decisions

We will implement **4 real, inspectable TypeScript agents** in an explicit pipeline (no black-box orchestration):

1. **Extraction & SOV Agent**
   - Parses incoming application forms, covering notes, claims history (loss runs), and multi-location property Schedules of Values (SOVs).
   - Outputs strict Zod-validated fields with **mandatory click-to-source provenance** (`document_name`, `page_or_sheet`, `row_or_cell`, `exact_quote`, `confidence`).
   - Flags cross-document discrepancies (e.g., SOV total insured value vs. application form total).
   - _Directly addresses:_ 45-minute average keying time, half-day large SOV bottleneck, and why underwriters abandoned last year's extraction tool.

2. **Clearance & Policy Sync Agent**
   - Integrates with our **Stand-in Policy System REST API** (`GET` read + `POST` create endpoints).
   - Searches existing accounts/submissions to flag renewals, existing insureds, or competing-broker duplicates.
   - Syncs verified submission records into the policy system without manual double-keying.

3. **Completeness & Broker Comms Agent**
   - Validates mandatory underwriting fields across documents (handling the ~40% incomplete submission rate).
   - Drafts a concise, tailored broker missing-information email listing exact missing fields/locations/documents.
   - **Hard Human-in-the-Loop Gate:** Drafts enter `Pending Assistant Approval` and are **never sent automatically**—an underwriting assistant must review, optionally edit, and approve before sending.

4. **Appetite & Triage Agent**
   - Evaluates the submission against the **versioned 22-page Appetite Guide** (accepted/excluded industries, building types, states, referral triggers), **loss-history rules**, and **TIV Authority Matrix**:
     - Underwriter: up to **$10M TIV**
     - Senior Underwriter: **$10M – $50M TIV**
     - Chief Underwriting Officer (CUO): **> $50M TIV**
     - **Any appetite guide exception → Refer**
   - Outputs a recommendation (`Quote`, `Decline`, or `Refer`), required authority level, and exact appetite guide section citations.
   - **Hard Human-in-the-Loop Gate:** Every final `Quote`, `Decline`, or `Refer` decision is made exclusively by a human underwriter (never auto-decided by an agent).

---

## 3. Product & UX Decisions

- **Real Sign-In with Better Auth** _(replaces the planned role switcher)_**:** Email and password, with accounts and sessions in our own Postgres. The role comes from the account, so authority limits and audit names cannot be chosen by the person using the app. One demo account per role keeps every workflow easy to inspect.
- **Click-to-Source Provenance Everywhere:** Clicking any extracted figure highlights/opens the exact source PDF page or SOV spreadsheet row & cell beside the underwriting summary.
- **Underwriter Queue Prioritization:** Prominently display **Policy Start Date** (with urgency indicator), **Broker**, **Appetite Fit**, and **TIV / Authority Tier** so underwriters focus on winnable in-appetite business first.
- **No Vector DB / RAG Over-Engineering:** The 22-page Appetite Guide is stored as a structured, section-indexed, versioned document (with a real downloadable 22-page sample PDF) passed cleanly into the Triage Agent for 100% deterministic clause citations.
- **Built-in Stand-in Systems:**
  - **Stand-in Shared Submissions Inbox & Outbox (No Real Gmail/SMTP):**
    - Pre-loaded with 6–8 realistic broker submission emails (real PDF + Excel SOV attachments) plus a **"New Incoming Email / Upload"** drawer so reviewers can test live without external email setup.
    - Per-submission **Email Thread** showing incoming broker email → agent-drafted missing-info request (`Pending Assistant Approval` → `Approved & Sent`) → broker follow-up reply.
    - **1-click "Simulate Broker Reply"** on incomplete files to demonstrate automatic follow-up matching and re-triage end-to-end.
    - Backed by a clean **`POST /api/inbox/receive`** webhook endpoint (sender, subject, body, attachments) so Tarnfield's real production mailbox (Microsoft Graph / Postmark / SendGrid inbound) plugs in with zero app changes.
    - _Why skip real SMTP/Gmail/Resend for the demo:_ Brief explicitly requests stand-ins for client systems; avoids OAuth token expiry, sandbox recipient limits, and spam/SPF/DKIM failures during the 14-day review window, while keeping reviewers 100% self-contained in the browser.
  - **Stand-in Policy System:** Real REST API (`/api/policy-system/*`) + dedicated Policy System Ledger tab proving records are created and read via API.

---

## 4. Compliance & Governance Decisions

Directly answers the Compliance Lead's three stated questions:

1. **How are agents tested?**
   - Built-in **Agent Eval Suite** runnable from the UI/CLI against gold-standard sample submissions, reporting extraction accuracy, provenance completeness, authority routing accuracy, and triage pass/fail results per prompt/model version.
2. **Who approves changes?**
   - **Version & Change Control Log** for Appetite Guide updates and agent prompt revisions (`Draft → Reviewed → Approved & Active`) recording approver role, timestamp, and diff summary.
3. **How is any decision explained (Random File Audit)?**
   - **Audit Inspector & Exportable Regulator Packet** replacing free-text notes: immutable point-in-time snapshot of source documents, extracted data + citations, appetite guide & agent versions used, agent recommendation + reasoning, human decision maker, timestamp, and structured + free-text rationale (mandatory override reason when disagreeing with the agent).

---

## 5. Planned Domain Assumptions (To Finalize in Code & Final README)

These items were intentionally left open by Dana Whitfield and will be clearly documented:

1. **Loss-History Triggers:** ≥3 claims in 5 years, any single incurred loss >$250K, or 5-year loss ratio >50% triggers `Refer` (or `Decline` if combined with excluded hazards).
2. **Underwriter Assignment (14 Underwriters):** Route first by authority tier (UW ≤$10M, Senior UW $10M–$50M, CUO >$50M), then by industry/region specialty and lowest active queue count.
3. **Assistant → Underwriter Handoff:** Assistants verify flagged/low-confidence extractions, approve broker missing-info emails, and push verified data to the policy system; complete or escalated submissions move into the underwriter's `Ready for Decision` queue.
4. **Clearance & Duplicate Broker Submissions:** Query the Policy System read API by normalized insured name + state/address to flag existing accounts or competing-broker submissions (`First-in-Broker` clearance warning).
5. **Broker Follow-Up Email Matching:** Match incoming follow-up replies via submission reference ID or `(broker + insured name)` to attach new documents and automatically re-run completeness and triage checks.
6. **Retention & Override Logging:** 7-year immutable audit log retention policy; mandatory structured override category + written justification whenever a human underwriter overrides the agent's recommendation.
