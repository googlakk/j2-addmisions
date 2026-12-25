import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  jsonb,
  boolean,
  date,
  smallint,
  primaryKey,
  index,
  uniqueIndex,
  pgEnum,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const roleEnum = pgEnum("role", [
  "participant",
  "methodist",
  "support",
  "finance",
  "management",
  "admin",
]);
export const langEnum = pgEnum("lang", ["ky", "ru"]);
export const paymentStatusEnum = pgEnum("payment_status", [
  "created",
  "pending",
  "paid",
  "failed",
  "expired",
  "refunded",
]);
export const trackEnum = pgEnum("admission_track", ["college", "abroad"]);
export const questionTypeEnum = pgEnum("question_type", [
  "single",
  "multi",
  "number",
  "text",
]);
export const poolEnum = pgEnum("question_pool", ["main", "practice"]);
export const testKindEnum = pgEnum("test_kind", ["main", "practice"]);
export const testStatusEnum = pgEnum("test_status", ["draft", "published", "archived"]);
export const attemptStatusEnum = pgEnum("attempt_status", [
  "in_progress",
  "submitted",
  "expired",
]);

export const waves = pgTable("waves", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** Participants may start the main test between opensAt and closesAt. */
  opensAt: timestamp("opens_at", { withTimezone: true }).notNull(),
  closesAt: timestamp("closes_at", { withTimezone: true }).notNull(),
  capacity: integer("capacity"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phone: text("phone").notNull(),
    role: roleEnum("role").notNull().default("participant"),
    fullName: text("full_name"),
    birthDate: date("birth_date"),
    email: text("email"),
    grade: smallint("grade"),
    school: text("school"),
    region: text("region"),
    district: text("district"),
    testLang: langEnum("test_lang"),
    parentPhone: text("parent_phone"),
    source: text("source"),
    utm: jsonb("utm").$type<Record<string, string>>(),
    promoCode: text("promo_code"),
    consentAt: timestamp("consent_at", { withTimezone: true }),
    parentConsentAt: timestamp("parent_consent_at", { withTimezone: true }),
    waveId: uuid("wave_id").references(() => waves.id),
    profileCompletedAt: timestamp("profile_completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_phone_uq").on(t.phone),
    // Duplicate guard: same person (name + birth date) cannot register twice.
    uniqueIndex("users_name_birth_uq")
      .on(sql`lower(${t.fullName})`, t.birthDate)
      .where(sql`${t.fullName} is not null and ${t.birthDate} is not null`),
    index("users_source_idx").on(t.source),
    index("users_region_idx").on(t.region),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    /** sha256 of the opaque token stored in the cookie */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userAgent: text("user_agent"),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    /** Which admission the payment is for: each has its own price and access. */
    track: trackEnum("track").notNull().default("college"),
    provider: text("provider").notNull(),
    providerPaymentId: text("provider_payment_id"),
    /** amount in som (integer) */
    amount: integer("amount").notNull(),
    status: paymentStatusEnum("status").notNull().default("created"),
    payUrl: text("pay_url"),
    freeCode: text("free_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    failedReason: text("failed_reason"),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    refundReason: text("refund_reason"),
    refundedBy: uuid("refunded_by").references(() => users.id),
  },
  (t) => [
    index("payments_user_idx").on(t.userId),
    uniqueIndex("payments_provider_pid_uq").on(t.provider, t.providerPaymentId),
    // At most one successful payment per participant and admission track.
    uniqueIndex("payments_one_paid_uq")
      .on(t.userId, t.track)
      .where(sql`${t.status} = 'paid'`),
  ],
);

/** Every webhook we accept is stored once: the unique key makes repeats harmless. */
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    paymentId: uuid("payment_id").references(() => payments.id),
    payload: jsonb("payload").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("payment_events_uq").on(t.provider, t.eventId)],
);

