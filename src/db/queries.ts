import { and, asc, desc, eq, gt, inArray, isNotNull, lt, lte, notInArray, notLike, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DateTime } from "luxon";
import type { Contact, ContactIdentity, Conversation, Dinner, Notice, NoticeDraft, Turn } from "../engine/model.ts";
import { knownCities } from "../engine/locations.ts";
import { DRY_RUN_CHAT_PREFIX } from "../linq/inbound.ts";
import { dishes, isDishKey } from "../planner/dishes.ts";
import { overnightSteps, reminderTime } from "../planner/schedule.ts";
import type { Schedule, ScheduledDish, ScheduledStep } from "../planner/schedule.ts";
import { overdueCatchUps } from "../scheduler/loop.ts";
import type { DeliveryContext, DeliveryResult } from "../scheduler/loop.ts";
import { inboundEvents, metricsDaily, outbox, planDishes, plans, steps, users } from "./schema.ts";

type Database = NodePgDatabase;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type PlanRow = typeof plans.$inferSelect;
type OutboxRow = typeof outbox.$inferSelect;

const cityCallingCodes = JSON.stringify(Object.fromEntries(
  Object.entries(knownCities).map(([key, { zone, callingCode }]) => [key, { [zone]: callingCode }]),
));

function readContact(row: typeof users.$inferSelect, identity?: ContactIdentity): Contact {
  return {
    handleHash: row.handleHash, chatId: row.chatId, service: row.service,
    countryCode: row.countryCode, isTester: row.isTester, ...identity,
    id: row.id, state: row.state, tz: row.tz,
    zoneKnown: row.zoneKnown ?? identity?.zoneKnown ?? false, clock: row.clock ?? identity?.clock ?? "12h",
    city: row.city ?? undefined, draft: row.draft ?? undefined,
    lastSeenAt: DateTime.fromJSDate(row.lastSeenAt),
  };
}

function readNotice(row: OutboxRow, fallback?: Pick<Contact, "chatId" | "service">): Notice {
  return {
    id: row.id, userId: row.userId, planId: row.planId,
    chatId: row.chatId ?? fallback?.chatId ?? "",
    service: row.service ?? fallback?.service ?? "SMS",
    kind: row.kind ?? (row.stepIds.length ? "step" : "reply"),
    sendAt: DateTime.fromJSDate(row.sendAt), body: row.body, stepIds: row.stepIds,
    practice: row.details?.practice ?? false, optionalSuffix: row.details?.optionalSuffix,
    helperUpdate: row.details?.helperUpdate,
    status: row.status, attempts: row.attempts, nudged: row.nudged,
    claimedAt: row.claimedAt ? DateTime.fromJSDate(row.claimedAt) : undefined,
    sentAt: row.sentAt ? DateTime.fromJSDate(row.sentAt) : undefined,
    linqMessageId: row.linqMessageId ?? undefined, lastError: row.lastError ?? undefined,
  };
}

