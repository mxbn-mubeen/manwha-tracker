/**
 * Browser- and Node-safe helpers for normalizing chapter URLs, computing
 * deterministic content fingerprints, and detecting re-uploaded or potentially
 * duplicated chapters without relying on Node-only `crypto`.
 */

const TRACKING_PARAM_PREFIXES = ['utm_', 'fbclid', 'gclid', 'ref', 'mc_'];

const ASURA_HOST_RE = /^(www\.)?(asuracomic\.net|asurascan\.com|asurascans\.com)$/i;
const ASURA_HASH_SEGMENT_RE = /(\/(?:comics|series)\/[^/]+)-[a-f0-9]{8}(\/|$)/i;

/**
 * Produce a canonical URL key for matching chapter entries across syncs, even
 * across minor URL formatting shifts or AsuraScans hash rotations.
 * Falls back to a source-scoped identifier when no URL exists (manual/legacy).
 */
export function normalizeChapterUrl(
  rawUrl: string | null | undefined,
  fallbackSourceId?: number | null,
  chapterNum?: number | null,
): string {
  const trimmed = rawUrl?.trim() ?? '';
  if (!trimmed) {
    return `source:${fallbackSourceId ?? 0}:ch:${chapterNum ?? 'unknown'}`;
  }

  // Handle Telegram t.me or @channel/123 forms uniformly
  if (trimmed.startsWith('@')) {
    return normalizeChapterUrl(`https://t.me/${trimmed.slice(1)}`, fallbackSourceId, chapterNum);
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    let host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    let path = parsed.pathname.replace(/\/+$/, '') || '/';

    if (ASURA_HOST_RE.test(host)) {
      host = 'asurascans.com';
      path = path.replace(/^\/series\//i, '/comics/');
      path = path.replace(ASURA_HASH_SEGMENT_RE, '$1$2');
    }

    // Keep meaningful query params (e.g. Webtoon ?title_no=...&episode_no=...),
    // strip tracking parameters and URL hash fragments.
    const keptParams: [string, string][] = [];
    parsed.searchParams.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (!TRACKING_PARAM_PREFIXES.some((prefix) => lowerKey.startsWith(prefix))) {
        keptParams.push([key, value]);
      }
    });
    keptParams.sort(([a], [b]) => a.localeCompare(b));
    const query =
      keptParams.length > 0
        ? `?${keptParams.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`
        : '';

    return `${host}${path}${query}`;
  } catch {
    return trimmed.toLowerCase().replace(/#.*$/, '').replace(/\/+$/, '');
  }
}

/** Normalize chapter title for deterministic comparison and duplicate checks. */
export function normalizeChapterTitle(title: string | null | undefined): string {
  if (!title) return '';
  return title
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Portable 64-bit dual-FNV-1a hex digest (16 hex chars). Safe across browser
 * and Node CommonJS/ESM without `node:crypto` dependencies.
 */
export function stableHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${p1}${p2}`;
}

export interface ChapterFingerprintInput {
  chapterNum: number;
  title?: string | null;
  normalizedUrl: string;
  pageCount?: number | null;
  imageUrls?: string[] | null;
}

/**
 * Deterministic fingerprint of stable chapter properties. Intentionally omits
 * `publishedAt` because adapters using relative times ("5 days ago") compute
 * timestamps relative to `Date.now()`, which would drift on every sync run.
 *
 * Prefixes `c:` when page/image content signals are present and `m:` when only
 * series-list metadata is present so callers never false-alarm comparing `m:` vs `c:`.
 */
export function computeChapterFingerprint(input: ChapterFingerprintInput): string {
  const normalizedImages =
    input.imageUrls && input.imageUrls.length > 0
      ? input.imageUrls.map((u) => u.split('?')[0]?.trim().toLowerCase() ?? '')
      : null;

  const hasContentSignals =
    typeof input.pageCount === 'number' || (normalizedImages !== null && normalizedImages.length > 0);
  const prefix = hasContentSignals ? 'c:' : 'm:';

  const payload = JSON.stringify({
    n: Number.isFinite(input.chapterNum) ? Number(input.chapterNum.toFixed(3)) : 0,
    t: normalizeChapterTitle(input.title),
    u: input.normalizedUrl,
    p: typeof input.pageCount === 'number' ? input.pageCount : null,
    i: normalizedImages ? stableHashHex(normalizedImages.join('|')) : null,
  });

  return `${prefix}${stableHashHex(payload)}`;
}

/**
 * Detect whether a relative/absolute publication timestamp moved forward to near
 * or after the rejection timestamp (meaning the scanlator re-uploaded or replaced
 * the chapter recently).
 */
export function hasPublishedAtRefreshed(
  rejectedAt: Date | string,
  latestPublishedAt: Date | string | null | undefined,
): boolean {
  if (!latestPublishedAt) return false;
  const rejMs = new Date(rejectedAt).getTime();
  const pubMs = new Date(latestPublishedAt).getTime();
  if (!Number.isFinite(rejMs) || !Number.isFinite(pubMs)) return false;
  // Treat publication times strictly newer than 2 hours before rejection as a refresh.
  return pubMs >= rejMs - 2 * 60 * 60 * 1000;
}

export interface DuplicateCandidateInput {
  chapterNum: number;
  title?: string | null;
  normalizedUrl: string;
  publishedAt?: Date | string | null;
}

export interface DuplicateMatchResult {
  isDuplicateCandidate: boolean;
  matchedChapterId: number | null;
  matchedChapterNum: number | null;
  reason: string | null;
}

const GENERIC_TITLES_RE = /^(chapter|ch\.?|ep\.?|episode)?\s*\d+(?:\.\d+)?$/i;

/**
 * Identify whether a newly discovered chapter looks like a duplicate of an
 * already accepted canonical chapter under a different chapter number.
 * Never auto-deletes — callers flag the new chapter for manual review.
 */
export function detectPotentialDuplicate(
  candidate: DuplicateCandidateInput,
  existingChapters: Array<{
    id: number;
    chapterNum: number;
    title: string | null;
    normalizedUrl: string | null;
    publishedAt: Date | null;
  }>,
): DuplicateMatchResult {
  for (const existing of existingChapters) {
    if (existing.chapterNum === candidate.chapterNum) continue;

    if (
      existing.normalizedUrl &&
      candidate.normalizedUrl &&
      !candidate.normalizedUrl.startsWith('source:') &&
      existing.normalizedUrl === candidate.normalizedUrl
    ) {
      return {
        isDuplicateCandidate: true,
        matchedChapterId: existing.id,
        matchedChapterNum: existing.chapterNum,
        reason: `Matches normalized URL of existing Chapter ${existing.chapterNum}`,
      };
    }

    const candTitle = normalizeChapterTitle(candidate.title);
    const existTitle = normalizeChapterTitle(existing.title);
    const hasMeaningfulTitle =
      candTitle.length >= 4 &&
      !GENERIC_TITLES_RE.test(candTitle) &&
      candTitle === existTitle;

    if (hasMeaningfulTitle && Math.abs(candidate.chapterNum - existing.chapterNum) <= 2) {
      return {
        isDuplicateCandidate: true,
        matchedChapterId: existing.id,
        matchedChapterNum: existing.chapterNum,
        reason: `Shares non-generic title "${candidate.title?.trim()}" with Chapter ${existing.chapterNum}`,
      };
    }
  }

  return {
    isDuplicateCandidate: false,
    matchedChapterId: null,
    matchedChapterNum: null,
    reason: null,
  };
}
