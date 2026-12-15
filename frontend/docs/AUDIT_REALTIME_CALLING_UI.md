# Frontend Audit — Real-Time Calling UI (Bolna)

**Scope:** `frontend/` — there is no `src/` directory; `AGENTS.md` confirms the app lives entirely in `frontend/`. This audit reviews the design system, routes, campaign/student components, state layer, database schema, and analytics mocks. **No files were changed.**

**Status:** Audit delivered, awaiting review. Implementation deferred.

## Executive summary

- The visual foundation is strong and reusable: Tailwind v4 tokens, shadcn/Radix primitives, Lucide, Framer Motion, SWR, and TanStack Table v9.
- The current campaign flow is a chat-driven demo: **Student Records → "Call Students" → `localStorage` → chat composer → simulated loading → `CampaignPreviewCard`**. There is no campaign API, persistence, call entity, live monitoring, or call history.
- No Bolna-aligned call lifecycle exists. Campaign-level statuses are duplicated and inconsistent; per-call statuses, `execution_id`, `recording_url`, `transcript`, per-call `summary`, and `extracted_data` are absent.
- Best reuse: design tokens, `RoleSelector`/`useRole`, Student Records table/selection, `CampaignPreviewCard` shell, `CampaignLoadingBar`, SWR patterns, and the hand-rolled SVG outcome chart.
- Best replacement: the hardcoded `getTableColumns` switch, regex campaign parser, simulated `runCampaignFlow`, local-only approval state, and duplicated mock/status types.

---

## 1. Design system & UI stack

### Stack

| Layer | Current choice |
|---|---|
| Framework | Next.js `16.2.10`, App Router, Turbopack, React Compiler enabled (`next.config.ts:51`) |
| React | `19.2.7` |
| Styling | Tailwind CSS `4.3.2`, CSS-first configuration |
| Component system | shadcn/ui style `radix-maia`, RSC enabled, neutral base, CSS variables (`components.json`) |
| Primitives | `radix-ui@1.6.1` plus individual Radix packages |
| Icons | `lucide-react@0.446.0` |
| Animation | `framer-motion@12.42.2`, `motion@12.42.2`, `tailwindcss-animate@1.0.7` |
| Toasts | `sonner@2.0.7` |
| Tables | `@tanstack/react-table@9.3.1`, `react-data-grid@7.0.0-beta.47` |
| Validation | `zod@4.4.3` |
| Dates | `date-fns@4.4.0` |

### Tailwind and theme

- Tailwind v4 is configured entirely in `frontend/app/globals.css`. There is no `tailwind.config.*`.
- `@theme inline` maps semantic CSS variables to utilities: `background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`, `chart-1…5`, `sidebar-*`.
- Dark mode is class-based: `@custom-variant dark (&:is(.dark, .dark *))`.
- `next-themes` is configured with `attribute="class"`, `defaultTheme="dark"`, `enableSystem`, and `disableTransitionOnChange` (`app/layout.tsx:71-76`).
- Colors are OKLCH. Light mode is neutral; dark mode is blue-tinted charcoal (`oklch(0.142 0.006 250)` background).
- Primary flips between near-black in light mode and near-white in dark mode.
- The visible brand accent is **amber/gold**, but it is hardcoded (`amber-500`, `#D4AF37`) rather than tokenized. This appears in campaign cards, analytics, role selector, and CTAs.
- Radius baseline: `--radius: 0.625rem`; cards commonly use `rounded-2xl`/`rounded-xl`, buttons `rounded-lg`.
- Shadows: `--shadow-card`, `--shadow-float`, `--shadow-composer`, `--shadow-inset`, `--shadow-glow`.
- Fonts: Geist and Geist Mono via `next/font`; body uses `--font-sans`, code uses `--font-mono`.
- Motion utilities: `fade-up`, `fade-in`, `shimmer`, `dot-pulse`, `message-fade-in`, `thinking-dot`, `composer-glow`.

### Existing visual patterns

