import "server-only";

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { CampaignStudent } from "@/lib/campaign";
import type { CampaignApprovalSnapshot } from "./campaign-service.server";
import { getVoiceRuntimeConfig } from "./config.server";
import type { VoiceCallRequest } from "./contracts";
import { decryptVoiceValue, digestValue } from "./crypto.server";
import { createBolnaProvider } from "./providers/bolna.server";
import { mockVoiceProvider } from "./providers/mock.server";
import type { VoiceProvider } from "./providers/provider.server";
import {
  KnownProviderError,
  UnknownSubmissionError,
} from "./providers/provider.server";
import {
  claimNextVoiceJob,
  processVoiceWebhookInbox,
  recordVoiceSubmission,
  recordVoiceSubmissionFailure,
} from "./repository.server";

function makeBolnaUserData(student: CampaignStudent) {
  const userData: Record<string, string | number | boolean | null> = {
    id_number: student.idNumber,
    name: student.name,
    program: student.program ?? null,
  };
  if (student.admissionStatus !== undefined) {
    userData.admission_status = student.admissionStatus;
  }
  if (student.attendancePercentage !== undefined) {
    userData.attendance_percentage = student.attendancePercentage;
  }
  if (student.balance !== undefined) {
    userData.balance = student.balance;
  }
  if (student.deadline !== undefined) {
    userData.deadline = student.deadline;
  }
  if (student.missingDocs !== undefined) {
    userData.missing_documents = student.missingDocs;
  }
  if (student.overdueItem !== undefined) {
    userData.overdue_item = student.overdueItem;
  }
  return userData;
}

export async function processNextVoiceJob() {
  const job = await claimNextVoiceJob();
  if (!job) {
    return false;
  }

  const providerName: "mock" | "bolna" =
    job.campaign.provider === "bolna" ? "bolna" : "mock";
  let submissionStarted = false;

  try {
    const snapshot = decryptVoiceValue<CampaignApprovalSnapshot>(
      job.campaign.encryptedSnapshot
    );
    if (digestValue(snapshot) !== job.campaign.snapshotDigest) {
      throw new KnownProviderError("snapshot_integrity_error");
    }

    const recipient = decryptVoiceValue<CampaignStudent>(
      job.target.encryptedTarget
    );
    const phoneNumber = recipient.phone.replace(/[\s().-]/g, "");
    const config = getVoiceRuntimeConfig();
    let provider: VoiceProvider = mockVoiceProvider;
    let callInput: VoiceCallRequest;

    if (providerName === "bolna") {
      if (
        config.provider !== "bolna" ||
        !config.externalCallsEnabled ||
        !config.bolnaReady ||
        !snapshot.agent ||
        snapshot.agent.id !== config.bolnaAgentId ||
        snapshot.agent.versionId !== config.bolnaAgentVersionId
      ) {
        throw new KnownProviderError("provider_not_ready");
      }
      if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
        throw new KnownProviderError("invalid_recipient_number");
      }
      provider = createBolnaProvider({
        agentId: snapshot.agent.id,
        apiKey: config.bolnaApiKey as string,
        fromPhoneNumber: config.bolnaFromNumber,
      });
      callInput = {
        agentId: snapshot.agent.id,
        agentVersionId: snapshot.agent.versionId,
        language: snapshot.agent.language,
        phoneNumber,
        userData: makeBolnaUserData(recipient),
      };
    } else {
      callInput = {
        agentId: "mock",
        agentVersionId: "mock",
        language: "en",
        phoneNumber,
        userData: makeBolnaUserData(recipient),
      };
    }

    submissionStarted = true;
    const submission = await provider.submitCall(callInput);
    await recordVoiceSubmission({
      campaignId: job.campaign.id,
      executionId: submission.executionId,
      outboxId: job.outbox.id,
      provider: providerName,
      raw: { status: submission.status },
      status: submission.status,
      targetId: job.target.id,
    });
    return true;
  } catch (error) {
    const unknown =
      error instanceof UnknownSubmissionError ||
      (submissionStarted && !(error instanceof KnownProviderError));
    const errorCode =
      error instanceof UnknownSubmissionError
        ? error.code
        : error instanceof KnownProviderError
          ? error.code
          : unknown
            ? "submission_unknown"
            : "worker_error";
    await recordVoiceSubmissionFailure({
      campaignId: job.campaign.id,
      code: errorCode,
      outboxId: job.outbox.id,
      provider: providerName,
      targetId: job.target.id,
      unknown,
    });
    return true;
  }
}

export async function runVoiceWorker() {
  const config = getVoiceRuntimeConfig();
  if (!config.databaseConfigured) {
    throw new Error("POSTGRES_URL is required to run the voice worker.");
  }
  if (!config.encryptionConfigured) {
    throw new Error(
      "AUTH_SECRET must contain at least 32 characters to run the voice worker."
    );
  }

  // The worker deliberately serializes outbox and inbox handling.
  for (;;) {
    // biome-ignore lint/performance/noAwaitInLoops: one durable job is claimed per worker iteration
    await processVoiceWebhookInbox();
    const processed = await processNextVoiceJob();
    if (!processed) {
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 2000));
    }
  }
}

const isDirectRun =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  runVoiceWorker().catch(() => {
    console.error(
      "Voice worker stopped. Check database configuration and migrations."
    );
    process.exitCode = 1;
  });
}