async function readPlan(tx: Transaction, row: PlanRow, contact: Contact): Promise<Dinner> {
  const zone = row.details?.zone ?? contact.tz;
  const at = (date: Date) => DateTime.fromJSDate(date, { zone });
  const eatAt = at(row.eatAt);
  const requestedEatAt = row.details ? DateTime.fromISO(row.details.requestedEatAt, { zone }) : eatAt;
  const quietHours = row.details?.quietHours ?? row.mode === "real";
  const storedDishes = await tx.select().from(planDishes).where(eq(planDishes.planId, row.id));
  const scheduledDishes: ScheduledDish[] = storedDishes.map((dish) => {
    const library = isDishKey(dish.dishKey) ? dishes[dish.dishKey] : undefined;
    return {
      id: dish.id, key: dish.dishKey, label: dish.label, servings: dish.servings,
      assigneeUserId: dish.assigneeUserId ?? undefined,
      safety: library?.safety, holdNote: library?.holdNote,
      assumedServings: dish.details?.assumedServings ?? false,
      assumedWeight: dish.details?.assumedWeight, estimated: dish.details?.estimated ?? !library,
    };
  });
  const storedSteps = await tx.select().from(steps).where(eq(steps.planId, row.id)).orderBy(asc(steps.startsAt), asc(steps.seq));
  const scheduledSteps: ScheduledStep[] = storedSteps.flatMap((step) => {
    const dish = scheduledDishes.find(({ id }) => id === step.dishId);
    if (!dish) return [];
    const startsAt = at(step.startsAt);
    return [{
      id: step.id, dishId: dish.id, dishKey: dish.key, dishLabel: dish.label,
      seq: step.seq, text: step.text, startsAt, remindAt: reminderTime(startsAt, quietHours),
      durationMin: step.durationMin, kind: step.kind, status: step.status, dependsOn: step.dependsOn,
      passiveStartedAt: step.details?.passiveStartedAt ? DateTime.fromISO(step.details.passiveStartedAt, { zone }) : undefined,
      rideAlong: step.details?.rideAlong ?? false, batchCount: step.details?.batchCount ?? 1,
      ovenC: step.details?.ovenC, conflict: step.details?.conflict, practiceSecondary: step.details?.practiceSecondary,
    }];
  });
  const schedule: Schedule = {
    eatAt, requestedEatAt, quietHours, tooSoon: row.details?.tooSoon ?? (eatAt > requestedEatAt),
    startsAt: scheduledSteps.find((step) => step.status !== "skipped")?.startsAt ?? eatAt,
    dishes: scheduledDishes, steps: scheduledSteps,
    overnightSteps: overnightSteps(scheduledSteps, eatAt), warnings: row.details?.warnings ?? [], oven: row.details?.oven,
  };
  const practice = row.details?.practice;
  return {
    id: row.id, mode: row.mode, status: row.status, menuRaw: row.menuRaw,
    joinCode: row.joinCode ?? undefined, joinExpiresAt: row.details?.joinExpiresAt,
    helpers: row.details?.helpers, helperUpdates: row.details?.helperUpdates,
    menu: row.details?.menu, schedule, createdAt: at(row.createdAt),
    practice: practice ? {
      speed: row.speed, startedAt: DateTime.fromISO(practice.startedAt, { zone }),
      planOrigin: DateTime.fromISO(practice.planOrigin, { zone }),
    } : undefined,
  };
}

function noticeValues(draft: NoticeDraft): typeof outbox.$inferInsert {
  return {
    id: draft.id, userId: draft.userId, planId: draft.planId, chatId: draft.chatId,
    service: draft.service, kind: draft.kind, body: draft.body, stepIds: draft.stepIds,
    sendAt: draft.sendAt.toJSDate(), details: {
      practice: draft.practice, optionalSuffix: draft.optionalSuffix, helperUpdate: draft.helperUpdate,
    },
  };
}

function stepDetails(step: ScheduledStep) {
  return {
    rideAlong: step.rideAlong, batchCount: step.batchCount, ovenC: step.ovenC,
    conflict: step.conflict, practiceSecondary: step.practiceSecondary,
    passiveStartedAt: step.passiveStartedAt?.toISO() ?? undefined,
  };
}

