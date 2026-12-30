/** Asks the running app to process every unread or failed submission, oldest first. */
import "./env";
const base = (process.env.APP_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const call = async (p: string, method = "GET") => { const r = await fetch(base + p, { method }); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? r.statusText); return j.data; };
async function main() {
  const list: { id: string; ref: string; insuredName: string; brokerFirm: string }[] = await call("/api/submissions?status=received,failed");
  if (!list.length) return console.log("Nothing to process.");
  let failed = 0;
  // Oldest first and one at a time: clearance depends on which broker submitted first.
  for (const s of list) {
    const t0 = Date.now();
    await call(`/api/submissions/${s.id}/process`, "POST");
    let st; do { await new Promise((r) => setTimeout(r, 1000)); st = await call(`/api/submissions/${s.id}/status`); } while (st.status === "processing" && Date.now() - t0 < 600_000);
    if (st.status === "failed" || st.status === "processing") failed++;
    console.log(`  ${s.ref}  ${s.insuredName}  ${st.status}  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }
  if (failed) process.exit(1);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
