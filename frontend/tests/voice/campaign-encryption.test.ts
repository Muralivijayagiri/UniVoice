import assert from "node:assert/strict";
import test from "node:test";
import {
  decryptVoiceValue,
  digestValue,
  encryptVoiceValue,
} from "@/lib/voice/crypto.server";

test("campaign snapshots are encrypted with authenticated encryption", () => {
  const previousSecret = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "test-only-auth-secret-with-at-least-32-characters";
  try {
    const snapshot = {
      name: "Private test record",
      phone: "+919876543210",
    };
    const encrypted = encryptVoiceValue(snapshot);

    assert.equal(encrypted.includes(snapshot.name), false);
    assert.equal(encrypted.includes(snapshot.phone), false);
    assert.deepEqual(decryptVoiceValue<typeof snapshot>(encrypted), snapshot);
    assert.equal(digestValue({ a: 1, b: 2 }), digestValue({ a: 1, b: 2 }));
    assert.throws(() => decryptVoiceValue(`${encrypted.slice(0, -1)}x`));
  } finally {
    if (previousSecret === undefined) {
      delete process.env.AUTH_SECRET;
    } else {
      process.env.AUTH_SECRET = previousSecret;
    }
  }
});
