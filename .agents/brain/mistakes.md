# Mistakes – Manhwa Tracker

Append-only log. Never delete entries.

---

- Problem: Short-lived Node scripts calling `fetchRenderedHtml()` (including `apps/worker/src/scripts/cron/cron-sync.ts` when Playwright-backed adapters run) stayed open indefinitely after finishing work.
- Cause: `fetchRenderedHtml()` in `libs/parser/src/adapters/browser.ts` launches a module-level `sharedBrowser` Playwright Chromium singleton, keeping Node's event loop alive until `closeBrowser()` is explicitly called.
- Fix: Added `closeBrowser()` in a `finally` block in `apps/worker/src/scripts/cron/cron-sync.ts`. Any short-lived CLI/diagnostic script using Playwright adapters must call `closeBrowser()` on exit.
- Status: Resolved
- Date: 2026-12-14

---

- Problem: Comparing series-list metadata fingerprints (`rejectedFingerprint` created without page inspection) against deep page-image fingerprints during rechecks triggered false-positive `changed_pending_review` alerts even when the source had not changed.
- Cause: `computeChapterFingerprint` returned an unprefixed hash regardless of whether `pageCount`/`imageUrls` were included (`m:` metadata-only vs `c:` content+images), and recheck logic compared the two formats directly.
- Fix: Prefixed metadata-only digests with `m:` and content-inspected digests with `c:` in `libs/utils/src/chapter-identity.ts`, and updated `sync.chapter-filter.ts` + `chapter-correction.service.ts` to cleanly upgrade an `m:` baseline to `c:` on the first deep inspection instead of falsely flagging a change. Also added `fetchRenderedHtml` fallback in `chapter-inspect.ts` for Cloudflare-protected chapter pages.
- Status: Resolved
- Date: 2026-12-01

---

- Problem: Importing runtime constant `IGNORE_REASONS` from `@manhwa-tracker/shared` in Vite dev threw `Uncaught SyntaxError: The requested module '/@fs/.../libs/shared/dist/index.js' does not provide an export named 'IGNORE_REASONS'`.
- Cause: `libs/shared` compiles to CommonJS (`__exportStar(require(...))` in `dist/index.js`), and `apps/web/vite.config.ts` aliased `@manhwa-tracker/utils` to `src/index.ts` but left `@manhwa-tracker/shared` pointing to compiled `dist/index.js`, whose CJS re-exports are not statically exposed as ESM named exports in Vite dev.
- Fix: Added `@manhwa-tracker/shared` alias pointing directly to `../../libs/shared/src/index.ts` in `apps/web/vite.config.ts`.
- Status: Resolved
- Date: 2026-12-01

---

- Problem: Client requests to `https://manwha-tracker-api.vercel.app` failed with browser CORS block: `Response to preflight request doesn't pass access control check: No 'Access-Control-Allow-Origin' header is present on the requested resource`.
- Cause: (1) `libs/utils/package.json` had `"type": "module"` added while `libs/database` and `apps/api` were CommonJS, triggering `ERR_REQUIRE_ESM` when `db.ts` required `evaluateCadence` during Vercel serverless function cold-boot, throwing `FUNCTION_INVOCATION_FAILED`. (2) In Vercel v2 configuration, defining `"routes"` completely overrides and disables top-level `"headers"`, so edge CORS headers were not applied to preflights or errors.
- Fix: (1) Compiled `libs/utils` as CommonJS (`"module": "CommonJS"` in `tsconfig.json`, removed `"type": "module"` from `package.json`) so it seamlessly interoperates with `libs/database` and `apps/api`. (2) In `apps/api/vercel.json`, configured an explicit `OPTIONS` route returning `status: 204` with full CORS headers directly at the Vercel edge. (3) Added fast-path preflight and dynamic error handling in `apps/api/src/vercel.ts`.
- Status: Resolved
- Date: 2026-11-21

---

- Problem: Render build and worker startup emitted 3 warnings: (1) Vite build warned that JavaScript bundle chunks exceeded 500 kB (`index.js` was 761 kB), (2) Node.js runtime emitted `[MODULE_TYPELESS_PACKAGE_JSON]` warning on `@manhwa-tracker/utils` reparsing ES module syntax with a performance overhead, and (3) Node 24 emitted `ExperimentalWarning: localStorage is not available`.
- Cause: (1) `vite.config.ts` had no vendor chunk splitting, packing React, Lucide, and TanStack/tRPC into a single monobundle. (2) `libs/utils/package.json` was missing `"type": "module"`, causing Node 22/24 to complain when loading ESM files. (3) Node 24 warns when runtime code checks `typeof localStorage` without a storage file provided.
- Fix: (1) Configured `manualChunks` in `apps/web/vite.config.ts` (splitting vendor, trpc, and icons into separate cacheable chunks) and bumped `chunkSizeWarningLimit` to 800 kB. (2) Added `"type": "module"` to `libs/utils/package.json`. (3) Added `--disable-warning=ExperimentalWarning` to the worker start script in `apps/worker/package.json`.
- Status: Resolved
- Date: 2026-11-21

---

- Problem: GitHub Actions sync workflow was killed after 25 minutes, creating sync history entries with "0 sources · 0ms", leaving `status: 'running'`, and causing subsequent sync runs to immediately fail with "Fatal error: Error: Sync is already running in the background".
- Cause: (1) GitHub Actions `sync-cron.yml` had `timeout-minutes: 25`, but the sequential scraper across 380+ sources occasionally exceeded 25m. When GitHub Actions hit the hard timeout, it sent SIGKILL to the runner process, completely bypassing `finishSyncRun` and the `finally { releaseSyncLock() }` block. (2) Workflows in GitHub Actions UI lacked visible run numbers and event indicators.
- Fix: (1) Implemented a soft-timeout cutoff in `sync.website.ts` at 28 minutes to save all scanned sources and release the sync lock before any runner kill. (2) Increased `timeout-minutes: 35` in `sync-cron.yml`. (3) Added `run-name: 'WorkflowName #${{ github.run_number }} (${{ github.event_name }})'` to all GitHub workflows (`ci.yml`, `sync-cron.yml`, `sync-full-cron.yml`, `keep-alive.yml`). (4) Added run ID badges (`#run.id`) and timeout/interrupted guidance banners to `RunCard.tsx`, refactoring it into `RunCardHeader.tsx` and `RunCardControls.tsx` to keep files well under 230 lines.
- Status: Resolved
- Date: 2026-11-21

---

- Problem: Sync history could not be scrolled down on both desktop (inside expanded RunCard) and mobile (inside SyncHistoryDrawer). The cards stopped and were truncated through row 3.
- Cause: (1) In `index.css`, `@utility animate-panel-expand` defined `@keyframes panel-expand { from { opacity: 0; max-height: 0; } to { opacity: 1; max-height: 1200px; } }` with `animation-fill-mode: both` and `overflow: hidden`, hard-capping any expanded run at 1200px and hiding all subsequent cards/sources. (2) In `SyncHistoryDrawer.tsx`, the scroll container was missing `min-h-0` in flex column, lacked `overscroll-contain touch-pan-y`, and had `[&::-webkit-scrollbar]:hidden` with `scrollbarWidth: none`.
- Fix: (1) Replaced `max-height: 1200px` and `overflow: hidden` in `animate-panel-expand` with a clean transform/opacity animation (`translateY(-4px)` to `translateY(0)`). (2) Added `min-h-0`, `overscroll-contain`, `touch-pan-y`, and `custom-scrollbar` to `SyncHistoryDrawer.tsx`, and added `h-[100dvh] max-h-[100dvh] overflow-hidden` to `SheetContent`.
- Status: Resolved
- Date: 2026-11-19

---

- Problem: Calling `forgetPassword` or `changePassword` resulted in 404/400 errors or requests to `/forget-password/bind` and `/change-password/bind`.
- Cause: (1) In Better Auth, the client object is a recursive RPC Proxy; accessing `.bind(authClient)` creates a sub-route dispatched to `/bind`. (2) The endpoint for password reset requests in Better Auth is `/request-password-reset` (`authClient.requestPasswordReset`), NOT `/forget-password`.
- Fix: Wrapped `requestPasswordReset`, `resetPassword`, and `changePassword` in standard async functions delegating directly to `authClient.requestPasswordReset`, `authClient.resetPassword`, and `authClient.changePassword` without accessing `.bind()`.
- Status: Resolved
- Date: 2026-11-18

---

