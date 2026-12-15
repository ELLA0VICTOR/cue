import { createHash } from "node:crypto";

export function hashHandle(salt: string, handle: string): string {
  return createHash("sha256").update(salt).update(handle).digest("hex");
}