- **Cards:** there is **no `components/ui/card.tsx`**. Cards are ad-hoc `<div>`s using `rounded-2xl border border-border/60 bg-card p-4/5/6 shadow-[var(--shadow-card)]`. Examples: `campaign-preview-card.tsx`, `analytics/[id]/page.tsx`, `plugins/page.tsx`.
- **Badges:** shadcn `Badge` with `outline`/`secondary` variants, plus many custom status pills using `emerald`, `amber`, `purple`, and `rose` color pairs.
- **Buttons:** shadcn `Button` with `default`, `outline`, `secondary`, `ghost`, `destructive`, `link` variants and `xs`/`sm`/`default`/`lg`/`icon*` sizes. Campaign CTAs override heavily with amber/gold classes.
- **Modals:** `AlertDialog` is used in `components/chat/shell.tsx`; `Dialog` and `Sheet` primitives exist. Campaign approval is inline, not modal. For live-call details, a `Sheet` side panel is the closest existing pattern.
- **Layout:** `h-dvh` shell with a collapsible sidebar, sticky `h-14` header, and a main area with `md:rounded-tl-[12px] md:border-t md:border-l md:border-border/40`.
- **Microcopy:** 10–12px for analytics metadata, 13px for chat text, tight tracking, mono for numeric/ID values.

### Missing or notable package gaps

- **`framer-motion` is not missing** — it is installed at `12.42.2`. `motion@12.42.2` is also installed, and `components/ai-elements/shimmer.tsx` imports from `motion/react` while campaign components import from `framer-motion`. Standardize on one.
- No chart library (Recharts/Chart.js). Current charts are hand-built SVG/CSS. That is fine for the existing donut/bar visuals; add a library only if chart complexity grows.
- No form library (`react-hook-form`). `zod` is present, so schema validation can be added without new dependencies; add RHF only if the config form becomes large.
- No `vaul` drawer. Use the existing `Sheet`.
- No SSE/WebSocket client library. Native `EventSource`/`WebSocket` is sufficient.
- No `components/ui/tabs.tsx`, `progress.tsx`, `card.tsx`, `avatar.tsx`, `switch.tsx`, or `radio-group.tsx`. Add only what the live-call screen actually needs.

---

## 2. Routes and page map

### Existing routes

| Route | File | Current behavior |
|---|---|---|
| `/` | `app/(chat)/page.tsx` | Returns `null`; `ChatShell` renders the chat empty state, greeting, and campaign tiles. |
| `/chat/[id]` | `app/(chat)/chat/[id]/page.tsx` | Returns `null`; same chat shell with loaded messages. |
| `/student-records` | `app/(chat)/student-records/page.tsx` | Standalone Student Records page; selection and "Call Students" handoff. |
| `/analytics` | `app/(chat)/analytics/page.tsx` | Campaign history list using `MOCK_CAMPAIGN_RECORDS`. |
| `/analytics/[id]` | `app/(chat)/analytics/[id]/page.tsx` | Campaign detail with mock KPI cards and outcome distribution. |
| `/plugins` | `app/(chat)/plugins/page.tsx` | Disabled Supabase connection placeholder. |
| `/login`, `/register` | `app/(auth)/login/page.tsx`, `app/(auth)/register/page.tsx` | Auth forms. |

`components/chat/shell.tsx:113-119` returns `null` for `/analytics`, `/plugins`, and `/student-records`, so those pages render independently inside the shared sidebar layout.

### API routes

Existing route handlers live under `app/(chat)/api/`:

- `chat`, `chat/[id]/stream`, `messages`, `history`, `vote`, `document`, `models`, `suggestions`, `files/upload`, `supabase-connection`
- Auth: `app/(auth)/api/auth/[...nextauth]`, `app/(auth)/api/auth/guest`

`app/(chat)/api/chat/[id]/stream/route.ts` is a **204 stub** — there is no resumable chat stream.

### Where campaign flows live today

- **Campaign creation / call initiation:** `components/student-records/student-records-page.tsx:339-366` (`handleCallStudents`) builds a natural-language draft, writes it to `localStorage`, and routes to `/`. `components/chat/multimodal-input.tsx:204-313` (`runCampaignFlow`) simulates progress with `setTimeout` and injects a `campaign-preview` message part. `CampaignPreviewCard` then performs a local-only approval.
- **Campaign preview / HITL:** `components/chat/campaign-preview-card.tsx`, rendered from `components/chat/message.tsx:197-227`.
- **Campaign history:** `/analytics` and `/analytics/[id]`, both mock-only.
- **Live monitoring:** **missing**.
- **Call history:** **missing**.
- **Post-call report:** only campaign-level aggregate mock data; no per-call report.

### Recommended route shape

- Keep `/analytics` as the cross-campaign history/reporting list.
- Promote campaign detail into a real workspace: `app/(chat)/campaigns/[id]/page.tsx` with tabs for **Overview / Live / Calls**.
  - Least-churn alternative: evolve `app/(chat)/analytics/[id]/page.tsx` into the same workspace and keep the current URL.