- Problem: Clicking "Start Tracking" or "+ Track" showed a success toast ("Added to your reading list!"), but the UI did not update (still showed "Not in Reading List"), and "My List" remained empty. Also, Better Auth user IDs (text nanoids) conflicted with `userId: uuid` in Drizzle schema, and PostgreSQL table still had single-user constraint `UNIQUE(manhwa_id)`.
- Cause: (1) The database `progress` table had legacy constraint `UNIQUE(manhwa_id)`, silently discarding inserts from new users when that manhwa already had a row from the admin. (2) `startTracking` called `onConflictDoNothing()` without specifying the `[userId, manhwaId]` conflict target. (3) Drizzle schema had `userId: uuid('user_id')`, which is incompatible with Better Auth's text IDs. (4) UI lacked optimistic updates on tracking mutations, leaving the view dependent on asynchronous refetches that returned false.
- Fix: (1) Changed `userId` to `text('user_id')` in `schema/index.ts`. (2) Updated `startTracking` in `progress.repository.ts` to use `onConflictDoUpdate({ target: [progress.userId, progress.manhwaId] })`. (3) Added optimistic UI updates to `startTrackingMutation` and `stopTrackingMutation` in both `ManhwaDetail.tsx` and `ManhwaCard.tsx`. (4) Provided migration SQL to drop `progress_manhwa_id_unique` and add `UNIQUE(user_id, manhwa_id)`.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: Non-users (guests) saw "Analytics & Stats" in Global Search quick navigation, even though the main Navbar correctly hid Stats from unauthenticated visitors.
- Cause: `NAV_PAGES` in `SearchQuickNav.tsx` marked `Stats` as public (`adminOnly: false`), and `GlobalSearch.tsx` only filtered out admin pages rather than checking `userOnly`.
- Fix: Added `userOnly: true` to `Analytics & Stats` in `NAV_PAGES` and filtered `availablePages` by checking `if (p.userOnly && !user) return false`. Guests now only see `Dashboard` and `Library`.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: Global Search dialog (`Ctrl+K`) showed admin-only pages (`Sources`, `Settings`, `Add Manhwa`) and "Continue Reading Suggestions" with inflated `+X new chapters` unread counts to unauthenticated guests and non-admin users.
- Cause: `SearchQuickNav.tsx` had a static list of 6 navigation pages with no permission checks, and `GlobalSearch.tsx` calculated suggestions by checking `unreadCount > 0` which evaluated to true for all manhwa for guests whose `lastChapter` is 0.
- Fix: Added `adminOnly` flag to `NAV_PAGES` and filtered by `isAdmin` so guests and regular users only see public pages (`Dashboard`, `Library`, `Analytics & Stats`). Made suggestions header dynamic ("Continue Reading" for users with tracked items, "Featured in Catalog" for guests) and showed "Latest: Ch. X" instead of "+X unread" for untracked/guest items.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: Non-users (guests) saw an "Unread" filter tab in the Library, and clicking it showed the entire catalog (same as Ongoing/Reading) because `isTracking` defaulted to true for guests and lastChapter was 0.
- Cause: `FILTER_VALUES` included `'Unread'` for guests (`!user`), and the filter logic evaluated `!user || m.progress?.isTracking === true`, treating all manhwa as unread for unauthenticated visitors. Also, the tab was named "Reading" while catalog badges said "Ongoing".
- Fix: Removed `'Unread'` from guest filter tabs (only available to logged-in users with reading lists). Renamed the status tab from "Reading" to "Ongoing" to match the catalog badges and status enums, with backward compatibility for any `?filter=Reading` links.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: Clicking "Start Tracking" or "+ Track" showed a success toast ("Added to your reading list!"), but the UI did not update (still showed "Not in Reading List"), and "My List" remained empty. Also, Better Auth user IDs (text nanoids) conflicted with `userId: uuid` in Drizzle schema, and PostgreSQL table still had single-user constraint `UNIQUE(manhwa_id)`.
- Cause: (1) The database `progress` table had legacy constraint `UNIQUE(manhwa_id)`, silently discarding inserts from new users when that manhwa already had a row from the admin. (2) `startTracking` called `onConflictDoNothing()` without specifying the `[userId, manhwaId]` conflict target. (3) Drizzle schema had `userId: uuid('user_id')`, which is incompatible with Better Auth's text IDs. (4) UI lacked optimistic updates on tracking mutations, leaving the view dependent on asynchronous refetches that returned false.
- Fix: (1) Changed `userId` to `text('user_id')` in `schema/index.ts`. (2) Updated `startTracking` in `progress.repository.ts` to use `onConflictDoUpdate({ target: [progress.userId, progress.manhwaId] })`. (3) Added optimistic UI updates to `startTrackingMutation` and `stopTrackingMutation` in both `ManhwaDetail.tsx` and `ManhwaCard.tsx`. (4) Provided migration SQL to drop `progress_manhwa_id_unique` and add `UNIQUE(user_id, manhwa_id)`.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: Non-users (guests) saw "Analytics & Stats" in Global Search quick navigation, even though the main Navbar correctly hid Stats from unauthenticated visitors.
- Cause: `NAV_PAGES` in `SearchQuickNav.tsx` marked `Stats` as public (`adminOnly: false`), and `GlobalSearch.tsx` only filtered out admin pages rather than checking `userOnly`.
- Fix: Added `userOnly: true` to `Analytics & Stats` in `NAV_PAGES` and filtered `availablePages` by checking `if (p.userOnly && !user) return false`. Guests now only see `Dashboard` and `Library`.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: Global Search dialog (`Ctrl+K`) showed admin-only pages (`Sources`, `Settings`, `Add Manhwa`) and "Continue Reading Suggestions" with inflated `+X new chapters` unread counts to unauthenticated guests and non-admin users.
- Cause: `SearchQuickNav.tsx` had a static list of 6 navigation pages with no permission checks, and `GlobalSearch.tsx` calculated suggestions by checking `unreadCount > 0` which evaluated to true for all manhwa for guests whose `lastChapter` is 0.
- Fix: Added `adminOnly` flag to `NAV_PAGES` and filtered by `isAdmin` so guests and regular users only see public pages (`Dashboard`, `Library`, `Analytics & Stats`). Made suggestions header dynamic ("Continue Reading" for users with tracked items, "Featured in Catalog" for guests) and showed "Latest: Ch. X" instead of "+X unread" for untracked/guest items.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: Non-users (guests) saw an "Unread" filter tab in the Library, and clicking it showed the entire catalog (same as Ongoing/Reading) because `isTracking` defaulted to true for guests and lastChapter was 0.
- Cause: `FILTER_VALUES` included `'Unread'` for guests (`!user`), and the filter logic evaluated `!user || m.progress?.isTracking === true`, treating all manhwa as unread for unauthenticated visitors. Also, the tab was named "Reading" while catalog badges said "Ongoing".
- Fix: Removed `'Unread'` from guest filter tabs (only available to logged-in users with reading lists). Renamed the status tab from "Reading" to "Ongoing" to match the catalog badges and status enums, with backward compatibility for any `?filter=Reading` links.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: In `Library.tsx`, the header subtitle displayed "256 tracked · 256 in catalog" for new users who had 0 tracked manhwa, and clicking "My List" showed empty with no clear guidance. Also, clicking status filters (Hiatus, Dropped, Completed) showed 0 results because they were gated by personal tracking rather than catalog status.
- Cause: (1) `countSource` was defined as `manhwas ?? []` rather than filtering by `m.progress?.isTracking`, so `countSource.length` equaled total catalog length (256). (2) Status tabs (`Reading`, `Completed`, `Hiatus`, `Dropped`) checked `isPersonallyTracked` instead of filtering catalog status directly, causing them to return empty for any status the user had not yet added to tracking.
- Fix: (1) Separated `trackedCount = manhwas.filter(m => m.progress?.isTracking).length` for the user's reading list from catalog badge counts. (2) Removed `isPersonallyTracked` requirement from catalog status tabs so clicking `Hiatus`, `Completed`, or `Dropped` properly shows all catalog manhwa with that status. (3) Added an empty state with a "Browse Catalog" CTA when "My List" has 0 titles.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: New users saw unread chapter counts on Dashboard, Stats page, and "Continue Reading" that belonged to the admin's progress, not their own.
- Cause: (1) `stats.router.ts` called `manhwaService.getAll()` with no `userId`, attaching admin's global progress to the stats calculation. (2) `Dashboard.tsx` computed `unreadCount` and `continueReading` from all manhwa including untracked ones — a new user with `isTracking: false` on all series still got latestChapter counted as "unread". (3) The stats router didn't filter by `isTracking` before summing chapters.
- Fix: (1) Pass `ctx.userId` to `manhwaService.getAll()` in stats router so progress is scoped per user. (2) Filter by `m.progress?.isTracking` before summing unread in both `stats.router.ts` and `Dashboard.tsx`. (3) Gate `continueReading` list in Dashboard by `isTracking` as well.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: Vercel serverless API crashed on startup with `ERR_REQUIRE_ESM` and browser requests were blocked by CORS preflight failures.
- Cause: `apps/api/src/server.ts` attempted to mount Better Auth handlers via ESM `better-auth/node` inside CommonJS, and `apps/api/src/vercel.ts` CORS headers lacked `x-user-id` and `authorization`.
- Fix: Removed `better-auth/node` from `server.ts` (as Neon Auth hosts Better Auth directly) and included `x-user-id, authorization` in `Access-Control-Allow-Headers` in `vercel.ts` and `server.ts`.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: On page load, `manhwa.getAll` queried the backend before `useSession` had resolved, causing the client to fetch guest progress data (Ch. 0) and lock it in cache.
- Cause: Queries had `enabled: true` by default, triggering at `t = 0ms` before session cookies were verified over the network.
- Fix: Set `enabled: !isSessionPending` on `manhwa.getAll` and `manhwa.getById`, and changed `SessionSync` to trigger an active `.refetch()`.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: Logged-in admin user saw all manhwas at "Ch. 0" with inflated unread counts (39,852) on the dashboard after logging in.
- Cause: `providers.tsx` evaluated `(authClient as any).$store?.get?.()?.session?.user` to attach `x-user-id` to tRPC requests, which returned `undefined`. The backend treated requests as anonymous guest requests and returned 0 read progress for all titles.
- Fix: Added a reactive `SessionSync` component in `providers.tsx` that synchronizes `session.user.id` to `localStorage` and reliably forwards `x-user-id` on every tRPC batch request, invalidating queries on session switch.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: Mobile viewport in Navbar and Dashboard hero caused `Library` navigation and `Explore Library` buttons to be pushed off-screen and stuck in the right corner.
- Cause: `Navbar.tsx` had `overflow-x-auto` with rigid text widths, including full `MANHWA TRACKER` brand typography on mobile, and `Dashboard.tsx` had inflexible side-by-side `flex items-center gap-3` for long action buttons.
- Fix: Collapsed brand text on mobile to squircle logo icon (`hidden sm:flex`), removed `overflow-x-auto` from the main navbar flex container, and made Dashboard hero buttons stack on mobile (`flex-col sm:flex-row items-stretch sm:items-center`).
- Status: Resolved
- Date: 2026-11-17

