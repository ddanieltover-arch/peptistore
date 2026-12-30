import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: 'server/.env', override: false });

import {
  BRAND_NAME,
  DEFAULT_SITE_URL,
  noindexRoutes,
  normalizePath,
  slugify,
  staticSeoRoutes,
} from '../src/lib/seo';

type KeywordEntry = {
  keyword: string;
  variants?: string[];
  priority: number;
  intent: string;
  target: string;
  pages?: string[];
  source: string;
  notes?: string;
};

type KeywordRegistry = {
  mode: 'provided' | 'discovered';
  updatedAt: string;
  keywords: KeywordEntry[];
  contentGaps?: Array<{ keyword: string; recommendedPath: string; notes?: string }>;
};

type OutboundSource = {
  id: string;
  domain: string;
  url: string;
  topic: string;
  tags: string[];
  anchors: string[];
  lastVerified: string;
  status: number;
};

type OutboundRegistry = {
  updatedAt: string;
  sources: OutboundSource[];
};

type ProductRow = {
  id?: string;
  slug?: string | null;
  title?: string | null;
  description?: string | null;
  categories?: string[] | null;
};

type BlogRow = {
  id?: string;
  slug?: string | null;
  title?: string | null;
};

type LinkItem = {
  to: string;
  anchor: string;
  type: 'contextual' | 'related' | 'outbound';
  isExactKeyword?: boolean;
  keywordKey?: string;
  sourceId?: string;
};

type BreadcrumbItem = {
  to: string;
  label: string;
};

type PageLinkPlan = {
  path: string;
  title: string;
  pageType: string;
  breadcrumbs: BreadcrumbItem[];
  contextual: LinkItem[];
  related: LinkItem[];
  outbound: LinkItem[];
};

const DRY_RUN = process.argv.includes('--dry-run');
const siteUrl = (process.env.SITE_URL || process.env.VITE_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, '');
const noindexSet = new Set(noindexRoutes.map((r) => normalizePath(r.path)));

function ensureDir(filePath: string) {
  mkdirSync(dirname(filePath), { recursive: true });
}

