import * as cheerio from 'cheerio';
import { fetchHtml } from './adapters/http';
import { fetchRenderedHtml } from './adapters/browser';
import { isSafeUrl } from './adapters/utils/url-validation';
import { normalizeChapterUrl, computeChapterFingerprint } from '@manhwa-tracker/utils';

const NOISE_IMAGE_RE = /logo|avatar|icon|banner|discord|donate|promo|favicon|spinner|loading/i;

export interface ChapterContentInspection {
  normalizedUrl: string;
  title: string | null;
  pageCount: number;
  imageUrls: string[];
  fingerprint: string;
}

/**
 * Inspect an individual chapter URL to extract page count + reader image URLs
 * and build a stronger content fingerprint. Best-effort & rate-conscious —
 * returns null instead of throwing if blocked or unavailable.
 */
export async function inspectChapterContent(
  rawUrl: string,
  chapterNum: number,
  sourceId?: number | null,
  options?: { allowRenderedFallback?: boolean },
): Promise<ChapterContentInspection | null> {
  if (!rawUrl || !isSafeUrl(rawUrl)) return null;

  try {
    let html: string;
    try {
      html = await fetchHtml(rawUrl);
    } catch (err) {
      if (!options?.allowRenderedFallback) return null;
      html = await fetchRenderedHtml(rawUrl);
    }

    const extractImages = (markup: string) => {
      const $ = cheerio.load(markup);
      const heading = $('h1').first().text().replace(/\s+/g, ' ').trim();
      const docTitle = $('title').first().text().replace(/\s+/g, ' ').trim();
      const title = heading || docTitle || null;

      const imageUrls: string[] = [];
      const seen = new Set<string>();
      $('img').each((_, el) => {
        const src =
          $(el).attr('data-src') ||
          $(el).attr('data-lazy-src') ||
          $(el).attr('src') ||
          '';
        const cleaned = src.trim();
        if (!cleaned || cleaned.startsWith('data:') || NOISE_IMAGE_RE.test(cleaned)) {
          return;
        }
        const key = cleaned.split('?')[0] ?? cleaned;
        if (!seen.has(key)) {
          seen.add(key);
          imageUrls.push(key);
        }
      });
      return { title, imageUrls };
    };

    let { title, imageUrls } = extractImages(html);
    if (imageUrls.length === 0 && options?.allowRenderedFallback) {
      const renderedHtml = await fetchRenderedHtml(rawUrl);
      const second = extractImages(renderedHtml);
      if (second.imageUrls.length > 0) {
        title = second.title ?? title;
        imageUrls = second.imageUrls;
      }
    }

    const normalizedUrl = normalizeChapterUrl(rawUrl, sourceId, chapterNum);
    const fingerprint = computeChapterFingerprint({
      chapterNum,
      title,
      normalizedUrl,
      pageCount: imageUrls.length > 0 ? imageUrls.length : null,
      imageUrls: imageUrls.length > 0 ? imageUrls : null,
    });

    return {
      normalizedUrl,
      title,
      pageCount: imageUrls.length,
      imageUrls,
      fingerprint,
    };
  } catch {
    return null;
  }
}