export const freeCodes = pgTable("free_codes", {
  code: text("code").primaryKey(),
  note: text("note").notNull(),
  maxUses: integer("max_uses").notNull().default(1),
  usedCount: integer("used_count").notNull().default(0),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type LocalizedText = { ky: string; ru: string };
export type QuestionOption = { id: string; ky: string; ru: string };
export type QuestionAnswer =
  | { kind: "choice"; correct: string[] }
  | { kind: "number"; value: number; tolerance: number }
  | { kind: "text"; accepted: string[] };

export const questions = pgTable(
  "questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: questionTypeEnum("type").notNull(),
    pool: poolEnum("pool").notNull().default("main"),
    subject: text("subject").notNull(),
    topic: text("topic").notNull(),
    difficulty: smallint("difficulty").notNull(),
    points: integer("points").notNull().default(1),
    /** Both language versions live in one row: they are one unit. Markdown with images/tables/LaTeX. */
    stem: jsonb("stem").$type<LocalizedText>().notNull(),
    options: jsonb("options").$type<QuestionOption[]>().notNull().default([]),
    answer: jsonb("answer").$type<QuestionAnswer>().notNull(),
    archived: boolean("archived").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("questions_pick_idx").on(t.pool, t.subject, t.topic, t.difficulty)],
);

export type SectionRule = {
  subject: string;
  topic?: string;
  difficulty?: number;
  count: number;
};
export type TestSection = {
  id: string;
  title: LocalizedText;
  /** Optional per-section limit in seconds. */
  timeLimitSec?: number;
  rules: SectionRule[];
};

export const tests = pgTable("tests", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: testKindEnum("kind").notNull(),
  title: jsonb("title").$type<LocalizedText>().notNull(),
  status: testStatusEnum("status").notNull().default("draft"),
  /** New versions get a new row; parentId links them. */
  version: integer("version").notNull().default(1),
  parentId: uuid("parent_id"),
  durationSec: integer("duration_sec").notNull(),
  sections: jsonb("sections").$type<TestSection[]>().notNull(),
  passScore: integer("pass_score"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  publishedBy: uuid("published_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AttemptVariant = {
  sectionId: string;
  questionIds: string[];
  /** Shuffled option order for each choice question. */
  optionOrder: Record<string, string[]>;
}[];

export const attempts = pgTable(
  "attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id),
    kind: testKindEnum("kind").notNull(),
    lang: langEnum("lang").notNull(),
    status: attemptStatusEnum("status").notNull().default("in_progress"),
    variant: jsonb("variant").$type<AttemptVariant>().notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }).notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    /** Sections are issued one at a time; there is no way back. */
    currentSection: integer("current_section").notNull().default(0),
    sectionStartedAt: timestamp("section_started_at", { withTimezone: true }).notNull().defaultNow(),
    score: integer("score"),
    maxScore: integer("max_score"),
    focusLost: integer("focus_lost").notNull().default(0),
    sessionSwitches: integer("session_switches").notNull().default(0),
    flags: jsonb("flags").$type<string[]>().notNull().default([]),
  },
  (t) => [
    index("attempts_user_idx").on(t.userId),
    // One main attempt per participant.
    uniqueIndex("attempts_one_main_uq")
      .on(t.userId)
      .where(sql`${t.kind} = 'main'`),
  ],
);

export type AnswerResponse =
  | { kind: "choice"; selected: string[] }
  | { kind: "number"; value: number | null }
  | { kind: "text"; value: string };

export const answers = pgTable(
  "answers",
  {
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id),
    response: jsonb("response").$type<AnswerResponse>().notNull(),
    savedAt: timestamp("saved_at", { withTimezone: true }).notNull().defaultNow(),
    points: integer("points"),
  },
  (t) => [primaryKey({ columns: [t.attemptId, t.questionId] })],
);

export const essayStatusEnum = pgEnum("essay_status", ["draft", "submitted"]);

/** One essay per participant and track. The draft is saved while writing; a submitted essay is final. */
export const essays = pgTable(
  "essays",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    track: trackEnum("track").notNull(),
    status: essayStatusEnum("status").notNull().default("draft"),
    content: text("content").notNull().default(""),
    wordCount: integer("word_count").notNull().default(0),
    /** The task as it was when the essay was submitted: later edits do not rewrite history. */
    task: jsonb("task").$type<LocalizedText>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("essays_user_track_uq").on(t.userId, t.track), index("essays_status_idx").on(t.status, t.submittedAt)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id),
    action: text("action").notNull(),
    entity: text("entity"),
    entityId: text("entity_id"),
    meta: jsonb("meta"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_at_idx").on(t.at), index("audit_entity_idx").on(t.entity, t.entityId)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const leadKindEnum = pgEnum("lead_kind", ["student", "partner"]);
export const leadStatusEnum = pgEnum("lead_status", ["new", "in_progress", "done", "spam"]);

/** Requests from the public GPI site: consultations (students, parents) and partnerships (institutions). */
export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: leadKindEnum("kind").notNull(),
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
    organisation: text("organisation"),
    message: text("message"),
    /** Site language the request was sent from: en | ru | ky. */
    locale: text("locale").notNull(),
    utm: jsonb("utm"),
    status: leadStatusEnum("status").notNull().default("new"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("leads_created_idx").on(t.createdAt), index("leads_status_idx").on(t.status, t.kind)],
);
