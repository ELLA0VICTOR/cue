import {
  boolean, date, index, integer, jsonb, numeric, pgTable, text, timestamp, uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { DishWeight } from "../planner/dishes.ts";
import type { Schedule, ScheduleWarning } from "../planner/schedule.ts";
import type { ParsedMenu } from "../planner/parseMenu.ts";
import type { Contact, Dinner, NoticeDraft } from "../engine/model.ts";
import type { InboundPayload } from "../linq/inbound.ts";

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
  clock: text("clock_style", { enum: ["12h", "24h"] }),
  zoneKnown: boolean("zone_known"),
  city: text("city"),
  draft: jsonb("draft").$type<Contact["draft"]>(),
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
  details: jsonb("details").$type<{
    zone: string;
    requestedEatAt: string;
    quietHours: boolean;
    tooSoon?: boolean;
    dryRun?: boolean;
    warnings: ScheduleWarning[];
    oven?: Schedule["oven"];
    menu?: ParsedMenu;
    joinExpiresAt?: string;
    helpers?: Dinner["helpers"];
    helperUpdates?: boolean;
    practice?: { startedAt: string; planOrigin: string };
  }>(),
  createdAt: timestampWithZone("created_at").notNull().defaultNow(),
}, (table) => [index("plans_owner_idx").on(table.ownerUserId)]);

export const planDishes = pgTable("plan_dishes", {
  id: uuid("id").primaryKey().defaultRandom(),
  planId: uuid("plan_id").notNull().references(() => plans.id, { onDelete: "cascade" }),
  dishKey: text("dish_key").notNull(),
  label: text("label").notNull(),
  servings: integer("servings").notNull(),
  details: jsonb("details").$type<{
    assumedServings: boolean; assumedWeight?: DishWeight; estimated: boolean;
  }>(),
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
  details: jsonb("details").$type<{
    rideAlong: boolean; batchCount: number; ovenC?: number; conflict?: boolean; practiceSecondary?: boolean;
    passiveStartedAt?: string;
  }>(),
}, (table) => [index("steps_plan_start_idx").on(table.planId, table.startsAt)]);

export const outbox = pgTable("outbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  planId: uuid("plan_id").references(() => plans.id, { onDelete: "cascade" }),
  sendAt: timestampWithZone("send_at").notNull(),
  body: text("body").notNull(),
  chatId: text("chat_id"),
  kind: text("kind", { enum: ["reply", "step", "complete"] }),
  service: text("service", { enum: ["iMessage", "SMS", "RCS"] }),
  details: jsonb("details").$type<Pick<NoticeDraft, "practice" | "optionalSuffix" | "helperUpdate">>(),
  stepIds: uuid("step_ids").array().notNull().default(sql`'{}'::uuid[]`),
  status: text("status", {
    enum: ["pending", "sending", "sent", "failed", "cancelled"],
  }).notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  linqMessageId: text("linq_message_id"),
  deliveryStatus: text("delivery_status", { enum: ["delivered", "failed"] }),
  lastError: text("last_error"),
  claimedAt: timestampWithZone("claimed_at"),
  sentAt: timestampWithZone("sent_at"),
  nudged: boolean("nudged").notNull().default(false),
}, (table) => [
  index("outbox_due_idx").on(table.sendAt).where(sql`${table.status} = 'pending'`),
  index("outbox_user_idx").on(table.userId),
  index("outbox_plan_idx").on(table.planId),
  index("outbox_linq_message_idx").on(table.linqMessageId),
  index("outbox_chat_sent_idx").on(table.chatId, table.sentAt).where(sql`${table.status} = 'sent'`),
]);

export const inboundEvents = pgTable("inbound_events", {
  eventId: text("event_id").primaryKey(),
  receivedAt: timestampWithZone("received_at").notNull().defaultNow(),
  processed: boolean("processed").notNull().default(false),
  liveImessage: boolean("live_imessage").notNull().default(false),
  payload: jsonb("payload").$type<InboundPayload>(),
  availableAt: timestampWithZone("available_at").notNull().defaultNow(),
}, (table) => [index("inbound_due_idx").on(table.availableAt)
  .where(sql`${table.processed} = false and ${table.payload} is not null`),
  index("inbound_live_imessage_idx").on(table.receivedAt).where(sql`${table.liveImessage}`)]);

export const metricsDaily = pgTable("metrics_daily", {
  day: date("day").primaryKey(),
  realUsers: integer("real_users").notNull().default(0),
  plans: integer("plans").notNull().default(0),
  stepsSent: integer("steps_sent").notNull().default(0),
  sends: integer("sends").notNull().default(0),
  receives: integer("receives").notNull().default(0),
});
