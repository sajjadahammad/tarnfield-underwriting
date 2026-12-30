import { HttpError, sameSecret } from "@/lib/server-utils";
import { policyKey } from "./key";
export function checkPolicyKey(req: Request) {
  if (!sameSecret(req.headers.get("x-api-key"), policyKey())) throw new HttpError(401, "A valid x-api-key header is required.");
}
