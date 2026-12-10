import type { InferSelectModel } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const user = pgTable("User", {
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  email: varchar("email", { length: 64 }).notNull(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  id: uuid("id").primaryKey().notNull().defaultRandom(),
  image: text("image"),
  isAnonymous: boolean("isAnonymous").notNull().default(false),
  name: text("name"),
  password: varchar("password", { length: 64 }),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
});

export type User = InferSelectModel<typeof user>;

export const supabaseConnection = pgTable("SupabaseConnection", {
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  encryptedCredentials: text("encryptedCredentials").notNull(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
  userId: uuid("userId")
    .primaryKey()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export type SupabaseConnection = InferSelectModel<typeof supabaseConnection>;

export const chat = pgTable("Chat", {
  createdAt: timestamp("createdAt").notNull(),
  id: uuid("id").primaryKey().notNull().defaultRandom(),
  title: text("title").notNull(),
  userId: uuid("userId")
    .notNull()
    .references(() => user.id),
  visibility: varchar("visibility", { enum: ["public", "private"] })
    .notNull()
    .default("private"),
});

export type Chat = InferSelectModel<typeof chat>;

export const message = pgTable("Message_v2", {
  attachments: json("attachments").notNull(),
  chatId: uuid("chatId")
    .notNull()
    .references(() => chat.id),
  createdAt: timestamp("createdAt").notNull(),
  id: uuid("id").primaryKey().notNull().defaultRandom(),
  parts: json("parts").notNull(),
  role: varchar("role").notNull(),
});

export type DBMessage = InferSelectModel<typeof message>;

export const vote = pgTable(
  "Vote_v2",
  {
    chatId: uuid("chatId")
      .notNull()
      .references(() => chat.id),
    isUpvoted: boolean("isUpvoted").notNull(),
    messageId: uuid("messageId")
      .notNull()
      .references(() => message.id),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.chatId, table.messageId] }),
  })
);

export type Vote = InferSelectModel<typeof vote>;

export const document = pgTable(
  "Document",
  {
    content: text("content"),
    createdAt: timestamp("createdAt").notNull(),
    id: uuid("id").notNull().defaultRandom(),
    kind: varchar("text", { enum: ["text", "code", "image", "sheet"] })
      .notNull()
      .default("text"),
    title: text("title").notNull(),
    userId: uuid("userId")
      .notNull()
      .references(() => user.id),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.id, table.createdAt] }),
  })
);

export type Document = InferSelectModel<typeof document>;

export const suggestion = pgTable(
  "Suggestion",
  {
    createdAt: timestamp("createdAt").notNull(),
    description: text("description"),
    documentCreatedAt: timestamp("documentCreatedAt").notNull(),
    documentId: uuid("documentId").notNull(),
    id: uuid("id").notNull().defaultRandom(),
    isResolved: boolean("isResolved").notNull().default(false),
    originalText: text("originalText").notNull(),
    suggestedText: text("suggestedText").notNull(),
    userId: uuid("userId")
      .notNull()
      .references(() => user.id),
  },
  (table) => ({
    documentRef: foreignKey({
      columns: [table.documentId, table.documentCreatedAt],
      foreignColumns: [document.id, document.createdAt],
    }),
    pk: primaryKey({ columns: [table.id] }),
  })
);

export type Suggestion = InferSelectModel<typeof suggestion>;

export const stream = pgTable(
  "Stream",
  {
    chatId: uuid("chatId").notNull(),
    createdAt: timestamp("createdAt").notNull(),
    id: uuid("id").notNull().defaultRandom(),
  },
  (table) => ({
    chatRef: foreignKey({
      columns: [table.chatId],
      foreignColumns: [chat.id],
    }),
    pk: primaryKey({ columns: [table.id] }),
  })
);

export type Stream = InferSelectModel<typeof stream>;

/** One immutable review snapshot. Edits create a new campaign draft. */
export const voiceCampaign = pgTable(
  "VoiceCampaign",
  {
    approvedAt: timestamp("approvedAt"),
    approvedBy: uuid("approvedBy").references(() => user.id, {
      onDelete: "set null",
    }),
    chatId: uuid("chatId").references(() => chat.id, { onDelete: "set null" }),
    createdAt: timestamp("createdAt").notNull().defaultNow(),
    encryptedSnapshot: text("encryptedSnapshot").notNull(),
    id: uuid("id").primaryKey().notNull().defaultRandom(),
    ownerId: uuid("ownerId")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    provider: varchar("provider", { length: 24 }).notNull().default("mock"),
    roleId: varchar("roleId", { length: 32 }).notNull(),
    snapshotDigest: varchar("snapshotDigest", { length: 64 }).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("draft"),
    updatedAt: timestamp("updatedAt").notNull().defaultNow(),
  },
  (table) => [
    index("VoiceCampaign_owner_created_idx").on(table.ownerId, table.createdAt),
    index("VoiceCampaign_status_updated_idx").on(table.status, table.updatedAt),
  ]
);

export type VoiceCampaign = InferSelectModel<typeof voiceCampaign>;

