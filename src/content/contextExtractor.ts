import type { PageContextSnapshot } from '../shared/types';

function cleanText(raw: string | null | undefined, maxLen = 160): string | undefined {
  if (!raw) return undefined;
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (!normalized) return undefined;
  return normalized.slice(0, maxLen);
}

/**
 * Extracts minimal, public page context for Intent Mode matching.
 * Never inspects form inputs, passwords, keystrokes, or private messages.
 */
export function extractPageContext(): PageContextSnapshot {
  const url = window.location.href;
  let domain = '';
  let pathname = '';
  try {
    const parsed = new URL(url);
    domain = parsed.hostname.toLowerCase().replace(/^www\./, '');
    pathname = parsed.pathname;
  } catch {
    domain = '';
  }

  const pageTitle = cleanText(document.title, 180) ?? '';

  const headings: string[] = [];
  const headingNodes = document.querySelectorAll('h1, h2');
  for (let i = 0; i < headingNodes.length && headings.length < 4; i++) {
    const el = headingNodes[i] as HTMLElement;
    // Skip hidden nodes or anything inside input/editable contexts
    if (el.closest('[contenteditable="true"]')) continue;
    const text = cleanText(el.textContent, 120);
    if (text && !headings.includes(text)) {
      headings.push(text);
    }
  }

  const metaDescription = cleanText(
    document.querySelector('meta[name="description"]')?.getAttribute('content'),
    220
  );

  const snapshot: PageContextSnapshot = {
    url,
    domain,
    pageTitle,
    headings,
    ...(metaDescription ? { metaDescription } : {}),
  };

  // Site-specific minimal context
  if (domain === 'youtube.com' || domain.endsWith('.youtube.com')) {
    if (pathname.startsWith('/shorts')) {
      snapshot.siteSection = 'shorts';
    } else if (pathname.startsWith('/watch')) {
      snapshot.siteSection = 'watch';
    } else if (pathname.startsWith('/results')) {
      snapshot.siteSection = 'search';
    } else {
      snapshot.siteSection = 'feed';
    }

    const ytTitle =
      cleanText(
        document.querySelector(
          '#above-the-fold #title h1 yt-formatted-string, h1.ytd-watch-metadata yt-formatted-string'
        )?.textContent,
        180
      ) ??
      cleanText(
        document.querySelector('#above-the-fold #title h1, h1.ytd-watch-metadata')
          ?.textContent,
        180
      ) ??
      cleanText(pageTitle.replace(/\s*-\s*YouTube$/i, ''), 180);

    if (ytTitle && ytTitle.toLowerCase() !== 'youtube') {
      snapshot.videoTitle = ytTitle;
    }

    const ytDesc = cleanText(
      document.querySelector('#description-inline-expander')?.textContent,
      240
    );
    if (ytDesc) snapshot.videoDescription = ytDesc;
  } else if (domain === 'github.com') {
    const parts = pathname.split('/').filter(Boolean);
    if (parts.length >= 2) {
      snapshot.repoName = `${parts[0]}/${parts[1]}`;
    }
    const issueTitle = cleanText(
      document.querySelector('.js-issue-title, .gh-header-title')?.textContent,
      180
    );
    if (issueTitle) snapshot.issueOrPrTitle = issueTitle;
  } else if (domain === 'reddit.com' || domain.endsWith('.reddit.com')) {
    const subMatch = pathname.match(/^\/r\/([^/]+)/i);
    if (subMatch?.[1]) {
      snapshot.subreddit = subMatch[1];
    }
    const postTitle = cleanText(
      document.querySelector('h1, shreddit-title')?.textContent,
      180
    );
    if (postTitle) snapshot.postTitle = postTitle;
  }

  return snapshot;
}
