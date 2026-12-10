import "server-only";

import { and, asc, eq, inArray, lte } from "drizzle-orm";
import type { CampaignPreviewData } from "@/lib/campaign";
import { db } from "@/lib/db/queries";
import {
  chat,
  voiceCampaign,
  voiceCampaignAudit,
  voiceCampaignTarget,
  voiceExecution,
  voiceOutbox,
  voiceWebhookInbox,
} from "@/lib/db/schema";
import type { CampaignApprovalSnapshot } from "./campaign-service.server";
import { getVoiceRuntimeConfig } from "./config.server";
import {
  decryptVoiceValue,
  digestValue,
  encryptVoiceValue,
} from "./crypto.server";
import { shouldApplyProviderEvent } from "./webhook-event";

export class CampaignRepositoryError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(code: string, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function createCampaignDraft({
  chatId,
  ownerId,
  preview,
  provider,
  recipients,
  roleId,
  snapshot,
}: {
  chatId?: string;
  ownerId: string;
  preview: CampaignPreviewData;
  provider: "mock" | "bolna";
  recipients: Array<{
    identityDigest: string;
    value: unknown;
  }>;
  roleId: string;
  snapshot: CampaignApprovalSnapshot;
}) {
  const now = new Date();

  return db.transaction(async (tx) => {
    if (chatId) {
      const [existingChat] = await tx
        .select({ userId: chat.userId })
        .from(chat)
        .where(eq(chat.id, chatId))
        .limit(1);

      if (existingChat && existingChat.userId !== ownerId) {
        throw new CampaignRepositoryError("chat_forbidden", 403);
      }
      if (!existingChat) {
        await tx.insert(chat).values({
          createdAt: now,
          id: chatId,
          title: `Voice campaign: ${preview.department}`,
          userId: ownerId,
          visibility: "private",
        });
      }
    }

    const [campaign] = await tx
      .insert(voiceCampaign)
      .values({
        chatId,
        createdAt: now,
        encryptedSnapshot: "pending",
        ownerId,
        provider,
        roleId,
        snapshotDigest: "pending",
        status: "draft",
        updatedAt: now,
      })
      .returning({ id: voiceCampaign.id });

    const persistedPreview = { ...preview, id: campaign.id };
    const persistedSnapshot: CampaignApprovalSnapshot = {
      ...snapshot,
      preview: persistedPreview,
    };
    const snapshotDigest = digestValue(persistedSnapshot);

    await tx
      .update(voiceCampaign)
      .set({
        encryptedSnapshot: encryptVoiceValue(persistedSnapshot),
        snapshotDigest,
        updatedAt: now,
      })
      .where(eq(voiceCampaign.id, campaign.id));

    await tx.insert(voiceCampaignTarget).values(
      recipients.map((recipient, ordinal) => ({
        campaignId: campaign.id,
        createdAt: now,
        encryptedTarget: encryptVoiceValue(recipient.value),
        identityDigest: recipient.identityDigest,
        ordinal,
      }))
    );

    await tx.insert(voiceCampaignAudit).values({
      action: "draft_created",
      actorId: ownerId,
      campaignId: campaign.id,
      createdAt: now,
      metadata: { recipientCount: recipients.length, roleId },
    });

    return { id: campaign.id, preview: persistedPreview, status: "draft" };
  });
}

function toPreview(
  encryptedSnapshot: string,
  status: string
): CampaignPreviewData {
  const snapshot =
    decryptVoiceValue<CampaignApprovalSnapshot>(encryptedSnapshot);
  return {
    ...snapshot.preview,
    status:
      status === "cancelled"
        ? "cancelled"
        : status === "draft"
          ? "pending_review"
          : "approved",
    workflowState: status,
  };
}

export async function getCampaignForOwner(id: string, ownerId: string) {
  const [campaign] = await db
    .select({
      createdAt: voiceCampaign.createdAt,
      encryptedSnapshot: voiceCampaign.encryptedSnapshot,
      id: voiceCampaign.id,
      provider: voiceCampaign.provider,
      status: voiceCampaign.status,
      updatedAt: voiceCampaign.updatedAt,
    })
    .from(voiceCampaign)
    .where(and(eq(voiceCampaign.id, id), eq(voiceCampaign.ownerId, ownerId)))
    .limit(1);

  if (!campaign) {
    return null;
  }

  return {
    createdAt: campaign.createdAt,
    id: campaign.id,
    preview: toPreview(campaign.encryptedSnapshot, campaign.status),
    provider: campaign.provider,
    status: campaign.status,
    updatedAt: campaign.updatedAt,
  };
}

export async function listCampaignsForChat(chatId: string, ownerId: string) {
  const rows = await db
    .select({
      createdAt: voiceCampaign.createdAt,
      encryptedSnapshot: voiceCampaign.encryptedSnapshot,
      id: voiceCampaign.id,
      provider: voiceCampaign.provider,
      status: voiceCampaign.status,
      updatedAt: voiceCampaign.updatedAt,
    })
    .from(voiceCampaign)
    .where(
      and(eq(voiceCampaign.chatId, chatId), eq(voiceCampaign.ownerId, ownerId))
    )
    .orderBy(asc(voiceCampaign.createdAt))
    .limit(50);

  return rows.map((campaign) => ({
    createdAt: campaign.createdAt,
    id: campaign.id,
    preview: toPreview(campaign.encryptedSnapshot, campaign.status),
    provider: campaign.provider,
    status: campaign.status,
    updatedAt: campaign.updatedAt,
  }));
}

export function approveCampaignForOwner(id: string, ownerId: string) {
  const now = new Date();
  return db.transaction(async (tx) => {
    const [campaign] = await tx
      .select()
      .from(voiceCampaign)
      .where(and(eq(voiceCampaign.id, id), eq(voiceCampaign.ownerId, ownerId)))
      .for("update")
      .limit(1);

    if (!campaign) {
      throw new CampaignRepositoryError("campaign_not_found", 404);
    }
    if (campaign.status !== "draft") {
      throw new CampaignRepositoryError("campaign_not_approvable", 409);
    }

    const snapshot = decryptVoiceValue<CampaignApprovalSnapshot>(
      campaign.encryptedSnapshot
    );
    if (digestValue(snapshot) !== campaign.snapshotDigest) {
      throw new CampaignRepositoryError("snapshot_integrity_error", 409);
    }

    if (campaign.provider === "bolna") {
      const config = getVoiceRuntimeConfig();
      if (
        config.provider !== "bolna" ||
        !config.externalCallsEnabled ||
        !config.bolnaReady ||
        !snapshot.agent ||
        snapshot.agent.id !== config.bolnaAgentId ||
        snapshot.agent.versionId !== config.bolnaAgentVersionId
      ) {
        throw new CampaignRepositoryError("provider_not_ready", 409);
      }
    }

    const targets = await tx
      .select()
      .from(voiceCampaignTarget)
      .where(eq(voiceCampaignTarget.campaignId, id))
      .orderBy(asc(voiceCampaignTarget.ordinal));
    if (targets.length === 0) {
      throw new CampaignRepositoryError("campaign_has_no_targets", 409);
    }

    if (campaign.provider === "bolna") {
      for (const target of targets) {
        const resolved = decryptVoiceValue<{ phone?: string }>(
          target.encryptedTarget
        );
        if (!/^\+[1-9]\d{7,14}$/.test(resolved.phone ?? "")) {
          throw new CampaignRepositoryError("invalid_live_recipient", 409);
        }
      }
    }

    await tx.insert(voiceOutbox).values(
      targets.map((target) => ({
        campaignId: id,
        createdAt: now,
        nextAttemptAt: now,
        status: "pending",
        targetId: target.id,
        updatedAt: now,
      }))
    );
    await tx
      .update(voiceCampaign)
      .set({
        approvedAt: now,
        approvedBy: ownerId,
        status: "approved",
        updatedAt: now,
      })
      .where(eq(voiceCampaign.id, id));
    await tx.insert(voiceCampaignAudit).values({
      action: "approved_and_queued",
      actorId: ownerId,
      campaignId: id,
      createdAt: now,
      metadata: { recipientCount: targets.length },
    });

    return { id, recipientCount: targets.length, status: "approved" };
  });
}

export function cancelCampaignForOwner(id: string, ownerId: string) {
  const now = new Date();
  return db.transaction(async (tx) => {
    const [campaign] = await tx
      .select()
      .from(voiceCampaign)
      .where(and(eq(voiceCampaign.id, id), eq(voiceCampaign.ownerId, ownerId)))
      .for("update")
      .limit(1);

    if (!campaign) {
      throw new CampaignRepositoryError("campaign_not_found", 404);
    }
    if (campaign.status !== "draft" && campaign.status !== "approved") {
      throw new CampaignRepositoryError("campaign_not_cancellable", 409);
    }

    const outboxRows = await tx
      .select({ status: voiceOutbox.status })
      .from(voiceOutbox)
      .where(eq(voiceOutbox.campaignId, id));
    if (outboxRows.some((row) => row.status !== "pending")) {
      throw new CampaignRepositoryError("dispatch_already_started", 409);
    }

    await tx
      .update(voiceOutbox)
      .set({ status: "cancelled", updatedAt: now })
      .where(eq(voiceOutbox.campaignId, id));
    await tx
      .update(voiceCampaign)
      .set({ status: "cancelled", updatedAt: now })
      .where(eq(voiceCampaign.id, id));
    await tx.insert(voiceCampaignAudit).values({
      action: "cancelled",
      actorId: ownerId,
      campaignId: id,
      createdAt: now,
    });

    return { id, status: "cancelled" };
  });
}

export type ClaimedVoiceJob = {
  campaign: typeof voiceCampaign.$inferSelect;
  outbox: typeof voiceOutbox.$inferSelect;
  target: typeof voiceCampaignTarget.$inferSelect;
};

export function claimNextVoiceJob(): Promise<ClaimedVoiceJob | null> {
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + 60_000);

  return db.transaction(async (tx) => {
    const expired = await tx
      .update(voiceOutbox)
      .set({
        lastErrorCode: "worker_lease_expired_submission_unknown",
        leaseUntil: null,
        status: "submission_unknown",
        updatedAt: now,
      })
      .where(
        and(eq(voiceOutbox.status, "leased"), lte(voiceOutbox.leaseUntil, now))
      )
      .returning({
        campaignId: voiceOutbox.campaignId,
        targetId: voiceOutbox.targetId,
      });

    if (expired.length > 0) {
      await tx.insert(voiceExecution).values(
        expired.map((row) => ({
          campaignId: row.campaignId,
          provider: "unknown",
          providerStatus: "submission_unknown",
          targetId: row.targetId,
          updatedAt: now,
        }))
      );
      await tx
        .update(voiceCampaign)
        .set({ status: "submission_unknown", updatedAt: now })
        .where(
          inArray(voiceCampaign.id, [
            ...new Set(expired.map((row) => row.campaignId)),
          ])
        );
    }

    const [job] = await tx
      .select()
      .from(voiceOutbox)
      .where(
        and(
          eq(voiceOutbox.status, "pending"),
          lte(voiceOutbox.nextAttemptAt, now)
        )
      )
      .orderBy(asc(voiceOutbox.createdAt))
      .for("update", { skipLocked: true })
      .limit(1);
    if (!job) {
      return null;
    }

    const [leased] = await tx
      .update(voiceOutbox)
      .set({
        attempts: job.attempts + 1,
        leaseUntil,
        status: "leased",
        updatedAt: now,
      })
      .where(eq(voiceOutbox.id, job.id))
      .returning();
    const [target] = await tx
      .select()
      .from(voiceCampaignTarget)
      .where(eq(voiceCampaignTarget.id, job.targetId))
      .limit(1);
    const [campaign] = await tx
      .select()
      .from(voiceCampaign)
      .where(eq(voiceCampaign.id, job.campaignId))
      .limit(1);

    if (!(leased && target && campaign)) {
      throw new CampaignRepositoryError("outbox_integrity_error", 500);
    }
    return { campaign, outbox: leased, target };
  });
}