---

- Problem: Source cards on the manhwa detail page showed wrong `latestChapterNum` for "secondary" sources. If thunderscans finds Ch.69 first and inserts the chapter row with `sourceId = thunderscans.id`, then arenascan syncs later and finds Ch.69 already in the DB (so nothing is inserted), arenascan's `latestChapterNum` would show as `null` (or stuck at Ch.1 if that was the last chapter it was first to insert). This caused the "Behind by 68 chapters" false-positive in the Sources list.
- Cause: `manhwa.read.repository.ts` computed `latestChapterNum` per source as `MAX(chapters.chapterNum) WHERE chapters.sourceId = source.id`. Because `sourceId` is only written on the chapter row by the *first* source to insert that chapter, any subsequent source that also sees that chapter gets no credit.
- Fix: Changed `latestChapterNum` in the `sourceMetadata` query to a correlated subquery `SELECT MAX(chapter_num) FROM chapters WHERE manhwa_id = ?` (global max for the manhwa). All sources that successfully sync and can see the latest chapter are now shown as up-to-date. `lastDiscoveredAt` remains per-source-attributed (honest: null means this source has never been the first to find a new chapter).
- Status: Resolved
- Date: 2026-08-31

---

- Problem: Brain was initially created in wrong location (scratch directory at C:\Users\musraf\.gemini\antigravity-ide\scratch\manhwa-tracker\)
- Cause: IDE had a scratch manhwa-tracker open, user had not yet specified actual project root
- Fix: User confirmed D:\manwha-tracker as project root. Brain recreated there.
- Status: Resolved
- Date: 2026-07-14

---

- Problem: `db.query.*` relational API silently hung ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ `getAll` returned empty/loading forever
- Cause: `drizzle-orm/neon-http` driver does not support the Drizzle relational query API (`db.query.manhwa.findMany({ with: {...} })`). Queries appeared to succeed but returned nothing.
- Fix: Rewrote all DB queries to use `db.select().from().leftJoin()` with correlated subqueries for chapter counts.
- Status: Resolved
- Date: 2026-07-15

---

- Problem: `db.transaction()` threw `No transactions support in neon-http driver` at runtime
- Cause: `drizzle-orm/neon-http` driver does not support SQL transactions. All `db.transaction(async (tx) => {...})` blocks crashed silently, causing `updateProgress` to always fail with "Failed to update progress".
- Fix: Removed all `db.transaction()` wrappers. Used sequential plain queries + `onConflictDoUpdate` upserts instead.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: Sources section on ManhwaDetail always showed `@tbate_channel` and `asurascans.com` for every manhwa
- Cause: The Sources section HTML was completely hardcoded static content ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ it never read from the database at all.
- Fix: Replaced with dynamic `manhwa.sources.map(...)` rendering from the API response.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: Latest chapter count showed `241` for every manhwa regardless of actual data
- Cause: `ManhwaDetail.tsx` had `Math.max(manhwa.progress?.latestChapter ?? 0, 241)` hardcoded, forcing minimum 241 chapters for all titles.
- Fix: Removed the hardcoded `Math.max(..., 241)` floor ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ now reads directly from DB.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: Author ("TurtleMe") and description (TBATE synopsis) shown on every manhwa detail page
- Cause: Both were hardcoded as static fallback strings in `ManhwaDetail.tsx`.
- Fix: Changed fallback to `null` ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ only shows if actual data exists in DB.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: `and` was used in `manhwa.repository.ts` without being imported from `drizzle-orm`
- Cause: Import was missed when `updateProgress` was rewritten to use `select().where(and(...))`.
- Fix: Added `and` to the `drizzle-orm` import line.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: `trpc.manhwa.create` mutation called from AddManhwa form but endpoint did not exist
- Cause: The `create` route was never added to the tRPC router/service/repository. Only `addFromUrl` (which requires a URL and runs a web scraper) existed.
- Fix: Added `create` to router/service, added `createManual` to repository. Supports manual title, status, lastChapter, latestChapter with full progress/chapter seeding.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: Adding manhwa with `lastChapter` set still showed 0 progress in UI
- Cause: `createManual` only entered the `lastChapter` branch if `latestChapter` was also > 0 (the progress link was nested inside the `latestChapter` block).
- Fix: Decoupled the two: `latestChapter` creates its chapter row independently; `lastChapter` creates its own row and links progress regardless of whether `latestChapter` was provided.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: `addSource` form on ManhwaDetail was completely non-functional (static HTML)
- Cause: The form inputs had no state, no onChange handlers, and the Add button had no onClick.
- Fix: Wired up with `useState` hooks + `trpc.manhwa.addSource.useMutation`. Also added the `addSource` tRPC endpoint (router + service + repository). Auto-normalises `@channelname` ÃƒÂ¢Ã¢â‚¬Â Ã¢â‚¬â„¢ `https://t.me/channelname`.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: Library filters ("Reading", "Completed", "Hiatus") did not work and returned 0 results.
- Cause: The filter logic in `Library.tsx` incorrectly checked `m.progress.status`, but `status` actually belongs to the manhwa root object (`m.status`).
- Fix: Updated filter logic to correctly map "Reading" to `m.status === 'ongoing'`, "Completed" to `m.status === 'completed'`, and "Hiatus" to `m.status === 'hiatus'`.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: The "Sync" button in the AppShell navbar was a dead, unresponsive button.
- Cause: It was an empty button without an `onClick` handler.
- Fix: Added a visually responsive sync simulation (spins, disables, and shows a "Sync complete!" toast via `sonner` after 1.5s) to act as a placeholder trigger until backend sync logic is finalized.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: Dashboard silently failed on API error, assuming 0 manhwa
- Cause: `isError` state was unhandled in tRPC `useQuery`.
- Fix: Handled `isError` explicitly by showing a "Failed to load" message instead of empty lists.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: `chapters` table allowed duplicate chapter numbers for a single manhwa
- Cause: No unique constraint on `(manhwaId, chapterNum)`.
- Fix: Added `unique().on(t.manhwaId, t.chapterNum)` to Drizzle schema. (Note: Database currently has duplicates preventing push, needs manual cleanup).
- Status: Open
- Date: 2026-07-16

---

- Problem: ID coercions were dangerously loose and allowed runtime NaN values.
- Cause: Used `z.string().or(z.number())` followed by an unsafe `Number()` cast in endpoints.
- Fix: Used `z.coerce.number().int().positive()` everywhere for strict runtime validation.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: Repository create functions were not idempotent
- Cause: If an insert for `progress` or `sources` failed after `manhwa` was inserted, retrying would throw a `slug` uniqueness constraint error.
- Fix: Added `.onConflictDoUpdate` to `createManual` and `createWithSource` to safely resume/update.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: Malformed legacy sources crashed the UI
- Cause: Rendering a `new URL("https:// ")` throws an exception, unmounting the entire app.
- Fix: Wrapped URL parsing in a `try/catch` loop that defensively returns `null` and skips the malformed URL.
- Status: Resolved
- Date: 2026-07-16

---

- Problem: Sources added via the "Add Source" form always got `adapter_key = 'website'` (or `'telegram'`), never a real site key like `asurascans`/`webtoon`/etc. ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ meanwhile `addFromUrl` used its own separate short-key scheme (`'asura'`, `'reaper'`) that didn't match `ADAPTER_KEYS` in `libs/shared/src/constants.ts` either. Neither scheme could actually be used to pick a scraper.
- Cause: Adapter key detection was duplicated ad-hoc in two places instead of using one shared factory, and nothing consumed `adapter_key` yet (no sync flow existed) so the inconsistency went unnoticed.
- Fix: Added `detectAdapterKey(url)` / `getAdapter(key, url)` in `libs/parser/src/adapters/factory.ts` as the single source of truth (keys: `asurascans`, `webtoon`, `reaperscans`, `manhuaus`, `generic`). Both `manhwa.service.ts#addFromUrl` and `manhwa.repository.ts#addSource` now call `detectAdapterKey` instead of their own string matching.
- Status: Resolved
- Date: 2026-07-21

---

