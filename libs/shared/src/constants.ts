export const SOURCE_TYPES = ['telegram', 'website'] as const;

export const MANHWA_STATUS = ['ongoing', 'completed', 'hiatus', 'dropped'] as const;

export const NOTIFICATION_TYPES = ['new_chapter', 'source_error', 'sync_complete'] as const;

export const ADAPTER_KEYS = [
  'generic',
  'arenascans',
  'asurascans',
  'comixto',
  'manhuaus',
  'mgeko',
  'reaperscans',
  'thunderscans',
  'ultimateofallages',
  'webtoon',
  'telegram',
  'infinitelevelup',
  'mgread',
  'vortexscans',
] as const;

export type AdapterKey = typeof ADAPTER_KEYS[number];

export const SYNC_INTERVAL_MINUTES = 30;

export const DEFAULT_PRIORITY = 10;

export const IGNORE_REASONS = [
  { value: 'wrong_content', label: 'Wrong chapter content uploaded' },
  { value: 'duplicate', label: 'Duplicate of another chapter' },
  { value: 'wrong_number', label: 'Misnumbered chapter' },
  { value: 'bad_metadata', label: 'Incorrect metadata / broken upload' },
  { value: 'early_access_leak', label: 'Locked / placeholder chapter' },
] as const;