- Add campaign configuration/initiation at `app/(chat)/campaigns/new/page.tsx`, or as a `Sheet`/`Dialog` launched from Student Records after target selection.
- Live monitoring should be a page, not a chat message. Suggested nested routes:
  - `app/(chat)/campaigns/[id]/live/page.tsx`
  - `app/(chat)/campaigns/[id]/calls/page.tsx`

---

## 3. Component inventory and hardcoding

### Campaign-related

| File | Assessment |
|---|---|
| `components/chat/campaign-preview-card.tsx` | Visually strong but chat-coupled. Hardcoded `getTableColumns` switch by `typeKey`; local-only `status`/`actionState`; fake `setTimeout` approval; masked phone numbers. |
| `components/chat/campaign-loading-bar.tsx` | Reusable progress card; campaign-specific naming but generic behavior. |
| `components/chat/suggested-actions.tsx` | Four hardcoded campaign tiles; useful as an empty-state pattern. |
| `lib/campaign.ts` | `CampaignStudent`, `CampaignPreviewData`, `CampaignStatus`, and six static `MOCK_CAMPAIGNS`. |
| `lib/campaign-analytics.ts` | A second `CampaignStatus` type, `CampaignRecord`, eight static campaigns, `getCampaignById`. |
| `lib/analytics.ts` | `CallOutcomeKey`, `CallOutcomeItem`, `CampaignActivity`, mock global analytics. |
| `lib/student-records/campaign-handoff.ts` | Builds natural-language drafts and parses them back with regex. Useful audience-description logic; fragile as a data contract. |
| `components/analytics/*` | `KPICards`, `CampaignTable`, `OutcomeChart`, `AnalyticsHeader` are **orphaned** — no page imports them. The analytics pages use inline implementations instead. |

### Student/contact-related

| File | Assessment |
|---|---|
| `components/student-records/student-records-page.tsx` | Main registry page; Supabase one-shot read with demo fallback; row selection; handoff. |
| `components/student-records/student-data-table.tsx` | TanStack Table v9 wrapper with row selection, pagination, skeleton states. Reusable. |
| `components/student-records/student-records-filters.tsx` | Role-aware filters. |
| `components/student-records/student-table-toolbar.tsx` | Search and record count. |
| `components/student-records/student-table-pagination.tsx` | Pagination plus "Call Students" CTA. |
| `components/student-records/columns/*` | Six role-specific column sets. Good separation, but schema is code-level rather than config-level. |
| `modules/students/domain/types.ts` | `StudentRecord` union with `phone_number` and role-specific fields. |
| `modules/students/data/demo-records.ts` | Demo fallback data. |
| `lib/student-records/supabase-queries.ts` | One-shot Supabase queries for `student_fees`, `college_admissions`, `students`, `scholarship_applications`, `library_transactions`, `attendance`. |

### Call-related

**None.** There is no `Call` type, call component, call table, live-call card, transcript viewer, recording player, or call-detail panel. The only "call" UI is aggregate outcome reporting in `components/analytics/outcome-chart.tsx` and the inline outcome cards in `app/(chat)/analytics/[id]/page.tsx`.

### Specific hardcoding to remove or isolate

- `campaign-preview-card.tsx:30-95` — `getTableColumns(typeKey)` switch with six department branches.
- `campaign-handoff.ts:279-412` — regex parser for campaign drafts and department string matching.
- `lib/campaign.ts:384-410` — `getMockCampaign` string matching.
- `lib/campaign.ts:48-382` — static per-department campaign objects.
- `lib/campaign-analytics.ts:36-214` — static campaign records.
- `multimodal-input.tsx:204-313` — simulated 550/1100/1650 ms loading steps.
- `student-records-page.tsx:351-358` — `localStorage` + `storage` event handoff to the chat composer.
- `app/(chat)/analytics/page.tsx:249-257` — department list omits `class_teacher`; status list omits `scheduled` and `failed`.
- `components/analytics/campaign-table.tsx:111-113` — filter only supports `all`, `completed`, `in_progress`.
- `campaign-preview-card.tsx` and `lib/campaign.ts` — mock phones are masked (`+91 98765-XXXX1`), so they are not dialable as-is.

### Reusable pieces worth keeping

