ALTER TABLE "outbox" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN "chat_id" text;--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN "service" text;--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN "details" jsonb;--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN "claimed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN "sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN "nudged" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_dishes" ADD COLUMN "details" jsonb;--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "details" jsonb;--> statement-breakpoint
ALTER TABLE "steps" ADD COLUMN "details" jsonb;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "clock_style" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "zone_known" boolean;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "draft" jsonb;--> statement-breakpoint
CREATE INDEX "outbox_chat_sent_idx" ON "outbox" USING btree ("chat_id","sent_at") WHERE "outbox"."status" = 'sent';