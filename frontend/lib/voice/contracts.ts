import { z } from "zod";

export const voiceRoleSchema = z.enum([
  "finance",
  "admissions",
  "scholarship",
  "library",
  "class_teacher",
]);

const selectedRecipientSchema = z.object({
  admissionStatus: z.string().max(100).optional(),
  attendancePercentage: z.string().max(32).optional(),
  balance: z.string().max(64).optional(),
  idNumber: z.string().trim().min(1).max(128),
  missingDocs: z.string().max(500).optional(),
  name: z.string().trim().min(1).max(200),
  overdueItem: z.string().max(300).optional(),
  phone: z.string().trim().min(1).max(64),
  program: z.string().max(300).optional(),
});

export const createCampaignRequestSchema = z.discriminatedUnion("kind", [
  z.object({
    chatId: z.string().uuid().optional(),
    kind: z.literal("template"),
    templateKey: z.enum([
      "tuition",
      "scholarship",
      "library",
      "hostel",
      "class_teacher",
      "admissions",
    ]),
  }),
  z.object({
    audienceDescription: z.string().trim().max(500).optional(),
    chatId: z.string().uuid().optional(),
    kind: z.literal("student-records"),
    recipients: z.array(selectedRecipientSchema).min(1).max(100),
    roleId: voiceRoleSchema,
  }),
]);

export const approveCampaignRequestSchema = z.object({
  action: z.literal("approve"),
});

export type CreateCampaignRequest = z.infer<typeof createCampaignRequestSchema>;
export type SelectedRecipient = z.infer<typeof selectedRecipientSchema>;

export type VoiceLanguage = "en" | "hi" | "te";

export type VoiceCallRequest = {
  agentId: string;
  agentVersionId: string;
  language: VoiceLanguage;
  phoneNumber: string;
  userData: Record<string, string | number | boolean | null>;
};

export type VoiceSubmission = {
  executionId: string;
  status: string;
};

export type VoiceExecutionUpdate = {
  executionId: string;
  raw: unknown;
  status: string;
  timestamp?: string;
};
