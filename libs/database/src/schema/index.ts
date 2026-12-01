import {
  pgTable,
  serial,
  text,
  varchar,
  integer,
  boolean,
  timestamp,
  real,
  jsonb,
  unique,
  customType,
  uuid,
} from 'drizzle-orm/pg-core';

// bytea — Drizzle doesn't ship a first-class bytea type yet.
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() { return 'bytea'; },
});

// ── manhwa ────────────────────────────────────────────────────────────────────
export const manhwa = pgTable('manhwa', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 255 }).notNull().unique(),
  title: text('title').notNull(),
  coverUrl: text('cover_url'),
  status: varchar('status', { length: 20 }).notNull().default('ongoing'),
  genres: jsonb('genres').$type<string[]>().notNull().default([]),
  description: text('description'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

// ── sources ───────────────────────────────────────────────────────────────────
export const sources = pgTable('sources', {
  id: serial('id').primaryKey(),
  manhwaId: integer('manhwa_id').notNull().references(() => manhwa.id, { onDelete: 'cascade' }),
  type: varchar('type', { length: 20 }).notNull(), // 'telegram' | 'website'
  url: text('url').notNull(),
  adapterKey: varchar('adapter_key', { length: 50 }).notNull(),
  priority: integer('priority').notNull().default(10),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  // Telegram entity cache — avoids re-calling contacts.ResolveUsername (tightly
  // flood-limited) on every watcher restart / remap cycle. Populated once on
  // first successful resolution, then reused via getInputEntity() forever.
  // Stored as text: GramJS ids/access hashes are int64 (bigint), too large
  // to round-trip safely through the pg `integer` type.
  telegramEntityId: text('telegram_entity_id'),  // unique constraint dropped in 0003 migration
  telegramAccessHash: text('telegram_access_hash'),
  telegramEntityType: varchar('telegram_entity_type', { length: 20 }),
  
  // Tracks the max chapter this source has reported, even if another source found it first
  lastSyncedChapter: real('last_synced_chapter'),
  lastSyncedAt: timestamp('last_synced_at'),
}, (table) => ({
  manhwaUrlUnique: unique().on(table.manhwaId, table.url),
}));

// ── chapters ──────────────────────────────────────────────────────────────────
export const chapters = pgTable('chapters', {
  id: serial('id').primaryKey(),
  manhwaId: integer('manhwa_id').notNull().references(() => manhwa.id, { onDelete: 'cascade' }),
  sourceId: integer('source_id').references(() => sources.id, { onDelete: 'set null' }),
  chapterNum: real('chapter_num').notNull(), // real supports decimal chapters like 12.5
  title: text('title'),
  url: text('url'),
  normalizedUrl: text('normalized_url'),
  status: varchar('status', { length: 30 }).notNull().default('accepted'), // 'accepted' | 'duplicate_flagged'
  duplicateOfChapterId: integer('duplicate_of_chapter_id'),
  contentFingerprint: text('content_fingerprint'),
  correctionNote: text('correction_note'),
  publishedAt: timestamp('published_at'),
  discoveredAt: timestamp('discovered_at').notNull().defaultNow(),
}, (t) => ({
  unq: unique().on(t.manhwaId, t.chapterNum),
}));

// ── ignored source entries ────────────────────────────────────────────────────
// Tracks scanlator source entries marked as wrong content / duplicate / bad
// metadata so they are skipped on subsequent syncs without blacklisting the
// source or blocking other scanlators. Preserved for recheck & change detection.
export const ignoredSourceEntries = pgTable('ignored_source_entries', {
  id: serial('id').primaryKey(),
  manhwaId: integer('manhwa_id').notNull().references(() => manhwa.id, { onDelete: 'cascade' }),
  sourceId: integer('source_id').references(() => sources.id, { onDelete: 'cascade' }),
  reportedChapterNum: real('reported_chapter_num').notNull(),
  rawUrl: text('raw_url'),
  normalizedUrl: text('normalized_url').notNull(),
  reason: text('reason').notNull(),
  rejectedFingerprint: text('rejected_fingerprint'),
  latestDetectedFingerprint: text('latest_detected_fingerprint'),
  latestDetectedChapterNum: real('latest_detected_chapter_num'),
  latestDetectedTitle: text('latest_detected_title'),
  latestDetectedPublishedAt: timestamp('latest_detected_published_at'),
  status: varchar('status', { length: 30 }).notNull().default('ignored'), // 'ignored' | 'changed_pending_review' | 'restored'
  createdAt: timestamp('created_at').notNull().defaultNow(),
  lastCheckedAt: timestamp('last_checked_at'),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, (t) => ({
  sourceNormalizedUrlUnique: unique().on(t.manhwaId, t.sourceId, t.normalizedUrl),
}));

// ── chapter correction history ────────────────────────────────────────────────
// Append-only audit log retaining manual edits, duplicate resolutions, ignores,
// and restorations.
export const chapterCorrections = pgTable('chapter_corrections', {
  id: serial('id').primaryKey(),
  manhwaId: integer('manhwa_id').notNull().references(() => manhwa.id, { onDelete: 'cascade' }),
  chapterId: integer('chapter_id'),
  sourceId: integer('source_id'),
  action: varchar('action', { length: 40 }).notNull(),
  originalChapterNum: real('original_chapter_num'),
  correctedChapterNum: real('corrected_chapter_num'),
  targetDuplicateChapterNum: real('target_duplicate_chapter_num'),
  normalizedUrl: text('normalized_url'),
  reason: text('reason'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// ── progress ──────────────────────────────────────────────────────────────────
// User-scoped progress — supports multi-user tracking
export const progress = pgTable('progress', {
  id: serial('id').primaryKey(),
  userId: uuid('user_id'),
  manhwaId: integer('manhwa_id').notNull().references(() => manhwa.id, { onDelete: 'cascade' }),
  chapterId: integer('chapter_id').references(() => chapters.id, { onDelete: 'set null' }),
  lastReadChapterNum: real('last_read_chapter_num'),
  lastReadAt: timestamp('last_read_at').notNull().defaultNow(),
  status: varchar('status', { length: 20 }).default('reading'), // 'reading' | 'completed' | 'on_hold' | 'dropped' | 'plan_to_read'
  isCompleted: boolean('is_completed').notNull().default(false),
}, (t) => ({
  userManhwaUnique: unique().on(t.userId, t.manhwaId),
}));

// ── settings ──────────────────────────────────────────────────────────────────
export const settings = pgTable('settings', {
  id: serial('id').primaryKey(),
  key: varchar('key', { length: 100 }).notNull().unique(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ── sync history ──────────────────────────────────────────────────────────────
export const syncRuns = pgTable('sync_runs', {
  id: serial('id').primaryKey(),
  status: varchar('status', { length: 20 }).notNull().default('completed'), // 'running' | 'completed' | 'failed'
  scannedSources: integer('scanned_sources').notNull().default(0),
  newChapters: integer('new_chapters').notNull().default(0),
  updatedManhwa: integer('updated_manhwa').notNull().default(0),
  skippedTelegram: integer('skipped_telegram').notNull().default(0),
  skippedSchedule: integer('skipped_schedule').notNull().default(0),
  errors: jsonb('errors').$type<string[]>().notNull().default([]),
  rows: jsonb('rows').$type<any[]>().notNull().default([]),
  duration: integer('duration').notNull().default(0),
  triggeredBy: varchar('triggered_by', { length: 50 }).notNull().default('manual'), // 'manual' | 'cron'
  runAt: timestamp('run_at').notNull().defaultNow(),
});

// ── manhwa covers ─────────────────────────────────────────────────────────────
// Stores small compressed WebP binaries, separate from the manhwa row so that
// list queries don't drag multi-KB blobs over the wire for every row.
// Served from /cover/:id?v=<contentHash> with Cache-Control: immutable.
export const manhwaCovers = pgTable('manhwa_covers', {
  id: serial('id').primaryKey(),
  manhwaId: integer('manhwa_id').notNull().references(() => manhwa.id, { onDelete: 'cascade' }).unique(),
  coverData: bytea('cover_data').notNull(),
  contentType: varchar('content_type', { length: 50 }).notNull().default('image/webp'),
  contentHash: varchar('content_hash', { length: 40 }).notNull(),
  width: integer('width'),
  height: integer('height'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// ── type exports ──────────────────────────────────────────────────────────────
export type Manhwa = typeof manhwa.$inferSelect;
export type InsertManhwa = typeof manhwa.$inferInsert;

export type Source = typeof sources.$inferSelect;
export type InsertSource = typeof sources.$inferInsert;

export type Chapter = typeof chapters.$inferSelect;
export type InsertChapter = typeof chapters.$inferInsert;

export type Progress = typeof progress.$inferSelect;
export type InsertProgress = typeof progress.$inferInsert;

export type Setting = typeof settings.$inferSelect;
export type InsertSetting = typeof settings.$inferInsert;

export type SyncRunRow = typeof syncRuns.$inferSelect;
export type InsertSyncRunRow = typeof syncRuns.$inferInsert;

export type ManhwaCover = typeof manhwaCovers.$inferSelect;
export type InsertManhwaCover = typeof manhwaCovers.$inferInsert;

export type IgnoredSourceEntryRow = typeof ignoredSourceEntries.$inferSelect;
export type InsertIgnoredSourceEntryRow = typeof ignoredSourceEntries.$inferInsert;

export type ChapterCorrectionRow = typeof chapterCorrections.$inferSelect;
export type InsertChapterCorrectionRow = typeof chapterCorrections.$inferInsert;

// ── Better Auth tables ──────────────────────────────────────────────────────
export * from './auth';
