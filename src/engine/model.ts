import type { DateTime } from "luxon";
import type { Schedule } from "../planner/schedule.ts";
import type { ParsedMenu } from "../planner/parseMenu.ts";
import type { ClockStyle } from "./copy.ts";

export type Service = "iMessage" | "SMS" | "RCS";
export type UserState = "NEW" | "ASK_TZ" | "IDLE" | "AWAIT_MENU" | "AWAIT_CONFIRM" | "COOKING" | "PRACTICE" | "DONE";
export type PlanStatus = "draft" | "confirmed" | "cooking" | "done" | "cancelled";
export type NoticeStatus = "pending" | "sending" | "sent" | "failed" | "cancelled";

export interface ContactIdentity {
  handleHash: string;
  chatId: string;
  tz: string;
  zoneKnown: boolean;
  clock: ClockStyle;
  service: Service;
  countryCode: string | null;
  isTester: boolean;
}

export interface Contact extends ContactIdentity {
  id: string;
  state: UserState;
  lastSeenAt: DateTime;
  city?: string;
  draft?: { text: string; mode: "real" | "practice" };
}

export interface Dinner {
  id: string;
  mode: "real" | "practice";
  status: PlanStatus;
  menuRaw: string;
  menu?: ParsedMenu;
  schedule: Schedule;
  practice?: { speed: number; startedAt: DateTime; planOrigin: DateTime };
  createdAt: DateTime;
  joinCode?: string;
  joinExpiresAt?: string;
  helpers?: Helper[];
  helperUpdates?: boolean;
}

export interface Helper {
  userId: string;
  name?: string;
  ready?: boolean;
  choices?: string[];
}

export interface NoticeDraft {
  id: string;
  userId: string | null;
  planId: string | null;
  chatId: string;
  service: Service;
  kind: "reply" | "step" | "complete";
  body: string;
  optionalSuffix?: string;
  helperUpdate?: boolean;
  stepIds: string[];
  sendAt: DateTime;
  practice: boolean;
}

export interface Notice extends NoticeDraft {
  status: NoticeStatus;
  attempts: number;
  claimedAt?: DateTime;
  sentAt?: DateTime;
  linqMessageId?: string;
  lastError?: string;
  nudged: boolean;
}

export interface Conversation {
  contact: Contact;
  plan: Dinner | null;
  notices: Notice[];
  owner?: Contact;
  helpers?: Contact[];
}

export interface Turn {
  contact: Contact | null;
  plan: Dinner | null;
  cancel?: "timed" | "all";
  enqueue: NoticeDraft[];
}

export interface ConversationStore {
  runTurn(identity: ContactIdentity, now: DateTime, decide: (state: Conversation) => Promise<Turn>, eventId?: string, joinCode?: string): Promise<void>;
}
