import { createHash } from "node:crypto";
/** The stand-in policy API is never open. Without a configured key, the app and the API derive the same one from the database URL, which only the server knows. */
export const policyKey = () => process.env.POLICY_SYSTEM_API_KEY || createHash("sha256").update(`tarnfield-policy|${process.env.DATABASE_URL ?? ""}`).digest("hex");
/** The derived key is only for our own stand-in, so it is never sent to an outside system. */
export const outgoingKey = () => (process.env.POLICY_SYSTEM_BASE_URL ? process.env.POLICY_SYSTEM_API_KEY : policyKey());