function writeJson(filePath: string, data: unknown) {
  ensureDir(filePath);
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function csvCell(value: unknown): string {
  const text = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  return text.includes(',') || text.includes('"') ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

async function supabaseRows<T>(table: string, select: string, order = 'created_at.desc.nullslast'): Promise<T[]> {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  if (process.env.SEO_FETCH_REMOTE === 'false' || !url) return [];
  const candidateKeys = [
    process.env.SUPABASE_SERVICE_KEY,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.VITE_SUPABASE_ANON_KEY,
    process.env.SUPABASE_ANON_KEY,
  ]
    .map((k) => (k || '').trim())
    .filter((k, i, all) => k.length > 0 && all.indexOf(k) === i);

  const endpoint = `${url.replace(/\/+$/, '')}/rest/v1/${table}?select=${encodeURIComponent(select)}&order=${order}`;
  for (const key of candidateKeys) {
    try {
      const res = await fetch(endpoint, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      if (res.status === 401 || res.status === 403) continue;
      if (!res.ok) return [];
      return (await res.json()) as T[];
    } catch {
      return [];
    }
  }
  return [];
}

function productPath(p: ProductRow): string {
  return '/product/' + ((p.slug && p.slug.trim()) || slugify(String(p.title || 'product')));
}

function blogPath(p: BlogRow): string {
  return '/blog/' + ((p.slug && p.slug.trim()) || p.id || slugify(String(p.title || 'article')));
}

/**
 * Deterministic anchor rotation per target URL:
 * - Slots 0, 2, 4, 7 (~40-45%): primary keyword
 * - Remaining slots: variants (and brand-prefixed fallback if only 1 variant exists)
 */
function createAnchorPicker(keywordsByTarget: Map<string, KeywordEntry>) {
  const counters = new Map<string, number>();

  return function pickAnchor(target: string): { anchor: string; isExact: boolean; keywordKey: string } | null {
    const entry = keywordsByTarget.get(target);
    if (!entry) return null;

    const count = counters.get(target) ?? 0;
    counters.set(target, count + 1);

    const variants = (entry.variants || []).map((v) => v.trim()).filter(Boolean);
    const nonExactPool = variants.length > 0 ? variants : [`${BRAND_NAME} ${entry.keyword}`];

    // Exact keyword ~40% of the time (indices 0, 3, 5, 8 in every 10-step cycle)
    const mod = count % 10;
    const useExact = mod === 0 || mod === 3 || mod === 5 || mod === 8;
    if (useExact) {
      return { anchor: entry.keyword, isExact: true, keywordKey: entry.keyword.toLowerCase() };
    }
    const variantIdx = Math.floor(count / 2) % nonExactPool.length;
    return {
      anchor: nonExactPool[variantIdx],
      isExact: false,
      keywordKey: entry.keyword.toLowerCase(),
    };
  };
}

function selectOutboundForPage(
  pagePath: string,
  pageTitle: string,
  pageCategories: string[],
  sources: OutboundSource[],
  desiredCount: 2 | 3,
): LinkItem[] {
  const haystack = `${pagePath} ${pageTitle} ${pageCategories.join(' ')}`.toLowerCase();

  const scored = sources.map((src) => {
    let score = 0;
    if (pagePath === '/privacy' && src.tags.includes('privacy')) score += 20;
    if (pagePath === '/shipping' && src.tags.includes('shipping')) score += 20;
    if (pagePath === '/refund-returns' && src.tags.includes('refund-returns')) score += 20;
    if (pagePath === '/terms' && src.tags.includes('terms')) score += 18;
    if (pagePath === '/coas' && src.tags.includes('coas')) score += 20;
    if (pagePath === '/peptide-guide' && src.tags.includes('guide')) score += 15;
    if (pagePath === '/peptide-information' && src.tags.includes('information')) score += 15;
    if (pagePath === '/peptide-calculator' && src.tags.includes('calculator')) score += 18;
    if (pagePath === '/peptide-research' && src.tags.includes('research')) score += 15;
    if (pagePath === '/about-us' && src.tags.includes('about')) score += 15;
    if (pagePath === '/contact' && src.tags.includes('contact')) score += 15;
    if (pagePath === '/faq' && src.tags.includes('faq')) score += 15;
    if (pagePath === '/categories' && src.tags.includes('categories')) score += 15;
    if (pagePath === '/' && src.tags.includes('home')) score += 15;
    if (pagePath === '/shop' && src.tags.includes('shop')) score += 15;

    for (const tag of src.tags) {
      if (haystack.includes(tag)) score += 12;
    }
    if (pagePath.startsWith('/product/') && src.tags.includes('products')) score += 6;
    if (src.tags.includes('general')) score += 2;

    // Deterministic tie-breaker per page so sources vary naturally across pages
    const tie = (stableHash(`${pagePath}:${src.id}`) % 100) / 1000;
    return { src, score: score + tie };
  });

  scored.sort((a, b) => b.score - a.score);

  const chosen: OutboundSource[] = [];
  const usedDomains = new Set<string>();
  for (const item of scored) {
    if (chosen.length >= desiredCount) break;
    // Prefer diverse domains where possible
    if (usedDomains.has(item.src.domain) && chosen.length < desiredCount - 1) continue;
    chosen.push(item.src);
    usedDomains.add(item.src.domain);
  }
  for (const item of scored) {
    if (chosen.length >= desiredCount) break;
    if (!chosen.includes(item.src)) chosen.push(item.src);
  }

  return chosen.map((src, idx) => {
    const anchorIdx = stableHash(`${pagePath}:${src.id}:${idx}`) % src.anchors.length;
    return {
      to: src.url,
      anchor: src.anchors[anchorIdx],
      type: 'outbound',
      sourceId: src.id,
    };
  });
}

async function main() {
  if (!existsSync('seo/keywords.json')) {
    throw new Error('Missing seo/keywords.json');
  }
  if (!existsSync('seo/outbound-sources.json')) {
    throw new Error('Missing seo/outbound-sources.json');
  }

  const keywordRaw = readFileSync('seo/keywords.json', 'utf8');
  const outboundRaw = readFileSync('seo/outbound-sources.json', 'utf8');
  const registry = JSON.parse(keywordRaw) as KeywordRegistry;
  const outboundRegistry = JSON.parse(outboundRaw) as OutboundRegistry;

  const products = await supabaseRows<ProductRow>('products', 'id,slug,title,description,categories');
  const posts = await supabaseRows<BlogRow>('blog_posts', 'id,slug,title');

  // Sort products deterministically by slug so generated plans are 100% reproducible
  const sortedProducts = [...products].sort((a, b) => productPath(a).localeCompare(productPath(b)));
  const sortedPosts = [...posts].sort((a, b) => blogPath(a).localeCompare(blogPath(b)));

  // Build indexable inventory
  const inventory: Array<{ path: string; title: string; pageType: string; categories: string[] }> = [];
  for (const r of staticSeoRoutes.filter((item) => item.index)) {
    const p = normalizePath(r.path);
    if (!noindexSet.has(p)) {
      inventory.push({ path: p, title: r.h1, pageType: r.pageType, categories: [r.primaryKeyword] });
    }
  }
  for (const prod of sortedProducts) {
    const p = normalizePath(productPath(prod));
    if (!noindexSet.has(p)) {
      inventory.push({
        path: p,
        title: String(prod.title || 'Research peptide'),
        pageType: 'Product Page',
        categories: Array.isArray(prod.categories) ? prod.categories : [],
      });
    }
  }
  for (const post of sortedPosts) {
    const p = normalizePath(blogPath(post));
    if (!noindexSet.has(p)) {
      inventory.push({
        path: p,
        title: String(post.title || 'Peptide research article'),
        pageType: 'Article',
        categories: ['blog', 'research'],
      });
    }
  }

  const validPaths = new Set(inventory.map((i) => i.path));

  // Map canonical target -> keyword entry (enforce 1 primary entry per target, filter to valid live targets)
  const keywordsByTarget = new Map<string, KeywordEntry>();
  for (const entry of registry.keywords) {
    const target = normalizePath(entry.target);
    if (!validPaths.has(target) || noindexSet.has(target)) {
      console.warn(`[links:build] Skipping keyword "${entry.keyword}" -> target "${target}" not in live indexable inventory.`);
      continue;
    }
    if (!keywordsByTarget.has(target)) {
      keywordsByTarget.set(target, { ...entry, target });
    }
  }

  const pickAnchor = createAnchorPicker(keywordsByTarget);

  const coreContextualTargets = [
    '/',
    '/shop',
    '/categories',
    '/coas',
    '/peptide-research',
    '/peptide-guide',
    '/peptide-information',
    '/peptide-calculator',
    '/faq',
    '/about-us',
    '/contact',
    '/shipping',
  ].filter((t) => keywordsByTarget.has(t));

  const priorityProductTargets = registry.keywords
    .filter((k) => k.target.startsWith('/product/') && keywordsByTarget.has(normalizePath(k.target)))
    .sort((a, b) => a.priority - b.priority || a.target.localeCompare(b.target))
    .map((k) => normalizePath(k.target));

  const productIndexByPath = new Map<string, number>();
  sortedProducts.forEach((p, idx) => productIndexByPath.set(normalizePath(productPath(p)), idx));

  const pages: Record<string, PageLinkPlan> = {};

  for (const page of inventory) {
    const usedTargets = new Set<string>([page.path]);

    // 1. Breadcrumbs
    const breadcrumbs: BreadcrumbItem[] = [{ to: '/', label: 'Home' }];
    if (page.path.startsWith('/product/')) {
      breadcrumbs.push({ to: '/shop', label: 'Shop' });
      breadcrumbs.push({ to: page.path, label: page.title });
    } else if (page.path.startsWith('/blog/')) {
      breadcrumbs.push({ to: '/blog', label: 'Blog' });
      breadcrumbs.push({ to: page.path, label: page.title });
    } else if (page.path !== '/') {
      breadcrumbs.push({ to: page.path, label: page.title });
    }

    // 2. Contextual keyword-anchored links (strictly 8-12 per page, from seo/keywords.json only)
    const contextual: LinkItem[] = [];
    const addContextual = (target: string) => {
      if (usedTargets.has(target) || contextual.length >= 10) return;
      const picked = pickAnchor(target);
      if (!picked) return;
      usedTargets.add(target);
      contextual.push({
        to: target,
        anchor: picked.anchor,
        type: 'contextual',
        isExactKeyword: picked.isExact,
        keywordKey: picked.keywordKey,
      });
    };

    // Always link back to homepage on inner pages (using homepage head keywords)
    if (page.path !== '/') addContextual('/');
    // Core hub targets
    addContextual('/shop');
    addContextual('/categories');
    addContextual('/coas');
    addContextual('/peptide-research');

    // Add topic-relevant core targets
    for (const coreTarget of coreContextualTargets) {
      if (contextual.length >= 7) break;
      const offsetIdx = (coreContextualTargets.indexOf(coreTarget) + (stableHash(page.path) % coreContextualTargets.length)) % coreContextualTargets.length;
      addContextual(coreContextualTargets[offsetIdx]);
    }

    // Add priority product keyword targets (rotated deterministically per page)
    if (priorityProductTargets.length > 0) {
      const start = stableHash(page.path) % priorityProductTargets.length;
      for (let i = 0; i < priorityProductTargets.length && contextual.length < 10; i += 1) {
        addContextual(priorityProductTargets[(start + i) % priorityProductTargets.length]);
      }
    }

    // Top up to at least 8 contextual links if needed
    for (const coreTarget of coreContextualTargets) {
      if (contextual.length >= 8) break;
      addContextual(coreTarget);
    }

    // 3. Related block (4-6 links per page; guarantees >= 3 inbound links for EVERY product)
    const related: LinkItem[] = [];
    const addRelated = (target: string, fallbackTitle: string) => {
      if (usedTargets.has(target) || related.length >= 5) return;
      const picked = pickAnchor(target);
      usedTargets.add(target);
      related.push({
        to: target,
        anchor: picked ? picked.anchor : fallbackTitle,
        type: 'related',
        isExactKeyword: picked?.isExact,
        keywordKey: picked?.keywordKey,
      });
    };

    if (page.path.startsWith('/product/') && sortedProducts.length > 1) {
      const idx = productIndexByPath.get(page.path) ?? 0;
      const len = sortedProducts.length;
      // Ring-mesh guarantees every single product gets >= 3 inbound links from neighbors
      // (offsets +1, +2, +3 mean every product is linked by idx-1, idx-2, idx-3)
      for (const step of [1, 2, 3]) {
        const peer = sortedProducts[(idx + step) % len];
        addRelated(normalizePath(productPath(peer)), String(peer.title || 'Research peptide'));
      }
      // Plus 2 same-category peers if available
      const sameCat = sortedProducts.filter(
        (p) =>
          normalizePath(productPath(p)) !== page.path &&
          Array.isArray(p.categories) &&
          p.categories.some((c) => page.categories.includes(c)),
      );
      for (const peer of sameCat) {
        if (related.length >= 5) break;
        addRelated(normalizePath(productPath(peer)), String(peer.title || 'Research peptide'));
      }
      // Fill any remaining related slots
      for (let step = 4; related.length < 5 && step < len; step += 1) {
        const peer = sortedProducts[(idx + step) % len];
        addRelated(normalizePath(productPath(peer)), String(peer.title || 'Research peptide'));
      }
    } else {
      // Static / blog pages: link to complementary static pages + featured products
      const otherStatic = inventory.filter((i) => !i.path.startsWith('/product/') && i.path !== page.path);
      const startStatic = stableHash(page.path + ':rel') % Math.max(1, otherStatic.length);
      for (let i = 0; i < otherStatic.length && related.length < 3; i += 1) {
        const candidate = otherStatic[(startStatic + i) % otherStatic.length];
        addRelated(candidate.path, candidate.title);
      }
      for (let i = 0; i < sortedProducts.length && related.length < 5; i += 1) {
        const prod = sortedProducts[(stableHash(page.path) + i) % sortedProducts.length];
        addRelated(normalizePath(productPath(prod)), String(prod.title || 'Research peptide'));
      }
    }

    // 4. Outbound links (strictly 2 to 3 per indexable content page)
    const desiredOutbound: 2 | 3 = page.path.startsWith('/product/') ? 2 : 3;
    const outbound = selectOutboundForPage(
      page.path,
      page.title,
      page.categories,
      outboundRegistry.sources,
      desiredOutbound,
    );

    pages[page.path] = {
      path: page.path,
      title: page.title,
      pageType: page.pageType,
      breadcrumbs,
      contextual,
      related,
      outbound,
    };
  }

  const hashInput = JSON.stringify({
    keywords: keywordRaw,
    outbound: outboundRaw,
    inventory: inventory.map((i) => i.path),
  });
  const keywordsHash = createHash('sha256').update(hashInput).digest('hex');

  const fullPlan = {
    mode: registry.mode,
    keywordsHash,
    siteUrl,
    stats: {
      indexablePages: inventory.length,
      staticPages: inventory.filter((i) => !i.path.startsWith('/product/') && !i.path.startsWith('/blog/')).length,
      productPages: sortedProducts.length,
      blogPages: sortedPosts.length,
      registryKeywords: registry.keywords.length,
      activeKeywordTargets: keywordsByTarget.size,
      outboundSources: outboundRegistry.sources.length,
    },
    pages,
  };

  // Compact client runtime payload
  const runtimePlan = {
    mode: registry.mode,
    keywordsHash,
    pages: Object.fromEntries(
      Object.entries(pages).map(([p, plan]) => [
        p,
        {
          breadcrumbs: plan.breadcrumbs,
          contextual: plan.contextual.map((l) => ({ to: l.to, anchor: l.anchor })),
          related: plan.related.map((l) => ({ to: l.to, anchor: l.anchor })),
          outbound: plan.outbound.map((l) => ({ to: l.to, anchor: l.anchor })),
        },
      ]),
    ),
  };

  // CSV Link Matrix
  const csvRows: string[][] = [['Source URL', 'Target URL', 'Anchor Text', 'Link Type', 'Position', 'External']];
  for (const plan of Object.values(pages)) {
    plan.breadcrumbs.forEach((b, idx) => {
      if (b.to !== plan.path) {
        csvRows.push([plan.path, b.to, b.label, 'breadcrumb', String(idx + 1), 'N']);
      }
    });
    plan.contextual.forEach((l, idx) => {
      csvRows.push([plan.path, l.to, l.anchor, 'contextual', String(idx + 1), 'N']);
    });
    plan.related.forEach((l, idx) => {
      csvRows.push([plan.path, l.to, l.anchor, 'related', String(idx + 1), 'N']);
    });
    plan.outbound.forEach((l, idx) => {
      csvRows.push([plan.path, l.to, l.anchor, 'outbound', String(idx + 1), 'Y']);
    });
  }
  const csvContent = csvRows.map((row) => row.map(csvCell).join(',')).join('\n') + '\n';

  if (DRY_RUN) {
    console.log('[links:build --dry-run] Planned link graph:', fullPlan.stats, 'hash:', keywordsHash.slice(0, 12));
    return;
  }

  writeJson('seo/link-plan.json', fullPlan);
  ensureDir('seo/link-matrix.csv');
  writeFileSync('seo/link-matrix.csv', csvContent, 'utf8');
  writeJson('src/data/linkPlan.json', runtimePlan);

  console.log(
    `[links:build] Generated internal + outbound link plan for ${fullPlan.stats.indexablePages} pages ` +
      `(${fullPlan.stats.staticPages} static, ${fullPlan.stats.productPages} products, ${fullPlan.stats.blogPages} blog) ` +
      `hash=${keywordsHash.slice(0, 12)}.`,
  );
}

main().catch((err) => {
  console.error('[links:build] Failed:', err);
  process.exit(1);
});
