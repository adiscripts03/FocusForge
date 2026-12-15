import { describe, expect, it } from 'vitest';
import { classifyBrowsingIntent } from '../src/shared/intentMatcher';
import type { PageContextSnapshot } from '../src/shared/types';

const DP_INTENTION = 'Understand Dynamic Programming and solve 3 LeetCode problems.';
const DP_WEBSITES = ['leetcode.com', 'youtube.com', 'cp-algorithms.com', 'github.com'];

function makeCtx(partial: Partial<PageContextSnapshot> & { url: string; domain: string; pageTitle: string }): PageContextSnapshot {
  return {
    headings: [],
    ...partial,
  };
}

describe('classifyBrowsingIntent', () => {
  it('classifies relevant DP pages across LeetCode, CP Algorithms, YouTube tutorial, and GitHub as ON_TASK', () => {
    const leetcode = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      context: makeCtx({
        url: 'https://leetcode.com/problems/coin-change/',
        domain: 'leetcode.com',
        pageTitle: 'Coin Change - LeetCode',
        headings: ['322. Coin Change'],
      }),
    });
    expect(leetcode.classification).toBe('ON_TASK');

    const cpAlgo = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      context: makeCtx({
        url: 'https://cp-algorithms.com/dynamic_programming/intro-to-dp.html',
        domain: 'cp-algorithms.com',
        pageTitle: 'Introduction to Dynamic Programming - Algorithms for Competitive Programming',
      }),
    });
    expect(cpAlgo.classification).toBe('ON_TASK');

    const ytTutorial = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      context: makeCtx({
        url: 'https://www.youtube.com/watch?v=oBt53YbR9Kk',
        domain: 'youtube.com',
        pageTitle: 'Dynamic Programming - Learn to Solve Algorithmic Problems - YouTube',
        videoTitle: 'Dynamic Programming - Learn to Solve Algorithmic Problems',
      }),
    });
    expect(ytTutorial.classification).toBe('ON_TASK');

    const github = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      context: makeCtx({
        url: 'https://github.com/neetcode-gh/leetcode/blob/main/dp/0322-coin-change.py',
        domain: 'github.com',
        pageTitle: 'leetcode/dp/0322-coin-change.py at main',
        repoName: 'neetcode-gh/leetcode',
      }),
    });
    expect(github.classification).toBe('ON_TASK');
  });

  it('allows unlisted reasonable domains like Stack Overflow, Google Search, and docs without false alarms', () => {
    const stackOverflow = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: ['leetcode.com'],
      context: makeCtx({
        url: 'https://stackoverflow.com/questions/12345/python-recursion-limit',
        domain: 'stackoverflow.com',
        pageTitle: 'python - RecursionError maximum recursion depth exceeded - Stack Overflow',
      }),
    });
    expect(['ON_TASK', 'POTENTIALLY_RELEVANT']).toContain(stackOverflow.classification);

    const googleSearch = classifyBrowsingIntent({
      intention: 'Learn React and build a small project',
      websites: ['react.dev'],
      context: makeCtx({
        url: 'https://www.google.com/search?q=react+useeffect+cleanup',
        domain: 'google.com',
        pageTitle: 'react useeffect cleanup - Google Search',
      }),
    });
    expect(['ON_TASK', 'POTENTIALLY_RELEVANT']).toContain(googleSearch.classification);

    const unlistedSite = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      context: makeCtx({
        url: 'https://www.espn.com/soccer/scoreboard',
        domain: 'espn.com',
        pageTitle: 'Live Football Scores & News - ESPN',
      }),
    });
    expect(['POSSIBLE_DISTRACTION', 'STRONG_DISTRACTION']).toContain(
      unlistedSite.classification
    );
  });

  it('flags off-topic YouTube videos even when youtube.com is listed and without explicit gaming keywords', () => {
    const offTopicVideo = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      context: makeCtx({
        url: 'https://www.youtube.com/watch?v=cook123',
        domain: 'youtube.com',
        siteSection: 'watch',
        pageTitle: '10-Minute Crispy Pasta Recipe - YouTube',
        videoTitle: '10-Minute Crispy Pasta Recipe',
      }),
    });
    expect(['POSSIBLE_DISTRACTION', 'STRONG_DISTRACTION']).toContain(
      offTopicVideo.classification
    );

    const ytFeed = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      context: makeCtx({
        url: 'https://www.youtube.com/',
        domain: 'youtube.com',
        siteSection: 'feed',
        pageTitle: 'YouTube',
      }),
    });
    expect(['POSSIBLE_DISTRACTION', 'STRONG_DISTRACTION']).toContain(
      ytFeed.classification
    );
  });

  it('flags distracting content even on user-listed domains like YouTube gaming or Shorts', () => {
    const ytGaming = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      context: makeCtx({
        url: 'https://www.youtube.com/watch?v=xyz',
        domain: 'youtube.com',
        pageTitle: 'INSANE Valorant Funny Moments & Gameplay Highlights - YouTube',
        videoTitle: 'INSANE Valorant Funny Moments & Gameplay Highlights',
      }),
    });
    expect(['POSSIBLE_DISTRACTION', 'STRONG_DISTRACTION']).toContain(
      ytGaming.classification
    );

    const ytShorts = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      context: makeCtx({
        url: 'https://www.youtube.com/shorts/99999',
        domain: 'youtube.com',
        pageTitle: 'YouTube Shorts',
        siteSection: 'shorts',
      }),
    });
    expect(['POSSIBLE_DISTRACTION', 'STRONG_DISTRACTION']).toContain(
      ytShorts.classification
    );

    const igReels = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      context: makeCtx({
        url: 'https://www.instagram.com/reels/',
        domain: 'instagram.com',
        pageTitle: 'Instagram Reels',
      }),
    });
    expect(igReels.classification).toBe('STRONG_DISTRACTION');

    const celebNews = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      context: makeCtx({
        url: 'https://www.tmz.com/2026/12/celebrity-gossip-drama',
        domain: 'tmz.com',
        pageTitle: 'Celebrity Gossip and Red Carpet Drama',
      }),
    });
    expect(celebNews.classification).toBe('STRONG_DISTRACTION');
  });

  it('respects user "This is actually relevant" overrides and updated intentions', () => {
    const overridden = classifyBrowsingIntent({
      intention: DP_INTENTION,
      websites: DP_WEBSITES,
      relevantOverrides: [
        {
          domain: 'reddit.com',
          urlPrefix: 'https://www.reddit.com/r/csMajors',
          addedAt: 1000,
        },
      ],
      context: makeCtx({
        url: 'https://www.reddit.com/r/csMajors/comments/abc',
        domain: 'reddit.com',
        subreddit: 'csMajors',
        pageTitle: 'Interview prep thread',
      }),
    });
    expect(overridden.classification).toBe('ON_TASK');
    expect(overridden.confidence).toBe('high');

    const afterIntentionChange = classifyBrowsingIntent({
      intention: 'Learn React hooks and TypeScript',
      websites: ['react.dev'],
      context: makeCtx({
        url: 'https://www.youtube.com/watch?v=react123',
        domain: 'youtube.com',
        pageTitle: 'React Hooks Full Tutorial - YouTube',
        videoTitle: 'React Hooks Full Tutorial',
      }),
    });
    expect(afterIntentionChange.classification).toBe('ON_TASK');
  });
});