- Problem: Brain (`master-memory.md`, `roadmap.md`, `task.md`) marked Telegram scripts (`telegram-scan.ts`, `telegram-import.ts`, `telegram-import-from-csv.ts`, `import-from-enriched-csv.ts`, `fix-progress.ts`) as ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ completed, and `apps/api/package.json` has npm scripts pointing at them, but none of these files exist anywhere in the repo.
- Cause: Unknown ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ likely the files were created in a prior session but never committed/included in this export, or the brain was updated optimistically ahead of actually saving the files.
- Fix: Not fixed (out of scope for this session ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ flagged so it isn't assumed done). Roadmap updated to list this as a real TODO instead of ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦.
- Status: Open
- Date: 2026-07-21

---

- Problem: User ran a live sync and reported "My Slain Dragon Bride" ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ a 7-chapter title on asurascans.com ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ synced to "Latest Ch. 711" ("705 new chapters available"). Screenshot also showed two identical "asurascans.com" rows under Sources for the same manhwa.
- Cause (chapter number): `extractChaptersFromHtml` scanned every `<a>` tag on the *entire* page with no scoping to the series itself. Reader sites like asurascans embed sidebar widgets ("Latest Release", "Trending", related-series lists) on every series page, and those links point at *other* series' chapters. The unscoped scan treated the highest chapter-shaped number found anywhere on the page as this manhwa's latest ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ which happened to be chapter 711 of some unrelated series.
- Cause (duplicate sources): `sources` table had no unique constraint on `(manhwa_id, url)`, and `addSource` did a bare insert with no idempotency check.
- Fix (chapter number): `extractChaptersFromHtml` now derives the series slug from the source URL and requires it to appear in a candidate link's href before accepting it as belonging to this manhwa; falls back to the old unscoped scan only if slug-filtering finds nothing at all.
- Fix (duplicates): Added `unique(manhwaId, url)` to the `sources` schema; `addSource` now inserts-or-returns-existing via `onConflictDoNothing`. Added `pnpm run dedupe:sources` to clean up rows that already violate the new constraint (must be run before `db:push`, or the push fails).
- Fix (existing bad data): Added `pnpm run purge:chapters -- --title "..." --max N` to delete already-synced bogus chapter rows for a given manhwa.
- Status: Fixed in code, **unverified against a live site** ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ this is a reasoned fix for one confirmed failure, not one tested against real asurascans markup (still no network access to it from the build environment). Re-run sync after deploying and check this title specifically.
- Date: 2026-07-21

---

- Problem: User re-ran sync after the slug-scoping fix above and got Chapter 711 again on the same title ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ the fix didn't hold.
- Cause: Slug-scoping only helps if the site's chapter-link URLs actually contain the series slug as a substring. That's a real assumption, and it evidently doesn't hold for this site/page ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ meaning `scan(true)` found zero matches and silently fell back to the old fully-unscoped `scan(false)`, reproducing the exact original bug through a different path. This was flagged as a known risk when the slug fix shipped, and it materialized on the very next real test.
- Fix: Added `dropIsolatedOutliers()` as a second, independent layer that doesn't depend on any URL-structure assumption ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ after either scan path runs, any chapter number more than 3x the next-highest found number is treated as a stray sidebar/trending-widget link from an unrelated series and discarded. Verified against two synthetic HTML scenarios reproducing the actual reported failure (slug-match succeeds; slug-match fails open into unscoped scan) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ both now correctly return [1..7] instead of including 711/88.
- Known limitation (not verified either way): a real series with a genuinely sparse chapter list (e.g. a page that only links chapter 1 and the true latest chapter 700, nothing in between) would have its real chapter 700 wrongly trimmed as an "outlier" by this same filter. Chose to accept this risk since silently corrupting a title's chapter count is worse than missing an update for one sync cycle ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ but worth knowing if a manhwa's count seems to be stuck below its real latest chapter.
- Status: Fixed in code, verified via synthetic-HTML simulation only ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ still not tested against the real live site.
- Date: 2026-07-21
---

- Problem: User re-ran sync after the outlier-trimming fix and got Chapter 172 this time ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ same underlying bug, third path through it.
- Cause: The real page (see user screenshot) has a "Recommended Series" widget whose cards list *six other titles'* chapter counts (18, 99, 111, 115, 116, 172) close enough together that none of them looks isolated to `dropIsolatedOutliers` ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ the filter only catches a single lone stray, not a small cluster of unrelated numbers that happen to support each other.
- Fix: Added `extractDeclaredChapterCount()` as a third, independent layer. Reader-site templates like this one show the series' own chapter total as a standalone stat label (e.g. "7 Chapters" ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ number before the word, the reverse of a chapter link's "Chapter 172") near the top of the page, separate from any chapter link. That's an authoritative, site-declared value, so `extractChaptersFromHtml` now caps the outlier-filtered result at this number whenever it's present (falls back to outlier-trimming alone if the cap would wipe out every candidate, e.g. a garbled/mismatched label).
- Verified: synthetic HTML reproducing the exact reported shape (7 real chapters + 6 clustered recommended-series numbers, one with a "7 Chapters" label) now correctly returns [1..7] instead of including 172. Also re-verified the original "Chapter 711" scenario (no declared-count label present) still resolves correctly via outlier-trimming alone, and that an implausible/garbled declared-count label (e.g. "0 Chapters") doesn't wipe out real results.
- Known limitation: still not tested against the real live site (no network access to it from the build environment) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ this is a reasoned fix for the two confirmed failure screenshots, not a live-site test. Also, this only helps on sites that render a "N Chapters"-style stat; sites that don't still rely on layers 1ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“2 alone.
- Status: Fixed in code, verified via synthetic-HTML simulation only.
- Date: 2026-07-21

---

- Problem: After the declared-count-capping fix above, user reported the title was still stuck ("Read Ch. 6 ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¢ Latest Ch. 6", 0 new chapters found on sync) even though asurascans.com had posted Chapter 7 (confirmed independently by fetching the live page directly).
- Cause: Fetched the real live page to check. Two things confirmed:
  1. `extractDeclaredChapterCount()`'s regex assumed the number and the word "Chapters" sit in one combined text node (e.g. one `<span>7 Chapters</span>`). The real page renders them as two separate stacked leaf elements (a big "7", a small "Chapters" label below it, siblings/near-siblings in the DOM) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ the same stacked-stat-widget pattern used for "Rating"/"Bookmarks" too. The combined-node regex never matched, so `extractDeclaredChapterCount` silently returned null and the new capping layer never activated at all on the real site.
  2. The site also appends a rotating hash suffix to comic slugs that changes between requests (confirmed: two fetches of the same series a few minutes apart resolved to different canonical slugs, `-1d35e5bd` vs `-f886a8af`), so slug-scoping (layer 1) can never match on this site ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ every sync for this source falls into the unscoped scan, every time, permanently. This isn't new breakage, just confirms layers 2ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“3 are the ones actually load-bearing here, not a fallback path.
- Fix: Rewrote `extractDeclaredChapterCount` to primarily look for a "Chapters"-only label leaf and climb up through its ancestors (up to 4 levels) checking each level's preceding sibling for a bare number, which handles both true siblings and deeper-nested wrapper-per-stat markup. Kept the original combined-text-node regex as a secondary fallback for sites that do render it as one string.
- Verified: re-built the synthetic test to mirror the actual confirmed live DOM shape (split value/label stat elements, non-matching rotated slug, real current 4-item recommended-series list with counts 18/172/115/99) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ now correctly resolves to chapter 7. Re-ran all previous synthetic scenarios (combined-text-node label, no label present, garbled/implausible label) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ all still pass.
- Known limitation: verified against the real page's *content* (fetched live), but not against a full round-trip through the actual running app/DB ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ still recommend confirming with a real resync after deploying this change. If it still doesn't pick up chapter 7, the next thing to check is whether the deployed server actually has this file's changes (rebuild/restart), and whether `currentMax` in the DB is already stuck at some value for unrelated reasons (stale progress row, duplicate un-deduped source rows still pointing at old data, etc. ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ see the duplicate-sources issue logged earlier).
- Status: Fixed in code, verified against real fetched page content ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ not yet confirmed via a live end-to-end resync.
- Date: 2026-07-21

---

- Problem: Direct navigation to React Router routes (e.g. `/dashboard`) on Vercel returned 404 NOT_FOUND.
- Cause: Vercel is a static host; it looked for a `dashboard/index.html` file which doesn't exist, rather than letting the Single Page Application handle the client-side route.
- Fix: Added `vercel.json` with a rewrite rule routing `/(.*)` to `/index.html`.
- Status: Resolved
- Date: 2026-07-22

---

- Problem: The entire web UI layout (grid, margins, cards) broke and shrunk on mobile screens.
- Cause: The `AppShell` Navbar was too wide for a 375px screen (it included the logo, "Dashboard", "Library", "Add Manhwa", and "Sync" text). This forced the `<body>` width to stretch, breaking all responsive constraints.
- Fix: Made the Navbar fully responsive by hiding the text labels for Dashboard/Library/Sync/Add on mobile screens (using `hidden sm:inline`), keeping only their icons, and reducing the flex gaps. User verified and committed the fix.
- Status: Resolved
- Date: 2026-07-22

---

- Problem: Numerical inputs for `lastChapter` and `latestChapter` in `AddManhwa.tsx` behaved erratically (could not clear `0`, typing produced strings like `097`).
- Cause: React state was bound to `number` type for inputs that were conceptually text inputs until submission. Leading zeros and empty strings caused NaN or string concatenation inside number inputs.
- Fix: Changed the state to `string` (e.g. `const [latestChapter, setLatestChapter] = useState('')`) and handled coercion to number at submission time.
- Status: Resolved
- Date: 2026-07-22

---

