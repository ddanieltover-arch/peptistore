import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: 'server/.env', override: false });

import { staticSeoRoutes } from '../src/lib/seo';
import {
  buildGroundedDraft,
  generateFeaturedBlogImage,
  runBlogQualityGates,
  type BlogDraft,
  type TopicItem,
} from './blog-engine-lib';

const DRY_RUN = process.argv.includes('--dry-run');
const TEST_GATES = process.argv.includes('--test-gates');
const countArg = process.argv.find((a) => a.startsWith('--count='));
const requestedCount = countArg ? Math.max(1, Number(countArg.split('=')[1]) || 1) : 1;

async function runGateSelfTests(validInternalPaths: Set<string>, vettedOutboundUrls: Set<string>) {
  const sampleTopic: TopicItem = {
    id: 'test-topic',
    keyword: 'retatrutide uk',
    secondaryKeywords: [],
    intent: 'commercial',
    contentType: 'buying-guide',
    workingTitle: 'Retatrutide UK: Laboratory Buying Guide',
    slug: 'test-gate-post',
    angle: 'test',
    questionsToAnswer: ['How can UK labs order Retatrutide?'],
    targetPage: '/product/retatrutide',
    priority: 1,
    status: 'scheduled',
  };

  const img = await generateFeaturedBlogImage('test-gate-fixture', 'Test Gate Fixture');
  const facts = JSON.parse(readFileSync('seo/facts.json', 'utf8'));
  const baseValid = buildGroundedDraft(
    sampleTopic,
    facts,
    [
      { to: '/shop', anchor: 'peptides uk' },
      { to: '/coas', anchor: 'tested peptides uk' },
      { to: '/product/retatrutide', anchor: 'buy retatrutide uk' },
      { to: '/peptide-guide', anchor: 'peptide guide' },
      { to: '/shipping', anchor: 'research peptide shipping uk' },
      { to: '/contact', anchor: 'oxford peptides' },
      { to: '/peptide-calculator', anchor: 'peptide calculator uk' },
      { to: '/peptide-information', anchor: 'custom peptide synthesis uk' },
      { to: '/categories', anchor: 'uk research peptides' },
      { to: '/', anchor: 'research peptides uk' },
    ],
    [
      { url: 'https://pubchem.ncbi.nlm.nih.gov/', anchor: 'NCBI PubChem compound database' },
      { url: 'https://www.hse.gov.uk/coshh/', anchor: 'UK HSE COSHH laboratory safety guidance' },
    ],
    img.publicPath,
  );

  const ctx = {
    topic: sampleTopic,
    existingSlugs: new Set(['already-published-slug']),
    existingKeywordIntents: new Set<string>(),
    validInternalPaths,
    vettedOutboundUrls,
    minWords: 1200,
    maxWords: 2000,
  };

  const cases: Array<{ name: string; draft: BlogDraft; expectPass: boolean }> = [
    { name: 'Valid grounded post', draft: baseValid, expectPass: true },
    {
      name: 'Medical/dosing claim (must quarantine)',
      draft: { ...baseValid, bodyMarkdown: baseValid.bodyMarkdown + '\nInject 5mg daily to cure obesity in patients.' },
      expectPass: false,
    },
    {
      name: 'Unverified statistic / claimsToVerify (must quarantine)',
      draft: { ...baseValid, claimsToVerify: ['95% of users saw results in 2 weeks'] },
      expectPass: false,
    },
    {
      name: 'Broken internal link + unvetted outbound (must quarantine)',
      draft: {
        ...baseValid,
        internalLinks: [...baseValid.internalLinks, { to: '/product/does-not-exist-999', anchor: 'broken' }],
        outboundSources: [{ url: 'http://spam-competitor.invalid', anchor: 'bad' }],
      },
      expectPass: false,
    },
    {
      name: 'Duplicate slug (must quarantine)',
      draft: { ...baseValid, slug: 'already-published-slug' },
      expectPass: false,
    },
  ];

  const results = cases.map((c) => {
    const res = runBlogQualityGates(c.draft, ctx);
    const ok = res.passed === c.expectPass;
    return { case: c.name, passedGates: res.passed, expected: c.expectPass, ok, reasons: res.reasons.slice(0, 2) };
  });

  console.log(JSON.stringify({ gateTests: results }, null, 2));
  if (results.some((r) => !r.ok)) {
    console.error('[blog:check] One or more gate self-tests failed!');
    process.exit(1);
  }
}

