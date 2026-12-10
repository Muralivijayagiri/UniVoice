CREATE TABLE IF NOT EXISTS "VoiceCampaign" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "ownerId" uuid NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "chatId" uuid REFERENCES "Chat"("id") ON DELETE SET NULL,
  "roleId" varchar(32) NOT NULL,
  "provider" varchar(24) NOT NULL DEFAULT 'mock',
  "status" varchar(32) NOT NULL DEFAULT 'draft',
  "encryptedSnapshot" text NOT NULL,
  "snapshotDigest" varchar(64) NOT NULL,
  "approvedBy" uuid REFERENCES "User"("id") ON DELETE SET NULL,
  "approvedAt" timestamp,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "VoiceCampaign_owner_created_idx"
  ON "VoiceCampaign" ("ownerId", "createdAt");
CREATE INDEX IF NOT EXISTS "VoiceCampaign_status_updated_idx"
  ON "VoiceCampaign" ("status", "updatedAt");

CREATE TABLE IF NOT EXISTS "VoiceCampaignTarget" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaignId" uuid NOT NULL REFERENCES "VoiceCampaign"("id") ON DELETE CASCADE,
  "ordinal" integer NOT NULL,
  "identityDigest" varchar(64) NOT NULL,
  "encryptedTarget" text NOT NULL,
  "createdAt" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "VoiceCampaignTarget_campaign_ordinal_uq"
  ON "VoiceCampaignTarget" ("campaignId", "ordinal");
CREATE UNIQUE INDEX IF NOT EXISTS "VoiceCampaignTarget_campaign_identity_uq"
  ON "VoiceCampaignTarget" ("campaignId", "identityDigest");

CREATE TABLE IF NOT EXISTS "VoiceExecution" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaignId" uuid NOT NULL REFERENCES "VoiceCampaign"("id") ON DELETE CASCADE,
  "targetId" uuid NOT NULL REFERENCES "VoiceCampaignTarget"("id") ON DELETE CASCADE,
  "provider" varchar(24) NOT NULL,
  "executionId" varchar(256),
  "providerStatus" varchar(64) NOT NULL DEFAULT 'queued',
  "telephonyOutcome" varchar(32) NOT NULL DEFAULT 'unknown',
  "artifactStatus" varchar(32) NOT NULL DEFAULT 'unknown',
  "businessAcknowledgement" varchar(32) NOT NULL DEFAULT 'unknown',
  "encryptedProviderData" text,
  "lastProviderEventAt" timestamp,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "VoiceExecution_provider_execution_uq"
  ON "VoiceExecution" ("provider", "executionId");
CREATE UNIQUE INDEX IF NOT EXISTS "VoiceExecution_target_uq"
  ON "VoiceExecution" ("targetId");
CREATE INDEX IF NOT EXISTS "VoiceExecution_campaign_created_idx"
  ON "VoiceExecution" ("campaignId", "createdAt");

CREATE TABLE IF NOT EXISTS "VoiceOutbox" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaignId" uuid NOT NULL REFERENCES "VoiceCampaign"("id") ON DELETE CASCADE,
  "targetId" uuid NOT NULL REFERENCES "VoiceCampaignTarget"("id") ON DELETE CASCADE,
  "status" varchar(32) NOT NULL DEFAULT 'pending',
  "attempts" integer NOT NULL DEFAULT 0,
  "nextAttemptAt" timestamp NOT NULL DEFAULT now(),
  "leaseUntil" timestamp,
  "lastErrorCode" varchar(64),
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "VoiceOutbox_target_uq"
  ON "VoiceOutbox" ("targetId");
CREATE INDEX IF NOT EXISTS "VoiceOutbox_ready_idx"
  ON "VoiceOutbox" ("status", "nextAttemptAt");
CREATE INDEX IF NOT EXISTS "VoiceOutbox_lease_idx"
  ON "VoiceOutbox" ("status", "leaseUntil");

CREATE TABLE IF NOT EXISTS "VoiceWebhookInbox" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "executionId" varchar(256),
  "status" varchar(64),
  "providerEventAt" timestamp,
  "payloadDigest" varchar(64) NOT NULL,
  "encryptedPayload" text NOT NULL,
  "state" varchar(24) NOT NULL DEFAULT 'pending',
  "processedAt" timestamp,
  "createdAt" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "VoiceWebhookInbox_payload_digest_uq"
  ON "VoiceWebhookInbox" ("payloadDigest");
CREATE INDEX IF NOT EXISTS "VoiceWebhookInbox_execution_created_idx"
  ON "VoiceWebhookInbox" ("executionId", "createdAt");
CREATE INDEX IF NOT EXISTS "VoiceWebhookInbox_state_created_idx"
  ON "VoiceWebhookInbox" ("state", "createdAt");

CREATE TABLE IF NOT EXISTS "VoiceCampaignAudit" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaignId" uuid NOT NULL REFERENCES "VoiceCampaign"("id") ON DELETE CASCADE,
  "actorId" uuid NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "action" varchar(48) NOT NULL,
  "metadata" jsonb,
  "createdAt" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "VoiceCampaignAudit_campaign_created_idx"
  ON "VoiceCampaignAudit" ("campaignId", "createdAt");