- Problem: Fetching historical messages in `telegram-download-watcher.ts` to "catch up" on downtime caused massive data corruption, marking chapter numbers like 18, 202, and 250 for unrelated manhwas.
- Cause: Telegram scanlation channels frequently post cross-promotional ads ("Read Chapter 18 of X on our other channel!"). The aggressive fallback extraction blindly parsed numbers from these ads and catalogued them as new chapters for the tracked manhwa. Attempting to bulk-scan historical messages exposed the database to these false positives, unlike the passive live-listener which only processes messages when the user triggers a read event or a new message arrives.
- Fix: Deleted the catch-up logic entirely. Reverted to a purely passive event-driven design (using `UpdateReadChannelInbox` and `NewMessageEvent`) which is intrinsically safer. Ran `fix-db.ts` to delete all recently inserted corrupted chapters from the database.
- Status: Resolved
- Date: 2026-07-22

---

- Problem: `buildChannelMap` crashed with `Cannot read properties of undefined (reading 'id')` for all telegram sources, spamming WATCHER_ALERT for every channel.
- Cause: The fast path (cached `telegramEntityId`) was constructing an `InputPeerChannel`/`InputPeerChat`/`InputPeerUser` and then calling `client.getEntity(inputPeer)` ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ **just to get back `entity.id`**, which we already had stored as `source.telegramEntityId`. For private channels (`t.me/c/...`), GramJS's `getEntity(InputPeer)` returns `undefined` on a fresh session whose local entity cache is empty (it can't bootstrap private channel entities from nothing). First fix added a null guard (`if (!entity) continue`) which stopped the crash but still skipped every private-channel source. The real fix was recognising the `getEntity()` call in the fast path was entirely unnecessary.
- Fix: Removed the `InputPeer` construction and `getEntity()` call from the fast path entirely. `entityId` is now set directly to `source.telegramEntityId` ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ no API call. This is correct because the channelMap key only needs to match `message.chatId.toString()` in the event handlers, and `telegramEntityId` is already that numeric ID.
- Status: Resolved
- Date: 2026-07-23

---

- Problem: `telegram-bot-service.ts` crashed on first update with `Bot API error in sendMessage: Bad Request: can't parse entities: Can't find end tag corresponding to start tag "b"`.
- Cause: `sendMessage` applied `parse_mode: 'HTML'` globally to ALL outgoing messages. Any plain-text reply or message with dynamic content (channel titles, URLs) would be HTML-parsed by Telegram, and if the content contained `<` the parser would treat it as an HTML tag ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ potentially consuming the `</b>` of a surrounding tag and leaving `<b>` unclosed.
- Fix: Replaced the single `sendMessage` function with two explicit functions: `sendText` (no parse_mode ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ safe for any content) and `sendHtml` (explicit HTML mode ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½ only called when the entire string is a controlled template). All bot replies now use `sendText`. Also replaced `splitLong` (raw byte split that could cut HTML tags) with `splitSafe` (splits at newline boundaries only).
- Status: Resolved
- Date: 2026-07-23

---

- Problem: Bot service stored entity ID `1001510817922` but watcher received `chatId=1510817922` -> `matched=false`, channel never tracked.
- Cause: Bot API encodes channel/supergroup IDs as `-100{mtproto_id}`. Code used `Math.abs(chat.id)` which gives `1001510817922` Ã¢â‚¬â€� the 100 prefix remains. GramJS/MTProto uses the raw ID without any prefix (`1510817922`). They never matched.
- Fix: For channel/supergroup type chats, use `Math.abs(chat.id) - 1_000_000_000_000` to recover the real MTProto ID. Also ran fix-bot-entity-ids.ts to patch the one existing bad DB record (source 399, manhwa 179).
- Status: Resolved
- Date: 2026-07-23

---

- Problem: `pnpm run db:push` failed to apply schema updates to Neon DB.
- Cause: `drizzle-kit push` is unreliable with the `neon-http` serverless driver and branching. Generating explicit migrations is required.
- Fix: Added `db:migrate` (`drizzle-kit migrate`) to package.json and updated documentation to use `db:generate` followed by `db:migrate`.
- Status: Resolved
- Date: 2026-07-23


---

- Problem: Telegram watcher failed to update read progress because GramJS threw "Could not find the input entity for PeerUser".
- Cause: The `handleReadUpdate` method passed a bare numeric `chatId` string to `client.getMessages`. Without a prior message caching the entity locally, GramJS falls back to assuming it's a User, which fails for Channels. The `accessHash` and `entityType` were stored in the DB but unused here.
- Fix: Created `buildInputPeer` in `handlers.ts` to explicitly construct an `InputPeerChannel` using the stored `accessHash` and `entityType` instead of guessing. Also added `big-integer` as an explicit dependency since it was required for this fix.
- Status: Resolved
- Date: 2026-07-23

---

- Problem: AUTH_KEY_DUPLICATED session death called process.exit(1) which killed the entire API server (Express on port 3001), not just the watcher. Frontend showed "Failed to fetch" on every request after any session error.
- Cause: handleSessionDeath in session.ts had a hardcoded process.exit(1). The watcher is embedded in the same Node process as the API server (server.ts starts both), so killing the process killed everything.
- Fix: handleSessionDeath now accepts an optional onShutdown callback. startWatcher passes a graceful shutdown function that only clears its own intervals and disconnects the GramJS client. process.exit is only called when running as a standalone script (require.main === module).
- Status: Resolved
- Date: 2026-07-24

---

- Problem: Telegram bot conflict messages showed "replace" and "cancel" as plain text. Users had to type them manually; they were not clickable in Telegram.
- Cause: The bot reply text used bullet points with plain words "replace" / "cancel" instead of slash-command format.
- Fix: Changed to "/replace" and "/cancel" in all bot reply strings. Telegram automatically renders slash commands as tappable blue links. Updated handleConflictReply to accept both "replace" and "/replace" (and "cancel" / "/cancel") to avoid breaking existing plain-text replies.
- Status: Resolved
- Date: 2026-07-24

---

- Problem: Server process crashed with Segfault (exit status 139) on Render Free Tier after several hours of idle time.
- Cause: Node.js global `fetch` (undici) has known segmentation fault bugs when keeping connections alive for long periods, which the Telegram Bot API `getUpdates` 30-second long-polling triggered. Additionally, Node V8's default memory limit was unaware of Render's 512MB container limit, leading to ungraceful OOM segfaults.
- Fix: Rewrote Bot API long-polling to use Node's native `https.request` instead of `fetch`. Appended `--max-old-space-size=256` to the `npm start` script. Disabled GramJS internal logging (`client.setLogLevel('none')`) to reduce idle memory bloat.
- Status: Resolved
- Date: 2026-07-27

---

- Problem: `cron:sync` and manual sync returned 403 Forbidden for sites like `comix.to` and `manhuaus.com` when run on Render or GitHub Actions.
- Cause: Cloudflare aggressively blocks the default Node `fetch` due to its obvious TLS fingerprint.
- Fix: Swapped `fetch` with `got-scraping` (using dynamic `import()` to bypass TS transpilation issues) which spoofs TLS signatures and browser headers to bypass basic Cloudflare checks.
- Status: Resolved
- Date: 2026-07-27

---

- Problem: Production deploy crashed with `Cannot find module '/app/apps/api/node_modules/@manhwa-tracker/parser/dist/index.ts'` (or `src/index.ts`). Node could not load the parser package at runtime.
- Cause: `libs/parser/package.json` had `"exports"."."."default": "./src/index.ts"` Ã¢â‚¬â€� a TypeScript source file path. In dev, `tsx` resolves `.ts` transparently. In production the API is compiled to JS and runs under plain Node, which resolves workspace package exports literally Ã¢â‚¬â€� there is no compiled `dist/index.ts`, only `dist/index.js`. Compare with `@manhwa-tracker/shared` which correctly had `"default": "./dist/index.js"`.
- Fix: Changed `parser/package.json` exports `"default"` from `"./src/index.ts"` to `"./dist/index.js"`. Dockerfile already builds parser before runner stage, so `dist/index.js` is always present at runtime.
- Status: Resolved
- Date: 2026-08-16

---

- Problem: Sources added before per-site adapter detection was fully wired up have `adapterKey = 'website'` (or sometimes `'generic'`) stored in the DB instead of the correct site key (e.g. `asurascans`, `thunderscans`). This caused filter chips and adapter badges on the /sources page to show a meaningless `website` label, and the filter could not group them by site correctly.
- Cause: `SourcesRepository.createWithSource()` accepted `adapterKey` as a caller-supplied string. In some early code paths the caller passed `'website'` as a literal instead of calling `detectAdapterKey(url)`. The inconsistency went unnoticed because nothing consumed `adapterKey` until the Unified Sources page was built.
- Fix: Added `manhwa.redetectAdapterKeys` tRPC mutation that loops over every website source, calls `detectAdapterKey(url)` from `@manhwa-tracker/parser`, and patches the DB row. Exposed as a "Fix Adapters" button (wand icon) on the /sources page. Also: `getAllSources` and `updateSourceUrl` endpoints added at the same time so the Sources page can read and edit sources.
- Status: Resolved in code Ã¢â‚¬â€� **must click "Fix Adapters" button once per environment** (production + local) to patch existing bad rows. No schema migration needed.
- Date: 2026-08-29

---

- Problem: Mobile view of /sources page was unusable Ã¢â‚¬â€� horizontal table overflow on small screens, text boxes overflowing, no way to tap-edit URLs.
- Cause: `SourcesPage.tsx` used a single `<table>` layout with no mobile breakpoint handling. On phones the table shrank columns to unreadable widths and the URL column broke layout.
- Fix: Added responsive dual-layout: desktop (`md:block`) uses the table; mobile (`md:hidden`) renders `<SourceCard>` components Ã¢â‚¬â€� full-width cards with title, adapter badge, truncated URL, and a full-width "Edit URL" button. Both `SourceRow` and `SourceCard` extracted to `features/sources/components/` (230-line split rule).
- Status: Resolved
- Date: 2026-08-29

