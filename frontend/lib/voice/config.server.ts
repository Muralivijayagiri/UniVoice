import "server-only";

import type { VoiceLanguage } from "./contracts";

export type VoiceProviderName = "mock" | "bolna";

export type VoiceRuntimeConfig = {
  bolnaApiKey: string | null;
  bolnaAgentId: string | null;
  bolnaAgentVersionId: string | null;
  bolnaFromNumber: string | null;
  bolnaLanguage: VoiceLanguage;
  bolnaReady: boolean;
  databaseConfigured: boolean;
  encryptionConfigured: boolean;
  externalCallsEnabled: boolean;
  provider: VoiceProviderName;
  webhookSecretConfigured: boolean;
};

export function getVoiceRuntimeConfig(): VoiceRuntimeConfig {
  const rawProvider = process.env.VOICE_PROVIDER?.trim() || "mock";
  const provider: VoiceProviderName =
    rawProvider === "bolna" ? "bolna" : "mock";
  const bolnaApiKey = process.env.BOLNA_API_KEY?.trim() || null;
  const bolnaAgentId = process.env.BOLNA_AGENT_ID?.trim() || null;
  const bolnaAgentVersionId =
    process.env.BOLNA_AGENT_VERSION_ID?.trim() || null;
  const configuredLanguage = process.env.BOLNA_LANGUAGE?.trim();
  const languageIsSupported =
    configuredLanguage === undefined ||
    configuredLanguage === "" ||
    configuredLanguage === "en" ||
    configuredLanguage === "hi" ||
    configuredLanguage === "te";
  const language = configuredLanguage || "en";
  const bolnaLanguage: VoiceLanguage =
    language === "hi" || language === "te" ? language : "en";

  return {
    bolnaAgentId,
    bolnaAgentVersionId,
    bolnaApiKey,
    bolnaFromNumber: process.env.BOLNA_FROM_NUMBER?.trim() || null,
    bolnaLanguage,
    bolnaReady: Boolean(
      bolnaApiKey && bolnaAgentId && bolnaAgentVersionId && languageIsSupported
    ),
    databaseConfigured: Boolean(process.env.POSTGRES_URL?.trim()),
    encryptionConfigured: Boolean(
      process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 32
    ),
    externalCallsEnabled: process.env.VOICE_CALLS_ENABLED === "true",
    provider,
    webhookSecretConfigured: Boolean(
      process.env.UNIVOICE_WEBHOOK_SECRET?.trim() &&
        (process.env.UNIVOICE_WEBHOOK_SECRET?.trim().length ?? 0) >= 32
    ),
  };
}

export function getPublicVoiceReadiness() {
  const config = getVoiceRuntimeConfig();
  return {
    bolnaReady: config.bolnaReady,
    databaseConfigured: config.databaseConfigured,
    encryptionConfigured: config.encryptionConfigured,
    externalCallsEnabled: config.externalCallsEnabled,
    provider: config.provider,
    webhookSecretConfigured: config.webhookSecretConfigured,
  };
}
