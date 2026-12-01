import { describe, it, expect } from 'vitest';
import {
  normalizeChapterUrl,
  computeChapterFingerprint,
  hasPublishedAtRefreshed,
  detectPotentialDuplicate,
} from './chapter-identity';

describe('normalizeChapterUrl', () => {
  it('strips AsuraScans rotating 8-hex hashes and normalizes domain aliases', () => {
    const a = normalizeChapterUrl('https://asuracomic.net/series/solo-max-level-newbie-f886a8af/chapter/29/');
    const b = normalizeChapterUrl('https://asurascans.com/comics/solo-max-level-newbie-12ab34cd/chapter/29');
    expect(a).toBe('asurascans.com/comics/solo-max-level-newbie/chapter/29');
    expect(b).toBe(a);
  });

  it('preserves meaningful query params like Webtoon episode_no while dropping tracking params', () => {
    const url = normalizeChapterUrl(
      'https://www.webtoons.com/en/action/omniscient-reader/episode-29/viewer?title_no=2154&episode_no=29&utm_source=twitter',
    );
    expect(url).toBe('webtoons.com/en/action/omniscient-reader/episode-29/viewer?episode_no=29&title_no=2154');
  });

  it('falls back cleanly to a source-scoped identifier when URL is missing', () => {
    expect(normalizeChapterUrl('', 12, 29)).toBe('source:12:ch:29');
  });
});

describe('computeChapterFingerprint', () => {
  it('stays stable for identical metadata across runs', () => {
    const fp1 = computeChapterFingerprint({
      chapterNum: 29,
      title: '  Chapter 29:  The Return ',
      normalizedUrl: 'asurascans.com/comics/foo/chapter/29',
    });
    const fp2 = computeChapterFingerprint({
      chapterNum: 29,
      title: 'chapter 29: the return',
      normalizedUrl: 'asurascans.com/comics/foo/chapter/29',
    });
    expect(fp1).toBe(fp2);
  });

  it('changes when title or page images change and prefixes m: vs c:', () => {
    const metaOnly = computeChapterFingerprint({
      chapterNum: 29,
      title: 'Chapter 29',
      normalizedUrl: 'asurascans.com/comics/foo/chapter/29',
    });
    expect(metaOnly.startsWith('m:')).toBe(true);

    const base = computeChapterFingerprint({
      chapterNum: 29,
      title: 'Chapter 29',
      normalizedUrl: 'asurascans.com/comics/foo/chapter/29',
      pageCount: 25,
      imageUrls: ['https://cdn.site/28-1.jpg', 'https://cdn.site/28-2.jpg'],
    });
    expect(base.startsWith('c:')).toBe(true);

    const updated = computeChapterFingerprint({
      chapterNum: 29,
      title: 'Chapter 29',
      normalizedUrl: 'asurascans.com/comics/foo/chapter/29',
      pageCount: 28,
      imageUrls: ['https://cdn.site/29-1.jpg', 'https://cdn.site/29-2.jpg'],
    });
    expect(updated).not.toBe(base);
  });
});

describe('hasPublishedAtRefreshed', () => {
  it('detects re-uploads newer than the rejection timestamp', () => {
    const rejectedAt = new Date('2026-11-20T10:00:00Z');
    expect(hasPublishedAtRefreshed(rejectedAt, new Date('2026-11-21T08:00:00Z'))).toBe(true);
    expect(hasPublishedAtRefreshed(rejectedAt, new Date('2026-11-15T08:00:00Z'))).toBe(false);
  });
});

describe('detectPotentialDuplicate', () => {
  it('flags a new chapter sharing the same normalized URL as an existing chapter', () => {
    const match = detectPotentialDuplicate(
      {
        chapterNum: 29,
        title: 'Chapter 29',
        normalizedUrl: 'asurascans.com/comics/foo/chapter/28',
      },
      [
        {
          id: 101,
          chapterNum: 28,
          title: 'Chapter 28',
          normalizedUrl: 'asurascans.com/comics/foo/chapter/28',
          publishedAt: null,
        },
      ],
    );
    expect(match.isDuplicateCandidate).toBe(true);
    expect(match.matchedChapterNum).toBe(28);
  });

  it('ignores generic "Chapter N" title differences', () => {
    const match = detectPotentialDuplicate(
      {
        chapterNum: 29,
        title: 'Chapter 29',
        normalizedUrl: 'asurascans.com/comics/foo/chapter/29',
      },
      [
        {
          id: 101,
          chapterNum: 28,
          title: 'Chapter 28',
          normalizedUrl: 'asurascans.com/comics/foo/chapter/28',
          publishedAt: null,
        },
      ],
    );
    expect(match.isDuplicateCandidate).toBe(false);
  });
});