async function publishToSupabase(draft: BlogDraft) {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '').trim();
  if (!url || !key) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY for publishing.');
  }

  const res = await fetch(`${url}/rest/v1/blog_posts`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      slug: draft.slug,
      title: draft.title,
      content: draft.bodyMarkdown,
      image_url: draft.featuredImagePath,
    }),
  });
  if (!res.ok) {
    throw new Error(`Supabase blog_posts insert failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  }
  return res.json();
}

async function main() {
  const config = JSON.parse(readFileSync('seo/blog.config.json', 'utf8'));
  const killSwitchOff =
    process.env.BLOG_AUTOMATION_ENABLED === 'false' || config.enabled === false;

  const linkPlan = existsSync('seo/link-plan.json')
    ? JSON.parse(readFileSync('seo/link-plan.json', 'utf8'))
    : { pages: {} };
  const validInternalPaths = new Set<string>([
    ...staticSeoRoutes.filter((r) => r.index).map((r) => r.path),
    ...Object.keys(linkPlan.pages || {}),
  ]);

  const outboundRegistry = JSON.parse(readFileSync('seo/outbound-sources.json', 'utf8')) as {
    sources: Array<{ url: string; anchors: string[] }>;
  };
  const vettedOutboundUrls = new Set(outboundRegistry.sources.map((s) => s.url));

  if (TEST_GATES) {
    await runGateSelfTests(validInternalPaths, vettedOutboundUrls);
    return;
  }

  if (killSwitchOff && !DRY_RUN) {
    console.log('[blog:run] Kill switch active (BLOG_AUTOMATION_ENABLED=false or enabled=false). Skipping.');
    return;
  }

  if (!existsSync('seo/topic-queue.json')) {
    throw new Error('Missing seo/topic-queue.json. Run npm run blog:plan first.');
  }

  const queue = JSON.parse(readFileSync('seo/topic-queue.json', 'utf8')) as {
    topics: TopicItem[];
  };
  const facts = JSON.parse(readFileSync('seo/facts.json', 'utf8'));
  const keywords = JSON.parse(readFileSync('seo/keywords.json', 'utf8')) as {
    keywords: Array<{ keyword: string; target: string }>;
  };

  const existingSlugs = new Set(
    queue.topics.filter((t) => t.status === 'published').map((t) => t.slug),
  );
  const existingKeywordIntents = new Set(
    queue.topics
      .filter((t) => t.status === 'published')
      .map((t) => `${t.keyword.toLowerCase()}::${t.intent}`),
  );

  const candidates = queue.topics.filter((t) => t.status === 'scheduled' || t.status === 'queued');
  const limit = DRY_RUN ? requestedCount : Math.min(requestedCount, config.maxPostsPerRun || 1);
  const summary: Array<Record<string, unknown>> = [];

  for (const topic of candidates) {
    if (summary.filter((s) => s.status === 'published' || s.status === 'dry-run-pass').length >= limit) {
      break;
    }

    const internalLinks = [
      { to: '/shop', anchor: 'peptides uk' },
      { to: '/categories', anchor: 'uk research peptides' },
      { to: '/coas', anchor: 'tested peptides uk' },
      { to: topic.targetPage, anchor: topic.keyword },
      { to: '/peptide-guide', anchor: 'peptide guide' },
      { to: '/peptide-information', anchor: 'custom peptide synthesis uk' },
      { to: '/contact', anchor: 'oxford peptides' },
      { to: '/peptide-calculator', anchor: 'peptide calculator uk' },
      { to: '/shipping', anchor: 'research peptide shipping uk' },
      { to: '/', anchor: 'research peptides uk' },
    ].filter((l, idx, all) => validInternalPaths.has(l.to) && all.findIndex((x) => x.to === l.to) === idx);

    // Ensure targetPage is always in validInternalPaths
    const fallbackKw = keywords.keywords.find((k) => k.target === topic.targetPage);
    if (fallbackKw && !internalLinks.some((l) => l.to === fallbackKw.target) && validInternalPaths.has(fallbackKw.target)) {
      internalLinks.unshift({ to: fallbackKw.target, anchor: fallbackKw.keyword });
    }

    const outboundSources = outboundRegistry.sources.slice(0, 3).map((s) => ({
      url: s.url,
      anchor: s.anchors[0],
    }));

    const img = await generateFeaturedBlogImage(topic.slug, topic.workingTitle);
    const draft = buildGroundedDraft(topic, facts, internalLinks, outboundSources, img.publicPath);

    const gate = runBlogQualityGates(draft, {
      topic,
      existingSlugs,
      existingKeywordIntents,
      validInternalPaths,
      vettedOutboundUrls,
      minWords: config.minWords || 1200,
      maxWords: config.maxWords || 2000,
    });

    if (!gate.passed) {
      topic.status = 'quarantined';
      topic.quarantineReasons = gate.reasons;
      summary.push({ slug: topic.slug, status: 'quarantined', reasons: gate.reasons });
      continue;
    }

    if (DRY_RUN || config.requireApproval) {
      summary.push({
        slug: draft.slug,
        title: draft.title,
        status: DRY_RUN ? 'dry-run-pass' : 'awaiting-approval',
        wordCount: gate.wordCount,
        image: `${img.publicPath} (${img.bytes} bytes)`,
        faqCount: draft.faq.length,
        internalLinks: draft.internalLinks.length,
        outboundLinks: draft.outboundSources.length,
      });
      continue;
    }

    await publishToSupabase(draft);
    topic.status = 'published';
    topic.wordCount = gate.wordCount;
    topic.imageUrl = img.publicPath;
    topic.url = `/blog/${draft.slug}`;
    existingSlugs.add(draft.slug);
    existingKeywordIntents.add(`${topic.keyword.toLowerCase()}::${topic.intent}`);
    summary.push({ slug: draft.slug, status: 'published', wordCount: gate.wordCount, url: topic.url });
  }

  if (!DRY_RUN) {
    writeFileSync('seo/topic-queue.json', JSON.stringify(queue, null, 2) + '\n', 'utf8');
  }

  console.log(JSON.stringify({ dryRun: DRY_RUN, results: summary }, null, 2));
}

main().catch((err) => {
  console.error('[blog:run] Failed:', err);
  process.exit(1);
});
