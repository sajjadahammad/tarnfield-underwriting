import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { APICallError, generateText, RetryError } from "ai";
import { cookies } from "next/headers";
import { cache } from "react";
import { z } from "zod";
import { getModel } from "./agents/provider";
import { OWN_KEY_PROVIDERS, providerInfo, type OwnKeyView } from "./models";
import { HttpError, sessionUser } from "./server-utils";

export const OWN_KEY_COOKIE = "tarnfield.own_key";
export const ownKeyInput = z.object({
  provider: z.enum(OWN_KEY_PROVIDERS.map((p) => p.id)),
  key: z.string().trim().regex(/^[\x21-\x7e]{10,400}$/, "Paste the whole key, with no spaces."),
  model: z.string().trim().regex(/^([A-Za-z0-9][A-Za-z0-9._:-]{0,99})?$/, "That is not a model name.").default(""),
}).transform((v) => ({ ...v, model: v.model || providerInfo(v.provider).model }));
/** A person's own provider key. Kept in memory for their run and never written to the database or logs. */
export type OwnKey = z.output<typeof ownKeyInput>;

const secret = () => {
  const s = process.env.BETTER_AUTH_SECRET ?? "";
  if (s.length < 32) throw new HttpError(503, "Set BETTER_AUTH_SECRET on the server before saving a key.");
  return Buffer.from(hkdfSync("sha256", s, "", "tarnfield own provider key", 32));
};
/** Encrypts the key for one person. The user id is authenticated, so the cookie is useless under another account. */
export function seal(k: OwnKey, userId: string): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", secret(), iv).setAAD(Buffer.from(userId));
  const body = Buffer.concat([c.update(JSON.stringify(k), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
export function unseal(v: string, userId: string): OwnKey | null {
  try {
    const b = Buffer.from(v, "base64url"), d = createDecipheriv("aes-256-gcm", secret(), b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(userId)).setAuthTag(b.subarray(12, 28));
    return ownKeyInput.parse(JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8")));
  } catch { return null; }
}
/** The signed-in person's own key, if this browser has one. */
export const currentOwnKey = cache(async (): Promise<OwnKey | undefined> => {
  const v = (await cookies()).get(OWN_KEY_COOKIE)?.value, u = v ? await sessionUser() : null;
  return (v && u && unseal(v, u.id)) || undefined;
});
export const ownKeyView = (k?: OwnKey): OwnKeyView | null => (k ? { provider: k.provider, model: k.model, ending: k.key.slice(-4) } : null);

/** Makes one tiny request, so a wrong key or an empty balance shows up now and not halfway through a file. */
export async function testOwnKey(k: OwnKey): Promise<void> {
  try {
    const { model, providerOptions } = await getModel(k);
    await generateText({ model, providerOptions, prompt: "Reply with the word ok.", maxOutputTokens: 1000, maxRetries: 0, timeout: 30_000 });
  } catch (e) { throw new HttpError(422, explain(e, k)); }
}
export function explain(e: unknown, k: OwnKey): string {
  const cause = RetryError.isInstance(e) ? e.lastError : e, name = providerInfo(k.provider).label;
  if (!APICallError.isInstance(cause)) return `${name} did not answer in time. The key was not saved. Try again.`;
  const s = cause.statusCode ?? 0, said = cause.message;
  if (s === 402 || /credit|billing|quota|subscription/i.test(said)) return `${name} accepted the key, but the account has no credit or quota for ${k.model}. Check its billing page.`;
  if (s === 401 || s === 403 || /api.?key/i.test(said)) return `${name} did not accept this key.`;
  if (s === 404 || /model/i.test(said) && s < 429) return `${name} does not offer ${k.model} to this account. Enter another model.`;
  if (s === 429) return `${name} is limiting this account right now. Wait a minute, then try again.`;
  if (s >= 500) return `${name} is busy or down. The key was not saved. Try again shortly.`;
  return `${name} refused the test request (${s}).`;
}
