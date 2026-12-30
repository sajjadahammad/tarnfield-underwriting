import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { randomBytes, randomUUID } from "node:crypto";
import { db, t } from "@/db";

export const MIN_PASSWORD = 12;
export const newPassword = () => randomBytes(15).toString("base64url");

/** Sets a password the way Better Auth stores it, and ends every open session for that person. */
export async function setPassword(userId: string, password: string) {
  if (password.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters.`);
  const a = t.accounts, hash = await hashPassword(password);
  await db.transaction(async (tx) => {
    const done = await tx.update(a).set({ password: hash, updatedAt: new Date() }).where(and(eq(a.userId, userId), eq(a.providerId, "credential"))).returning({ id: a.id });
    if (!done.length) await tx.insert(a).values({ id: randomUUID(), accountId: userId, providerId: "credential", userId, password: hash });
    await tx.delete(t.sessions).where(eq(t.sessions.userId, userId));
  });
}