- `components/chat/role-selector.tsx` and `hooks/use-role.tsx`.
- `components/student-records/student-data-table.tsx` plus the column definitions.
- `components/chat/campaign-preview-card.tsx` — reuse the visual shell, status pills, and target table; extract them rather than extending the chat card.
- `components/chat/campaign-loading-bar.tsx` — reuse for campaign start/progress.
- `components/analytics/outcome-chart.tsx` — hand-rolled SVG donut is solid; either wire it into the detail page or remove it.
- SWR mutation patterns in `hooks/use-active-chat.tsx` and `hooks/use-chat-visibility.ts`.

---

## 4. State management and real-time wiring

### Current state layers

| Concern | Mechanism | Files |
|---|---|---|
| Server data / cache | SWR `2.4.2` | `hooks/use-active-chat.tsx`, `hooks/use-chat-visibility.ts`, `hooks/use-artifact.ts`, `components/chat/sidebar-history.tsx`, `components/chat/artifact.tsx` |
| Active role | React Context seeded from the `univoice_active_department_role` cookie (server-read for SSR) and mirrored to `localStorage` | `hooks/use-role.tsx` |
| Active chat | React Context wrapping AI SDK `useChat` + SWR | `hooks/use-active-chat.tsx` |
| Chat data parts | React Context | `components/chat/data-stream-provider.tsx` |
| Sidebar | React Context | `components/ui/sidebar.tsx` |
| Local UI state | `useState` / `useReducer` | Filters, row selection, page index, dialogs |
| Composer persistence | `usehooks-ts` `useLocalStorage("input")` | `components/chat/multimodal-input.tsx:130-145` |
| Chat streaming | AI SDK 7 `useChat` + `DefaultChatTransport` | `hooks/use-active-chat.tsx:99-175` |
| One-shot reads | `fetch` + Supabase client | `lib/utils.ts` `fetcher`, `lib/student-records/supabase-queries.ts` |
| File upload / deletes | Raw `fetch` | `multimodal-input.tsx` |

There is **no** Zustand, Redux, Jotai, or `@tanstack/react-query`.

### Real-time status

- **No `EventSource`, WebSocket, Supabase Realtime, or polling usage was found.**
- The AI SDK chat stream is a POST fetch stream, not an SSE `EventSource` connection.
- `DataStreamHandler` only processes artifact/title deltas (`components/chat/data-stream-handler.tsx:25-87`); campaign data parts are not handled there.
- `analytics-header.tsx` shows a static "Live Webhooks • Sandbox" badge; `campaign-table.tsx` shows "Automated post-call webhooks (Sandbox)". Both are decorative.
- `lib/student-records/supabase-queries.ts:743` mentions `call_logs` in a comment, but there is no query, type, or UI for it.
- The Supabase client (`lib/supabase.ts`) is created without realtime options and is used only for one-shot reads.

### Recommended real-time shape

- Add `hooks/use-campaign-stream.ts` using native `EventSource`.
- Subscribe to `/api/campaigns/${campaignId}/stream`.
- Merge events into the SWR cache keyed by `/api/campaigns/${campaignId}`.
- Deduplicate by `execution_id`; close the stream on `campaign.completed`/`campaign.failed`.
- Handle `call.updated`, `call.completed`, `campaign.updated`, `campaign.completed`, and `heartbeat`.
- Add a BFF route `app/api/campaigns/[id]/stream/route.ts` only if Bolna webhooks must be proxied server-side. Never expose a Bolna API key in the browser.
- In the current frontend-only repo, back this with a mock SSE route that emits synthetic `CallRecord` updates.

---

## 5. Type and status gap analysis vs Bolna

### Existing types

| Type | Location | Shape |
|---|---|---|
| `CampaignStudent` | `lib/campaign.ts` | Optional role-specific fields: `balance`, `attendancePercentage`, `missingDocs`, `overdueItem`, `hostelStatus`, `admissionStatus`; `phone` is a string. |
| `CampaignPreviewData` | `lib/campaign.ts` | `status: "pending_review" \| "approved" \| "cancelled"`, `students`, `targetCount`, `summary`, `typeKey`, etc. |
| `CampaignStatus` | `lib/campaign.ts` | `pending_review \| approved \| cancelled` |
| `CampaignStatus` | `lib/campaign-analytics.ts` | `completed \| in_progress \| scheduled \| failed \| draft` |
| `CampaignRecord` | `lib/campaign-analytics.ts` | Campaign-level aggregates only: `callsAttempted`, `callsSuccessful`, `outcomes`, `avgDuration`. |
| `CampaignActivity` | `lib/analytics.ts` | `status: completed \| in_progress \| scheduled \| failed`; no per-call data. |
| `CallOutcomeKey` | `lib/analytics.ts` | `successful \| no_answer \| busy \| failed` |
| `Call` | — | **Does not exist.** |
| `StudentRecord` | `modules/students/domain/types.ts` | Union of directory, finance, admissions, scholarship, library, and class-teacher records. |

