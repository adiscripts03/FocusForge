import type { SiteCategory, SitePreset, TrackedSite } from './types';

const KNOWN_SITE_ALIASES: Record<
  string,
  { domain: string; pathPrefix?: string; displayName: string; category: SiteCategory }
> = {
  youtube: { domain: 'youtube.com', displayName: 'YouTube', category: 'video' },
  yt: { domain: 'youtube.com', displayName: 'YouTube', category: 'video' },
  'youtube shorts': {
    domain: 'youtube.com',
    pathPrefix: '/shorts',
    displayName: 'YouTube Shorts',
    category: 'video',
  },
  shorts: {
    domain: 'youtube.com',
    pathPrefix: '/shorts',
    displayName: 'YouTube Shorts',
    category: 'video',
  },
  reddit: { domain: 'reddit.com', displayName: 'Reddit', category: 'forum' },
  twitter: { domain: 'x.com', displayName: 'X / Twitter', category: 'social' },
  x: { domain: 'x.com', displayName: 'X / Twitter', category: 'social' },
  instagram: { domain: 'instagram.com', displayName: 'Instagram', category: 'social' },
  ig: { domain: 'instagram.com', displayName: 'Instagram', category: 'social' },
  tiktok: { domain: 'tiktok.com', displayName: 'TikTok', category: 'video' },
  facebook: { domain: 'facebook.com', displayName: 'Facebook', category: 'social' },
  fb: { domain: 'facebook.com', displayName: 'Facebook', category: 'social' },
  linkedin: { domain: 'linkedin.com', displayName: 'LinkedIn', category: 'social' },
  threads: { domain: 'threads.net', displayName: 'Threads', category: 'social' },
  twitch: { domain: 'twitch.tv', displayName: 'Twitch', category: 'video' },
  hackernews: { domain: 'news.ycombinator.com', displayName: 'Hacker News', category: 'forum' },
  'hacker news': { domain: 'news.ycombinator.com', displayName: 'Hacker News', category: 'forum' },
  hn: { domain: 'news.ycombinator.com', displayName: 'Hacker News', category: 'forum' },
  pinterest: { domain: 'pinterest.com', displayName: 'Pinterest', category: 'social' },
  netflix: { domain: 'netflix.com', displayName: 'Netflix', category: 'video' },
};

export const SITE_PRESETS: SitePreset[] = [
  {
    rawInput: 'youtube.com',
    displayName: 'YouTube',
    domain: 'youtube.com',
    category: 'video',
    dailyLimitMinutes: 25,
    sessionNudgeMinutes: 10,
    scrollSensitivity: 'medium',
  },
  {
    rawInput: 'youtube.com/shorts',
    displayName: 'YouTube Shorts',
    domain: 'youtube.com',
    pathPrefix: '/shorts',
    category: 'video',
    dailyLimitMinutes: 10,
    sessionNudgeMinutes: 4,
    scrollSensitivity: 'high',
  },
  {
    rawInput: 'reddit.com',
    displayName: 'Reddit',
    domain: 'reddit.com',
    category: 'forum',
    dailyLimitMinutes: 20,
    sessionNudgeMinutes: 7,
    scrollSensitivity: 'high',
  },
  {
    rawInput: 'x.com',
    displayName: 'X / Twitter',
    domain: 'x.com',
    category: 'social',
    dailyLimitMinutes: 15,
    sessionNudgeMinutes: 5,
    scrollSensitivity: 'high',
  },
  {
    rawInput: 'instagram.com',
    displayName: 'Instagram',
    domain: 'instagram.com',
    category: 'social',
    dailyLimitMinutes: 15,
    sessionNudgeMinutes: 5,
    scrollSensitivity: 'high',
  },
  {
    rawInput: 'tiktok.com',
    displayName: 'TikTok',
    domain: 'tiktok.com',
    category: 'video',
    dailyLimitMinutes: 10,
    sessionNudgeMinutes: 4,
    scrollSensitivity: 'high',
  },
  {
    rawInput: 'news.ycombinator.com',
    displayName: 'Hacker News',
    domain: 'news.ycombinator.com',
    category: 'forum',
    dailyLimitMinutes: 20,
    sessionNudgeMinutes: 8,
    scrollSensitivity: 'medium',
  },
];

