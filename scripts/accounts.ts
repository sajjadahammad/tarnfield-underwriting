/** Manages who can sign in. Run `npm run accounts` for the commands. */
import "./env";
import { asc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db, t } from "../src/db";
import { newPassword, setPassword } from "../src/lib/credentials";
import { ROLES, type Role } from "../src/lib/types";

const HELP = `npm run accounts -- list
npm run accounts -- add "Full Name" email role     roles: ${ROLES.join(", ")}
npm run accounts -- password email                 creates and prints a new password
npm run accounts -- disable email                  ends their sessions; history stays
npm run accounts -- enable email`;
const log = (action: string, detail: Record<string, unknown>) => db.insert(t.auditEvents).values({ actor: "Administrator", role: "system", action, detail });

async function main() {
  const [cmd, ...a] = process.argv.slice(2), u = t.users;
  if (cmd === "list") {
    const can = new Set((await db.select({ id: t.accounts.userId }).from(t.accounts)).map((x) => x.id));
    for (const x of await db.select().from(u).orderBy(asc(u.role), asc(u.name))) console.log(`${(x.email ?? "").padEnd(38)} ${x.role.padEnd(19)} ${!x.active ? "disabled" : can.has(x.id) ? "can sign in" : "no password"}`);
    return;
  }
  if (cmd === "add") {
    const [name, email, role] = a;
    if (!name?.trim() || !/^\S+@\S+\.\S+$/.test(email ?? "") || !ROLES.includes(role as Role)) throw new Error(HELP);
    if ((await db.select({ id: u.id }).from(u).where(eq(u.email, email.toLowerCase()))).length) throw new Error(`${email} already has an account.`);
    const id = randomUUID(), password = newPassword();
    await db.insert(u).values({ id, name: name.trim(), email: email.toLowerCase(), emailVerified: true, role: role as Role });
    await setPassword(id, password); await log("account.created", { userId: id, role });
    return console.log(`${email.toLowerCase()}  ${password}`);
  }
  if (!["password", "disable", "enable"].includes(cmd) || !a[0]) return console.log(HELP);
  const [x] = await db.select().from(u).where(eq(u.email, a[0].toLowerCase()));
  if (!x) throw new Error(`No account uses ${a[0]}.`);
  if (cmd === "password") { const p = newPassword(); await setPassword(x.id, p); await log("account.password_reset", { userId: x.id }); return console.log(`${x.email}  ${p}`); }
  await db.update(u).set({ active: cmd === "enable" }).where(eq(u.id, x.id));
  if (cmd === "disable") await db.delete(t.sessions).where(eq(t.sessions.userId, x.id));
  await log(`account.${cmd}d`, { userId: x.id });
  console.log(`${x.email} ${cmd}d`);
}
main().then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