---

- Problem: architecture.md stored project_root as `D:\manwha-tracker` (an old path) instead of `F:\manwha-tracker`.
- Cause: Brain was originally created using the wrong drive letter. master-memory.md was correct (F:\) but architecture.md still had D:\.
- Fix: Corrected project_root in architecture.md during 2026-08-31 brain review.
- Status: Resolved
- Date: 2026-08-31

---

- Problem: 7 source files exceeded the 230-line project rule (watcher/index.ts at 449 lines, bot/handlers.ts at 328, sync.service.ts at 315, EditManhwaModal.tsx at 338, TelegramSection.tsx at 336, SourcesList.tsx at 301, settings.router.ts at 265).
- Cause: Files grew organically over multiple sessions without extraction enforced in practice.
- Fix: Codebase-wide refactor on 2026-08-31 extracted 7 new files. All files now pass the 230-line check (`tsc --noEmit` passes on all three apps).
- Status: Resolved
- Date: 2026-08-31

---

- Problem: mgeko.cc source stuck showing `Ch. 1 â€” Behind by 149 chapters` in the UI even after extract-declared-count.ts fix.
- Cause: A previous sync ran before the declared-count regex fix was deployed. At that time `150-eng-li` was not parsed correctly (regex was end-anchored, rejecting trailing text), so declaredCount returned null. The DOM-order heuristic then picked a `Read Chapter 1` CTA button as the reference, trimmed the real 150-chapter list to just [1], and updateSourceSyncStatus persisted lastSyncedChapter=1 into the DB. After the fix deployed, the regression guard (maxChapter=1 < existingMax=146*0.5) fires and skips updateSourceSyncStatus via continue, so the stored value stays stuck at 1 and never self-corrects.
- Fix: Code is already correct after the regex fix. A manual sync self-corrects: mgeko now extracts 150 chapters correctly, the regression guard does NOT fire (150 is not < 73), and updateSourceSyncStatus(sourceId, 150) is called.
- Status: Open â€” trigger a manual sync to resolve
- Date: 2026-09-01

---

- Problem: "Unable to transform response from server" toast on every sync trigger after making sync.run async.
- Cause: The worker returned `null` as the tRPC result data (`res.json([{ result: { data: null } }])`). The tRPC + superjson transformer on the frontend expected a valid `SyncResult` object and crashed trying to deserialize null.
- Fix: Worker now returns a valid SyncResult skeleton with `startedAsync: true` immediately. Frontend checks `result.startedAsync` and shows an info toast instead of the error toast. Also added a `409` guard so double-triggering returns a proper error instead of silently spawning two syncs.
- Status: Resolved
- Date: 2026-09-04

---

- Problem: GitHub CI `@manhwa-tracker/parser#typecheck` failing with TS2307 "Cannot find module '@manhwa-tracker/shared'" and TS7006 implicit any errors. Passes locally.
- Cause: `libs/parser/tsconfig.json` had `moduleResolution: Node` which can't resolve workspace packages that only expose `src/index.ts` as their types (not a compiled dist). GitHub Actions environment does not have the local dist files built. The base tsconfig uses `moduleResolution: bundler` which handles this correctly.
- Fix: Changed `libs/parser/tsconfig.json` to `module: ESNext, moduleResolution: Bundler` to match the base config. Also added explicit `: string` type annotations to implicit-any parameters in `mgread.ts` that were newly surfaced after the stricter resolution.
- Status: Resolved
- Date: 2026-09-04

---

- Problem: Manhwa syncing appeared to do zero work (sync runs finished in seconds with 171 sources scanned but 0 results/rows) with no visible errors in the UI.
- Cause: `sql<Date>` in Drizzle ORM is only a compile-time type hint. When using the `neon-http` driver, raw SQL fragment results are returned as plain strings, not native `Date` objects. `getChapterReleaseDates` was returning an array of strings, and when `sync.website.ts` ran its "check cadence" logic, calling `date.getTime()` threw a `TypeError`. This exception wasn't caught locally, so it fell through to the outer loop's catch block, aborting the entire manhwa's sync before a single chapter check occurred. The exception was logged to `result.errors`, but the UI in `RunCard.tsx` never rendered `result.errors`.
- Fix: 1) Wrapped `sql<Date>` results in `new Date(...)` in `sync.repository.ts`. 2) Added a defensive `try/catch` block strictly around the cadence check in `sync.website.ts` so an error in the optimization never prevents a real sync. 3) Updated `RunCard.tsx` to surface `run.errors` in a new Errors tab so silent failures are visible.
- Status: Resolved
- Date: 2026-09-05

---

- Problem: ThunderScans adapter only returned chapters up to ~Ch.34 despite the site having 60+ chapters.
- Cause: Adapter used `fetchHtml` (static HTTP fetch). ThunderScans renders the full chapter list via JavaScript â€” the static HTML only contains the first batch (~34) of chapters.
- Fix: Switched to `fetchRenderedHtml` (browser rendering via FlareSolverr/Playwright). Added `clickSelector` for the "Show All" expand button. Note: `clickSelector` only fires in Playwright path â€” FlareSolverr returns the page without clicking, so on Render the chapter count may still be limited to what FlareSolverr captures without the click.
- Status: Resolved (Playwright path); Open (FlareSolverr path â€” button click not supported)
- Date: 2026-09-10

---

- Problem: MGRead adapter used `fetchHtml` (static HTTP), missing JS-rendered content.
- Cause: MGRead renders its chapter list via JavaScript and hides older chapters behind a "Load All Chapters" link.
- Fix: Switched to `fetchRenderedHtml`. Added `clickSelector` for the load-all link. Same FlareSolverr caveat as ThunderScans.
- Status: Resolved (Playwright path); Open (FlareSolverr path)
- Date: 2026-09-10

---

- Problem: VortexScans `isChapterLocked` had false positives â€” "coin" text in unrelated elements (e.g. translator notes, author credits) could trigger a lock flag.
- Cause: Broad string match `/coin|locked/i` on the full outer HTML matched too eagerly.
- Fix: Changed to match only coin-related CSS class names (`class="[^"]*coin"`) so only elements explicitly styled as coin-locked are flagged.
- Status: Resolved
- Date: 2026-09-10

---

- Problem: `parseRelativeTime` couldn't parse Arenascans absolute dates (`July 15, 2026`), Mgeko compound times (`1 week, 4 days`), or named aliases (`last week`, `yesterday`).
- Cause: Original regex only matched `(\d+) unit ago` pattern â€” single unit with "ago" suffix required.
- Fix: Rewrote `parseRelativeTime` to: (1) handle named aliases via string includes, (2) match absolute month-DD-YYYY dates via regex anywhere in the text, (3) scan for all `N unit` pairs and sum them (handles both single and compound forms, safe against chapter numbers since numbers alone have no time-unit suffix).
- Status: Resolved
- Date: 2026-09-10

---

- Problem: Render deploy crashed at startup with `ERR_MODULE_NOT_FOUND: Cannot find module '.../libs/database/src/db'` (and same for parser/shared/utils).
- Cause: All four lib `package.json` files had `"exports": { "default": "./src/index.ts" }`. The Dockerfile correctly builds and copies `dist/` into the runner stage, but the `package.json` exports pointed at `src/index.ts` which doesn't exist in the runner. Node ESM resolved `@manhwa-tracker/database` to `src/index.ts`, then `src/index.ts` did `import from './db'` (no `.js` extension), which failed under strict ESM resolution.
- Fix: Changed all four libs (`database`, `parser`, `shared`, `utils`) package.json `"main"` and `"exports.default"` to `"./dist/index.js"`. The `"types"` field stays pointing at `"./src/index.ts"` for TypeScript resolution during development/CI.
- Status: Resolved
- Date: 2026-09-10

---

- Problem: Vercel build failed with TS2339 â€” `Property 'ok' does not exist on type 'Response'` and `Property 'text' does not exist on type 'Response'` in `libs/parser/src/metadata.ts` on Vercel CI (TS 5.9.3).
- Cause: `tsconfig.base.json` had `"lib": ["ES2022"]` with no `"DOM"`. TS 5.9.3 stopped shimming the global `fetch`/`Response`/`Request` types unless `DOM` is explicitly included in `lib`. `metadata.ts` uses the built-in `fetch` and `.ok`/`.text()` which require the DOM `Response` type.
- Fix: Added `"DOM"` to `"lib"` in `tsconfig.base.json` â†’ `["ES2022", "DOM"]`. This applies globally to all packages that extend the base config.
- Status: Resolved
- Date: 2026-09-10



---

- Problem: ThunderScans "Pig-Slaughtering Blade..." showed only Ch.34 as latest despite the site having Ch.63.
- Cause: Series was renamed mid-run; old chapters (0-34) use old URL slug, new chapters (35-63) use new slug. Slug-scoped scan found results for old slug and never fell back. Also extractDeclaredChapterCount returns null (no stat widget), and since resolveLatestReference was provided the DOM-order heuristic never ran — no cap to filter related-series chapter 97.
- Fix: Added disableSlugScope option to ExtractChaptersOptions. Fixed scanAndFilterChapters to fall through to DOM-order heuristic when both resolveLatestReference returns null AND declaredCount is null. Removed nonexistent clickSelector from ThunderScans adapter. Verified: final 64 chapters (0-63), Ch.97 correctly filtered.
- Status: Resolved
- Date: 2026-10-02