async function savePlan(tx: Transaction, dinner: Dinner, contact: Contact, previous: Dinner | null) {
  const { schedule, practice } = dinner;
  const details = {
    zone: schedule.eatAt.zoneName ?? "UTC", requestedEatAt: schedule.requestedEatAt.toISO()!,
    quietHours: schedule.quietHours, tooSoon: schedule.tooSoon, warnings: schedule.warnings, oven: schedule.oven, menu: dinner.menu,
    dryRun: contact.chatId.startsWith(DRY_RUN_CHAT_PREFIX),
    joinExpiresAt: dinner.joinExpiresAt, helpers: dinner.helpers, helperUpdates: dinner.helperUpdates,
    practice: practice ? { startedAt: practice.startedAt.toISO()!, planOrigin: practice.planOrigin.toISO()! } : undefined,
  };
  const record = {
    menuRaw: dinner.menuRaw, eatAt: schedule.eatAt.toJSDate(), status: dinner.status, details,
    speed: practice?.speed ?? 1, joinCode: dinner.joinCode ?? null,
  };
  if (previous?.id === dinner.id) {
    await tx.update(plans).set(record).where(eq(plans.id, dinner.id));
    for (const dish of schedule.dishes) {
      const old = previous.schedule.dishes.find(({ id }) => id === dish.id);
      if (old?.assigneeUserId !== dish.assigneeUserId) {
        await tx.update(planDishes).set({ assigneeUserId: dish.assigneeUserId ?? null })
          .where(eq(planDishes.id, dish.id));
      }
    }
    for (const step of schedule.steps) {
      const old = previous.schedule.steps.find(({ id }) => id === step.id);
      if (old?.status !== step.status || old.startsAt.toMillis() !== step.startsAt.toMillis()
        || old.passiveStartedAt?.toMillis() !== step.passiveStartedAt?.toMillis()) {
        await tx.update(steps).set({ status: step.status, startsAt: step.startsAt.toJSDate(), details: stepDetails(step) })
          .where(eq(steps.id, step.id));
      }
    }
    return;
  }
  await tx.insert(plans).values({
    ...record, id: dinner.id, ownerUserId: contact.id, mode: dinner.mode, createdAt: dinner.createdAt.toJSDate(),
  });
  if (schedule.dishes.length) {
    await tx.insert(planDishes).values(schedule.dishes.map((dish) => ({
      id: dish.id, planId: dinner.id, dishKey: dish.key, label: dish.label, servings: dish.servings,
      assigneeUserId: dish.assigneeUserId,
      details: { assumedServings: dish.assumedServings, assumedWeight: dish.assumedWeight, estimated: dish.estimated },
    })));
  }
  if (schedule.steps.length) {
    await tx.insert(steps).values(schedule.steps.map((step) => ({
      id: step.id, planId: dinner.id, dishId: step.dishId, seq: step.seq, text: step.text,
      startsAt: step.startsAt.toJSDate(), durationMin: step.durationMin, kind: step.kind,
      status: step.status, dependsOn: step.dependsOn,
      details: stepDetails(step),
    })));
  }
}

async function incrementDay(tx: Transaction, now: DateTime, field: "receives" | "sends" | "plans" | "realUsers", stepCount = 0) {
  const day = now.toUTC().toISODate()!;
  await tx.insert(metricsDaily).values({ day, [field]: 1, stepsSent: stepCount })
    .onConflictDoUpdate({ target: metricsDaily.day, set: {
      [field]: sql`${metricsDaily[field]} + 1`,
      stepsSent: sql`${metricsDaily.stepsSent} + ${stepCount}`,
    } });
}

function lease(notice: Notice, includeCancelled = false) {
  return and(eq(outbox.id, notice.id),
    includeCancelled ? inArray(outbox.status, ["sending", "cancelled"]) : eq(outbox.status, "sending"),
    eq(outbox.claimedAt, notice.claimedAt?.toJSDate() ?? new Date(0)));
}

