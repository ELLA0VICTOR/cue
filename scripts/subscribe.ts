import { subscribeLinq } from "../src/linq/subscription.ts";

try {
  const subscription = await subscribeLinq(
    process.env.LINQ_API_KEY ?? "", process.env.PUBLIC_BASE_URL ?? "", process.env.LINQ_PHONE_NUMBER,
  );
  console.log(`Subscription ${subscription.id}`);
  console.log(`LINQ_WEBHOOK_SECRET=${subscription.signing_secret}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not subscribe");
  process.exitCode = 1;
}
