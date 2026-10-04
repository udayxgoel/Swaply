import crypto from "node:crypto";

export function hashPublicToken(token: string) {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

