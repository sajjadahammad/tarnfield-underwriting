import { HttpError } from "@/lib/server-utils";
export function checkPolicyKey(req: Request) {
  const key = process.env.POLICY_SYSTEM_API_KEY;
  if (key && req.headers.get("x-api-key") !== key) throw new HttpError(401, "A valid x-api-key header is required.");
}