---

- Problem: AsuraScans detected Ch.66 of Dukedom's Legendary Prodigy as free; it is early access behind Asura+ Premium paywall.
- Cause: isChapterLocked only checked for 'early access' text and lock/coin tags. Asura+ Premium uses 'PREMIUM' badge text and premium CSS classes.
- Fix: Extended isChapterLocked to also match premium/asura+ in text and tag attributes.
- Status: Resolved in code — requires live resync to confirm against real HTML.
- Date: 2026-10-02

---

- Problem: 500 errors on all tRPC endpoints (Failed to load library). Then 401 after restart.
- Cause: APP_SECRET missing from .env (API fails closed). VITE_APP_SECRET not loaded — Vite defaulted to apps/web/ not root workspace.
- Fix: Added APP_SECRET + VITE_APP_SECRET to root .env. Added envDir: '../../' to apps/web/vite.config.ts.
- Status: Resolved
- Date: 2026-10-02
---

- Problem: Telegram watcher route threw 401 Unauthorized because the frontend couldn't attach an httpOnly session cookie (port 3000 to port 3002).
- Cause: The watcher tRPC server (pps/worker/src/trpc/index.ts) relied on cookie-based authentication, which failed in a cross-origin context from the standalone worker server.
- Fix: Switched worker tRPC server to use x-app-secret header authentication instead of cookies, matching the cross-service auth pattern.
- Status: Resolved
- Date: 2026-10-02

---

- Problem: 403 Forbidden when saving Telegram settings in the Web UI.
- Cause: The 	elegram_phone_hint field was not present in ALLOWED_KEYS inside settings.router.ts.
- Fix: Added 	elegram_phone_hint to ALLOWED_KEYS.
- Status: Resolved
- Date: 2026-10-02

---

- Problem: Telegram watcher process completely crashed and exited if the initial MTProto connection failed (e.g. ISP blocked it).
- Cause: connectTelegramClient threw an exception that was not caught inside a try/catch block, leaving a top-level unhandled rejection that killed the entire Node.js worker process.
- Fix: Refactored 
unWatcherGeneration to declare variables early and wrapped connectTelegramClient in a try/catch block. Now it gracefully delays and calls 
ebuild to retry in the background without crashing the server.
- Status: Resolved
- Date: 2026-10-02



---

- Problem: Inconsistent source type selector UI. `AddManhwaForm.tsx` used icon-based toggle buttons, while `SourcesList.tsx` used a plain HTML `<select>` dropdown with no icons.
- Cause: `SourcesList.tsx` was initially implemented with a standard `<select>` tag and was not aligned with the icon toggle pattern established in the rest of the app.
- Fix: Replaced the `<select>` dropdown in `SourcesList.tsx` with a segmented icon toggle group containing Telegram (`Send`) and Website (`Globe`) icons and active amber highlight styling.
- Status: Resolved
- Date: 2026-11-10


---

- Problem: `https://t.me/...` URL was not auto-detected as Telegram.
- Cause: Clicking a toggle button set a sticky `isManualOverride = true` flag that permanently disabled `handleUrlChange` auto-detection on subsequent URL paste/input events. Additionally, regex didn't handle all `t.me` URL variations.
- Fix: Removed the sticky `isManualOverride` lockout flag and introduced an `isTelegramUrl` detector covering `t.me`, `telegram.me`, `telegram.dog`, `@`, and `tg://` URLs that activates in real-time while preserving button clickability.
- Status: Resolved
- Date: 2026-11-10


---

- Problem: Manhwa cover thumbnails rendered broken image icons on the Sources page.
- Cause: Sources views used raw `img` tags directly pointing to external URLs without passing them through `getProxiedImageUrl(url)`, omitting `referrerPolicy='no-referrer'`, and missing `onError` fallbacks.
- Fix: Created reusable `ManhwaCoverImage` component that routes blocked domains through `getProxiedImageUrl`, sets `referrerPolicy='no-referrer'`, and gracefully shows a styled placeholder on load failure.
- Status: Resolved
- Date: 2026-11-10

- Problem: `ManhwaCoverImage` component set `crossOrigin="anonymous"` on `<img>`, causing CORS preflight failures on external image servers that don't return `Access-Control-Allow-Origin` headers — covers broke in Sources page list/card views even though Library worked fine
- Cause: Library's `ManhwaCard` only uses `referrerPolicy` (no `crossOrigin`), but `ManhwaCoverImage` added `crossOrigin="anonymous"` unnecessarily, triggering browser CORS enforcement
- Fix: Removed `crossOrigin="anonymous"` from `ManhwaCoverImage.tsx`; `referrerPolicy="no-referrer"` + global meta tag is sufficient
- Status: Resolved
- Date: 2026-11-10

- Problem: `StatsPage` rendered broken manhwa covers in the "Longest Series" section (e.g. *Banished Disciple's Counterattack*, *Keep A Low Profile, Sect Leader*) and had an empty/unbalanced layout with unclickable entries.
- Cause: Used raw `<img src={series.coverUrl}>` without `referrerPolicy="no-referrer"` or image proxying, causing origin manga CDNs to reject image requests, and items were not wrapped in `<Link>`.
- Fix: Extracted `LongestSeriesCard` using `ManhwaCoverImage` (which strips referrers and proxies MangaDex images), wrapped entries in interactive `<Link to="/manhwa/:id">` with rank badges, added a 4th metric card for read progress rate, and made all status bars/source cards clickable.
- Status: Resolved
- Date: 2026-11-10

- Problem: Stats page had an unintended dark blue/navy tint compared to the neutral charcoal theme of the rest of the site, and Websites and Telegram used almost identical shades of blue.
- Cause: Used Tailwind `bg-card` (configured as `oklch(0.145 0.03 261.692)` indigo/blue hue) instead of the app's established `#111214` and `#161719` dark palette, and Websites used blue-400 alongside Telegram's sky-400.
- Fix: Converted all Stats page cards and panels to `#111214` and `#161719`, styled Websites in amber (`text-amber-400`, `bg-amber-500`) and Telegram in sky blue (`text-sky-400`, `bg-sky-400`) matching the rest of the application, and added clear legend indicators.
- Status: Resolved
- Date: 2026-11-10

- Problem: Global Search lacked keyboard navigation (users had to click with mouse) and used raw `<img>` tags. Settings page had inconsistent bluish `bg-card` containers, un-iconified tabs, a typo ("Loading..s") in `RecentlyDeletedSection`, and raw `<img>` tags.
- Cause: Missing Arrow key handlers and quick navigation shortcuts in `GlobalSearch`; legacy `bg-card` classes and raw image tags in settings components without proxy/no-referrer handling.
- Fix: Enhanced `GlobalSearch` with full keyboard navigation (Arrow Up/Down, Enter), quick page jumps, continue-reading suggestions, and `ManhwaCoverImage`. Unified `Settings` tabs and cards to `#111214` and `#161719`, fixed the typo, and added icon badges.
- Status: Resolved
- Date: 2026-11-10

- Problem: Sync History view displayed repetitive, loud muted grey pills (`✓ No new chapter`) on 300+ rows, rendered plain unstyled text for source names, and rendered all 300+ DOM nodes at once with no pagination or visual hierarchy.
- Cause: Missing source badge color integration in `RunCard.tsx` and absence of list chunking for large sync runs.
- Fix: Extracted `RunRowItem.tsx`, mapped sources to distinct colored badges (`getSourceBadgeClass`), redesigned status indicators to keep unchanged rows clean while highlighting "+ New Chapter" (emerald) and "Issue" (amber), highlighted filter tabs with badge counts, and added pagination (50 rows per batch) for buttery smooth scrolling.
- Status: Resolved
- Date: 2026-11-10

- Problem: Sync History stretched endlessly across wide screens with an unreadable 800px void between manhwa titles and status/timing details, and Grouped view did not display the error reason for issues.
- Cause: Single flat table grid with `minmax(0, 1fr)` on wide monitors, and `RunGroupItem.tsx` omitted rendering `row.reason` and issue pills.
- Fix: Introduced a responsive **Card View** as the default view mode with real manhwa covers and issue callouts (`SyncManhwaCard.tsx`), rendered prominent error callouts with warning icons for any issue in `RunGroupItem.tsx`, and provided a 3-way toggle (Cards, Grouped, Compact List) so users never have to deal with stretched, unreadable tables.
- Status: Resolved
- Date: 2026-11-10

- Problem: Sync split button down arrow dropdown did not appear when clicked in the navbar.
- Cause: The dropdown used inline `position: fixed` inside `<header>` which has `backdrop-filter: blur(...)` and inner container `overflow-x-auto`. Under the CSS specification, `backdrop-filter` creates a new containing block for `fixed` descendants, causing the dropdown to be contained inside the header and clipped by the overflow.
- Fix: Rendered the dropdown and backdrop overlay into `document.body` using React's `createPortal`, added resize/scroll listeners to automatically dismiss it, and set high z-index (`z-[9999]`) so it is never clipped.
- Status: Resolved
- Date: 2026-11-10

- Problem: Modals (such as Edit Manhwa and Manage Sources) were displaced, off-center, or partially cut off at the bottom on desktop and mobile view.
- Cause: Two interacting factors: 1) `<main>` applied `@utility animate-page-enter` with persistent `transform: translateY(0)` under `animation-fill-mode: both`. Under CSS Transforms Level 1, any persistent transform turns an element into the containing block for all `position: fixed` descendants, anchoring modals to `<main>` instead of the browser viewport. 2) Modals were rendered directly in page JSX rather than through a React portal, and lacked sticky headers/footers for mobile screens.
- Fix: 1) Changed CSS animation keyframes (`page-enter`, `card-enter`, `fade-up`, etc.) to end at `transform: none`, clearing the containing block on animation completion. 2) Converted `EditManhwaModal`, `ManageSourcesModal`, and `GlobalSearch` to render into `document.body` via `createPortal`. 3) Added sticky headers with close buttons, scrollable bodies, sticky action footers, and background scroll locks (`document.body.style.overflow = 'hidden'`).
- Status: Resolved
- Date: 2026-11-11

