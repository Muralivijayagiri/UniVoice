import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
} from "node:crypto";

const ENCRYPTION_CONTEXT = "univoice-voice-campaign-v1";
const FORMAT_VERSION = "v1";

function getEncryptionKey() {
  const authSecret = process.env.AUTH_SECRET;
  if (!authSecret || authSecret.length < 32) {
    throw new Error("Campaign encryption is unavailable.");
  }

  return Buffer.from(
    hkdfSync("sha256", authSecret, ENCRYPTION_CONTEXT, ENCRYPTION_CONTEXT, 32)
  );
}

function getDigestKey() {
  const authSecret = process.env.AUTH_SECRET;
  if (!authSecret || authSecret.length < 32) {
    throw new Error("Campaign encryption is unavailable.");
  }

  return Buffer.from(
    hkdfSync(
      "sha256",
      authSecret,
      ENCRYPTION_CONTEXT,
      `${ENCRYPTION_CONTEXT}:digest`,
      32
    )
  );
}

export function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableJson(entry)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function digestValue(value: unknown) {
  return createHmac("sha256", getDigestKey())
    .update(stableJson(value))
    .digest("hex");
}

export function encryptVoiceValue(value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(stableJson(value), "utf8"),
    cipher.final(),
  ]);

  return [
    FORMAT_VERSION,
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptVoiceValue<T>(ciphertext: string): T {
  const [version, encodedIv, encodedTag, encodedValue, extra] =
    ciphertext.split(".");
  if (
    version !== FORMAT_VERSION ||
    !encodedIv ||
    !encodedTag ||
    !encodedValue ||
    extra
  ) {
    throw new Error("Encrypted campaign data is invalid.");
  }

  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      getEncryptionKey(),
      Buffer.from(encodedIv, "base64url")
    );
    decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(encodedValue, "base64url")),
      decipher.final(),
    ]).toString("utf8");
    return JSON.parse(plaintext) as T;
  } catch (error) {
    throw new Error("Encrypted campaign data could not be decrypted.", {
      cause: error,
    });
  }
}