export interface NormalizedSiteResult {
  domain: string;
  pathPrefix?: string;
  displayName: string;
  category: SiteCategory;
}

function titleCaseDomain(domain: string): string {
  const root = domain.split('.')[0] ?? domain;
  return root.charAt(0).toUpperCase() + root.slice(1);
}

function inferCategory(domain: string): SiteCategory {
  if (/youtube|tiktok|twitch|netflix|vimeo/.test(domain)) return 'video';
  if (/reddit|ycombinator|quora|stackexchange/.test(domain)) return 'forum';
  if (/instagram|x\.com|twitter|facebook|threads|linkedin|pinterest|bsky/.test(domain)) {
    return 'social';
  }
  if (/news|bbc|cnn|nytimes|theverge|techcrunch/.test(domain)) return 'news';
  return 'other';
}

export function normalizeSiteInput(rawInput: string): NormalizedSiteResult | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  const alias = KNOWN_SITE_ALIASES[lower];
  if (alias) {
    return { ...alias };
  }

  // If user typed a single word without dots or slashes (e.g. "bluesky", "tumblr")
  if (!lower.includes('.') && !lower.includes('/')) {
    if (!/^[a-z0-9-]+$/i.test(lower)) return null;
    const domain = `${lower}.com`;
    return {
      domain,
      displayName: titleCaseDomain(domain),
      category: inferCategory(domain),
    };
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    let hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (hostname === 'twitter.com') hostname = 'x.com';
    if (!hostname.includes('.') || hostname.length < 3) return null;

    const cleanPath =
      parsed.pathname && parsed.pathname !== '/'
        ? parsed.pathname.replace(/\/+$/, '').toLowerCase()
        : undefined;

    // Look up known displayName by matched root domain
    const knownMatch = Object.values(KNOWN_SITE_ALIASES).find(
      (item) => item.domain === hostname && item.pathPrefix === cleanPath
    );
    if (knownMatch) {
      return { ...knownMatch };
    }

    const baseKnown = Object.values(KNOWN_SITE_ALIASES).find(
      (item) => item.domain === hostname && !item.pathPrefix
    );
    const displayName = cleanPath
      ? `${baseKnown?.displayName ?? titleCaseDomain(hostname)} (${cleanPath})`
      : baseKnown?.displayName ?? titleCaseDomain(hostname);

    return {
      domain: hostname,
      ...(cleanPath ? { pathPrefix: cleanPath } : {}),
      displayName,
      category: baseKnown?.category ?? inferCategory(hostname),
    };
  } catch {
    return null;
  }
}

export function isTrackableWebUrl(url: string | undefined): url is string {
  if (!url) return false;
  return url.startsWith('http://') || url.startsWith('https://');
}

function hostnameMatches(hostname: string, ruleDomain: string): boolean {
  const cleanHost = hostname.toLowerCase().replace(/^www\./, '');
  const normalizedHost = cleanHost === 'twitter.com' ? 'x.com' : cleanHost;
  const cleanRule = ruleDomain.toLowerCase().replace(/^www\./, '');
  return (
    normalizedHost === cleanRule || normalizedHost.endsWith(`.${cleanRule}`)
  );
}

/**
 * Matches an arbitrary browser URL against enabled tracked site rules.
 * Path-specific rules (e.g. youtube.com/shorts) take priority over domain-wide rules.
 */
export function matchUrlToTrackedSite(
  url: string | undefined,
  sites: TrackedSite[]
): TrackedSite | null {
  if (!isTrackableWebUrl(url)) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  const pathname = parsed.pathname.toLowerCase();
  const candidates = sites.filter((site) => {
    if (!site.enabled) return false;
    if (!hostnameMatches(parsed.hostname, site.domain)) return false;
    if (site.pathPrefix) {
      return pathname === site.pathPrefix || pathname.startsWith(`${site.pathPrefix}/`);
    }
    return true;
  });

  if (candidates.length === 0) return null;

  // Prefer longest pathPrefix, then exact domain match
  candidates.sort((a, b) => {
    const aLen = a.pathPrefix?.length ?? 0;
    const bLen = b.pathPrefix?.length ?? 0;
    return bLen - aLen;
  });

  return candidates[0];
}
