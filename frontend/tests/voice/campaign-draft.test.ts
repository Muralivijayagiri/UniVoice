import assert from "node:assert/strict";
import test, { after } from "node:test";
import {
  CampaignDraftError,
  prepareCampaignDraft,
} from "@/lib/voice/campaign-service.server";
import { getDemoRecordsByRole } from "@/modules/students/data/demo-records";

const previousSupabaseEnv = {
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  resolved: process.env.NEXT_PUBLIC_SUPABASE_RLS_RESOLVED,
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
};
const previousAuthSecret = process.env.AUTH_SECRET;
process.env.AUTH_SECRET = "campaign-draft-test-auth-secret-at-least-32-chars";
delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
delete process.env.NEXT_PUBLIC_SUPABASE_RLS_RESOLVED;
delete process.env.NEXT_PUBLIC_SUPABASE_URL;

after(() => {
  if (previousAuthSecret === undefined) {
    delete process.env.AUTH_SECRET;
  } else {
    process.env.AUTH_SECRET = previousAuthSecret;
  }
  if (previousSupabaseEnv.anonKey !== undefined) {
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = previousSupabaseEnv.anonKey;
  }
  if (previousSupabaseEnv.resolved !== undefined) {
    process.env.NEXT_PUBLIC_SUPABASE_RLS_RESOLVED =
      previousSupabaseEnv.resolved;
  }
  if (previousSupabaseEnv.url !== undefined) {
    process.env.NEXT_PUBLIC_SUPABASE_URL = previousSupabaseEnv.url;
  }
});

test("student-record campaign drafts resolve only server-known demo recipients", async () => {
  const record = getDemoRecordsByRole("finance")[0] as {
    amount_due: number | string;
    first_name: string;
    last_name: string;
    phone_number: string;
    roll_number: string;
  };
  const prepared = await prepareCampaignDraft(
    {
      kind: "student-records",
      recipients: [
        {
          balance: String(record.amount_due),
          idNumber: record.roll_number,
          name: `${record.first_name} ${record.last_name}`,
          phone: record.phone_number,
        },
      ],
      roleId: "finance",
    },
    "staff-user-id"
  );

  assert.equal(prepared.preview.targetCount, 1);
  assert.equal(
    prepared.preview.students[0]?.name,
    `${record.first_name} ${record.last_name}`
  );
  assert.equal(prepared.recipients.length, 1);
  assert.equal(
    (prepared.recipients[0]?.value as { name: string }).name,
    `${record.first_name} ${record.last_name}`
  );
});

test("student-record campaign drafts reject altered recipient details", async () => {
  const record = getDemoRecordsByRole("finance")[0] as {
    amount_due: number | string;
    first_name: string;
    last_name: string;
    phone_number: string;
    roll_number: string;
  };

  await assert.rejects(
    prepareCampaignDraft(
      {
        kind: "student-records",
        recipients: [
          {
            balance: String(record.amount_due),
            idNumber: record.roll_number,
            name: `${record.first_name} ${record.last_name}`,
            phone: "+919999999999",
          },
        ],
        roleId: "finance",
      },
      "staff-user-id"
    ),
    CampaignDraftError
  );
});

test("campaign template recipients are resolved from the server-side fixture", async () => {
  const prepared = await prepareCampaignDraft(
    { kind: "template", templateKey: "tuition" },
    "staff-user-id"
  );

  assert.equal(prepared.preview.roleId, "finance");
  assert.equal(prepared.preview.targetCount, prepared.recipients.length);
  assert.equal(prepared.snapshot.source, "template");
});
