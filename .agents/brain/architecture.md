# Architecture — Manhwa Tracker

project_root: F:\manwha-tracker
last_updated: 2026-11-21

## Monorepo Structure (Actual as of 2026-09-07)

The project split the original single `apps/api` into two separate apps: a
lightweight `apps/api` (fast tRPC queries, deployed to Vercel Serverless) and
a long-running `apps/worker` (Telegram watcher, Telegram bot, website sync —
deployed as a Docker service). `apps/web` is unchanged.

As of the 2026-09-07 audit, **`ManhwaRepository`, `ManhwaReadRepository`, and
`TelegramRepository` were moved from per-app module folders into `libs/database`**
so both `apps/api` and `apps/worker` import them from `@manhwa-tracker/database`
instead of maintaining separate duplicated copies.

manwha-tracker/
├── .agents/
│   └── brain/                Project brain files
├── .github/
│   └── workflows/
│       ├── ci.yml            CI workflow
│       ├── keep-alive.yml    Keeps Render worker alive
│       └── sync-cron.yml     GitHub Actions cron for website sync
├── apps/
│   ├── api/                  Express 4 + tRPC v11 — port 3001 (Vercel Serverless)
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── manhwa/
│   │   │   │   │   ├── manhwa.router.ts
│   │   │   │   │   ├── manhwa.service.ts    (uses ManhwaRepository from @manhwa-tracker/database)
│   │   │   │   │   ├── progress.repository.ts
│   │   │   │   │   └── sources.repository.ts
│   │   │   │   ├── settings/
│   │   │   │   │   ├── settings.router.ts
│   │   │   │   │   └── telegram-auth.procedures.ts
│   │   │   │   ├── stats/
│   │   │   │   │   └── stats.router.ts
│   │   │   │   └── sync/
│   │   │   │       ├── sync.router.ts
│   │   │   │       └── sync.service.ts
│   │   │   ├── routes/
│   │   │   │   ├── health.ts
│   │   │   │   └── proxy.ts          SSRF-protected image proxy (allowlist-based)
│   │   │   ├── types/
│   │   │   │   └── input.d.ts
│   │   │   ├── utils/
│   │   │   │   ├── telegram-client.ts
│   │   │   │   └── trpc-error.ts
│   │   │   ├── env.ts
│   │   │   ├── root.ts
│   │   │   ├── server.ts
│   │   │   ├── trpc.ts
│   │   │   └── vercel.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── vercel.json
│   ├── web/                  Vite 5 + React 19 — port 3000
│   │   ├── src/
│   │   │   ├── components/
│   │   │   │   ├── layout/
│   │   │   │   │   ├── AppShell.tsx
│   │   │   │   │   ├── Logo.tsx              Squircle amber logo mark + wordmark
│   │   │   │   │   ├── Navbar.tsx            Top nav — sync split button, search trigger, settings link
│   │   │   │   │   └── SyncSplitButton.tsx   Sync button with dropdown arrow (run / status)
│   │   │   │   └── ui/                       shadcn/ui primitives (badge, button, card, error-boundary, input, sheet, tabs)
│   │   │   ├── features/
│   │   │   │   ├── dashboard/
│   │   │   │   │   ├── components/
│   │   │   │   │   │   ├── ContinueReading.tsx
│   │   │   │   │   │   ├── RecentActivity.tsx
│   │   │   │   │   │   └── StatCard.tsx
│   │   │   │   │   └── Dashboard.tsx
│   │   │   │   ├── manhwa/
│   │   │   │   │   ├── components/
│   │   │   │   │   │   ├── AddManhwaForm.tsx
│   │   │   │   │   │   └── ManhwaCard.tsx
│   │   │   │   │   ├── AddManhwa.tsx
│   │   │   │   │   └── Library.tsx           Grid + search + status filter; syncs ?search= param from genre pills
│   │   │   │   ├── manhwa-detail/
│   │   │   │   │   ├── components/
│   │   │   │   │   │   ├── header/
│   │   │   │   │   │   │   ├── ManhwaHeader.tsx      Title, status pill, genre color pills, description
│   │   │   │   │   │   │   ├── ManhwaCadenceInfo.tsx  Release pattern badge (irregular / upcoming / new today)
│   │   │   │   │   │   │   └── ChapterQuickEdit.tsx  Latest chapter display + +1/+2/+5 quick-increment
│   │   │   │   │   │   ├── modals/
│   │   │   │   │   │   │   ├── EditManhwaModal.tsx   createPortal modal with scroll-lock
│   │   │   │   │   │   │   ├── ManageChaptersSection.tsx Tabbed chapter/ignored/history orchestrator
│   │   │   │   │   │   │   └── chapters/               Sub-components for chapter corrections, ignored source entries, duplicate review, and audit history
│   │   │   │   │   │   ├── poster/
│   │   │   │   │   │   │   └── ManhwaPoster.tsx      Cover image, status-themed Continue Reading CTA, Edit button
│   │   │   │   │   │   ├── progress/
│   │   │   │   │   │   │   ├── ProgressCard.tsx      Reading progress bar + contextual status badges/actions
│   │   │   │   │   │   │   └── progress-card.utils.tsx Reading status badges & glow styles
│   │   │   │   │   │   ├── sources/
│   │   │   │   │   │   │   ├── SourcesList.tsx       Per-source cards with status badges + delete
│   │   │   │   │   │   │   ├── SourceStatusBadge.tsx Leading / Synced / Behind / Pending badge
│   │   │   │   │   │   │   └── AddSourceForm.tsx     Form to add website / Telegram source
│   │   │   │   │   │   ├── unread-strip/
│   │   │   │   │   │   │   ├── UnreadManhwaStrip.tsx Arrow carousel of unread manhwa (skips untracked)
│   │   │   │   │   │   │   └── UnreadStripCard.tsx   Individual carousel card
│   │   │   │   │   │   └── index.ts              Barrel export for manhwa-detail components
│   │   │   │   │   └── ManhwaDetail.tsx
│   │   │   │   ├── search/
│   │   │   │   │   ├── components/
│   │   │   │   │   │   └── SearchQuickNav.tsx    Quick-nav pills rendered inside GlobalSearch
│   │   │   │   │   └── GlobalSearch.tsx          createPortal full-viewport search overlay
│   │   │   │   ├── settings/
│   │   │   │   │   ├── components/
│   │   │   │   │   │   ├── sections/
│   │   │   │   │   │   │   ├── AccountSection.tsx
│   │   │   │   │   │   │   ├── RecentlyDeletedSection.tsx
│   │   │   │   │   │   │   ├── SyncHistorySection.tsx
│   │   │   │   │   │   │   └── SystemSection.tsx
│   │   │   │   │   │   ├── telegram/
│   │   │   │   │   │   │   ├── TelegramSection.tsx
│   │   │   │   │   │   │   └── TelegramLoginWizard.tsx
│   │   │   │   │   │   └── index.ts              Barrel export for settings components
│   │   │   │   │   └── Settings.tsx
│   │   │   │   ├── sources/
│   │   │   │   │   ├── components/
│   │   │   │   │   │   ├── common/
│   │   │   │   │   │   │   └── ManhwaCoverImage.tsx  SSRF-safe proxied cover image with fallback
│   │   │   │   │   │   ├── controls/
│   │   │   │   │   │   │   ├── SourcesControlBar.tsx Filter bar with tab/view mode selectors
│   │   │   │   │   │   │   ├── WebsiteFilterPanel.tsx Domain pills + adapter legend filter
│   │   │   │   │   │   │   ├── TelegramPanel.tsx     Telegram channels quick summary
│   │   │   │   │   │   │   └── FixAdapterKeysButton.tsx Re-detect Adapters action button
│   │   │   │   │   │   ├── modals/
│   │   │   │   │   │   │   ├── ManageSourcesModal.tsx createPortal modal for per-manhwa sources
│   │   │   │   │   │   │   └── SourceInputSection.tsx Shared add/edit source form section
│   │   │   │   │   │   ├── rows/
│   │   │   │   │   │   │   ├── ManhwaSourceListRow.tsx Single row in ManhwaSourcesView list mode
│   │   │   │   │   │   │   ├── SourceDetailRow.tsx   Shared row with inline URL editing/testing
│   │   │   │   │   │   │   ├── SourceRow.tsx         Flat table row item
│   │   │   │   │   │   │   └── SourceCard.tsx        Mobile card item
│   │   │   │   │   │   ├── views/
│   │   │   │   │   │   │   ├── ManhwaSourcesView.tsx Grouped-by-manhwa view (list/grid toggle)
│   │   │   │   │   │   │   ├── ManhwaSourcesCardGrid.tsx Card grid mode for ManhwaSourcesView
│   │   │   │   │   │   │   ├── ProviderSourcesView.tsx Grouped-by-adapter accordion view
│   │   │   │   │   │   │   └── FlatTableSourcesView.tsx Flat tabular sources list
│   │   │   │   │   │   └── index.ts              Barrel export for sources components
│   │   │   │   │   ├── utils/
│   │   │   │   │   │   ├── adapterColors.ts
│   │   │   │   │   │   └── sourceHelpers.ts     adapterDotColor, getHost helpers
│   │   │   │   │   └── SourcesPage.tsx
│   │   │   │   ├── stats/
│   │   │   │   │   ├── components/
│   │   │   │   │   │   ├── LongestSeriesCard.tsx
│   │   │   │   │   │   └── StatusBreakdownCard.tsx
│   │   │   │   │   └── StatsPage.tsx
│   │   │   │   └── sync/
│   │   │   │       ├── components/
│   │   │   │       │   ├── controls/
│   │   │   │       │   │   ├── RunCardControls.tsx   Filter buttons, search, and view mode toggles
│   │   │   │       │   │   └── RunCardHeader.tsx     Summary bar with duration, badges, and toggle
│   │   │   │       │   ├── items/
│   │   │   │       │   │   ├── RunGroupItem.tsx
│   │   │   │       │   │   ├── RunRowItem.tsx
│   │   │   │       │   │   └── SyncManhwaCard.tsx
│   │   │   │       │   ├── modals/
│   │   │   │       │   │   └── SyncChoiceModal.tsx   Smart Sync vs Full Refresh dialog
│   │   │   │       │   └── index.ts              Barrel export for sync components
│   │   │   │       ├── run-card.utils.tsx
│   │   │   │       ├── RunCard.tsx               Sync run accordion card (195 lines, <230 limit)
│   │   │   │       └── SyncHistoryDrawer.tsx
│   │   │   ├── lib/
│   │   │   │   ├── trpc.ts
│   │   │   │   ├── usePageTitle.ts
│   │   │   │   └── utils.ts
│   │   │   ├── utils/
│   │   │   │   ├── genreColors.ts    getGenreBadgeClass() — maps genre names to Tailwind color classes (added 2026-11-11)
│   │   │   │   ├── image.ts          getProxiedImageUrl() — SSRF-safe image proxy helper
│   │   │   │   └── source.ts         isTelegramUrl() helper
│   │   │   ├── App.tsx
│   │   │   ├── index.css             Global styles + Tailwind v4 + animation keyframes (fixed fill-mode 2026-11-11)
│   │   │   ├── main.tsx
│   │   │   └── providers.tsx
│   │   ├── .env.example
│   │   ├── index.html
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vercel.json
│   │   └── vite.config.ts
│   └── worker/                 Express 4 — port 3002 (Docker service, Render)
│       ├── src/
│       │   ├── modules/
│       │   │   ├── manhwa/
│       │   │   │   ├── manhwa.service.ts    (uses ManhwaRepository from @manhwa-tracker/database)
│       │   │   │   ├── progress.repository.ts
│       │   │   │   └── sources.repository.ts
│       │   │   ├── settings/
│       │   │   └── sync/
│       │   │       ├── cadence.test.ts     ← Vitest unit tests for cadence logic
│       │   │       ├── sync.processor.ts
│       │   │       ├── sync.service.ts
│       │   │       ├── sync.source-processor.ts
│       │   │       ├── sync.utils.ts
│       │   │       └── sync.website.ts
│       │   ├── scripts/
│       │   │   ├── bot/
│       │   │   │   ├── api.ts
│       │   │   │   ├── channel-registration.ts
│       │   │   │   ├── handlers.ts
│       │   │   │   ├── index.ts
│       │   │   │   └── poll.ts
│       │   │   ├── cron/
│       │   │   │   └── cron-sync.ts
│       │   │   └── watcher/
│       │   │       ├── channel-map.ts        Channel → manhwa mapping, buildChannelMap
│       │   │       ├── dialog-resolver.ts    resolveAccessHashViaDialogs (extracted)
│       │   │       ├── event-setup.ts        setupEventHandlers — NewMessage + Raw (extracted)
│       │   │       ├── fallback-extractor.ts extractFallbackChapter, stripKnownTitleNumbers (extracted)
│       │   │       ├── handlers.ts           catalogueMessage, handleNewMessage, handleReadUpdate
│       │   │       ├── index.ts              Watcher entry point + connection lifecycle
│       │   │       ├── intervals.ts
│       │   │       ├── reconcile.ts
│       │   │       └── session.ts
│       │   ├── utils/
│       │   │   ├── bot-alert.ts
│       │   │   └── telegram-client.ts
│       │   ├── env.ts
│       │   └── server.ts
│       ├── Dockerfile
│       ├── package.json
│       ├── tsconfig.json
│       └── vitest.config.ts
├── libs/
│   ├── database/             @manhwa-tracker/database — shared by both api and worker
│   │   ├── src/
│   │   │   ├── migrations/
│   │   │   ├── schema/
│   │   │   │   └── index.ts
│   │   │   ├── manhwa/
│   │   │   │   ├── manhwa.repository.ts        write ops (delete, update, chapter seeding)
│   │   │   │   ├── manhwa.read.repository.ts   read ops (getAll, getById) — includes cadence calc
│   │   │   │   └── manhwa.creation.repository.ts  create from URL or manual entry
│   │   │   ├── telegram/
│   │   │   │   ├── telegram.repository.ts      Telegram channel → manhwa mapping, chapter inserts
│   │   │   │   └── telegram.source.repository.ts  CRUD for telegram source rows
│   │   │   ├── settings.repository.ts          key/value settings store (toggles, sys flags)
│   │   │   ├── sync.repository.ts              sync run history, source cadence queries
│   │   │   ├── db.ts
│   │   │   └── index.ts                        re-exports all repositories
│   │   ├── drizzle.config.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── parser/
│   │   ├── src/
│   │   │   ├── adapters/
│   │   │   │   ├── sites/
│   │   │   │   │   ├── arenascans.ts
│   │   │   │   │   ├── asurascans.ts
│   │   │   │   │   ├── comixto.ts
│   │   │   │   │   ├── generic.ts
│   │   │   │   │   ├── infinitelevelup.ts
│   │   │   │   │   ├── manhuaus.ts
│   │   │   │   │   ├── mgeko.ts
│   │   │   │   │   ├── mgread.ts
│   │   │   │   │   ├── reaperscans.ts
│   │   │   │   │   ├── thunderscans.ts
│   │   │   │   │   ├── ultimateofallages.ts
│   │   │   │   │   ├── vortexscans.ts
│   │   │   │   │   └── webtoon.ts
│   │   │   │   ├── utils/
│   │   │   │   │   ├── chapter-extract.ts
│   │   │   │   │   ├── derive-slug.ts
│   │   │   │   │   ├── detect-title.ts
│   │   │   │   │   ├── drop-outliers.ts
│   │   │   │   │   ├── extract-chapter-number.ts
│   │   │   │   │   └── extract-declared-count.ts
│   │   │   │   ├── browser.ts
│   │   │   │   ├── esm-interop.ts
│   │   │   │   ├── factory.ts
│   │   │   │   ├── http.ts
│   │   │   │   └── index.ts
│   │   │   ├── cover-lookup.ts
│   │   │   ├── index.ts
│   │   │   └── metadata.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── shared/
│   │   ├── src/
│   │   │   ├── schemas/
│   │   │   │   ├── manhwa.ts
│   │   │   │   ├── progress.ts
│   │   │   │   └── sync.ts
│   │   │   ├── types/
│   │   │   │   ├── adapter.ts
│   │   │   │   ├── chapter.ts
│   │   │   │   ├── manhwa.ts
│   │   │   │   ├── notification.ts
│   │   │   │   ├── progress.ts
│   │   │   │   ├── source.ts
│   │   │   │   └── sync.ts
│   │   │   ├── constants.ts
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── ui/
│   │   └── package.json
│   └── utils/
│       ├── src/
│       │   ├── search/
│       │   │   ├── normalize.ts
│       │   │   ├── score.ts
│       │   │   ├── search.ts
│       │   │   ├── search.test.ts
│       │   │   ├── search-ranking.test.ts
│       │   │   ├── similarity.ts
│       │   │   └── tokenize.ts
│       │   ├── cadence.ts                  evaluateCadence() — median gap, MAD, isIrregular, isOverdue
│       │   └── index.ts
│       ├── package.json
│       ├── tsconfig.json
│       └── vitest.config.ts
├── .env.example
├── .gitignore
├── README.md
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── turbo.json
```

## Database Schema (Neon PostgreSQL via Drizzle ORM)

Driver: `drizzle-orm/neon-http` — **no relational queries, no transactions**

| Table | Key Columns |
|-------|-------------|
| manhwa | id, slug (unique), title, cover_url, status (ongoing\|completed\|hiatus\|dropped), genres[], description, created_at, updated_at, deleted_at |
| sources | id, manhwa_id, type (telegram\|website), url, adapter_key, priority, is_active, created_at, telegram_entity_id (unique), telegram_access_hash, telegram_entity_type, last_synced_chapter, last_synced_at |
| chapters | id, manhwa_id, source_id, chapter_num (real), title, url, published_at, discovered_at |
| progress | id, manhwa_id (unique), chapter_id, last_read_at, is_completed |
| settings | id, key (unique), value (jsonb), updated_at |
| sync_runs | id, **status** (running\|completed\|failed — default 'completed'), scanned_sources, new_chapters, updated_manhwa, skipped_telegram, skipped_schedule, errors (jsonb), rows (jsonb), duration, triggered_by, run_at |

No user_id — single user app. There is no `notifications` table in the current schema.

Relationships:
- `manhwa` → `sources` → `chapters` (1:N)
- `manhwa` → `progress` (1:1), enforced by UNIQUE constraint on manhwa_id
- `manhwa.deleted_at` supports soft delete (`delete()`/`recover()`/`getDeleted()` on `ManhwaService`)

## API Architecture (apps/api) — fast queries only

Express app serving tRPC at `/trpc/*` with CORS reflecting the request origin. Deployed as a
Vercel Serverless Function in production (`vercel.ts`); `server.ts` is the local-dev entry point.

This app does **not** start the Telegram watcher, the Telegram bot, or the website-sync loop —
those all live on `apps/worker`. `apps/api` only handles operations fast enough for a serverless
function's timeout.

### tRPC Router (`manhwaRouter`)

| Endpoint | Type | Input | Description |
|---|---|---|---|
| `getAll` | query | — | All manhwa + progress + latest chapter (subquery) + first source |
| `getById` | query | id | Single manhwa + full sources list with per-source `latestChapterNum` + `lastDiscoveredAt` |
| `create` | mutation | title, status?, coverUrl?, description?, genres?, lastChapter?, latestChapter? | Manual add |
| `addFromUrl` | mutation | url | Scrape website + auto-create |
| `update` | mutation | id, title?, coverUrl?, description?, genres? | Edit manhwa metadata |
| `updateProgress` | mutation | manhwaId, chapter | Upsert progress row + create chapter if needed |
| `updateStatus` | mutation | id, status | Change ongoing/hiatus/completed/dropped |
| `updateLatestChapter` | mutation | id, chapterNum | Manually bump latest chapter |
| `addSource` | mutation | manhwaId, url, type | Add source (validates Telegram/website format, detects adapterKey) |
| `removeSource` | mutation | manhwaId, url | Remove a source row |
| `delete` | mutation | id | Soft-delete manhwa (sets deleted_at) |
| `recover` | mutation | id | Undo a soft delete |
| `getDeleted` | query | — | List soft-deleted manhwa |
| `getTelegramCount` | query | — | Count of active Telegram sources |
| `getChapters` | query | manhwaId | List discovered chapters for a manhwa |
| `deleteChapter` | mutation | id | Delete a single chapter row |

### `statsRouter`

| Endpoint | Type | Description |
|---|---|---|
| `getOverview` | query | Aggregated library metrics (total, unread counts, status breakdowns, sources distribution) |

### `syncRouter`

| Endpoint | Type | Description |
|---|---|---|
| `getHistory` | query | Last 20 `sync_runs` rows, newest first |
| `isSyncing` | query | Reads a DB-backed lock (`sys_is_syncing` setting) shared with the worker |
| `run` | mutation | **Stub only** — throws `NOT_IMPLEMENTED`. Exists so the frontend gets TypeScript types; the frontend's tRPC `splitLink` routes the actual call to the worker instead (see Sync Flow below) |

### `settingsRouter`

Key/value settings (`get`/`set`/`delete`, blocked for `telegram_session`) plus an in-app
Telegram login flow: `startTelegramLogin` (send OTP) → `verifyTelegramCode` (verify OTP, handles
2FA via `teleproto/Password`'s `computeCheck`) → session saved to the `settings` table. Also
`telegramStatus` (tests the saved session live against Telegram) and `disconnectTelegram`
(the only path allowed to delete `telegram_session`).

### Repository Rules (CRITICAL — applies to both apps/api and apps/worker)

- ❌ `db.query.*` — NOT supported by neon-http (silently fails/hangs)
- ❌ `db.transaction()` — NOT supported by neon-http (throws at runtime)
- ✅ `db.select().from().leftJoin()` — use for all reads
- ✅ `db.insert().onConflictDoUpdate()` — use for all upserts
- ✅ Sequential plain inserts/updates — for multi-step writes (no atomicity guarantee)

### Worker Architecture (apps/worker) — long-running jobs

Separate Express app (port 3002 locally; Docker container, e.g. Render, in production).
`apps/api` and `apps/worker` share no cross-app imports. Domain-specific logic
(progress, sources) remains per-app since it's tightly coupled to each app's business layer.
Shared stateless repositories (`ManhwaRepository`, `ManhwaReadRepository`,
`TelegramRepository`, `SettingsRepository`, `SyncRepository`) live in `@manhwa-tracker/database`
and are imported by both.

`server.ts` responsibilities:
- Starts the Telegram watcher (`scripts/watcher`) when `TELEGRAM_API_ID` is set and
  `START_TELEGRAM_WATCHER` isn't disabled.
- Starts the Telegram bot (`scripts/bot/poll.ts`) when `TELEGRAM_BOT_TOKEN` is set and
  `START_TELEGRAM_BOT` isn't disabled.
- Exposes exactly one tRPC-compatible route: `POST /trpc/sync.run`, guarded by a constant-time
  comparison against `APP_SECRET` (header `x-app-secret`). It hand-rolls the tRPC batch response
  shape so the frontend client doesn't need special-casing.
- `GET /health` for uptime checks.

### Telegram Watcher (`scripts/watcher/`)

Uses `teleproto` (not GramJS — see Dependencies note below), event-driven with several recovery
layers:
- **Connection**: `connectionRetries: -1`, 2s retry delay, 60s timeout — survives transient network drops.
- **Health check**: `getMe()` every 5 minutes; 3 consecutive failures triggers a full client rebuild.
- **Activity watchdog**: rebuilds the client if no watcher activity in 45 minutes.
- **Scheduled rebuild**: proactively recreates the client every 3 hours.
- **Reconciliation** (`reconcile.ts`): runs every 5 minutes independent of the live event stream —
  calls `getDialogs()`/`getMessages()` and reconciles against the DB. This is the mechanism that
  catches reads/messages missed during a disconnect. `teleproto`'s installed version does not
  support a `catchUp` constructor option (unlike GramJS) — reconciliation is the intended
  replacement for that, not a stopgap.
- Entity caching: `sources.telegram_entity_id` / `telegram_access_hash` / `telegram_entity_type`
  are populated once via `getEntity()` and reused thereafter via `InputPeer` construction, avoiding
  repeated username resolution (which is tightly FloodWait-limited).

### Telegram Bot (`scripts/bot/`)

Long-polling Bot API service (separate from the MTProto watcher). Supports `/start`, `/help`,
`/cancel`, `/list`, `/create <title>`, `/latest <id> <chapter>`, `/read <id> <chapter>`, plus a
forward-a-channel-message flow to register a new Telegram source (with a `/replace` vs `/cancel`
prompt if the manhwa already has one).

### Website Sync (`scripts/cron/cron-sync.ts` + `modules/sync/`)

- `sync.repository.ts` — `getActiveSources(type)`, `getMaxChapterNum(manhwaId)`, `insertChapter(...)`,
  `touchManhwaUpdatedAt(manhwaId)`. Plain select/join/insert only (same neon-http constraints as
  the manhwa module).
- `sync.service.ts` — `SyncService.run(scope: 'telegram' | 'websites' | 'all')`:
  - For each active **website** source: resolves the adapter via `getAdapter`, calls
    `latestChapter(url)` (max 60s), compares against the manhwa's current max chapter, inserts a new
    `chapters` row if higher, touches `updatedAt`.
  - **Telegram** sources are skipped by `sync.run` entirely — Telegram sync is handled
    asynchronously by the standalone watcher process, not by this call.
  - Wakes FlareSolverr (if configured) before syncing, since it sleeps when idle.
  - Per-source failures are caught individually so one bad source doesn't abort the whole run.
  - Writes a row to `sync_runs` per invocation (see Database Schema) for the frontend's sync-history UI.
- **Sync robustness** — `sync.service.ts` now calls `startSyncRun()` at the start of a run (inserts
  a `status='running'` row) and `finishSyncRun()` in a `finally` block, so killed syncs still appear
  in history. A keep-alive ping interval prevents Render from sleeping during active syncs.
- **Cadence skip** uses a **true median** of inter-release gaps (not mean) with a 3× overdue grace
  period, so one irregular date doesn't skew the skip logic.
- `cron-sync.ts` is the entry point invoked by `pnpm run cron:sync` (called from
  `.github/workflows/sync-cron.yml` on a 30-minute schedule) — runs one full sync and exits.
- The worker's `POST /trpc/sync.run` route (see above) is the path the in-app "Sync" button uses;
  the GitHub Actions cron and the button both end up calling the same `SyncService.run`.

## Frontend Architecture (apps/web)

React 19 + react-router-dom v6 SPA. All API calls go via tRPC hooks.

```
/ → redirect to /dashboard
/dashboard     features/dashboard/Dashboard.tsx     Stats + Continue Reading + Recent Activity
/library       features/manhwa/Library.tsx          Full grid, search, status filter (All/Reading/Unread/Completed/Hiatus/Dropped)
/add           features/manhwa/AddManhwa.tsx        Manual add form (title, status, chapters, cover, genres, description)
/manhwa/:id    features/manhwa-detail/ManhwaDetail  Detail: progress, status dropdown, ID badge, sources with per-source status badge, edit
/stats         features/stats/StatsPage.tsx         Library stats dashboard with charts and aggregate metrics
/settings      features/settings/Settings.tsx       Settings page (Telegram login, sync history, recently deleted)
```

Note: There is NO `src/pages/` directory. All pages live inside `src/features/` as the main file at
the feature root.

`lib/trpc.ts` uses a `splitLink`: most procedures go to `VITE_API_URL` (the Vercel API), but
`sync.run` specifically is routed to `VITE_SYNC_URL` (the worker's `POST /trpc/sync.run`), since
that's the only procedure the API's stub can't actually perform.

## Website Adapters (libs/parser/src/adapters/)

Implements the `WebsiteAdapter` interface from `libs/shared/src/types/adapter.ts`
(`key`, `name`, `urlPatterns`, `detectTitle`, `latestChapter`, `chapterList`, `debugChapterList`).
`key` is now typed as `AdapterKey` (a const union of `ADAPTER_KEYS` from
`libs/shared/src/constants.ts`), so adding an adapter without registering its key is a
compile-time error (fixed 2026-09-07).

All adapters pass their site-specific `resolveLatestReference` and `isChapterLocked` hooks
into both `extractChaptersFromHtml` **and** `debugExtractChapters`, so the debug output
exactly mirrors the actual sync pipeline (fixed 2026-09-07).

| Site | Adapter key | Needs browser rendering? | Notes |
|------|------------|------|------|
| Arena Scans | `arenascans` | no | Dates: `July 15, 2026` absolute format |
| AsuraScans | `asurascans` | yes (FlareSolverr/Playwright) | Dates: `5 days ago`, `last week` |
| Comix.to | `comixto` | yes (Playwright only, skipFlareSolverr) | |
| manhuaus.com | `manhuaus` | no | |
| Mgeko | `mgeko` | yes (FlareSolverr/Playwright) | Needs click to load all chapters |
| MGRead | `mgread` | yes ← fixed 2026-09-10 | Needs click to load all chapters; dates via `<time>` |
| Reaper Scans | `reaperscans` | no | |
| Thunder Scans | `thunderscans` | yes ← fixed 2026-09-10 | Chapters 35+ are JS-rendered; needs click to show all |
| Ultimate of All Ages | `ultimateofallages` | yes | |
| Vortex Scans | `vortexscans` | no | Coin-locked detection via CSS class |
| Webtoon | `webtoon` | no | |
| Generic (catch-all) | `generic` | no | |

Adapters needing browser rendering use `browser.ts`. The rendering stack (as of 2026-09-10):
1. **FlareSolverr** — tried first if `FLARESOLVERR_URL` env var is set. A 503 or non-200 response
   is treated as a failure and falls through to the next layer.
2. **Playwright headless browser** (`browser.ts` — `fetchRenderedHtml`) — tried if FlareSolverr
   fails or is not configured. Shares a single browser instance across requests.
3. **Hard failure** — throws `CloudflareBlockedError` with a user-readable reason.

`fetchRenderedHtml` accepts an optional `clickSelector` (Playwright only — FlareSolverr ignores it):
a one-shot element click before capturing the HTML. Used by ThunderScans ("Show All" button) and
Mgeko/MGRead ("Click Here to Load All Chapters" link) to expand the full chapter list.

The `looksLikeCloudflareChallenge(html)` helper gates both layers — if the initial HTTP fetch
returns a Cloudflare interstitial page, the fallback chain starts. If a 503 comes back from
FlareSolverr, it triggers the Playwright fallback. Playwright timeouts (30s) map to a
user-friendly "Site took too long to respond" message.

Chapter-number extraction (`extractChapterNumber`, `drop-outliers.ts`, `extract-declared-count.ts`)
has several layers of false-positive protection — DOM-order awareness, outlier filtering, and
cross-checking against a declared chapter count — specifically to prevent a sidebar/trending widget
on the page from being mistaken for the tracked series' own latest chapter.

`factory.ts` exposes:
- `detectAdapterKey(url)` — matches `urlPatterns` to pick a key, defaults to `'generic'`
- `getAdapter(adapterKey, url)` — resolves an adapter instance, preferring the stored
  `adapter_key` (so a manually-corrected key is respected) and falling back to URL detection

`libs/parser/src/metadata.ts` (`parseMetadataFromUrl`) is used for the initial title/cover/description
scrape when adding a manhwa via `addFromUrl`, separate from chapter sync.

`libs/parser/src/cover-lookup.ts` uses MangaDex's public API purely as a cover-image index (never as
a chapter source) for manual "Add Manhwa" entries and Telegram-only sources that have no website
source to scrape a cover from.

## Design Patterns Used

- Repository Pattern (db layer — class-based):
  - `SettingsRepository`, `SyncRepository`, `ManhwaRepository`, `ManhwaReadRepository`,
    `TelegramRepository` — **canonical copies in `@manhwa-tracker/database`**, imported by
    both `apps/api` and `apps/worker`. No per-app duplicates.
  - `progress.repository.ts` + `sources.repository.ts` — remain per-app (tightly coupled
    to each app's business logic; keeping them separate avoids cross-app imports)
  - `sync.service.ts` — split: API copy is **read-only** (`getHistory`/`isSyncing`/`getProgress`);
    worker copy is **full** (`SyncService.run()` + read helpers)
- Service Pattern (business logic — `manhwa.service.ts`, `sync.service.ts`)
- Adapter Pattern (website connectors in `libs/parser`)
- Singleton (Neon DB connection in `libs/database/src/db.ts`)
- Upsert Pattern (`onConflictDoUpdate` instead of transactions)
- Client-side Status Derivation (per-source Leading/Synced/Behind computed in `SourcesList.tsx`)
- Portal Pattern (`createPortal(…, document.body)`) used by `EditManhwaModal`, `ManageSourcesModal`, `GlobalSearch` — prevents CSS `transform` containing-block from trapping `position: fixed` children (fixed 2026-11-11)
- Animation Fill-mode Fix: keyframes in `index.css` end with `transform: none` (not `translateY(0)`) so `animation-fill-mode: both` does not create a stacking/containing context (fixed 2026-11-11)
- Genre Color Mapping (`utils/genreColors.ts`): `getGenreBadgeClass(genre)` maps genre strings to Tailwind color classes; used by `ManhwaHeader` genre pills that link to `/library?search={genre}` (added 2026-11-11)

## Multi-User Authentication & Personal Tracking Architecture (Added 2026-11-17)

### 1. Authentication Layer
- Managed via **Neon Auth** (powered by Better Auth) hosted directly on the Neon PostgreSQL production branch.
- Tables in `neon_auth` / `libs/database/src/schema/auth.ts`: `user`, `session`, `account`, `verification`.
- Roles:
  - `admin`: Full access to Telegram watcher, sources manager, system settings, and manhwa metadata editing.
  - `user`: Authenticated reader with a personal reading list (`My List`), individual unread counts, and custom reading status.
  - `guest`: Anonymous visitor with read-only access to the public catalog, search, and release status filters.

### 2. User-Scoped Progress Database Model
- Table `progress`:
  - `user_id`: UUID foreign key referencing `neon_auth.user(id)` ON DELETE CASCADE.
  - `manhwa_id`: integer referencing `manhwa(id)` ON DELETE CASCADE.
  - `last_read_chapter_num`: real (denormalized progress).
  - `status`: `'reading' | 'completed' | 'on_hold' | 'dropped' | 'plan_to_read'`.
  - Multi-user unique constraint: `UNIQUE (user_id, manhwa_id)` replacing the legacy single-user `UNIQUE (manhwa_id)`.
- Existing unowned single-user records backfilled to the admin user.

### 3. Client Session & Request Context
- `SessionSync` in `providers.tsx`: Syncs `session.user.id` to `localStorage` (`manhwa_user_id`) and forwards it as `x-user-id` header in all tRPC batch requests.
- `createTRPCContext` in `apps/api/src/trpc.ts`: Reads `x-user-id` and passes `ctx.userId` to services and repositories.
- `manhwa.getAll(userId)` & `manhwa.getById(id, userId)`: Left-join `progress` on `progress.manhwaId = manhwa.id AND progress.userId = userId`. Anonymous requests (`userId = undefined`) join on `1 = 0`, ensuring zero personal progress leaks to guests.

### 4. Navigation & Search Permission Scoping
- Header Navbar (`Navbar.tsx`):
  - Guests: `Dashboard`, `Library`
  - Signed-in readers: `Dashboard`, `Library`, `Stats`
  - Admin: `Dashboard`, `Library`, `Sources`, `Stats`
- Global Search (`GlobalSearch.tsx` / `SearchQuickNav.tsx`):
  - Admin routes (`Sources`, `Settings`, `Add Manhwa`) gated by `isAdmin`.
  - `Analytics & Stats` gated by `userOnly`.
  - Suggestions section: Dynamically displays "Continue Reading" with unread counts for tracking users, or "Featured in Catalog" with latest release chapter for guests.

### 5. Optimistic UI Mutations
- `startTracking`, `stopTracking`, and `updateProgress` in `ManhwaDetail.tsx` and `ManhwaCard.tsx` utilize TanStack Query `onMutate` optimistic updates to provide instant feedback without network latency.

## Dependencies Worth Knowing

- Telegram MTProto library is **`teleproto`**, not GramJS — older docs/comments in this repo may
  still say GramJS; that's stale.
- `apps/api` and `apps/worker` deliberately do not import from each other. Shared code lives in
  `libs/` (`database`, `parser`, `shared`, `ui`, `utils`).
- `big-integer` is required by `apps/worker` (teleproto's BigInt entity handling) — added to
  `apps/worker/package.json` 2026-08-28.
- `zustand` was removed from `apps/web` in 2026-09-07 audit — state is managed entirely
  via TanStack Query.
- `.editorconfig` added to repo root (2026-09-07) to enforce LF line endings across IDEs.