### Bolna lifecycle mapping

| Bolna status | Current equivalent | Gap |
|---|---|---|
| `queued` | None | No per-call queue state. Campaign `scheduled` is not the same thing. |
| `initiated` | None | No call attempt entity. |
| `ringing` | None | No live ringing state. |
| `in-progress` | Campaign `in_progress` only | Campaign-level status is being used where call-level status is needed. |
| `call-disconnected` | None | No distinct "disconnected but not completed" state. |
| `completed` | Campaign `completed`; outcome `successful` | `successful` is an outcome, not a lifecycle state. |
| `voicemail` | Outcome `busy` | `busy` conflates line busy and voicemail. |
| `no-answer` | Outcome `no_answer` | Naming mismatch (`no_answer` vs `no-answer`). |
| `failed` | Campaign/outcome `failed` | Exists, but not per call. |

### Post-call fields

| Field | Present? | Notes |
|---|---|---|
| `execution_id` | **No** | No call identity beyond campaign-level mock IDs. |
| `recording_url` | **No** | No recording player or link. |
| `transcript` | **No** | Only descriptions like "transcript parsed" in analytics copy. |
| `summary` | Campaign-level only | `CampaignPreviewData.summary` is a campaign/script summary, not a per-call post-call summary. |
| `extracted_data` | **No** | No structured outcome data or per-campaign extraction schema. |

### Recommended type split

- `CampaignLifecycleStatus`: `draft | queued | running | paused | completed | failed` — campaign-level only.
- `CallStatus`: exactly the Bolna union — `queued | initiated | ringing | in-progress | call-disconnected | completed | voicemail | no-answer | failed`.
- `CallRecord`: `id`, `campaignId`, `executionId`, `contactId`, `phone`, `status`, timestamps, `durationSeconds`, `recordingUrl`, `transcript`, `summary`, `extractedData`, `error`.
- `CampaignTarget`: student/contact snapshot plus `callStatus`, `attempts`, `lastCallId`, `lastAttemptAt`.
- `CampaignConfig`: operational fields that are currently missing — voice agent ID, language, schedule/calling window, retry policy, concurrency, max duration, and the per-department field schema.
- Keep `extractedData` as `Record<string, unknown>` at the transport boundary, then validate with a Zod schema from `CampaignConfig`.

Also note: `lib/types.ts` declares a `campaignPreview` tool and `message.tsx` handles `tool-campaignPreview`, but `app/(chat)/api/chat/route.ts:310-328` does **not** register that tool. That path is currently dead.

---

## 6. Reuse vs replacement and exact target paths

### Reuse

- `frontend/app/globals.css` — keep the token system; add semantic status tokens (`--status-queued`, `--status-ringing`, etc.) instead of repeating `amber-500`/`#D4AF37`.
- `frontend/components/ui/*` — Button, Badge, Dialog, AlertDialog, Sheet, Table, Select, Input, Textarea, Label, Tooltip, Skeleton.
- `frontend/components/chat/role-selector.tsx` + `frontend/hooks/use-role.tsx`.
- `frontend/components/student-records/student-data-table.tsx` and `columns/*` for target selection.
- `frontend/lib/student-records/campaign-handoff.ts` — keep `describeAudienceCriteria` and the student-detail formatting, but stop parsing natural-language drafts back into data.
- `frontend/components/chat/campaign-preview-card.tsx` — extract its visual shell, status pills, and target table; do not turn it into the live-call component.
- `frontend/components/chat/campaign-loading-bar.tsx` — reuse for campaign start/progress.
- `frontend/components/analytics/outcome-chart.tsx` — revive or delete; do not duplicate the SVG donut.
- SWR cache/mutation patterns from `frontend/hooks/use-active-chat.tsx`.

### Replace or refactor

- `getTableColumns` in `campaign-preview-card.tsx` → `CampaignConfig` field schema.
- `parseCampaignDraft` regex in `campaign-handoff.ts` → structured JSON validated by Zod.
- `runCampaignFlow` timeouts in `multimodal-input.tsx` → server-backed campaign start + SSE-driven state.
- Local approval state in `CampaignPreviewCard` → server-backed campaign status with optimistic update.
- Duplicate `CampaignStatus` exports in `lib/campaign.ts` and `lib/campaign-analytics.ts` → one canonical lifecycle type.
- `localStorage` composer handoff → route state, a small campaign draft store, or a server action.
- Orphaned `components/analytics/*` → wire into the analytics pages or remove.

