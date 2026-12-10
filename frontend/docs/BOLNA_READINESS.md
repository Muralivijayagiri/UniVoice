# Voice campaign readiness and operations

## Current safe mode

Campaign creation and approval are server-side, Auth.js protected, allowlisted, and PostgreSQL-backed. Recipient rows and immutable campaign snapshots are encrypted with AES-256-GCM using a key derived from `AUTH_SECRET`. The default provider is `mock`; its worker records a `queued` execution and does not place a phone call. API handlers persist intent only. Start the worker as a separate process with:

```powershell
pnpm exec tsx lib/voice/worker.server.ts
```

The worker requires `POSTGRES_URL` and the campaign migration. Do not start it against a production database until migration and access controls have been reviewed.

## Required application configuration

- `POSTGRES_URL`: app PostgreSQL connection string.
- `AUTH_SECRET`: at least 32 characters; used for existing Auth.js and derived campaign encryption keys.
- `UNIVOICE_CAMPAIGN_STAFF_USER_IDS`: comma-separated UUIDs of regular Auth.js users authorized for campaign creation and approval. The selected operational department in the browser is not authorization.
- `VOICE_PROVIDER=mock` and `VOICE_CALLS_ENABLED=false`: safe default.
- `UNIVOICE_WEBHOOK_SECRET`: random secret sent later in `X-UniVoice-Webhook-Secret`; keep webhook ingress unavailable until set.

The readiness endpoint only reports whether settings are present. It does not probe Bolna or imply that the agent or account has been remotely validated.

## Bolna adapter configuration (inactive until separately approved)

The server-only adapter expects `BOLNA_API_KEY`, `BOLNA_AGENT_ID`, and immutable `BOLNA_AGENT_VERSION_ID`. `BOLNA_LANGUAGE` is one of `en`, `hi`, or `te`; `BOLNA_FROM_NUMBER` is optional. A live job additionally requires `VOICE_PROVIDER=bolna` and the explicit `VOICE_CALLS_ENABLED=true` opt-in. This code does not create or update agents, purchase numbers, or configure account concurrency. Never configure a service-role key here.

`POST /call` is submitted at most once per durable outbox entry. A timeout, 5xx, malformed success response, or worker lease expiration becomes `submission_unknown`; the worker does not retry it. Reconcile an unknown execution in the provider console before any manual follow-up. Do not infer a telephony outcome from a zero duration or a queued status.

The webhook route persists an encrypted, deduplicated inbox receipt before returning success. Events with unknown execution IDs or mismatched agent IDs are quarantined and retained for later reconciliation. Raw provider status is preserved; telephony outcome, artifact readiness, and local business acknowledgement remain `unknown` until each is explicitly established.

## Migration and local smoke checks

1. Review `lib/db/migrations/0002_voice_campaign_foundation.sql` and the matching Drizzle schema.
2. Configure a disposable local PostgreSQL database in `POSTGRES_URL`.
3. Run `pnpm db:migrate` from `frontend/`; do not point this preparation step at a production database.
4. Add a regular test user's UUID to `UNIVOICE_CAMPAIGN_STAFF_USER_IDS`.
5. Keep `VOICE_PROVIDER=mock` and `VOICE_CALLS_ENABLED=false`; create a draft, approve it, start the worker, and confirm persisted provider state is `queued` while telephony outcome remains `unknown`.
6. Verify unauthenticated, guest, and non-allowlisted requests are rejected; verify the webhook rejects missing/wrong secrets, deduplicates matching payloads, and persists a valid payload before acknowledging it.

This checkout did not have `POSTGRES_URL` configured, so the migration and database round-trip are not verified here. No migration was applied.

## Before real dispatch can be enabled

Complete provider contract tests with a fake transport; test ambiguous POST failures and prove no automatic retry. Validate Bolna account concurrency, agent version, language, number ownership, consent, retention, approved scripts, deletion/export policy, webhook network controls, and escalation/reconciliation procedures with the project owner. Require a separate explicit activation approval before setting `VOICE_PROVIDER=bolna` or `VOICE_CALLS_ENABLED=true` in any environment.
