/** Signs in to the running app and has it process every unread or failed submission, oldest first. */
import "./env";
const base = (process.env.APP_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
let cookie = "";
async function signIn() {
  const email = process.env.APP_EMAIL || "priya.raman@tarnfield.example", password = process.env.APP_PASSWORD || process.env.DEMO_PASSWORD;
  if (!password) throw new Error("Set APP_EMAIL and APP_PASSWORD to an account that can sign in.");
  const r = await fetch(`${base}/api/auth/sign-in/email`, { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ email, password }) });
  if (!r.ok) throw new Error(`Could not sign in as ${email} (${r.status}).`);
  cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}
const call = async (p: string, method = "GET") => { const r = await fetch(base + p, { method, headers: { cookie } }); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? r.statusText); return j.data; };
async function main() {
  await signIn();
  const list: { id: string; ref: string; insuredName: string; brokerFirm: string }[] = await call("/api/submissions?status=received,failed");
  if (!list.length) return console.log("Nothing to process.");
  let failed = 0;
  // Oldest first and one at a time: clearance depends on which broker submitted first.
  for (const s of list) {
    const t0 = Date.now();
    await call(`/api/submissions/${s.id}/process`, "POST");
    let st; do { await new Promise((r) => setTimeout(r, 1000)); st = await call(`/api/submissions/${s.id}/status`); } while (st.status === "processing" && Date.now() - t0 < 1_800_000);
    if (st.status === "failed" || st.status === "processing") failed++;
    console.log(`  ${s.ref}  ${s.insuredName}  ${st.status}  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }
  if (failed) process.exit(1);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
