# Tarnfield Submission Intake & Underwriting Triage

Four AI agents prepare each broker submission. A person makes every decision and approves every email. Each figure links to the page or cell it came from, and each decision is stored in a record that cannot be changed.

> **Permission required.** Do not use this project, or any part of it, as client work, in a portfolio or in a commercial product without my knowledge and written permission. All rights reserved.

Tarnfield Commercial Insurance is fictional, and so are all people, brokers, insureds and documents in this repository.

## Try it now

Open **[tarnfield-underwriting-taupe.vercel.app](https://tarnfield-underwriting-taupe.vercel.app)** and choose a demo account. You do not need a password. To change role later, open the menu under your name and choose another account. You can also create your own account, which joins as an assistant.

| Account         | Role               | Try this                                     |
| --------------- | ------------------ | -------------------------------------------- |
| Priya Raman     | Assistant          | Run the agents and approve emails to brokers |
| Claire Donnelly | Underwriter        | Decide files up to $10M                      |
| Gordon Blythe   | Senior underwriter | Decide files up to $50M                      |
| Rosalind Achebe | CUO                | Decide any file, or overrule the agents      |
| Victor Lindgren | Compliance         | Audit a decision and run the evals           |

Everyone shares the same demo data, so other visitors see your changes. Do not enter real information.

AI is not switched on there, so the agents need your own key. See [Why AI is off on the hosted site](#why-ai-is-off-on-the-hosted-site).

**Other documents:** [Client brief](CLIENT_BRIEF.md) · [Discovery Q&A](DISCOVERY.md) · [Decisions](DECISIONS.md) · [Design](DESIGN.md)

## Contents

- [Try it now](#try-it-now)
- [Run it locally](#run-it-locally)
- [Assumptions](#assumptions)
- [A 10-minute tour](#a-10-minute-tour)
- [Architecture](#architecture)
- [Sign-in and accounts](#sign-in-and-accounts)
- [Deploy to Vercel](#deploy-to-vercel)
- [Environment variables](#environment-variables)
- [Checks](#checks)
- [Known limits](#known-limits)

## Run it locally

You need Node 20.9 or later and an API key for Anthropic, OpenAI, Google or Mistral, or a model running on your own computer.

```bash
npm install
cp .env.example .env.local     # set LLM_PROVIDER, its key, BETTER_AUTH_SECRET and DEMO_PASSWORD
npm run db:local               # leave running: a local Postgres, nothing to install
```

In a second terminal:

```bash
npm run db:migrate && npm run db:seed
npm run dev                    # http://localhost:3000
```

Sign in with one of the [demo accounts](#sign-in-and-accounts) and your `DEMO_PASSWORD`. In a third terminal, have the agents read the seven seeded emails:

```bash
npm run agents:process
```

To use Neon, Supabase or your own Postgres 14+, set `DATABASE_URL` and skip `db:local`. There is also a `docker-compose.yml`.

### Use your own key

Anyone signed in can open the account menu, choose **AI model** and enter their own Anthropic, OpenAI, Google or Mistral key. The app tests the key, then uses it for every run that person starts, evals included.

- The key is encrypted (AES-256-GCM) into a cookie that page scripts cannot read and that works only for that account. It is never written to the database, the audit record or the logs.
- Signing out removes it, and so does **Remove key**. Otherwise it lasts 30 days. Changing `BETTER_AUTH_SECRET` also makes saved keys unreadable.
- These runs do not count towards `MAX_AGENT_RUNS_PER_DAY`. The audit record shows the provider and model used, and adding or removing a key is logged without the key itself.
- Email that arrives through the mail webhook has no signed-in person, so it uses the server's key.

### Why AI is off on the hosted site

The hosted site has no AI key of its own, on purpose:

- **Cost:** every agent run is billed to whoever owns the key. A shared key would let any visitor spend the owner's money.
- **The free model stays at home:** the Qwen model used in development runs on a personal computer, which a hosted site cannot reach.

To run the agents there:

1. Get an API key from Anthropic, OpenAI, Google or Mistral. The account needs credit or quota.
2. Sign in, open the account menu and choose **AI model**.
3. Choose the provider, paste the key and select **Test and save**.
4. Open a submission and select **Run agents**.

A window explains this after you sign in, and again if you start the agents without a key. Without a key you can still sign in, read the submissions and look around. Only the agents and evals need one. Runs are billed to your account and send the submission's emails and documents to that provider, so set a spending limit with them first.

### Use a free model on your own computer

Any server with an OpenAI-compatible chat API works, such as MLX, Ollama or LM Studio. With [mlx-vlm](https://github.com/Blaizzy/mlx-vlm) on a Mac:

```bash
mlx_vlm.server --host 127.0.0.1 --port 8080 --model mlx-community/Qwen3.5-4B-MLX-4bit
```

Then set `LLM_PROVIDER=local`, `LLM_TIMEOUT_SECONDS=600` and, if the address differs, `LOCAL_LLM_BASE_URL`. Small models make more mistakes than hosted ones, so check the eval results before relying on one. A deployed site cannot reach a model on your computer.

**No API key yet?** `LLM_PROVIDER=test-double npm run dev` runs the product with scripted agent replies. It exists for testing: the app shows a banner while it is on, and it refuses to run in production.

## Assumptions

Dana Whitfield left these points open. Each is a proposal to confirm with Tarnfield. The thresholds live in the versioned appetite guide, so changing one goes through approval.

### Open discovery items

| Topic                        | What we assumed                                                                                                                                                                                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loss-history triggers**    | Refer when there are 3 or more claims in 5 years, any single claim above $250,000 incurred, or a 5-year loss ratio above 50%. Decline when an excluded hazard is also present.                                                                                         |
| **File assignment**          | Authority tier first, then industry specialty, then the shortest open queue. The 14 underwriters are modelled as 9 underwriters and 5 seniors, with the CUO separate.                                                                                                  |
| **Assistant handoff**        | A complete file whose quotes were all found goes straight to the underwriter. If a value has low confidence or its quote was not found, an assistant must confirm or correct it first. Incomplete files wait for the broker.                                           |
| **Existing accounts**        | Search the policy system by normalised name, so "Co." equals "Company", and compare state. A match is flagged and never blocks the file.                                                                                                                               |
| **Competing brokers**        | The first broker received has priority. A later one is flagged, and the advice is to ask for a broker of record letter before releasing terms. Every submission is registered on receipt, so the second broker is caught even if nobody has opened the first file yet. |
| **Matching broker replies**  | By our reference (`TCI-2026-0003`), then the email reply header, then broker domain plus insured name. The sender's domain must match the file's broker. An ambiguous reply becomes a new file.                                                                        |
| **Retention**                | 7 years from the decision, stored on each record. No automatic deletion is built. Confirm the period with counsel for each state.                                                                                                                                      |
| **Override logging**         | Disagreeing with the agents needs a category and a written reason. Every decision needs a reason of at least 15 characters.                                                                                                                                            |
| **What the regulator needs** | A frozen snapshot of the documents and their hashes, extracted values with sources, guide and prompt versions, model, recommendation, decision, person and reason.                                                                                                     |

### How we read the authority rule

- Up to $10M is an underwriter, up to $50M a senior, and above that the CUO. The limits are inclusive.
- A guide exception goes one level above the tier its TIV would need. A $8.2M file with frame construction therefore needs a senior.
- Authority limits **quoting**. Any underwriter may decline, because declining commits no capital.
- An incomplete file cannot be quoted, but it can be declined or referred.
- When the schedule and the application disagree on TIV, the schedule total decides authority. A gap above 0.5% is flagged, and one above 10% is referred.
- Referring a file up because it is over your limit is not an override. Neither is resolving a referral at the right level.

### Stand-ins

- **Email:** nothing leaves the app. "Approve & Send" writes to a stand-in outbox, and `POST /api/inbox/receive` is where a real mailbox would connect.
- **Policy system:** a small REST API in this repository. Point `POLICY_SYSTEM_BASE_URL` at the real one; field names will need mapping.
- **History:** the seeded guide versions, prompt approvals and staff names are invented.

## A 10-minute tour

Each role is a separate account. Change role from the menu under your name if `DEMO_MODE` is on, or sign out and in again. Private browser windows let you keep two open.

1. **Inbox, as Assistant.** Open Delmar Print Works. The schedule has no years built, so the agent has drafted an email. Edit it, then **Approve & Send**, then **Simulate Broker Reply**. The reply is matched, the agents run again, and the file becomes ready.
2. **Queue, as Underwriter.** Files we want to write come first, then the nearest start date. The queue shows broker, TIV, authority and fit.
3. **Workbench.** Open Meridian. Click a source chip to see the PDF passage, or any figure in the 32-location schedule to see its Excel cell. The schedule is $900,000 above the application, and that is flagged.
4. **Decide.** As Underwriter you cannot quote Meridian at $42.8M. Refer it, sign in as the senior, and quote.
5. **Disagree.** As CUO, quote Orrin Cold Storage against the decline. You must choose a category and give a reason.
6. **Clearance.** Tolland Furniture arrives from two brokers under slightly different names. The second is flagged.
7. **Audit & Evals, as Compliance.** Pick a random file, download its JSON or print the packet. Run the evals. Approve guide v2.2, which then waits for its own start date.

## Architecture

One Next.js app serves the pages, the API and the agent runs, and one Postgres database holds everything. There is no separate queue or worker.

```mermaid
flowchart LR
  broker["Broker email"] --> receive
  people["Tarnfield staff"] --> pages

  subgraph app["Next.js app on Vercel"]
    pages["Pages<br/>Inbox, Queue, Workbench, Audit"]
    receive["POST /api/inbox/receive"]
    api["Other API routes"]
    pipeline["Agent pipeline<br/>src/lib/pipeline.ts"]
    policy["Policy system API<br/>stand-in"]
  end

  pages --> api
  receive --> pipeline
  api --> pipeline
  pipeline --> llm["Model provider<br/>Anthropic, OpenAI, Google, Mistral or local"]
  pipeline --> policy
  api --> policy
  app --> db[("Postgres")]
```

| Layer             | Built with                          | Job                                                                    |
| ----------------- | ----------------------------------- | ---------------------------------------------------------------------- |
| **Pages**         | Next.js App Router, React, Tailwind | Read the database on the server and send ready-made pages              |
| **API**           | Route handlers and Zod              | Check the session, the role and the input before changing anything     |
| **Agents**        | AI SDK                              | Run a loop of model calls and tools that ends in schema-checked output |
| **Data**          | Postgres and Drizzle                | Hold submissions, files, agent traces, audit records and accounts      |
| **Sign-in**       | Better Auth                         | Accounts and sessions, in the same database                            |
| **Policy system** | REST API                            | A stand-in for the system of record, reached only over HTTP            |

### What happens to a submission

```mermaid
flowchart TD
  mail["Email arrives"] --> match{"Reply to an<br/>open file?"}
  match -->|No| open["Open a new file"]
  match -->|Yes| add["Add it to that file"]
  open --> a1
  add --> a1
  a1["1. Extraction and SOV"] --> a2["2. Clearance"] --> a3["3. Completeness"] --> a4["4. Appetite triage"]
  a4 --> ok{"Complete?"}
  ok -->|No| draft["Assistant edits and approves<br/>the drafted email"]
  draft -->|Broker replies| add
  ok -->|"Yes, but a value is uncertain"| check["Assistant confirms<br/>or corrects it"]
  check --> decide
  ok -->|Yes| decide["Underwriter decides"]
  decide --> audit["Audit record, then<br/>policy system update"]
```

Correcting a value runs only agents 3 and 4 again. A referral goes to the next authority level, which then decides.

### How an agent run works

1. A request claims the submission by locking its row, so two people cannot start the same run.
2. The API answers at once with `202`. The run continues after the response, using Next.js `after()`.
3. Each agent saves its result when it finishes, and each model step is saved as it happens.
4. While a run is active, open pages ask for new data every 2 seconds and show which agent is working and for how long.
5. If an agent fails, the run stops, the file is marked as failed with the reason, and anyone can run it again. A run that dies without a result can be restarted after 10 minutes, or longer if `LLM_TIMEOUT_SECONDS` is raised.

### What the agents do

**The model interprets; code reads and calculates.**

| Agent               | The model does                                                                     | Code does                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Extraction**      | Finds values and quotes. Describes the layout of a schedule: which column is what. | Reads every schedule cell itself, adds the totals, and checks that each quote exists where the model said.         |
| **Clearance**       | Chooses searches and judges whether similar names are the same insured.            | Repeats an exact-name search, so a weak search cannot miss a duplicate. Registers receipt.                         |
| **Completeness**    | Writes the broker email.                                                           | Decides what is missing. Checks that the draft asks for every item.                                                |
| **Appetite triage** | Classifies the industry, spots hazards in free text, and writes the summary.       | Tests states, construction, age, sprinklers, losses and authority. Its result is final; any disagreement is shown. |

Broker documents are treated as untrusted. Prompts tell the agents to ignore instructions inside them, and no agent can send an email or record a decision.

Every model step stores `model_id`, `prompt_version`, `appetite_guide_version`, `tool_calls`, `latency_ms` and `token_usage` in `agent_steps`. Click a pipeline step in the app to read it.

**Audit.** Database triggers refuse updates and deletes on `audit_records` and `audit_events`. Each record holds a SHA-256 hash over its snapshot and the previous record's hash, so a later edit can be detected. A database owner can still remove triggers; for stronger proof, also copy records to write-once storage.

**Change control.** Guides and prompts move from draft to approved by Compliance or the CUO, and the author cannot approve their own change. An approved guide takes over on its effective date. An open file keeps the guide it was triaged with until the agents run again.

### Data

| Tables                                                          | Contents                                                                           |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `submissions`, `emails`, `documents`                            | Each file, its thread, and the original attachments with their SHA-256 hashes      |
| `agent_runs`, `agent_steps`                                     | Every run and every model or rules step                                            |
| `audit_records`, `audit_events`                                 | Decisions and activity. Insert only                                                |
| `guide_versions`, `prompt_versions`, `change_approvals`         | Versioned guides and prompts, and who approved them                                |
| `eval_cases`, `eval_runs`, `eval_results`                       | Known answers and scores                                                           |
| `policy_accounts`, `policy_submissions`                         | The stand-in policy system. The rest of the app reaches these only through its API |
| `users`, `sessions`, `accounts`, `verifications`, `rate_limits` | Staff and sign-in                                                                  |

### Loading states

- **Opening a page:** an outline in the shape of that page appears at once (`src/components/skeletons.tsx`, one `loading.tsx` per route).
- **Agents working:** a pixel loader names the current task, finished tasks stay listed above it, and values not yet known show as grey blocks.
- **Buttons:** show the loader and cannot be pressed twice. They stay busy until the updated page is on screen.
- **Signed-out visitors** are redirected before any outline is sent. `src/proxy.ts` tells the layout which page to return them to.

Animations stop for people who ask their system for reduced motion.

### Where to find things

| Path                                           | Contents                                                     |
| ---------------------------------------------- | ------------------------------------------------------------ |
| `src/lib/agents`                               | The four agents, prompts, provider switch and step logging   |
| `src/lib/guide`                                | Appetite guide text and rules, rule engine, version schedule |
| `src/lib/parsing`                              | PDF, XLSX and CSV reading, and quote matching                |
| `src/lib/auth.ts`                              | Better Auth configuration                                    |
| `src/lib/authority.ts`                         | The authority matrix, shared by the API and the decision bar |
| `src/lib/{pipeline,intake,decisions,evals}.ts` | Orchestration, email matching, audit records, eval scoring   |
| `src/app/api`                                  | HTTP API, including the stand-in policy system               |
| `src/components`                               | Screens, skeletons and shared controls                       |
| `src/db`, `drizzle`                            | Schema and migrations                                        |
| `scripts`                                      | Seeding, local database, accounts and inbox processing       |
| `src/app/globals.css`                          | Every design token. Components use named classes only        |
| `public/samples`                               | Generated PDFs and spreadsheets, and the 22-page guide       |

## Sign-in and accounts

Sign-in uses [Better Auth](https://www.better-auth.com) with email and password. Accounts and sessions are in your own Postgres. A person's role comes from their account, and audit records carry the name of whoever signed in.

Seeding creates 25 staff. Five can sign in, one per role:

| Role               | Email                               |
| ------------------ | ----------------------------------- |
| Assistant          | `priya.raman@tarnfield.example`     |
| Underwriter        | `claire.donnelly@tarnfield.example` |
| Senior underwriter | `gordon.blythe@tarnfield.example`   |
| CUO                | `rosalind.achebe@tarnfield.example` |
| Compliance         | `victor.lindgren@tarnfield.example` |

They share `DEMO_PASSWORD` if it is set. Otherwise seeding prints a random password for each, once. **Do not reuse the demo accounts for real work.**

With `DEMO_MODE=true`, the sign-in page and the account menu open these five accounts without a password. Anyone who can reach the site can then use every role, so never set it on a site with real data. No other account can be opened this way.

```bash
npm run accounts -- list
npm run accounts -- add "Full Name" name@company.com underwriter
npm run accounts -- password name@company.com     # new password; ends their sessions
npm run accounts -- disable name@company.com      # ends their sessions; history stays
```

- Only an administrator with database access can add accounts. With `DEMO_MODE=true`, people can also register themselves. They always join as an assistant, who cannot decide a file, and cannot take a name that is already in use. Their email address is not checked.
- Sessions last 12 hours and are not extended. Disabling an account takes effect on the next request.
- After 20 sign-in attempts from one address, further ones are refused until a minute passes without any. There is no lock per account.
- Every page and API route requires a session. The exceptions check a key instead: the policy system API, and the inbox webhook when `INBOX_WEBHOOK_SECRET` is set.
- Files under `/samples` are public. They hold only fictional documents, including the demo appetite guide. Move the real guide behind sign-in.
- Not included: single sign-on, two-factor and password reset by email. Better Auth has plugins for all three.

## Deploy to Vercel

1. Create a Neon or Supabase database. Use its **pooled** connection string.
2. Import the repository in Vercel. Set `DATABASE_URL`, `BETTER_AUTH_SECRET` and `LLM_PROVIDER`. Add that provider's key only if you want to pay for everyone's runs; [without it](#why-ai-is-off-on-the-hosted-site), each person adds their own. On a custom domain, also set `BETTER_AUTH_URL`.
3. From your machine, with `DATABASE_URL` pointing at the new database, run `npm run db:migrate && npm run db:seed`.
   If a setting is missing or wrong, the sign-in page says which one. After changing a setting in Vercel, deploy again.
   `vercel.json` runs the app in Singapore (`sin1`), next to the current database. If your database is elsewhere, change it to [the closest region](https://vercel.com/docs/regions): each page makes several queries, so distance makes it slow.
4. Deploy. If the server has its own key, run `APP_URL=https://your-app.vercel.app npm run agents:process`. It signs in as the demo assistant, or as `APP_EMAIL` and `APP_PASSWORD` if you set them.

Agent runs continue after the response is sent and may use up to 300 seconds, so check that your Vercel plan allows that duration. Vercel limits a request body to about 4.5 MB, so uploads are capped at 4 MB.

`MAX_AGENT_RUNS_PER_DAY` limits what signed-in people can spend on the model. The app calls its own policy API over the public address, so Vercel deployment protection would block the agents; rely on sign-in instead.

`npm run db:reset` deletes **all** data in whichever database `DATABASE_URL` names, including audit records.

## Environment variables

| Variable                                                                                    | Required      | Purpose                                                                                                      |
| ------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                                                                              | Yes           | Any Postgres 14+                                                                                             |
| `BETTER_AUTH_SECRET`                                                                        | Yes           | Signs session cookies. At least 32 characters: `openssl rand -base64 32`                                     |
| `BETTER_AUTH_URL`                                                                           | Custom domain | The public address of the app                                                                                |
| `DEMO_MODE`                                                                                 | No            | `true` opens the five demo accounts without a password and lets people register. Never set it with real data |
| `DEMO_PASSWORD`                                                                             | No            | Password for the five demo accounts, 12 characters or more. Read only when seeding and by `agents:process`   |
| `LLM_PROVIDER`                                                                              | Yes           | `anthropic`, `openai`, `google`, `mistral` or `local`                                                        |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY` / `MISTRAL_API_KEY` | One of them   | The key for the chosen provider                                                                              |
| `LOCAL_LLM_BASE_URL`                                                                        | No            | Address of the local model server when `LLM_PROVIDER=local`. Default `http://127.0.0.1:8080/v1`              |
| `LLM_MODEL`                                                                                 | No            | Defaults: `claude-opus-5-6`, `gpt-6-astra`, `gemini-4-carbon`, `mistral-medium-2604`                         |
| `LLM_EFFORT`                                                                                | No            | `low`, `medium` (default) or `high`. On Mistral, `low` turns reasoning off and the others turn it on         |
| `LLM_TIMEOUT_SECONDS`                                                                       | No            | Longest one agent may take, retries included. Default 150. Vercel still ends a whole run at 300 seconds      |
| `MAX_AGENT_RUNS_PER_DAY`                                                                    | No            | Default 200, counted over 24 hours. An eval uses 7                                                           |
| `POLICY_SYSTEM_BASE_URL`, `POLICY_SYSTEM_API_KEY`                                           | No            | An external policy system, and the key for its API                                                           |
| `INBOX_WEBHOOK_SECRET`                                                                      | Recommended   | Callers of `/api/inbox/receive` from outside the app must send it as `x-webhook-secret`                      |
| `DB_POOL_MAX`                                                                               | No            | Database connections per instance, default 5                                                                 |

Claude Opus 5.6 requires 30-day data retention at Anthropic. An organisation with zero data retention should set `LLM_MODEL=claude-opus-5-5`.

## Checks

```bash
npm test               # sign-in redirects, authority, guide rules, citations, schedules, completeness
npm run typecheck
npm run lint:ui        # fails on arbitrary Tailwind values
npm run build
npm run samples        # regenerates every sample file, byte for byte
```

**Agent evals** run from _Audit & Evals_. They put seven submissions with known answers through the same agent code as production, with 15 checks each: fields, TIV, claims, sources, missing items, clearance, recommendation, authority and guide citations.

## Known limits

- **Spreadsheet parser:** `xlsx` 0.18.5 is the last version on npm and has two published advisories: [prototype pollution](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6) and [slow regular expressions](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9). Both concern reading hostile files, which is what an inbox does. File size, sheets, rows and columns are capped, which reduces the second. Before real use, install 0.20.3 or later from SheetJS's own registry.
- **Scanned PDFs:** there is no OCR. A page without readable text is reported to the agent as unreadable.
- **Evals:** seven cases catch regressions. They do not measure accuracy on real broker files; add a set of past Tarnfield submissions first.
- **Files** are stored in Postgres. At 1,200 submissions a month, move them to object storage.
