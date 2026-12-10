import assert from "node:assert/strict";
import test from "node:test";
import { isCampaignStaffAllowed } from "@/lib/voice/policy";

test("only a regular session whose user ID is explicitly allowlisted is staff", () => {
  assert.equal(
    isCampaignStaffAllowed(
      { id: "staff-1", type: "regular" },
      "other, staff-1"
    ),
    true
  );
  assert.equal(
    isCampaignStaffAllowed({ id: "staff-1", type: "guest" }, "staff-1"),
    false
  );
  assert.equal(
    isCampaignStaffAllowed({ id: "staff-2", type: "regular" }, "staff-1"),
    false
  );
  assert.equal(
    isCampaignStaffAllowed({ id: "staff-1", type: "regular" }, " "),
    false
  );
});
