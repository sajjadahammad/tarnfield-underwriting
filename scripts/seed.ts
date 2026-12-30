/**
 * Seeds reference data and puts the seven sample emails in the inbox, unread.
 * The agents then read them for real: `npm run agents:process`.
 * An already seeded database is left alone unless you pass --reset, which deletes everything in it.
 */
import "./env";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { count, sql } from "drizzle-orm";
import { db, t } from "../src/db";
import { PROMPT_SEEDS } from "../src/lib/agents/prompts";
import { GUIDE_V20, GUIDE_V21, GUIDE_V22_DRAFT } from "../src/lib/guide/content";
import { receiveEmail } from "../src/lib/intake";
import { newPassword, setPassword } from "../src/lib/credentials";
import { normalizeName } from "../src/lib/policy/normalize";
import { DEMO_SIGN_INS, SAMPLES, SEED_ACCOUNTS, SEED_USERS, staffEmail } from "../src/lib/samples/definitions";

async function main() {
  const reset = process.argv.includes("--reset");
  const [{ n }] = await db.select({ n: count() }).from(t.users);
  if (n && !reset) { console.log("Already seeded. Pass --reset to delete all data and start again."); process.exit(0); }
  if (reset) {
    // The audit tables refuse deletes, so the guard is lifted for this reset only, in one transaction.
    await db.transaction(async (tx) => {
      await tx.execute(sql`alter table audit_records disable trigger user`); await tx.execute(sql`alter table audit_events disable trigger user`);
      await tx.execute(sql`truncate sessions, accounts, verifications, rate_limits, users, submissions, emails, documents, agent_runs, agent_steps, audit_records, audit_events, guide_versions, prompt_versions, change_approvals, policy_accounts, policy_submissions, eval_cases, eval_runs, eval_results restart identity cascade`);
      await tx.execute(sql`alter table audit_records enable trigger user`); await tx.execute(sql`alter table audit_events enable trigger user`);
    });
  }
  await db.insert(t.users).values(SEED_USERS.map((u) => ({ ...u, email: staffEmail(u.name), emailVerified: true })));
  await db.insert(t.guideVersions).values([
    { version: "v2.0", status: "retired", content: GUIDE_V20, changeSummary: "First structured version of the guide.", author: "Gordon Blythe", createdAt: new Date("2025-12-10") },
    { version: "v2.1", status: "active", content: GUIDE_V21, changeSummary: "Single-loss referral trigger lowered from $300,000 to $250,000.", author: "Gordon Blythe", pdfPath: "/samples/Tarnfield_Appetite_Guide_v2.1.pdf", createdAt: new Date("2026-06-12") },
    { version: "v2.2", status: "draft", content: GUIDE_V22_DRAFT, changeSummary: "Lower the single-loss referral trigger from $250,000 to $200,000.", author: "Farah Nasser", pdfPath: "/samples/Tarnfield_Appetite_Guide_v2.2_DRAFT.pdf", createdAt: new Date("2026-12-18") },
  ]);
  await db.insert(t.promptVersions).values(PROMPT_SEEDS.map((p) => ({ ...p, id: `${p.agent}@${p.version}`, createdAt: new Date(p.status === "draft" ? "2026-12-20" : p.status === "retired" ? "2026-09-02" : "2026-11-16") })));
  await db.insert(t.changeApprovals).values([
    { kind: "guide", targetId: "v2.1", action: "approved", approver: "Rosalind Achebe", role: "cuo", note: "Approved after review of 2025 large-loss experience.", replaced: "v2.0", createdAt: new Date("2026-06-20") },
    ...PROMPT_SEEDS.filter((p) => p.status === "active").map((p) => ({ kind: "prompt" as const, targetId: `${p.agent}@${p.version}`, action: "approved" as const, approver: "Victor Lindgren", role: "compliance", note: "Baseline prompt set for go-live.", replaced: p.agent === "extraction" ? "extraction@v1.3" : null, createdAt: new Date("2026-11-18") })),
  ]);
  await db.insert(t.policyAccounts).values(SEED_ACCOUNTS.map((a) => ({ ...a, normalizedName: normalizeName(a.name) })));
  await db.insert(t.policySubmissions).values(([["LEG-0881", "Larkhill Packaging", "OH", "Halden Brokerage", "2026-06-01", 7_300_000, "quoted"], ["LEG-0902", "Stratton Self Storage", "KY", "Westmere Insurance", "2026-08-01", 12_900_000, "quoted"], ["LEG-0917", "Tollgate Foods", "NC", "Carrow Partners", "2026-10-01", 9_100_000, "declined"]] as const)
    .map(([externalRef, insuredName, state, brokerFirm, effectiveDate, tiv, status], i) => ({ id: `SUB-2026-${String(i + 1).padStart(4, "0")}`, externalRef, insuredName, normalizedName: normalizeName(insuredName), state, brokerFirm, effectiveDate, tiv, status, receivedAt: new Date(`2026-0${i + 5}-10`), updatedAt: new Date(`2026-0${i + 5}-14`) })));
  await db.insert(t.evalCases).values(SAMPLES.map((s, i) => ({ id: `GS-${String(i + 1).padStart(2, "0")}`, name: `${s.insured} (${s.broker.firm})`, sampleKey: s.key, expected: s.expected })));
  for (const s of [...SAMPLES].sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))) {
    const dir = path.join(process.cwd(), "public", "samples", s.folder);
    const attachments = await Promise.all([s.files.application, s.files.note, s.files.lossRuns, s.sov.file].map(async (filename) => ({ filename, bytes: new Uint8Array(await readFile(path.join(dir, filename))) })));
    const r = await receiveEmail({ from: s.broker.email, subject: s.subject, body: `Hello,\n\n${s.note.join("\n\n")}\n\nRegards,\n${s.broker.contact}\n${s.broker.firm}`, messageId: `<${s.key}@broker.example>`, receivedAt: new Date(s.receivedAt), sampleKey: s.key, attachments });
    console.log(`  ${r.ref}  ${s.insured} (${s.broker.firm})`);
  }
  console.log("\nSign-in accounts. Passwords are stored only as hashes, so note them now:");
  for (const u of SEED_USERS.filter((x) => DEMO_SIGN_INS.includes(x.id))) {
    const password = process.env.DEMO_PASSWORD || newPassword();
    await setPassword(u.id, password);
    console.log(`  ${u.role.padEnd(19)} ${staffEmail(u.name).padEnd(36)} ${process.env.DEMO_PASSWORD ? "(DEMO_PASSWORD)" : password}`);
  }
  console.log("\nSeeded. Start the app, then run `npm run agents:process` to have the agents read the inbox.");
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
