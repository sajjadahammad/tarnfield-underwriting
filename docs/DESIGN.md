# Design System — Tarnfield Commercial Insurance Workbench

## 1. Direction: a plain working tool

People read this screen for hours to make decisions about money. It should look like a well-made instrument, not a landing page.

- **Flat.** One grey canvas, white surfaces, hairline borders. No gradients, frosted glass or decorative shadows. Only things that float, such as menus, drawers and the decision bar, have a shadow.
- **One box deep.** A card never sits inside another card. Lists use dividers.
- **Colour means something.** Green, amber, red and blue mark underwriting signals and sources. Facts such as authority or a distant start date are plain text.
- **No decoration.** No icon circles, status dots on buttons, or rounded pills around ordinary labels.
- **The next step is obvious.** Every file says what happens next and whose turn it is.

---

## 2. Color Tokens & Surface Hierarchy

### Surfaces and lines

| Token                 | Value                  | Usage                                       |
| --------------------- | ---------------------- | ------------------------------------------- |
| `--color-canvas`      | `#F3F4F6`              | Page background                             |
| `card`                | `#FFFFFF`, 1px border  | Panels, tables, forms and the source viewer |
| `--color-subtle`      | `#F6F7F8`              | Table heads, sent emails, hover             |
| `--color-line`        | `rgb(15 23 42 / 0.12)` | Borders and dividers                        |
| `--color-line-strong` | `rgb(15 23 42 / 0.24)` | Inputs, secondary buttons                   |

### Ink & Text Scale

| Token             | Value     | Usage                                                      |
| ----------------- | --------- | ---------------------------------------------------------- |
| `--ink-primary`   | `#111318` | Primary headlines, figures, table values, obsidian buttons |
| `--ink-secondary` | `#4B5260` | Body copy, email bodies, rationale text                    |
| `--ink-muted`     | `#667080` | Captions, timestamps, column headers, helper labels        |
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

## 3. Typography

IBM Plex Sans for everything, and IBM Plex Mono for references, source citations and hashes. Both load through `next/font`. Headings differ from body text by size and weight, not by typeface. Figures, dates and amounts use `tabular-nums`.

| Role                      | Size | Weight  | Token           |
| ------------------------- | ---- | ------- | --------------- |
| Page title, KPI figure    | 24px | 600     | `text-title-lg` |
| Insured name, panel title | 22px | 600     | `text-title`    |
| Section title             | 17px | 600     | `text-title-sm` |
| Card title                | 16px | 600     | `text-card`     |
| Body and table cells      | 14px | 400–600 | `text-ui`       |
| Secondary text            | 13px | 400–500 | `text-xs`       |
| Captions and badges       | 12px | 500     | `text-micro`    |

---

## 4. Shape and spacing

Every custom value is a named token in `src/app/globals.css`. Components use those names and Tailwind's own utilities, never bracket values. `npm run lint:ui` enforces this.

- **Panels and cards:** `card`, 8px corners, `p-4` or `p-5`
- **Buttons, inputs, tabs:** `rounded-control`, 6px corners
- **Badges:** 4px corners, tinted background, no dot
- **Spacing:** Tailwind's 4px scale, 16px between panels

### Logo

The mark is a T drawn as the water between two fields: a tarn. Files are in `public/brand`, in ink and in white, with and without the name. Keep clear space of a quarter of its height around it. Do not recolour, outline or tilt it.

---

## 5. Signature Component Recipes

### A. Top bar

White, with a bottom border. The logo and main pages are on the left; the account menu and `+ New Submission` are on the right. The open page has a grey background. On a phone the pages move to a second row.

### B. Buttons

- **Primary:** ink background. One per view, for the step that moves the file forward (`Approve & Send`, `Record quote`).
- **Secondary:** white with a border, for everything else.

### C. Next step

One line at the top of a file: "Your next step" and the action, or whose turn it is. The rules are in `src/lib/workflow.ts`, shared by the inbox, the queue and the workbench. The queue opens on **Needs you** when something is waiting, and each file links to the next one waiting for that person.

### D. Source chips

Every extracted value has a mono chip naming its file and place (`SOV.xlsx · R14:F`). Clicking it turns the chip sky blue and highlights the exact cell or passage in the source viewer.

### E. Agent pipeline

Four steps joined by a line, each with its time and what it found, such as "1 missing item". Amber marks something a person should look at, and red marks where a run stopped. It is a row when there is room and a list when there is not. A result from an earlier run is never shown as if this run produced it. Clicking a step opens its prompt version, model, timing and tool calls. While the agents work it sits at the top of the workbench; once they finish it moves to the end.

### F. Broker emails

Newest first, so a draft waiting for approval is the first thing in the thread. A draft has an amber border and a `Pending Assistant Approval` badge. Sent emails have a grey background.

### G. Decision bar

Stays at the bottom of the workbench for people who can decide. It states the authority needed, offers **Quote**, **Decline** and **Refer**, and asks for a reason. When the file is above someone's authority, the button names who it goes to (`Refer to Senior UW`). Choosing against the agents also asks for a category. Assistants and compliance do not see it.

### H. Loading States

- **Pixel loader:** nine small squares that light up in a scattered order, in the text colour. Use it for all work in progress (`src/components/ui/spinner.tsx`).
- **Agent activity:** the loader beside the current task in the present tense ("Searching the policy system"), with elapsed time. Finished tasks stay above it in quiet past tense ("Read the email and documents").
- **Page outlines:** grey blocks in the layout of the real page, so nothing jumps when it arrives.
- **Buttons:** the loader appears before the label, which says what is happening ("Sending").

---

## 6. Page layouts

1. **Inbox:** the list of submissions (300px, with `All`, `Needs you` and `Incomplete`), the open file with its next step, pipeline and emails, and a 340px column with the summary, clearance and policy system.
2. **Queue:** one row of four figures, then filters, search and the table. On a phone the table becomes a list.
3. **Workbench:** alerts first, then the recommendation, extracted details, schedule, claims, clearance, emails and the agent pipeline. Links at the top jump to each part. The source viewer stays in view on the right.
4. **Audit & Evals:** file audit, agent evals and change approvals. The activity log uses plain words; hovering shows the stored code.

---

## 7. Rules

- **Do** put the thing a person has to act on above the fold.
- **Do** use `tabular-nums` on every amount and date.
- **Do** disable or hide an action the person cannot take, and say why.
- **Don't** add colour, icons or motion that carry no information.
- **Don't** turn the home screen into a wall of charts.