async function recomputeCampaignState(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  campaignId: string,
  now: Date
) {
  const statuses = await tx
    .select({ status: voiceOutbox.status })
    .from(voiceOutbox)
    .where(eq(voiceOutbox.campaignId, campaignId));
  const status = statuses.some(
    (row) => row.status === "pending" || row.status === "leased"
  )
    ? "dispatching"
    : statuses.some((row) => row.status === "submission_unknown")
      ? "submission_unknown"
      : statuses.some((row) => row.status === "failed")
        ? "failed"
        : statuses.every((row) => row.status === "cancelled")
          ? "cancelled"
          : "queued";
  await tx
    .update(voiceCampaign)
    .set({ status, updatedAt: now })
    .where(eq(voiceCampaign.id, campaignId));
}

export async function recordVoiceSubmission({
  campaignId,
  executionId,
  outboxId,
  provider,
  raw,
  status,
  targetId,
}: {
  campaignId: string;
  executionId: string;
  outboxId: string;
  provider: "mock" | "bolna";
  raw?: unknown;
  status: string;
  targetId: string;
}) {
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.insert(voiceExecution).values({
      campaignId,
      encryptedProviderData: raw === undefined ? null : encryptVoiceValue(raw),
      executionId,
      lastProviderEventAt: now,
      provider,
      providerStatus: status.slice(0, 64),
      targetId,
      updatedAt: now,
    });
    await tx
      .update(voiceOutbox)
      .set({
        lastErrorCode: null,
        leaseUntil: null,
        status: "completed",
        updatedAt: now,
      })
      .where(eq(voiceOutbox.id, outboxId));
    await recomputeCampaignState(tx, campaignId, now);
  });
}