### New files — recommended exact paths

| Purpose | Path |
|---|---|
| Bolna-aligned domain types | `frontend/lib/campaigns/types.ts` |
| `CampaignConfig` + registry + field schemas | `frontend/lib/campaigns/campaign-config.ts` |
| Status labels, colors, terminal-state mapping | `frontend/lib/campaigns/status.ts` |
| Schema-driven form/read-only field renderer | `frontend/components/campaigns/dynamic-field-renderer.tsx` |
| Per-call live card | `frontend/components/campaigns/live-call-card.tsx` |
| Live campaign grid + counters | `frontend/components/campaigns/campaign-monitor.tsx` |
| Call history table | `frontend/components/campaigns/campaign-call-table.tsx` |
| Campaign configuration form | `frontend/components/campaigns/campaign-config-form.tsx` |
| Shared status pill | `frontend/components/campaigns/campaign-status-pill.tsx` |
| Extracted target table | `frontend/components/campaigns/campaign-target-table.tsx` |
| SSE hook | `frontend/hooks/use-campaign-stream.ts` |
| Optional SSE BFF route | `frontend/app/api/campaigns/[id]/stream/route.ts` |
| Campaign workspace | `frontend/app/(chat)/campaigns/[id]/page.tsx` |
| Live tab | `frontend/app/(chat)/campaigns/[id]/live/page.tsx` |
| Calls tab | `frontend/app/(chat)/campaigns/[id]/calls/page.tsx` |
| New campaign form | `frontend/app/(chat)/campaigns/new/page.tsx` |

### `CampaignConfig` design direction

`CampaignConfig` should be the single source of truth for:

- `typeKey` / `roleId` / display labels
- field definitions: `key`, `label`, `type` (`text`, `textarea`, `number`, `currency`, `date`, `select`, `phone`, `boolean`), `required`, `options`, `format`, `bolnaVariable`, `readOnly`
- operational config: voice agent ID, language, schedule, calling window, retry policy, concurrency, max duration
- prompt/script template
- `extractedDataSchema` (Zod)
- status metadata and terminal-state rules

`DynamicFieldRenderer` should switch on `field.type` and work in both **editable** mode (campaign config) and **read-only** mode (post-call `extracted_data`). This replaces all six department branches in `getTableColumns`.

`LiveCallCard` should be presentational: receive `call: CallRecord` and `contact`, render status, timer, attempt count, transcript preview, summary, recording link, extracted-data chips, and error state. The parent `CampaignMonitor` owns the SSE hook and list state.

`useCampaignStream` should own connection lifecycle, dedupe, reconnect/backoff, and SWR cache merging. It should not be baked into `LiveCallCard`.

### Persistence note

`frontend/lib/db/schema.ts` currently contains only chat-domain tables plus `SupabaseConnection`. There is no `Campaign`, `CampaignTarget`, or `Call` table. `frontend/docs/PROJECT_STATE.md:35` explicitly lists `Campaign` / `CampaignTarget` persistence as pending. If campaign state must survive refresh, add those tables and run `pnpm db:generate` from `frontend/`.

---

## 7. Risks and decisions before implementation

1. **No backend or Bolna proxy exists.** The repo is frontend-only by policy. Real calling needs a server-side BFF/webhook layer so API keys and webhook secrets never reach the browser. The UI can be built against a mock SSE contract first.
2. **Phone numbers are not consistently dialable.** Mock campaign students use masked numbers; Student Records can return real `phone_number` values from Supabase. Normalize to E.164 and mask only for display.
3. **Campaign state is not persisted.** Refresh resets approvals and messages; there is no campaign API.
4. **Status naming must be canonical.** Use exact Bolna hyphenation for `CallStatus`; do not reuse `CampaignStatus` for both campaign and call lifecycles.
5. **The chat path and the campaign workspace should not diverge.** Either make the chat preview a thin entry point into the same `CampaignConfig`/campaign API, or keep chat as a demo-only path and build the operational flow separately.
6. **Decide the route shape.** Recommended: `/campaigns/[id]` workspace with live/calls tabs. Least-churn alternative: evolve `/analytics/[id]` and keep the current sidebar link.

**Next step:** confirm the route shape (new `/campaigns` workspace vs. evolving `/analytics/[id]`) and the mock SSE event contract. Then the implementation can proceed without reworking the design system.
