import type {
  ConfidenceLevel,
  FocusRelevantOverride,
  IntentClassification,
  IntentMatchResult,
  PageContextSnapshot,
} from './types';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'for', 'with', 'about', 'into', 'from',
  'to', 'of', 'in', 'on', 'at', 'by', 'as', 'is', 'are', 'be', 'this', 'that',
  'my', 'your', 'our', 'i', 'me', 'we', 'you', 'they', 'it', 'do', 'make',
  'learn', 'understand', 'study', 'complete', 'finish', 'work', 'build', 'small',
  'project', 'task', 'session', 'problems', 'problem', 'prepare', 'exam',
  'examination', 'research', 'read', 'watch', 'practice', 'solve', 'debug',
  'application', 'app', 'some', 'three', 'two', 'one', 'new', 'using',
]);

const CONCEPT_SYNONYMS: Record<string, string[]> = {
  dp: ['dynamic', 'programming', 'memoization', 'tabulation', 'knapsack', 'subsequence', 'leetcode'],
  dynamic: ['dp', 'memoization', 'tabulation', 'algorithms', 'leetcode'],
  programming: ['coding', 'algorithm', 'algorithms', 'code', 'developer', 'tutorial'],
  leetcode: ['algorithm', 'algorithms', 'data', 'structures', 'coding', 'problem', 'solution', 'neetcode'],
  dsa: ['algorithms', 'data', 'structures', 'tree', 'graph', 'binary', 'leetcode', 'codeforces'],
  react: ['reactjs', 'jsx', 'hooks', 'usestate', 'useeffect', 'component', 'components', 'typescript', 'vite', 'frontend'],
  mern: ['mongodb', 'express', 'react', 'node', 'nodejs', 'mongoose', 'javascript', 'typescript', 'api', 'fullstack'],
  node: ['nodejs', 'express', 'javascript', 'typescript', 'backend', 'npm'],
  os: ['operating', 'system', 'systems', 'process', 'thread', 'threads', 'deadlock', 'scheduling', 'paging', 'mutex', 'semaphore'],
  operating: ['os', 'kernel', 'process', 'thread', 'memory', 'scheduling', 'virtual'],
  gsoc: ['google', 'summer', 'code', 'open', 'source', 'organization', 'organizations', 'github', 'contributing', 'repository'],
  python: ['django', 'flask', 'fastapi', 'pandas', 'numpy', 'pip', 'pytest'],
  sql: ['database', 'postgres', 'postgresql', 'mysql', 'query', 'joins', 'index'],
  ml: ['machine', 'learning', 'neural', 'pytorch', 'tensorflow', 'model', 'ai'],
};

const REFERENCE_DOMAINS = [
  'stackoverflow.com',
  'stackexchange.com',
  'github.com',
  'gitlab.com',
  'developer.mozilla.org',
  'docs.python.org',
  'react.dev',
  'nodejs.org',
  'typescriptlang.org',
  'cp-algorithms.com',
  'geeksforgeeks.org',
  'leetcode.com',
  'neetcode.io',
  'codeforces.com',
  'atcoder.jp',
  'arxiv.org',
  'scholar.google.com',
  'wikipedia.org',
  'notion.so',
  'docs.google.com',
  'overleaf.com',
  'w3schools.com',
  'devdocs.io',
];

const HIGH_DISTRACTION_DOMAINS = [
  'instagram.com',
  'tiktok.com',
  'facebook.com',
  'threads.net',
  '9gag.com',
  'buzzfeed.com',
  'tmz.com',
  'netflix.com',
  'twitch.tv',
  'pinterest.com',
];

