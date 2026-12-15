import {
  boolean, date, index, integer, numeric, pgTable, text, timestamp, uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const timestampWithZone = (name: string) => timestamp(name, { withTimezone: true });

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  handleHash: text("handle_hash").notNull().unique(),
  chatId: text("chat_id").notNull(),
  tz: text("tz").notNull(),
  displayName: text("display_name"),
  service: text("service", { enum: ["iMessage", "SMS", "RCS"] }).notNull(),
  state: text("state", {
    enum: ["NEW", "ASK_TZ", "IDLE", "AWAIT_MENU", "AWAIT_CONFIRM", "COOKING", "PRACTICE", "DONE"],
  }).notNull().default("NEW"),
  countryCode: text("country_code"),
  isTester: boolean("is_tester").notNull().default(false),
  createdAt: timestampWithZone("created_at").notNull().defaultNow(),
  lastSeenAt: timestampWithZone("last_seen_at").notNull().defaultNow(),
});

export const plans = pgTable("plans", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerUserId: uuid("owner_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  mode: text("mode", { enum: ["real", "practice"] }).notNull(),
  speed: numeric("speed", { mode: "number" }).notNull().default(1),
  eatAt: timestampWithZone("eat_at").notNull(),
  status: text("status", {
    enum: ["draft", "confirmed", "cooking", "done", "cancelled"],
  }).notNull().default("draft"),
  joinCode: text("join_code").unique(),
  menuRaw: text("menu_raw").notNull(),
  createdAt: timestampWithZone("created_at").notNull().defaultNow(),
}, (table) => [index("plans_owner_idx").on(table.ownerUserId)]);

export const planDishes = pgTable("plan_dishes", {
  id: uuid("id").primaryKey().defaultRandom(),
  planId: uuid("plan_id").notNull().references(() => plans.id, { onDelete: "cascade" }),
  dishKey: text("dish_key").notNull(),
  label: text("label").notNull(),
  servings: integer("servings").notNull(),
  assigneeUserId: uuid("assignee_user_id").references(() => users.id, { onDelete: "set null" }),
}, (table) => [index("plan_dishes_plan_idx").on(table.planId)]);

export const steps = pgTable("steps", {
  id: uuid("id").primaryKey().defaultRandom(),
  planId: uuid("plan_id").notNull().references(() => plans.id, { onDelete: "cascade" }),
  dishId: uuid("dish_id").notNull().references(() => planDishes.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull(),
  text: text("text").notNull(),
  startsAt: timestampWithZone("starts_at").notNull(),
  durationMin: integer("duration_min").notNull(),
  kind: text("kind", { enum: ["active", "passive", "check"] }).notNull(),
  status: text("status", { enum: ["pending", "sent", "done", "skipped"] }).notNull().default("pending"),
  dependsOn: uuid("depends_on").array().notNull().default(sql`'{}'::uuid[]`),
}, (table) => [index("steps_plan_start_idx").on(table.planId, table.startsAt)]);

export const outbox = pgTable("outbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  planId: uuid("plan_id").references(() => plans.id, { onDelete: "cascade" }),
  sendAt: timestampWithZone("send_at").notNull(),
  body: text("body").notNull(),
  stepIds: uuid("step_ids").array().notNull().default(sql`'{}'::uuid[]`),
  status: text("status", {
    enum: ["pending", "sending", "sent", "failed", "cancelled"],
  }).notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  linqMessageId: text("linq_message_id"),
  lastError: text("last_error"),
}, (table) => [
  index("outbox_due_idx").on(table.sendAt).where(sql`${table.status} = 'pending'`),
  index("outbox_user_idx").on(table.userId),
  index("outbox_plan_idx").on(table.planId),
]);

export const inboundEvents = pgTable("inbound_events", {
  eventId: text("event_id").primaryKey(),
  receivedAt: timestampWithZone("received_at").notNull().defaultNow(),
  processed: boolean("processed").notNull().default(false),
});

export const metricsDaily = pgTable("metrics_daily", {
  day: date("day").primaryKey(),
  realUsers: integer("real_users").notNull().default(0),
  plans: integer("plans").notNull().default(0),
  stepsSent: integer("steps_sent").notNull().default(0),
  sends: integer("sends").notNull().default(0),
  receives: integer("receives").notNull().default(0),
});
