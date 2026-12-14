import { describe, expect, it } from 'vitest';
import type { TrackedSite } from '../src/shared/types';
import {
  isTrackableWebUrl,
  matchUrlToTrackedSite,
  normalizeSiteInput,
} from '../src/shared/urlMatcher';

const sampleSites: TrackedSite[] = [
  {
    id: 'yt',
    rawInput: 'youtube',
    domain: 'youtube.com',
    displayName: 'YouTube',
    category: 'video',
    dailyLimitMinutes: 25,
    sessionNudgeMinutes: 10,
    scrollSensitivity: 'medium',
    enabled: true,
    createdAt: 1,
  },
  {
    id: 'yt-shorts',
    rawInput: 'youtube.com/shorts',
    domain: 'youtube.com',
    pathPrefix: '/shorts',
    displayName: 'YouTube Shorts',
    category: 'video',
    dailyLimitMinutes: 10,
    sessionNudgeMinutes: 4,
    scrollSensitivity: 'high',
    enabled: true,
    createdAt: 1,
  },
  {
    id: 'reddit',
    rawInput: 'reddit.com',
    domain: 'reddit.com',
    displayName: 'Reddit',
    category: 'forum',
    dailyLimitMinutes: 20,
    sessionNudgeMinutes: 7,
    scrollSensitivity: 'high',
    enabled: true,
    createdAt: 1,
  },
  {
    id: 'disabled-site',
    rawInput: 'tiktok',
    domain: 'tiktok.com',
    displayName: 'TikTok',
    category: 'video',
    dailyLimitMinutes: 10,
    sessionNudgeMinutes: 4,
    scrollSensitivity: 'high',
    enabled: false,
    createdAt: 1,
  },
];

describe('normalizeSiteInput', () => {
  it('normalizes known single-word names and aliases', () => {
    expect(normalizeSiteInput('youtube')).toMatchObject({
      domain: 'youtube.com',
      displayName: 'YouTube',
    });
    expect(normalizeSiteInput('hn')).toMatchObject({
      domain: 'news.ycombinator.com',
      displayName: 'Hacker News',
    });
    expect(normalizeSiteInput('twitter')).toMatchObject({
      domain: 'x.com',
      displayName: 'X / Twitter',
    });
  });

  it('infers .com for unknown single-word site names', () => {
    expect(normalizeSiteInput('bluesky')).toMatchObject({
      domain: 'bluesky.com',
      displayName: 'Bluesky',
    });
  });

  it('parses full URLs with paths and strips www', () => {
    expect(normalizeSiteInput('https://www.youtube.com/shorts/')).toMatchObject({
      domain: 'youtube.com',
      pathPrefix: '/shorts',
      displayName: 'YouTube Shorts',
    });
  });

  it('rejects empty or invalid inputs', () => {
    expect(normalizeSiteInput('   ')).toBeNull();
    expect(normalizeSiteInput('not valid spaces!')).toBeNull();
  });
});

describe('matchUrlToTrackedSite', () => {
  it('matches subdomains and prefers more specific pathPrefix rules', () => {
    expect(
      matchUrlToTrackedSite('https://www.youtube.com/watch?v=123', sampleSites)?.id
    ).toBe('yt');
    expect(
      matchUrlToTrackedSite('https://www.youtube.com/shorts/abc', sampleSites)?.id
    ).toBe('yt-shorts');
    expect(
      matchUrlToTrackedSite('https://old.reddit.com/r/programming', sampleSites)?.id
    ).toBe('reddit');
  });

  it('ignores disabled rules and non-http URLs', () => {
    expect(
      matchUrlToTrackedSite('https://www.tiktok.com/@creator', sampleSites)
    ).toBeNull();
    expect(isTrackableWebUrl('chrome://extensions')).toBe(false);
    expect(
      matchUrlToTrackedSite('chrome://settings', sampleSites)
    ).toBeNull();
  });
});