export async function recordVoiceSubmissionFailure({
  campaignId,
  code,
  outboxId,
  provider,
  targetId,
  unknown,
}: {
  campaignId: string;
  code: string;
  outboxId: string;
  provider: "mock" | "bolna";
  targetId: string;
  unknown: boolean;
}) {
  const now = new Date();
  const status = unknown ? "submission_unknown" : "failed";
  await db.transaction(async (tx) => {
    await tx.insert(voiceExecution).values({
      campaignId,
      provider,
      providerStatus: status,
      targetId,
      updatedAt: now,
    });
    await tx
      .update(voiceOutbox)
      .set({
        lastErrorCode: code.slice(0, 64),
        leaseUntil: null,
        status,
        updatedAt: now,
      })
      .where(eq(voiceOutbox.id, outboxId));
    await recomputeCampaignState(tx, campaignId, now);
  });
}

export async function persistWebhook({
  encryptedPayload,
  executionId,
  payloadDigest,
  providerEventAt,
  status,
}: {
  encryptedPayload: string;
  executionId: string | null;
  payloadDigest: string;
  providerEventAt: Date | null;
  status: string | null;
}) {
  const [inserted] = await db
    .insert(voiceWebhookInbox)
    .values({
      encryptedPayload,
      executionId,
      payloadDigest,
      providerEventAt,
      status,
    })
    .onConflictDoNothing({ target: voiceWebhookInbox.payloadDigest })
    .returning({ id: voiceWebhookInbox.id });
  return Boolean(inserted);
}

