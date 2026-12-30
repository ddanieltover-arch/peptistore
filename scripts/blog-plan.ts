import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: 'server/.env', override: false });

import { DEFAULT_SITE_URL, slugify } from '../src/lib/seo';
import type { TopicItem } from './blog-engine-lib';

type KeywordEntry = {
  keyword: string;
  variants?: string[];
  priority: number;
  intent: 'commercial' | 'transactional' | 'informational' | 'navigational';
  target: string;
};

type BlogConfig = {
  enabled: boolean;
  requireApproval: boolean;
  postsPerWeek: number;
  publishDays: string[];
  publishTime: string;
  timezone: string;
  weeklyMix: string[];
};

const DAY_INDEX: Record<string, number> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

function nextPublishSlots(count: number, publishDays: string[], publishTime: string): Array<{ week: number; iso: string; day: string }> {
  const targetDays = new Set(publishDays.map((d) => DAY_INDEX[d] ?? 1));
  const slots: Array<{ week: number; iso: string; day: string }> = [];
  const cursor = new Date();
  cursor.setUTCHours(0, 0, 0, 0);
  cursor.setUTCDate(cursor.getUTCDate() + 1); // start tomorrow

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  while (slots.length < count) {
    if (targetDays.has(cursor.getUTCDay())) {
      const yyyy = cursor.getUTCFullYear();
      const mm = String(cursor.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(cursor.getUTCDate()).padStart(2, '0');
      const week = Math.floor(slots.length / Math.max(1, publishDays.length)) + 1;
      slots.push({
        week,
        iso: `${yyyy}-${mm}-${dd}T${publishTime}:00Z`,
        day: dayNames[cursor.getUTCDay()],
      });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return slots;
}

function formatTitleKeyword(kw: string): string {
  const acronymMap: Record<string, string> = {
    uk: 'UK',
    coa: 'COA',
    coas: 'COAs',
    faq: 'FAQ',
    ghk: 'GHK',
    cu: 'Cu',
    ghkcu: 'GHK-Cu',
    ahk: 'AHK',
    mots: 'MOTS',
    c: 'C',
    bpc: 'BPC',
    tb: 'TB',
    tb500: 'TB-500',
    bpc157: 'BPC-157',
    igf: 'IGF',
    lr3: 'LR3',
    des: 'DES',
    hgh: 'HGH',
    ghrp: 'GHRP',
    ghrp6: 'GHRP-6',
    cjc: 'CJC',
    dac: 'DAC',
    dsip: 'DSIP',
    nad: 'NAD+',
    kpv: 'KPV',
    epo: 'EPO',
    pt: 'PT',
    pt141: 'PT-141',
    aod: 'AOD',
    aod9604: 'AOD-9604',
    mgf: 'MGF',
    peg: 'PEG',
    ace: 'ACE',
    ara: 'ARA',
    pnc: 'PNC',
    foxo4: 'FOXO4',
    dri: 'DRI',
    pe: 'PE',
    p21: 'P21',
    '1mq': '1MQ',
  };
  return kw
    .split(/(\s+|-)/)
    .map((part) => {
      if (!part || /^\s+$/.test(part) || part === '-') return part;
      const lower = part.toLowerCase();
      if (acronymMap[lower]) return acronymMap[lower];
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join('');
}

function expandTopicsForKeyword(entry: KeywordEntry): TopicItem[] {
  const kw = entry.keyword.trim();
  const baseSlug = slugify(kw);
  const titleKw = formatTitleKeyword(kw);
  const variants = entry.variants || [];

  const angles: Array<{
    suffix: string;
    contentType: TopicItem['contentType'];
    intent: TopicItem['intent'];
    workingTitle: string;
    angle: string;
    questions: string[];
  }> = [
    {
      suffix: 'uk-buying-guide',
      contentType: 'buying-guide',
      intent: 'commercial',
      workingTitle: `${titleKw}: UK Laboratory Buying & COA Guide`,
      angle: 'Commercial procurement checklist, GBP variant pricing, bulk tiers, and UK dispatch.',
      questions: [
        `How can UK laboratories order ${kw} with COA verification?`,
        `What batch purity checks apply to ${kw}?`,
        `How long does tracked UK delivery take for ${kw}?`,
      ],
    },
    {
      suffix: 'storage-handling-explainer',
      contentType: 'how-to',
      intent: 'informational',
      workingTitle: `How UK Labs Store & Verify ${titleKw}`,
      angle: 'Lyophilized cold-storage fundamentals, HPLC/MS COA review, and reconstitution planning.',
      questions: [
        `How should ${kw} be stored in a UK laboratory?`,
        `How do researchers verify HPLC and Mass Spec data for ${kw}?`,
        `How do labs calculate dilution volumes for ${kw}?`,
      ],
    },
    {
      suffix: 'specifications-comparison',
      contentType: 'comparison',
      intent: 'informational',
      workingTitle: `${titleKw}: Specifications, Variants & Bulk Tiers`,
      angle: 'Comparing vial specifications, single vs blend listings, and institutional tier savings.',
      questions: [
        `Which ${kw} specification fits non-clinical lab workflows?`,
        `What is the difference between single vials and blends for ${kw}?`,
        `Can UK institutions order ${kw} in bulk?`,
      ],
    },
  ];

  return angles.map((a, idx) => ({
    id: `topic-${baseSlug}-${idx + 1}`,
    keyword: kw,
    secondaryKeywords: variants.slice(0, 3),
    intent: a.intent,
    contentType: a.contentType,
    workingTitle: a.workingTitle,
    slug: `${baseSlug}-${a.suffix}`.slice(0, 80),
    angle: a.angle,
    questionsToAnswer: a.questions,
    targetPage: entry.target,
    priority: entry.priority,
    status: 'queued',
    promotionChecklist: [
      'Verify live URL & Quick Answer block after deploy',
      'Share summary link in researcher newsletter',
      'Cross-link from related product & COA pages',
    ],
  }));
}

async function main() {
  const config = JSON.parse(readFileSync('seo/blog.config.json', 'utf8')) as BlogConfig;
  const kwRaw = readFileSync('seo/keywords.json', 'utf8');
  const kwRegistry = JSON.parse(kwRaw) as { mode: string; keywords: KeywordEntry[] };
  const keywordsHash = createHash('sha256').update(kwRaw).digest('hex');

  const existingQueue: { keywordsHash?: string; topics: TopicItem[] } = existsSync('seo/topic-queue.json')
    ? JSON.parse(readFileSync('seo/topic-queue.json', 'utf8'))
    : { topics: [] };

  const byId = new Map<string, TopicItem>();
  for (const t of existingQueue.topics || []) {
    byId.set(t.id, t);
  }

  const activeKeywords = new Set(kwRegistry.keywords.map((k) => k.keyword.trim().toLowerCase()));
  const addedIds: string[] = [];
  const archivedIds: string[] = [];

  // Archive unpublished topics whose keyword was removed (never touch published posts)
  for (const t of byId.values()) {
    if (!activeKeywords.has(t.keyword.toLowerCase()) && (t.status === 'queued' || t.status === 'scheduled')) {
      t.status = 'archived';
      archivedIds.push(t.id);
    }
  }

  // Expand all provided keywords into non-cannibalizing topic angles; append new ones without discarding old
  const sortedKeywords = [...kwRegistry.keywords].sort((a, b) => a.priority - b.priority);
  for (const entry of sortedKeywords) {
    const candidates = expandTopicsForKeyword(entry);
    for (const c of candidates) {
      if (!byId.has(c.id)) {
        byId.set(c.id, c);
        addedIds.push(c.id);
      }
    }
  }

  // Log keyword registry changes when hash changed
  if (existingQueue.keywordsHash !== keywordsHash) {
    const logLine = `[${new Date().toISOString()}] hash=${keywordsHash.slice(0, 12)} addedTopics=${addedIds.length} archivedTopics=${archivedIds.length}\n`;
    mkdirSync(dirname('seo/keyword-changes.log'), { recursive: true });
    appendFileSync('seo/keyword-changes.log', logLine, 'utf8');
  }

  // Schedule 12-week plan (36 slots) rotating Mon=buying-guide, Wed=how-to, Fri=comparison
  const allTopics = [...byId.values()];
  const schedulable = allTopics
    .filter((t) => t.status === 'queued' || t.status === 'scheduled')
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));

  const buyPool = schedulable.filter((t) => t.contentType === 'buying-guide');
  const howPool = schedulable.filter((t) => t.contentType === 'how-to');
  const cmpPool = schedulable.filter((t) => t.contentType === 'comparison');

  const slots = nextPublishSlots(12 * config.postsPerWeek, config.publishDays, config.publishTime);
  const usedInPlan = new Set<string>();
  const plannedEntries: Array<{
    week: number;
    day: string;
    publishAt: string;
    topicId: string;
    workingTitle: string;
    slug: string;
    keyword: string;
    contentType: string;
    targetPage: string;
    status: TopicItem['status'];
    url: string;
    promotionChecklist: string[];
  }> = [];

  const pickNext = (pool: TopicItem[]) => {
    for (const item of pool) {
      if (!usedInPlan.has(item.id)) return item;
    }
    for (const item of schedulable) {
      if (!usedInPlan.has(item.id)) return item;
    }
    return null;
  };

  slots.forEach((slot, idx) => {
    const mod = idx % 3;
    const picked = mod === 0 ? pickNext(buyPool) : mod === 1 ? pickNext(howPool) : pickNext(cmpPool);
    if (!picked) return;
    usedInPlan.add(picked.id);
    picked.status = 'scheduled';
    picked.week = slot.week;
    picked.publishAt = slot.iso;
    picked.url = `/blog/${picked.slug}`;
    plannedEntries.push({
      week: slot.week,
      day: slot.day,
      publishAt: slot.iso,
      topicId: picked.id,
      workingTitle: picked.workingTitle,
      slug: picked.slug,
      keyword: picked.keyword,
      contentType: picked.contentType,
      targetPage: picked.targetPage,
      status: picked.status,
      url: picked.url,
      promotionChecklist: picked.promotionChecklist || [],
    });
  });

  const publishedEntries = allTopics.filter((t) => t.status === 'published');
  const quarantinedEntries = allTopics.filter((t) => t.status === 'quarantined');

  const queueOutput = {
    mode: kwRegistry.mode,
    keywordsHash,
    lastPlannedAt: new Date().toISOString(),
    stats: {
      totalTopics: allTopics.length,
      scheduled12Weeks: plannedEntries.length,
      queuedBacklog: allTopics.filter((t) => t.status === 'queued').length,
      published: publishedEntries.length,
      quarantined: quarantinedEntries.length,
      archived: allTopics.filter((t) => t.status === 'archived').length,
    },
    topics: allTopics,
  };

  const calendarOutput = {
    generatedAt: new Date().toISOString(),
    siteUrl: DEFAULT_SITE_URL,
    config: {
      enabled: config.enabled,
      requireApproval: config.requireApproval,
      postsPerWeek: config.postsPerWeek,
      publishDays: config.publishDays,
      publishTime: config.publishTime,
      timezone: config.timezone,
    },
    stats: queueOutput.stats,
    next12Weeks: plannedEntries,
    published: publishedEntries,
    quarantined: quarantinedEntries,
  };

  writeFileSync('seo/topic-queue.json', JSON.stringify(queueOutput, null, 2) + '\n', 'utf8');
  writeFileSync('seo/content-calendar.json', JSON.stringify(calendarOutput, null, 2) + '\n', 'utf8');
  mkdirSync(dirname('src/data/blogCalendar.json'), { recursive: true });
  writeFileSync('src/data/blogCalendar.json', JSON.stringify(calendarOutput, null, 2) + '\n', 'utf8');

  // Human-readable CONTENT_CALENDAR.md for the Project Manager
  const mdLines = [
    '# Automated Content Calendar — Research Peptides UK (12-Week Plan)',
    '',
    `- **Cadence:** ${config.postsPerWeek} posts/week (${config.publishDays.join(', ')} at ${config.publishTime} ${config.timezone})`,
    `- **Publishing mode:** Automatic (\`requireApproval: ${config.requireApproval}\`, protected by 10 quality gates + kill switch)`,
    `- **Keyword mode:** \`${kwRegistry.mode}\` (\`seo/keywords.json\`)`,
    `- **Queue summary:** ${queueOutput.stats.scheduled12Weeks} scheduled (12 weeks) · ${queueOutput.stats.queuedBacklog} queued backlog · ${queueOutput.stats.published} published · ${queueOutput.stats.quarantined} quarantined`,
    '',
    '| Week | Publish Date (UTC) | Day | Type | Primary Keyword | Working Title | Target Page | Status |',
    '|---:|---|---|---|---|---|---|---|',
    ...plannedEntries.map(
      (e) =>
        `| W${e.week} | ${e.publishAt.slice(0, 10)} | ${e.day} | ${e.contentType} | ${e.keyword} | ${e.workingTitle} | \`${e.targetPage}\` | ${e.status} |`,
    ),
    '',
    '## Weekly PM Promotion Checklist (Per Post)',
    '- [ ] Confirm live URL, Quick Answer block, and FAQ schema after Vercel deploy',
    '- [ ] Share summary in the researcher newsletter',
    '- [ ] Verify internal links to the target product / COA library',
    '',
  ];
  writeFileSync('CONTENT_CALENDAR.md', mdLines.join('\n'), 'utf8');

  console.log(
    `[blog:plan] Planned ${plannedEntries.length} topics across 12 weeks (${queueOutput.stats.totalTopics} total in queue) hash=${keywordsHash.slice(0, 12)}.`,
  );
}

main().catch((err) => {
  console.error('[blog:plan] Failed:', err);
  process.exit(1);
});
