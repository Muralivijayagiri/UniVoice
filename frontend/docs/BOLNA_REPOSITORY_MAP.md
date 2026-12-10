# UniVoice voice integration preparation map

## Current repository boundaries

- `app/`: Next.js App Router pages, API routes, and server actions. Auth.js is in `app/(auth)/auth.ts`; protected route groups are layout conventions, not API authorization.
- `components/`: React UI, including the existing campaign preview card and Student Records selection flow. The current role picker is local UI state and is not an authorization source.
- `lib/ai/`: Vercel AI SDK provider, models, prompts, and tools. No campaign approval or call dispatch is delegated to an AI tool.
- `lib/student-records/`: Supabase read queries and the Student Records-to-chat draft formatter. Queries use public anon credentials and existing row-level security; the UI falls back to synthetic data when its current conditions require it.
- `modules/students/` and `modules/departments/`: Student Records types, filters, page configuration, synthetic records, and academic reference data.
- `lib/db/schema.ts`, `lib/db/queries.ts`, `lib/db/migrations/`: Drizzle/Postgres persistence for users, chats, messages, and the Supabase connection. No campaign or durable job tables existed at inspection.
- `lib/campaign.ts`, `lib/campaign-analytics.ts`, `lib/analytics.ts`: campaign previews and analytics are static/demo data. Campaign approval was a client-only simulated state change.
- `tests/`: Playwright end-to-end tests; there was no voice provider or worker test suite.

## Preparation added

- `VoiceCampaign` stores one immutable, encrypted approval snapshot and its digest. A revised campaign is a new row.
- `VoiceCampaignTarget` stores encrypted server-resolved recipient data.
- `VoiceOutbox` is the PostgreSQL job queue. It is intended to be claimed by a separately run worker, not by unawaited work from an API route.
- `VoiceExecution` keeps provider status, telephony outcome, artifact readiness, and local business acknowledgement separate.
- `VoiceWebhookInbox` deduplicates and durably stores encrypted webhook payloads before the webhook route acknowledges receipt.
- `VoiceCampaignAudit` records staff actions without putting credential or recipient values in audit metadata.
- Migration `0002_voice_campaign_foundation.sql` is additive and is not applied by this preparation task.
- `app/(chat)/api/campaigns/` provides staff-allowlisted draft creation, immutable preview retrieval, approval, cancellation, and chat-scoped campaign restoration.
- `app/(chat)/api/voice/` provides non-secret readiness and the shared-secret, persist-before-ack webhook endpoint.
- `lib/voice/worker.server.ts` is separately runnable; it claims PostgreSQL outbox rows and handles mock submissions by default. The Bolna adapter has injected fake-transport tests and does not retry ambiguous POSTs.
- `components/chat/campaign-preview-card.tsx` uses persisted approval/cancellation routes when a campaign is saved. Failed saves remain read-only local previews.
- Recipient records are re-resolved server-side using the current role data source. The stored call target contains only the mapped campaign recipient fields and is encrypted; duplicate or stale selections fail closed.
- `tests/voice/` covers the fake Bolna adapter, ambiguous submission handling, server-side recipient resolution, and authenticated encryption without provider network requests.

## Trust and safety boundaries

- The five department role IDs remain operational UI/data scopes. Campaign API access must use Auth.js `regular` sessions plus `UNIVOICE_CAMPAIGN_STAFF_USER_IDS`; the role picker grants no authority.
- Bolna credentials belong only in server environment variables. They must never be returned in readiness/status responses or logged.
- `VOICE_PROVIDER` defaults to `mock`; `VOICE_CALLS_ENABLED` defaults to `false`. Real provider submission requires both explicit settings and the separately run worker.
- A Bolna `POST /call` timeout or ambiguous response is not retried automatically. Such jobs become `submission_unknown` and require reconciliation.
- A webhook is authenticated using `X-UniVoice-Webhook-Secret`, persisted before acknowledgement, deduplicated, and quarantined when its execution ID is not yet known.
- No service-role key, account mutation, agent creation, phone-number purchase, or real outbound call is part of this preparation.

## Owner setup still required

1. Configure `POSTGRES_URL` for the app database and apply migrations through the existing migration workflow after review. This repository checkout had no `POSTGRES_URL` value at inspection, so no migration was applied or persistence round trip claimed.
2. Add UUIDs for authorized regular staff accounts to `UNIVOICE_CAMPAIGN_STAFF_USER_IDS` (comma-separated). Until then campaign management fails closed.
3. Keep `VOICE_PROVIDER=mock` and `VOICE_CALLS_ENABLED=false` while exercising preparation. Configure Bolna agent ID, immutable version ID, and API key only in a later approved activation phase.
4. Generate and configure a strong webhook secret before exposing webhook ingress. This is a shared-secret header, not a provider signature, so use HTTPS and network controls at deployment.

## Remaining staged work

- Apply and exercise the migration against a disposable local PostgreSQL database, then test API authorization and encrypted persistence end-to-end. This checkout had no `POSTGRES_URL`, so that round trip remains unverified.
- Configure an allowlisted regular test user and verify the refresh/approval flow in the browser. No owner UUID or database was available during this implementation.
- Extend the dashboard/analytics UI to display durable provider executions, artifacts, and local business acknowledgement. The storage contract is ready; the existing analytics feature remains mock data.
- Add deployment/runbook checks for concurrency, call consent, local business outcome handling, retention, and provider account readiness. These remain owner tasks and must precede any real dispatch.