export async function processVoiceWebhookInbox() {
  const rows = await db
    .select()
    .from(voiceWebhookInbox)
    .where(inArray(voiceWebhookInbox.state, ["pending", "quarantined"]))
    .orderBy(asc(voiceWebhookInbox.createdAt))
    .limit(100);

  // Process receipts in creation order so events sharing provider timestamps do not race.
  for (const row of rows) {
    if (!row.executionId) {
      // biome-ignore lint/performance/noAwaitInLoops: preserve inbox event order while quarantining
      await db
        .update(voiceWebhookInbox)
        .set({ state: "quarantined" })
        .where(eq(voiceWebhookInbox.id, row.id));
      continue;
    }

    const [execution] = await db
      .select({ campaignId: voiceExecution.campaignId, id: voiceExecution.id })
      .from(voiceExecution)
      .where(
        and(
          eq(voiceExecution.provider, "bolna"),
          eq(voiceExecution.executionId, row.executionId)
        )
      )
      .limit(1);
    if (!execution) {
      // A webhook may beat the worker's POST response commit; keep it for retry.
      await db
        .update(voiceWebhookInbox)
        .set({ state: "quarantined" })
        .where(eq(voiceWebhookInbox.id, row.id));
      continue;
    }

    const [campaign] = await db
      .select({ encryptedSnapshot: voiceCampaign.encryptedSnapshot })
      .from(voiceCampaign)
      .where(eq(voiceCampaign.id, execution.campaignId))
      .limit(1);
    const raw = decryptVoiceValue<Record<string, unknown>>(
      row.encryptedPayload
    );
    const snapshot = campaign
      ? decryptVoiceValue<CampaignApprovalSnapshot>(campaign.encryptedSnapshot)
      : null;
    const { providerEventAt } = row;
    const eventAgentId = raw.agent_id;
    if (
      !snapshot?.agent ||
      typeof eventAgentId !== "string" ||
      eventAgentId !== snapshot.agent.id
    ) {
      await db
        .update(voiceWebhookInbox)
        .set({ state: "quarantined" })
        .where(eq(voiceWebhookInbox.id, row.id));
      continue;
    }

    await db.transaction(async (tx) => {
      const [latest] = await tx
        .select({ lastProviderEventAt: voiceExecution.lastProviderEventAt })
        .from(voiceExecution)
        .where(eq(voiceExecution.id, execution.id))
        .limit(1);
      if (
        latest &&
        shouldApplyProviderEvent(latest.lastProviderEventAt, providerEventAt)
      ) {
        await tx
          .update(voiceExecution)
          .set({
            encryptedProviderData: encryptVoiceValue(raw),
            lastProviderEventAt: providerEventAt,
            providerStatus: (row.status ?? "unknown").slice(0, 64),
            updatedAt: new Date(),
          })
          .where(eq(voiceExecution.id, execution.id));
      }
      await tx
        .update(voiceWebhookInbox)
        .set({ processedAt: new Date(), state: "processed" })
        .where(eq(voiceWebhookInbox.id, row.id));
    });
  }
}
