ALTER TABLE "inbound_events" ADD COLUMN "payload" jsonb;--> statement-breakpoint
ALTER TABLE "inbound_events" ADD COLUMN "available_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN "delivery_status" text;--> statement-breakpoint
CREATE INDEX "inbound_due_idx" ON "inbound_events" USING btree ("available_at") WHERE "inbound_events"."processed" = false and "inbound_events"."payload" is not null;--> statement-breakpoint
CREATE INDEX "outbox_linq_message_idx" ON "outbox" USING btree ("linq_message_id");