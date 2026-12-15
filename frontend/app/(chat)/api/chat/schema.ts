import { z } from "zod";

const textPartSchema = z.object({
  text: z.string().min(1).max(2000),
  type: z.enum(["text"]),
});

const filePartSchema = z.object({
  mediaType: z.enum(["image/jpeg", "image/png"]),
  name: z.string().min(1).max(100),
  type: z.enum(["file"]),
  url: z.url(),
});

const partSchema = z.union([textPartSchema, filePartSchema]);

const userMessageSchema = z.object({
  id: z.uuid(),
  parts: z.array(partSchema),
  role: z.enum(["user"]),
});

const toolApprovalMessageSchema = z.object({
  id: z.string(),
  parts: z.array(z.record(z.string(), z.unknown())),
  role: z.enum(["user", "assistant"]),
});

const demoCampaignResultsSchema = z
  .object({
    simulation: z.literal(true),
    totalCalls: z.number().int().min(0).max(10_000),
    completedCalls: z.number().int().min(0).max(10_000),
    failedCalls: z.number().int().min(0).max(10_000),
    outcomes: z
      .array(
        z.object({
          type: z.enum([
            "understood",
            "requested_follow_up",
            "no_response",
          ]),
          count: z.number().int().min(0).max(10_000),
          example: z.string().max(240),
        })
      )
      .max(5),
  })
  .strict()
  .refine(
    (results) =>
      results.completedCalls + results.failedCalls === results.totalCalls &&
      results.outcomes.reduce((sum, outcome) => sum + outcome.count, 0) ===
        results.totalCalls
  );

export const postRequestBodySchema = z.object({
  id: z.uuid(),
  demoCampaignResults: demoCampaignResultsSchema.optional(),
  message: userMessageSchema.optional(),
  messages: z.array(toolApprovalMessageSchema).optional(),
  selectedChatModel: z.string(),
  selectedVisibilityType: z.enum(["public", "private"]),
});

export type PostRequestBody = z.infer<typeof postRequestBodySchema>;