export function createPostgresStore(db: Database) {
  return {
    async runTurn(identity: ContactIdentity, now: DateTime, decide: (state: Conversation) => Promise<Turn>, eventId?: string, joinCode?: string): Promise<void> {
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${identity.handleHash}, 0))`);
        if (eventId) {
          const [event] = await tx.select({ processed: inboundEvents.processed }).from(inboundEvents)
            .where(eq(inboundEvents.eventId, eventId)).for("update");
          if (!event || event.processed) return;
        }
        const [newContact] = await tx.insert(users).values({
          handleHash: identity.handleHash, chatId: identity.chatId, tz: identity.tz,
          zoneKnown: identity.zoneKnown, clock: identity.clock, service: identity.service,
          countryCode: identity.countryCode, isTester: identity.isTester, lastSeenAt: now.toJSDate(),
        }).onConflictDoNothing({ target: users.handleHash }).returning({ id: users.id });
        const [row] = await tx.select().from(users).where(eq(users.handleHash, identity.handleHash)).for("no key update");
        const contact = readContact(row!, identity);
        const productionChat = !identity.chatId.startsWith(DRY_RUN_CHAT_PREFIX);
        const owns = eq(plans.ownerUserId, contact.id);
        const member = sql`${plans.details}->'helpers' @> ${JSON.stringify([{ userId: contact.id }])}::jsonb`;
        const invite = joinCode ? eq(plans.joinCode, joinCode) : sql`false`;
        const [active] = await tx.select().from(plans).where(and(
          sql`(${owns} or ((${member} or ${invite}) and coalesce(${plans.details}->>'dryRun', 'false') = ${String(!productionChat)}))`,
          inArray(plans.status, ["draft", "confirmed", "cooking"]),
        )).orderBy(sql`case when ${owns} then 0 when ${member} then 1 else 2 end`, desc(plans.createdAt))
          .limit(1).for("no key update");
        const [host] = active && active.ownerUserId !== contact.id
          ? await tx.select().from(users).where(eq(users.id, active.ownerUserId)) : [];
        const owner = host ? readContact(host) : undefined;
        const previous = active ? await readPlan(tx, active, owner ?? contact) : null;
        const notices = previous ? (await tx.select().from(outbox).where(and(
          eq(outbox.planId, previous.id), inArray(outbox.status, ["pending", "sending", "sent"]),
        ))).map((item) => readNotice(item, contact)) : [];
        const statePlan = previous
          ? { ...previous, schedule: { ...previous.schedule, steps: previous.schedule.steps.map((step) => ({ ...step })) } }
          : null;
        const helperIds = previous?.helpers?.map(({ userId }) => userId) ?? [];
        const members = helperIds.length ? await tx.select().from(users).where(inArray(users.id, helperIds)) : [];
        const result = await decide({ contact, plan: statePlan, notices, owner, helpers: members.map((row) => readContact(row)) });
        const newPlan = !owner && result.plan && result.plan.id !== previous?.id;
        const actuallyPlanned = sql`coalesce(${plans.details}->>'dryRun', 'false') <> 'true'`;
        const [olderPlan] = newPlan && productionChat && !identity.isTester
          ? await tx.select({ id: plans.id }).from(plans)
            .where(and(eq(plans.ownerUserId, contact.id), actuallyPlanned)).limit(1)
          : [];
        if (!result.contact) {
          if (!owner && previous) await tx.update(outbox).set({ status: "cancelled" }).where(and(
            eq(outbox.planId, previous.id), inArray(outbox.status, ["pending", "sending"]),
          ));
          if (owner && result.plan) await savePlan(tx, result.plan, owner, previous);
          await tx.delete(users).where(eq(users.id, contact.id));
          await tx.update(inboundEvents).set({ processed: true, payload: null }).where(and(
            eq(inboundEvents.processed, false),
            sql`${inboundEvents.payload}->'identity'->>'handleHash' = ${identity.handleHash}`,
          ));
        } else {
          const updated = result.contact;
          await tx.update(users).set({
            chatId: updated.chatId, service: updated.service, tz: updated.tz, clock: updated.clock,
            zoneKnown: updated.zoneKnown, city: updated.city ?? null, draft: updated.draft ?? null,
            isTester: updated.isTester, state: updated.state, lastSeenAt: now.toJSDate(),
          }).where(eq(users.id, contact.id));
          const replacing = !owner && previous && result.plan?.id !== previous.id;
          if (replacing) {
            await tx.update(plans).set({ status: "cancelled", joinCode: null }).where(eq(plans.id, previous.id));
          }
          if (result.plan) {
            await savePlan(tx, result.plan, owner ?? updated, previous);
          }
        }
        const activeNotice = inArray(outbox.status, ["pending", "sending"]);
        if (result.cancel === "all" && !owner) {
          await tx.update(outbox).set({ status: "cancelled" }).where(and(eq(outbox.userId, contact.id), activeNotice));
        }
        if (previous && ((!owner && result.plan?.id !== previous.id) || result.cancel)) {
          const cancelAll = !owner && (result.cancel === "all" || result.plan?.id !== previous.id);
          await tx.update(outbox).set({ status: "cancelled" }).where(and(
            eq(outbox.planId, previous.id), activeNotice,
            cancelAll ? undefined : sql`(${outbox.kind} in ('step', 'complete') or ${outbox.details}->>'helperUpdate' = 'true')`,
          ));
        }
        if (result.enqueue.length) {
          await tx.insert(outbox).values(result.enqueue.map(noticeValues));
        }
        if (productionChat) {
          await incrementDay(tx, now, "receives");
          if (newPlan) {
            await incrementDay(tx, now, "plans");
            if (!olderPlan && !identity.isTester) await incrementDay(tx, now, "realUsers");
          }
          if (newContact) {
            const [current] = await tx.select({ contacts: sql<number>`count(*)::int` }).from(users)
              .where(notLike(users.chatId, `${DRY_RUN_CHAT_PREFIX}%`));
            if ((current?.contacts ?? 0) >= 90) console.warn("Linq contact count reached 90");
          }
        }
        if (eventId) await tx.update(inboundEvents).set({
          processed: true, payload: null, liveImessage: productionChat && identity.service === "iMessage",
        })
          .where(eq(inboundEvents.eventId, eventId));
      });
    },

    async claimDue(now: DateTime, limit: number): Promise<Notice[]> {
      return db.transaction(async (tx) => {
        await tx.update(outbox).set({ status: "pending" }).where(and(
          eq(outbox.status, "sending"), lt(outbox.claimedAt, now.minus({ minutes: 2 }).toJSDate()),
        ));
        const due = and(eq(outbox.status, "pending"), lte(outbox.sendAt, now.toJSDate()));
        const select = () => tx.select({ row: outbox, chatId: users.chatId, service: users.service }).from(outbox)
          .leftJoin(users, eq(outbox.userId, users.id));
        const materialize = ({ row, chatId, service }: { row: OutboxRow; chatId: string | null; service: Contact["service"] | null }) =>
          readNotice(row, { chatId: chatId ?? "", service: service ?? "SMS" });
        const initial = (await select().where(due).orderBy(asc(outbox.sendAt)).limit(limit)
          .for("update", { of: outbox, skipLocked: true })).map(materialize);
        if (!initial.length) return [];
        const stalePlans = [...new Set(overdueCatchUps(initial, now).flatMap((group) => group.flatMap((row) =>
          row.planId ? [row.planId] : [],
        )))];
        const extra = stalePlans.length ? (await select().where(and(
          due, notInArray(outbox.id, initial.map(({ id }) => id)),
          inArray(outbox.planId, stalePlans), inArray(outbox.kind, ["step", "complete"]),
        )).for("update", { of: outbox, skipLocked: true })).map(materialize) : [];
        const claimed = [...initial, ...extra].sort((a, b) => a.sendAt.toMillis() - b.sendAt.toMillis());
        await tx.update(outbox).set({ status: "sending", claimedAt: now.toJSDate() })
          .where(inArray(outbox.id, claimed.map(({ id }) => id)));
        return claimed.map((notice) => ({ ...notice, status: "sending", claimedAt: now }));
      });
    },

    async consolidate(anchor: Notice, catchUp: Notice[], body: string): Promise<Notice | null> {
      return db.transaction(async (tx) => {
        const rows = await tx.select().from(outbox).where(and(
          inArray(outbox.id, catchUp.map(({ id }) => id)), eq(outbox.status, "sending"),
          eq(outbox.claimedAt, anchor.claimedAt!.toJSDate()),
        )).for("update");
        if (!rows.some(({ id }) => id === anchor.id)) return null;
        const stepIds = [...new Set(rows.flatMap((row) => row.stepIds))];
        const discard = rows.filter(({ id }) => id !== anchor.id).map(({ id }) => id);
        if (discard.length) await tx.update(outbox).set({ status: "cancelled" }).where(inArray(outbox.id, discard));
        await tx.update(outbox).set({ body, stepIds }).where(lease(anchor));
        return { ...anchor, body, stepIds };
      });
    },

    async deliveryContext(notice: Notice, now: DateTime): Promise<DeliveryContext> {
      const [waiting] = await db.select({ id: outbox.id }).from(outbox).where(lease(notice));
      const [totals] = await db.select({ sends: sql<number>`coalesce(sum(${metricsDaily.sends}), 0)::int` }).from(metricsDaily);
      const recent = await db.select({ sentAt: outbox.sentAt }).from(outbox).where(and(
        eq(outbox.chatId, notice.chatId), eq(outbox.status, "sent"), gt(outbox.sentAt, now.minus({ minutes: 1 }).toJSDate()),
      ));
      const [contact] = notice.userId ? await db.select({ lastSeenAt: users.lastSeenAt }).from(users)
        .where(eq(users.id, notice.userId)) : [];
      const [state] = notice.planId ? await db.select({
        nudged: sql<boolean>`coalesce(bool_or(${outbox.nudged}), false)`,
        unanswered: contact ? sql<number>`count(*) filter (where ${outbox.kind} = 'step' and ${outbox.sentAt} > ${contact.lastSeenAt.toISOString()}::timestamptz)::int` : sql<number>`0`,
      }).from(outbox).where(and(
        eq(outbox.planId, notice.planId), notice.userId ? eq(outbox.userId, notice.userId) : undefined,
        eq(outbox.status, "sent"), isNotNull(outbox.sentAt),
      )) : [];
      const [lastPractice] = notice.planId && notice.practice ? await db.select({ sentAt: outbox.sentAt }).from(outbox)
        .where(and(eq(outbox.planId, notice.planId), eq(outbox.status, "sent"), isNotNull(outbox.sentAt)))
        .orderBy(desc(outbox.sentAt)).limit(1) : [];
      return {
        deliverable: Boolean(waiting), sendsTotal: totals?.sends ?? 0,
        recent: recent.flatMap(({ sentAt }) => sentAt ? [DateTime.fromJSDate(sentAt)] : []),
        unansweredSteps: state?.unanswered ?? 0, alreadyNudged: state?.nudged ?? false,
        lastPracticeAt: lastPractice?.sentAt ? DateTime.fromJSDate(lastPractice.sentAt) : undefined,
      };
    },

    async settle(notice: Notice, result: DeliveryResult): Promise<void> {
      await db.transaction(async (tx) => {
        if (notice.userId) await tx.select({ id: users.id }).from(users).where(eq(users.id, notice.userId)).for("no key update");
        if (notice.planId) await tx.select({ id: plans.id }).from(plans).where(eq(plans.id, notice.planId)).for("no key update");
        if (result.kind === "sent") {
          const [leaseRow] = await tx.select({ status: outbox.status }).from(outbox).where(lease(notice, true)).for("update");
          if (!leaseRow) return;
          const [row] = await tx.update(outbox).set({
            status: "sent", linqMessageId: result.messageId, sentAt: result.at.toJSDate(),
            nudged: result.nudged, lastError: null,
          }).where(lease(notice, true)).returning();
          if (!row) return;
          const cancelled = leaseRow.status === "cancelled";
          if (row.stepIds.length && !cancelled) {
            await tx.update(steps).set({ status: "sent" }).where(and(
              eq(steps.status, "pending"), inArray(steps.id, row.stepIds),
            ));
          }
          if (!cancelled && row.planId && row.kind === "complete") {
            const completed = await tx.update(plans).set({ status: "done" }).where(and(
              eq(plans.id, row.planId), inArray(plans.status, ["confirmed", "cooking"]),
            )).returning({ id: plans.id });
            if (completed.length && row.userId) {
              await tx.update(users).set({ state: "DONE" }).where(eq(users.id, row.userId));
            }
          } else if (!cancelled && row.planId && row.kind === "step") {
            await tx.update(plans).set({ status: "cooking" }).where(and(
              eq(plans.id, row.planId), eq(plans.status, "confirmed"),
            ));
          }
          if (!row.userId) await tx.delete(outbox).where(eq(outbox.id, row.id));
          if (!notice.chatId.startsWith(DRY_RUN_CHAT_PREFIX)) {
            await incrementDay(tx, result.at, "sends", row.stepIds.length);
          }
        } else if (result.kind === "failed" && !notice.userId) {
          await tx.delete(outbox).where(lease(notice));
        } else {
          await tx.update(outbox).set({
            status: result.kind === "retry" ? "pending" : "failed", attempts: result.attempts,
            sendAt: result.kind === "retry" ? result.at.toJSDate() : undefined, lastError: result.error ?? null,
          }).where(lease(notice));
        }
      });
    },

    async stats(testerHashes: readonly string[], now: DateTime) {
      const real = and(eq(users.isTester, false), notLike(users.chatId, `${DRY_RUN_CHAT_PREFIX}%`),
        testerHashes.length ? notInArray(users.handleHash, [...testerHashes]) : undefined);
      const countryCode = sql`coalesce(${users.countryCode}, case when ${users.zoneKnown} then
        (${cityCallingCodes}::jsonb -> lower(${users.city}) ->> ${users.tz}) end)`;
      const [[dinners], [texts], [totals], [contacts]] = await Promise.all([
        db.select({
          realCooks: sql<number>`count(distinct ${users.id})::int`,
          countries: sql<number>`count(distinct ${countryCode})::int`,
          plansCreated: sql<number>`count(*) filter (where ${plans.mode} = 'real')::int`,
          practiceRuns: sql<number>`count(*) filter (where ${plans.mode} = 'practice')::int`,
        }).from(plans).innerJoin(users, eq(plans.ownerUserId, users.id))
          .where(and(real, sql`coalesce(${plans.details}->>'dryRun', 'false') <> 'true'`)),
        db.select({ stepsTexted: sql<number>`coalesce(sum(cardinality(${outbox.stepIds})), 0)::int` })
          .from(outbox).innerJoin(users, eq(outbox.userId, users.id))
          .where(and(real, eq(outbox.status, "sent"), notLike(outbox.chatId, `${DRY_RUN_CHAT_PREFIX}%`))),
        db.select({ sendsTotal: sql<number>`coalesce(sum(${metricsDaily.sends}), 0)::int` }).from(metricsDaily),
        db.select({ contacts: sql<number>`count(*)::int` }).from(users)
          .where(notLike(users.chatId, `${DRY_RUN_CHAT_PREFIX}%`)),
      ]);
      return {
        realCooks: dinners?.realCooks ?? 0, countries: dinners?.countries ?? 0,
        plansCreated: dinners?.plansCreated ?? 0, practiceRuns: dinners?.practiceRuns ?? 0,
        stepsTexted: texts?.stepsTexted ?? 0, sendsTotal: totals?.sendsTotal ?? 0,
        contacts: contacts?.contacts ?? 0, updatedAt: now.toUTC().toISO()!,
      };
    },
  };
}