const DISTRACTION_CONTENT_CUES = [
  'reels',
  'shorts',
  'gaming',
  'gameplay',
  'valorant',
  'minecraft',
  'fortnite',
  'prank',
  'celebrity',
  'gossip',
  'drama',
  'funny moments',
  'memes',
  'meme',
  'highlights',
  'trailer',
  'reaction',
  'reacts to',
  'vlog',
  'unboxing',
  'roast',
  'asmr',
  'standup',
  'comedy',
  'twitch clips',
  'nba',
  'fifa',
  'nfl',
  'cricket highlights',
];

const EDUCATIONAL_CONTENT_CUES = [
  'tutorial',
  'lecture',
  'course',
  'explained',
  'walkthrough',
  'documentation',
  'docs',
  'guide',
  'algorithm',
  'solution',
  'debugging',
  'error',
  'issue',
  'pull request',
  'implementation',
  'notes',
  'paper',
  'stanford',
  'mit',
  'freecodecamp',
];

const DISTRACTION_SUBREDDITS = new Set([
  'memes',
  'dankmemes',
  'funny',
  'gaming',
  'videos',
  'aww',
  'pics',
  'mildlyinfuriating',
  'popculturechat',
  'entertainment',
  'shitposting',
  'casualuk',
  'askreddit',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s/-]+/g, ' ')
    .split(/[\s/-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

export function extractIntentKeywords(intention: string): {
  coreKeywords: string[];
  expandedKeywords: string[];
} {
  const rawTokens = tokenize(intention);
  const coreSet = new Set<string>();
  const expandedSet = new Set<string>();

  for (const token of rawTokens) {
    if (STOP_WORDS.has(token)) continue;
    coreSet.add(token);
    expandedSet.add(token);
    const syns = CONCEPT_SYNONYMS[token];
    if (syns) {
      for (const s of syns) expandedSet.add(s);
    }
  }

  return {
    coreKeywords: Array.from(coreSet),
    expandedKeywords: Array.from(expandedSet),
  };
}

function domainMatchesRule(domain: string, rule: string): boolean {
  const cleanDomain = domain.toLowerCase().replace(/^www\./, '');
  const cleanRule = rule.toLowerCase().replace(/^www\./, '').split('/')[0];
  return cleanDomain === cleanRule || cleanDomain.endsWith(`.${cleanRule}`);
}

function websiteRuleMatches(url: string, domain: string, rule: string): boolean {
  const [ruleHost, ...pathParts] = rule.toLowerCase().replace(/^www\./, '').split('/');
  if (!domainMatchesRule(domain, ruleHost)) return false;
  if (pathParts.length === 0) return true;
  const prefix = `/${pathParts.join('/')}`;
  try {
    return new URL(url).pathname.toLowerCase().startsWith(prefix);
  } catch {
    return false;
  }
}

export interface IntentClassifierInput {
  intention: string;
  websites: string[];
  relevantOverrides?: FocusRelevantOverride[];
  context: PageContextSnapshot;
}

export function classifyBrowsingIntent(
  input: IntentClassifierInput
): IntentMatchResult {
  const { intention, websites, relevantOverrides = [], context } = input;
  const domain = context.domain.toLowerCase().replace(/^www\./, '');

  // 1. User explicit "This is actually relevant" override
  const matchedOverride = relevantOverrides.find((ov) => {
    if (!domainMatchesRule(domain, ov.domain)) return false;
    if (ov.urlPrefix) {
      return context.url.startsWith(ov.urlPrefix);
    }
    return true;
  });

  if (matchedOverride) {
    return {
      score: 92,
      classification: 'ON_TASK',
      explanation: 'Marked relevant by you during this session.',
      confidence: 'high',
      matchedKeywords: [],
    };
  }

  // 2. Neutral / browser internal pages
  if (!domain || !context.url.startsWith('http')) {
    return {
      score: 50,
      classification: 'UNKNOWN',
      explanation: 'Browser utility page.',
      confidence: 'low',
      matchedKeywords: [],
    };
  }

  // 3. Build searchable context string from page metadata
  let searchQueryText = '';
  try {
    const parsedUrl = new URL(context.url);
    searchQueryText =
      parsedUrl.searchParams.get('search_query') ??
      parsedUrl.searchParams.get('q') ??
      '';
  } catch {
    searchQueryText = '';
  }

  const contextParts = [
    context.pageTitle,
    searchQueryText,
    context.videoTitle ?? '',
    context.videoDescription ?? '',
    context.repoName ?? '',
    context.issueOrPrTitle ?? '',
    context.subreddit ? `r/${context.subreddit}` : '',
    context.postTitle ?? '',
    context.metaDescription ?? '',
    ...context.headings,
  ];
  const fullContextText = contextParts.join(' ').toLowerCase();
  const contextTokens = new Set(tokenize(fullContextText));

  const { coreKeywords, expandedKeywords } = extractIntentKeywords(intention);

  const matchedCore: string[] = [];
  const matchedExpanded: string[] = [];

  for (const kw of coreKeywords) {
    if (contextTokens.has(kw) || fullContextText.includes(kw)) {
      matchedCore.push(kw);
    }
  }
  for (const kw of expandedKeywords) {
    if (
      !matchedCore.includes(kw) &&
      (contextTokens.has(kw) || fullContextText.includes(kw))
    ) {
      matchedExpanded.push(kw);
    }
  }

  const matchedKeywords = Array.from(new Set([...matchedCore, ...matchedExpanded]));

  const isUserListedSite = websites.some((rule) =>
    websiteRuleMatches(context.url, domain, rule)
  );
  const isReferenceSite = REFERENCE_DOMAINS.some((ref) =>
    domainMatchesRule(domain, ref)
  );
  const isSearchEngine =
    (domainMatchesRule(domain, 'google.com') && context.url.includes('/search')) ||
    domainMatchesRule(domain, 'duckduckgo.com') ||
    domainMatchesRule(domain, 'bing.com') ||
    domainMatchesRule(domain, 'perplexity.ai');

  const isHighDistractionDomain = HIGH_DISTRACTION_DOMAINS.some((d) =>
    domainMatchesRule(domain, d)
  );

  const isYouTube =
    domainMatchesRule(domain, 'youtube.com') ||
    domainMatchesRule(domain, 'youtu.be');
  const isYouTubeShorts =
    isYouTube && context.url.toLowerCase().includes('/shorts');
  const isYouTubeWatch =
    isYouTube &&
    (context.url.toLowerCase().includes('/watch') ||
      domainMatchesRule(domain, 'youtu.be') ||
      Boolean(context.videoTitle && context.siteSection === 'watch'));
  const isYouTubeSearch =
    isYouTube && context.url.toLowerCase().includes('/results');
  const isYouTubeHomeFeed =
    isYouTube &&
    !isYouTubeShorts &&
    !isYouTubeWatch &&
    !isYouTubeSearch &&
    (() => {
      try {
        const path = new URL(context.url).pathname;
        return path === '/' || path.startsWith('/feed');
      } catch {
        return false;
      }
    })();

  const isVideoPlatform =
    isYouTube ||
    domainMatchesRule(domain, 'vimeo.com') ||
    domainMatchesRule(domain, 'twitch.tv');

  const isReddit = domainMatchesRule(domain, 'reddit.com');
  const isDistractionSubreddit =
    isReddit &&
    Boolean(
      context.subreddit &&
        DISTRACTION_SUBREDDITS.has(context.subreddit.toLowerCase())
    );

  const distractionCueHits = DISTRACTION_CONTENT_CUES.filter((cue) =>
    fullContextText.includes(cue)
  );
  const educationalCueHits = EDUCATIONAL_CONTENT_CUES.filter((cue) =>
    fullContextText.includes(cue)
  );

  // Start from neutral baseline 50
  let score = 50;
  const reasons: string[] = [];

  // For video platforms (like YouTube), only grant the user-listed site bonus
  // if the page isn't an unrelated video/feed/Shorts.
  const grantUserSiteBonus =
    isUserListedSite &&
    (!isVideoPlatform ||
      matchedKeywords.length > 0 ||
      (isYouTubeSearch && matchedKeywords.length > 0));

  if (grantUserSiteBonus) {
    score += 22;
    reasons.push(`${domain} is in your session sites`);
  }

  if (isReferenceSite) {
    score += 18;
    reasons.push('developer/reference domain');
  }

  if (isSearchEngine) {
    score += 18;
    reasons.push('active web search');
  }

  // Keyword relevance contribution
  const coreBoost = Math.min(35, matchedCore.length * 16);
  const expandedBoost = Math.min(20, matchedExpanded.length * 7);
  if (coreBoost + expandedBoost > 0) {
    score += coreBoost + expandedBoost;
    reasons.push(`matches "${matchedKeywords.slice(0, 3).join(', ')}"`);
  }

  if (educationalCueHits.length > 0 && matchedKeywords.length > 0) {
    score += Math.min(12, educationalCueHits.length * 6);
  }

  // Distraction penalties
  if (isYouTubeShorts) {
    score -= 42;
    reasons.push('YouTube Shorts feed');
  } else if (isYouTubeHomeFeed && matchedKeywords.length === 0) {
    score -= 20;
    reasons.push('YouTube browse feed has no task context');
  } else if (isYouTubeWatch && matchedKeywords.length === 0) {
    score -= 18;
    const label = context.videoTitle
      ? `Video "${context.videoTitle.slice(0, 60)}"`
      : 'This YouTube video';
    reasons.push(`${label} does not appear related to your intention`);
  }

  if (isHighDistractionDomain && !isUserListedSite && matchedCore.length === 0) {
    score -= 36;
    reasons.push(`${domain} is typically an off-task entertainment/social feed`);
  }

  if (isDistractionSubreddit && matchedCore.length === 0) {
    score -= 32;
    reasons.push(`r/${context.subreddit} looks off-topic`);
  }

  if (distractionCueHits.length > 0) {
    const penalty = matchedCore.length === 0 ? 34 : 18;
    score -= penalty;
    reasons.push(`page context suggests entertainment (${distractionCueHits[0]})`);
  }

  // Flag unlisted, non-reference websites that do not match the stated intention
  if (
    !isUserListedSite &&
    !isReferenceSite &&
    !isSearchEngine &&
    !isHighDistractionDomain &&
    matchedKeywords.length === 0
  ) {
    if (websites.length > 0) {
      score -= 20;
      reasons.push(`${domain} is not in your planned session websites`);
    } else {
      score -= 14;
      reasons.push(`${domain} does not match keywords from your intention`);
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let classification: IntentClassification;
  let confidence: ConfidenceLevel;

  if (score >= 72) {
    classification = 'ON_TASK';
    confidence = matchedCore.length > 0 || grantUserSiteBonus ? 'high' : 'medium';
  } else if (score >= 54) {
    classification = 'POTENTIALLY_RELEVANT';
    confidence =
      isReferenceSite || isSearchEngine || matchedKeywords.length > 0
        ? 'medium'
        : 'low';
  } else if (score >= 42) {
    classification = 'UNKNOWN';
    confidence = 'low';
  } else if (score >= 25) {
    classification = 'POSSIBLE_DISTRACTION';
    confidence =
      distractionCueHits.length > 0 ||
      isHighDistractionDomain ||
      !isUserListedSite ||
      isYouTubeWatch
        ? 'medium'
        : 'low';
  } else {
    classification = 'STRONG_DISTRACTION';
    confidence = 'high';
  }

  const explanation =
    reasons.length > 0
      ? capitalize(reasons.slice(0, 2).join('; ')) + '.'
      : 'No strong relevance or distraction signals detected.';

  return {
    score,
    classification,
    explanation,
    confidence,
    matchedKeywords,
  };
}

function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}