---

- Problem: "Add Source" form was missing from the Manhwa Detail page, leaving users with no way to connect new website or Telegram sources from the details view (and leaving the empty state text referencing a nonexistent form).
- Cause: During the redesign of `SourcesList.tsx` in commit `690e329`, `<AddSourceForm manhwaId={manhwaId} />` was accidentally omitted from the bottom of the component.
- Fix: Restored `import { AddSourceForm }` and rendered `<AddSourceForm manhwaId={manhwaId} />` below the sources list in `SourcesList.tsx`. Added `utils.manhwa.getAll.invalidate()` to both `AddSourceForm` and `SourcesList` mutations to keep library and global sources lists synchronized immediately on addition/removal.
- Status: Resolved
- Date: 2026-11-12



---

- Problem: AuthModal auto-closed when typing in email/password fields. Modal also didn't appear above sticky header (z-index cut-off).
- Cause: (1) Backdrop used `onClick={onClose}` — React synthetic click events bubble up from inner div even with `stopPropagation()` in some edge cases. (2) GlobalSearch had `z-[100]` matching AuthModal's `z-[100]`, rendering order could cause overlap. (3) GlobalSearch's global `keydown` listener (Escape) potentially intercepted keys while AuthModal was open.
- Fix: (1) Changed backdrop to `onMouseDown` with explicit `e.target === backdropRef.current` guard — only fires when user clicks the bare backdrop, not when clicking inside the modal. (2) Inner modal div now has `onMouseDown={stopPropagation}` AND `onKeyDown={stopPropagation}` to block ALL event bubbling from modal content. (3) Added a capture-phase Escape listener inside AuthModal itself so it handles Escape first before GlobalSearch's bubble-phase listener. (4) Raised AuthModal z-index to `z-[200]`, GlobalSearch raised to `z-[150]` — AuthModal always wins. (5) Added show/hide password toggle, improved placeholder, autocomplete attributes, and form UX.
- Status: Resolved
- Date: 2026-11-16

---

- Problem: Database and client were still single-tenant. Logged-out visitors saw private reading progress and admin controls, and Better Auth was pointing to a dead endpoint.
- Cause: Neon branch switched to `ep-gentle-meadow-addau9al` with Neon Auth enabled in `neon_auth` schema. Progress table lacked user scoping and was joined globally.
- Fix:
  1. Updated `.env` with new Neon database URL and `neonauth` endpoints.
  2. Created Admin user `mubeen@manhwa.local` directly in `neon_auth.user` and assigned role `admin`.
  3. Migrated `progress` table: added `user_id uuid REFERENCES neon_auth.user(id)`, migrated all 255 existing reading progress records to Admin's user ID, and applied composite unique constraint `(user_id, manhwa_id)`.
  4. Scoped `manhwa.getAll` and `manhwa.getById` queries to only attach personal progress when authenticated with `userId`.
  5. Scoped web UI: Logged-out visitors see a clean public catalog showcase banner; "Continue Reading", unread badges, +1 actions, Sync split button, and Settings are hidden until signed in.
  6. Verified all builds and typechecks across `@manhwa-tracker/database`, `api`, and `web`.
- Status: Resolved
- Date: 2026-11-16

---

- Problem: Direct URL navigation (e.g. entering /settings, /sources, or /add in the address bar) was not blocked for unauthenticated visitors, and the Telegram bot auto-mark-read function did not specify the admin's user_id in the newly multi-user progress table.
- Cause: React Router had no route guards, and TelegramRepository.markAsReadIfNewer inserted without user_id on conflict.
- Fix:
  1. Created `ProtectedRoute.tsx` wrapper with role checking.
  2. Guarded `/settings`, `/sources`, `/add` with `requireAdmin`, and guarded `/stats` to require any signed-in user. Unauthorized attempts automatically redirect to `/dashboard`.
  3. Updated `TelegramRepository.markAsReadIfNewer` and `getLastReadChapterNum` to target Admin user ID `13842bd8-5c2e-4c5c-94c0-e6c612bda9e1` with `ON CONFLICT (user_id, manhwa_id)`.
  4. Verified all packages (`@manhwa-tracker/database`, `api`, `web`) compile and build cleanly with 0 errors.
- Status: Resolved
- Date: 2026-11-17

---

- Problem: AsuraScans adapter falsely detected locked (Early Access) chapters as free, and DB stored stale URL hashes that were never auto-healed.
- Cause: (1) AsuraScans rotates 8-hex-char hash suffixes in series URLs (e.g. `-f886a8af`). When the DB holds a stale hash, FlareSolverr fetches the URL and follows Asura's redirect to the catalog homepage (`/comics`). The homepage shows bare chapter cards with no "Early Access" badges, so `isChapterLocked` could never fire — locked chapters appeared free. (2) `fetchRenderedHtml` discarded FlareSolverr's `solution.url` (the final redirected URL), so the canonical current URL was never captured. (3) `MAX_ROW_CLIMB = 3` limited DOM climbing, risking missing lock badges nested deeper than 3 levels.
- Fix: (1) Added `normalizeAsuraUrl()` in `asurascans.ts` that strips the hash suffix (and rewrites legacy `asuracomic.net/series/` → `asurascans.com/comics/`) before fetching — Asura then redirects to the canonical page. (2) Added `fetchRenderedHtmlWithUrl()` in `browser.ts` returning `{ html, finalUrl }` from FlareSolverr `solution.url` / Playwright `page.url()`. (3) `chapterList` now calls `fetchRenderedHtmlWithUrl` and throws if `finalUrl` matches the catalog homepage pattern — refusing to parse catalog cards. (4) Canonical URL is attached to the returned chapters array via `ASURA_CANONICAL_URL` symbol; `sync.source-processor.ts` reads it and calls `repo.updateSourceUrl()` to heal the stale DB row. (5) `MAX_ROW_CLIMB` raised from 3 to 6. (6) Extended `FlareSolverrResult` type in `http.ts` to carry `finalUrl`.
- Status: Resolved
- Date: 2026-11-19

---

- Problem: Reading Progress card displayed active emerald/green styling ("Caught up", green progress bar, green "All caught up" message) even when personal reading status was set to Completed, On Hold, or Dropped, creating visual dissonance and confusion.
- Cause: ProgressCard hardcoded emerald styles for `isCaughtUp` regardless of `userStatus`, and had no contextual theming inside the card for other personal reading states.
- Fix: Extracted `progress-card.utils.tsx` with dedicated status themes (`getProgressTheme` and `ProgressStatusFooter`). Completed status now styles the entire interior in purple (gradient background, glowing purple bar, "Completed" badge, trophy message). On Hold and Dropped now display amber and red contextual badges and messages respectively.
- Status: Resolved
- Date: 2026-11-20

---

- Problem: Untracked catalog manhwas (with `isTracking: false`) showed up in "Up Next in Your Library" carousel at the bottom of the Manhwa Detail page with large unread counts (e.g. Ch. 0 / 366).
- Cause: `UnreadManhwaStrip.tsx` filtered only by `getUnreadCount > 0` across all catalog manhwas, omitting the `m.progress?.isTracking === true` check and not excluding completed/dropped titles.
- Fix: Added `if (!m.progress?.isTracking) return false;` and excluded personal statuses `completed` and `dropped` from `UnreadManhwaStrip.tsx`.
- Status: Resolved
- Date: 2026-11-20

---

- Problem: GitHub Actions cron syncs occasionally created orphaned `sync_runs` entries with 0 sources, 0ms duration, and no history, while blocking subsequent runs with "Sync is already running in the background".
- Cause: (1) GitHub Actions workflow `sync-cron.yml` had a hard 25-minute timeout (`timeout-minutes: 25`). When slower sites caused the run to exceed 25 minutes (e.g. 25m 21s), GitHub abruptly killed the process with SIGKILL before `finishSyncRun` could persist the per-source results to the database. (2) Stale lock remained held in settings table until expiration. (3) Sync run ID was not visible on `RunCard.tsx` cards to trace which sync corresponded to which GitHub Actions run.
- Fix: (1) Increased GitHub Actions workflow timeout to 35 minutes. (2) Added soft-timeout safety in `sync.website.ts` at 28 minutes so long runs wrap up gracefully, save all processed sources, release the lock, and exit with code 0. (3) Added `id` and `status` to `SyncRun` type in `@manhwa-tracker/shared`. (4) Added `#{run.id}` badge to all history cards in `RunCard.tsx`. (5) Added graceful interrupted/timeout warning message in `RunCard.tsx` when a run was terminated before saving sources. (6) Passed `GITHUB_RUN_NUMBER` from GitHub Actions into worker environment and logged run ID correlation.
- Status: Resolved
- Date: 2026-11-21
