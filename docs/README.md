# Tarnfield Commercial Insurance — Submission Intake & Underwriting Triage

**Challenge:** Lyzr Client Brief  
**Client:** Tarnfield Commercial Insurance _(fictional)_  
**Business:** Property and general liability insurance for mid-sized US businesses, sold through independent brokers  
**Client Contact:** Dana Whitfield, Head of Underwriting Operations  
**Presentation Audience:** Chief Underwriting Officer (CUO), Compliance Lead, and 2 Underwriters

---

## Brief Summary

### Current Process

- Brokers email ~**1,200 new submissions/month** to a shared inbox (application form, schedule of locations and values / SOV, claims history / loss runs, and covering note as PDFs and spreadsheets).
- **9 underwriting assistants** read each submission, key details into the policy system, check it against the appetite guide, and follow up with brokers for missing information.
- **14 underwriters** decide whether to **Quote**, **Decline**, or **Refer** to higher authority.
- Average time to first response is **3 working days**, while brokers routinely send the same business to multiple competing insurers.

### Core Requirements

1. **Real AI agents** that prepare each submission for an underwriter's decision.
2. **Daily-use product** for both underwriting assistants and underwriters, working alongside the existing policy system.
3. **Human-in-the-loop decisions** — a person makes every decision to quote, decline, or refer.
4. **Full audit record** for any submission: information used, recommendation, who decided, and why (for regulators and internal audit).

---

## Client Discovery Q&A (Dana Whitfield)

Below are the exact 5 questions asked during client discovery and Dana Whitfield's verbatim answers.

### Question 1 — Appetite Guide, Authority Matrix & Routing

**Asked:**

> Could you walk me through your appetite guide and referral rules—what classes, geographies, insured values, or loss-history red flags make a submission a decline vs. a referral to higher authority, and how are files assigned among the 14 underwriters?

**Client Answer:**

> Our guide is a 22-page PDF covering accepted industries, building types and states, and what must be referred; please write your own version for the demo. Underwriters can quote to $10 million total insured value, seniors to $50 million, then the Chief Underwriting Officer. Any guide exception is referred. I don't have loss-history triggers or file assignment details; what would you assume?

---

### Question 2 — Bottlenecks & Broker Follow-Up Boundaries

**Asked:**

> Where do the 9 underwriting assistants lose the most time in the 3-day turnaround, and how should missing-information requests to brokers work—can agents send them automatically, or must an assistant review and send every broker email?

**Client Answer:**

> I don't have a breakdown of the three days, but keying averages an estimated 45 minutes per submission, and large property schedules can take half a day. About four in ten arrive incomplete. Assistants write those broker requests today, and to start with, a person should approve anything sent to a broker. How would you propose handling that?

---

### Question 3 — Existing Policy System & Intake Edge Cases

**Asked:**

> On the existing policy system side, does it have an API we can integrate with to create submissions and check for existing accounts, or is it legacy software without one? Also, how do you currently deal with competing brokers submitting the same insured or follow-up emails coming in with missing docs?

**Client Answer:**

> Yes, the policy system has an API that can create and read records. I can't confirm exactly how it would support checking for existing accounts. I also don't have details on how we handle competing brokers submitting the same insured, or how follow-up emails with missing documents are matched to a file. What would you assume for those?

---

### Question 4 — Compliance, Audit Trail & Governance

**Asked:**

> Since your compliance lead will be in our presentation, what are their biggest concerns around using agents here, and what specific details do regulators and internal audit require in the decision record, like retention, traceability, or how overrides are logged?

**Client Answer:**

> Compliance will ask how the agents are tested, who approves changes and how a decision can be explained. Reviewers pick files at random and ask what information we had and why we decided; today that is free-text notes in the policy system. I don't have specific regulatory, retention or override-logging requirements. What would you assume for those?

---

### Question 5 — Underwriter & CUO Priorities, Skepticism & Handoff

**Asked:**

> What about the two underwriters and the Chief Underwriting Officer in the room? What are they most skeptical about or hoping to see, and what does a good day-to-day handoff look like for an underwriter reviewing a prepared file?

**Client Answer:**

> I don't have their individual views. Underwriters dropped an extraction tool we trialled last year because they couldn't see where figures came from. They'd also like to see policy start date and broker, and success means time spent on business we want to write. I have no defined handoff; what would you assume?

---

## Key Constraints & Design Takeaways

1. **Authority Matrix (Hard Rule):**
   - Standard Underwriter: up to **$10M TIV**
   - Senior Underwriter: **$10M – $50M TIV**
   - Chief Underwriting Officer (CUO): **> $50M TIV**
   - **Any appetite guide exception must be referred.**
2. **Appetite Guide:** Model a realistic version of the 22-page PDF covering accepted/excluded industries, building/construction types, states, and referral criteria.
3. **Biggest Operational Leverage:**
   - Keying averages **45 min/submission** (~900 hrs/month across 1,200 submissions); **large property schedules (SOVs) take half a day**.
   - **40% of submissions arrive incomplete** (~480/month).
   - **Human approval required** before sending any missing-info email to a broker (agents draft, assistants review/edit/approve & send).
4. **Policy System Integration:** Stand-in policy system exposes a **create + read API** that the product integrates with directly.
5. **Source Provenance (Critical for Underwriter Adoption):** Last year's extraction tool was abandoned because underwriters couldn't verify where numbers came from. Every extracted value must link back to its exact source document, page/sheet/row, and snippet.
6. **Underwriter Queue UX & Success Metric:** Prominently display **Policy Start Date** and **Broker**. Optimize the workflow so underwriters spend time on **business Tarnfield wants to write**.
7. **Compliance Readiness (3 Mandatory Answers):**
   - **How agents are tested** (eval/regression suite).
   - **Who approves changes** (versioned appetite guide/prompt governance with approver sign-off).
   - **How decisions are explained** (random-audit inspector showing point-in-time docs, extracted info, guide version, recommendation, human decision, and rationale).

---

## Open Areas Requiring Explicit Assumptions

Dana left the following items open for us to define and document in our final implementation README:

- Loss-history referral/decline triggers
- File assignment / load-balancing logic across the 14 underwriters
- Assistant-to-underwriter handoff workflow
- Existing-account / broker clearance & competing-broker duplicate detection via the policy system read API
- Matching broker follow-up emails (with missing docs) back to open submission files
- Regulatory retention policy and structured override-logging rules
