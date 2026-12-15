import { hashSaltSchema } from "../src/config.ts";
import { hashHandle } from "../src/stats/users.ts";

const salt = hashSaltSchema.safeParse(process.env.HASH_SALT);
const handle = process.argv[2]?.trim();
if (!salt.success || !handle || process.argv.length !== 3) {
  throw new Error("Set HASH_SALT and pass one handle to npm run hash -- <handle>");
}

console.log(hashHandle(salt.data, handle));