/** Each selected recipient is encrypted independently for worker access. */
export const voiceCampaignTarget = pgTable(
  "VoiceCampaignTarget",
  {
    campaignId: uuid("campaignId")
      .notNull()
      .references(() => voiceCampaign.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").notNull().defaultNow(),
    encryptedTarget: text("encryptedTarget").notNull(),
    id: uuid("id").primaryKey().notNull().defaultRandom(),
    identityDigest: varchar("identityDigest", { length: 64 }).notNull(),
    ordinal: integer("ordinal").notNull(),
  },
  (table) => [
    uniqueIndex("VoiceCampaignTarget_campaign_ordinal_uq").on(
      table.campaignId,
      table.ordinal
    ),
    uniqueIndex("VoiceCampaignTarget_campaign_identity_uq").on(
      table.campaignId,
      table.identityDigest
    ),
  ]
);

export type VoiceCampaignTarget = InferSelectModel<typeof voiceCampaignTarget>;

/** Provider state, telephony outcome, and business acknowledgement stay separate. */
export const voiceExecution = pgTable(
  "VoiceExecution",
  {
    artifactStatus: varchar("artifactStatus", { length: 32 })
      .notNull()
      .default("unknown"),
    businessAcknowledgement: varchar("businessAcknowledgement", { length: 32 })
      .notNull()
      .default("unknown"),
    campaignId: uuid("campaignId")
      .notNull()
      .references(() => voiceCampaign.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").notNull().defaultNow(),
    encryptedProviderData: text("encryptedProviderData"),
    executionId: varchar("executionId", { length: 256 }),
    id: uuid("id").primaryKey().notNull().defaultRandom(),
    lastProviderEventAt: timestamp("lastProviderEventAt"),
    provider: varchar("provider", { length: 24 }).notNull(),
    providerStatus: varchar("providerStatus", { length: 64 })
      .notNull()
      .default("queued"),
    targetId: uuid("targetId")
      .notNull()
      .references(() => voiceCampaignTarget.id, { onDelete: "cascade" }),
    telephonyOutcome: varchar("telephonyOutcome", { length: 32 })
      .notNull()
      .default("unknown"),
    updatedAt: timestamp("updatedAt").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("VoiceExecution_provider_execution_uq").on(
      table.provider,
      table.executionId
    ),
    uniqueIndex("VoiceExecution_target_uq").on(table.targetId),
    index("VoiceExecution_campaign_created_idx").on(
      table.campaignId,
      table.createdAt
    ),
  ]
);

export type VoiceExecution = InferSelectModel<typeof voiceExecution>;

/** PostgreSQL-backed outbox. Only the separately run worker submits calls. */
export const voiceOutbox = pgTable(
  "VoiceOutbox",
  {
    attempts: integer("attempts").notNull().default(0),
    campaignId: uuid("campaignId")
      .notNull()
      .references(() => voiceCampaign.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").notNull().defaultNow(),
    id: uuid("id").primaryKey().notNull().defaultRandom(),
    lastErrorCode: varchar("lastErrorCode", { length: 64 }),
    leaseUntil: timestamp("leaseUntil"),
    nextAttemptAt: timestamp("nextAttemptAt").notNull().defaultNow(),
    status: varchar("status", { length: 32 }).notNull().default("pending"),
    targetId: uuid("targetId")
      .notNull()
      .references(() => voiceCampaignTarget.id, { onDelete: "cascade" }),
    updatedAt: timestamp("updatedAt").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("VoiceOutbox_target_uq").on(table.targetId),
    index("VoiceOutbox_ready_idx").on(table.status, table.nextAttemptAt),
    index("VoiceOutbox_lease_idx").on(table.status, table.leaseUntil),
  ]
);

export type VoiceOutbox = InferSelectModel<typeof voiceOutbox>;

/** Webhook receipt is committed before the route acknowledges it. */
export const voiceWebhookInbox = pgTable(
  "VoiceWebhookInbox",
  {
    createdAt: timestamp("createdAt").notNull().defaultNow(),
    encryptedPayload: text("encryptedPayload").notNull(),
    executionId: varchar("executionId", { length: 256 }),
    id: uuid("id").primaryKey().notNull().defaultRandom(),
    payloadDigest: varchar("payloadDigest", { length: 64 }).notNull(),
    processedAt: timestamp("processedAt"),
    providerEventAt: timestamp("providerEventAt"),
    state: varchar("state", { length: 24 }).notNull().default("pending"),
    status: varchar("status", { length: 64 }),
  },
  (table) => [
    uniqueIndex("VoiceWebhookInbox_payload_digest_uq").on(table.payloadDigest),
    index("VoiceWebhookInbox_execution_created_idx").on(
      table.executionId,
      table.createdAt
    ),
    index("VoiceWebhookInbox_state_created_idx").on(
      table.state,
      table.createdAt
    ),
  ]
);

export type VoiceWebhookInbox = InferSelectModel<typeof voiceWebhookInbox>;

export const voiceCampaignAudit = pgTable(
  "VoiceCampaignAudit",
  {
    action: varchar("action", { length: 48 }).notNull(),
    actorId: uuid("actorId")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    campaignId: uuid("campaignId")
      .notNull()
      .references(() => voiceCampaign.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").notNull().defaultNow(),
    id: uuid("id").primaryKey().notNull().defaultRandom(),
    metadata:
      jsonb("metadata").$type<Record<string, string | number | boolean>>(),
  },
  (table) => [
    index("VoiceCampaignAudit_campaign_created_idx").on(
      table.campaignId,
      table.createdAt
    ),
  ]
);

export type VoiceCampaignAudit = InferSelectModel<typeof voiceCampaignAudit>;
