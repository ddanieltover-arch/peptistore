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

type QuestionRecord = {
  id: string;
  question: string;
  type: 'how' | 'where' | 'what' | 'why' | 'when' | 'which' | 'can' | 'is' | 'does' | 'who';
  intent: string;
  appliesTo: string[];
  needs: string[];
  answerSource: string;
  answerTemplate: string;
  status: 'ready' | 'needs-fact';
  source: string;
};

type QuestionBank = {
  updatedAt: string;
  questions: QuestionRecord[];
};

type ProductRow = {
  id?: string;
  slug?: string | null;
  title?: string | null;
  description?: string | null;
  price?: number | null;
  categories?: string[] | null;
  inventory?: number | null;
  variants?: Array<{ display_price?: number; display_name?: string; attributes?: Record<string, string> }> | null;
  specifications?: string[] | null;
};

type QaItem = {
  id: string;
  type: string;
  q: string;
  a: string;
  answerSource: string;
};

type PageQuestionPlan = {
  path: string;
  heading: string;
  items: QaItem[];
};

const DRY_RUN = process.argv.includes('--dry-run');
const noindexSet = new Set(noindexRoutes.map((r) => normalizePath(r.path)));

function ensureDir(filePath: string) {
  mkdirSync(dirname(filePath), { recursive: true });
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function csvCell(value: unknown): string {
  const text = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  return text.includes(',') || text.includes('"') ? '"' + text.replace(/"/g, '""') + '"' : text;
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

function formatPriceSummary(p: ProductRow): string {
  const variantPrices = Array.isArray(p.variants)
    ? p.variants.map((v) => Number(v?.display_price)).filter((n) => Number.isFinite(n) && n > 0)
    : [];
  if (variantPrices.length > 1) {
    const min = Math.min(...variantPrices);
    const max = Math.max(...variantPrices);
    if (min < max) return `£${min.toFixed(2)} – £${max.toFixed(2)} GBP across ${variantPrices.length} specifications`;
    return `£${min.toFixed(2)} GBP`;
  }
  const single = variantPrices[0] ?? Number(p.price || 0);
  return `£${single.toFixed(2)} GBP`;
}

function formatVariantSummary(p: ProductRow): string {
  const variants = Array.isArray(p.variants) ? p.variants : [];
  if (variants.length === 0) return 'single standard laboratory vial';
  const labels = variants
    .map((v) => v.attributes?.attribute_pa_peptides || v.display_name || '')
    .map((s) => s.trim())
    .filter(Boolean);
  if (labels.length === 1) return labels[0];
  if (labels.length <= 3) return `${variants.length} options (${labels.join('; ')})`;
  return `${variants.length} specification options (including ${labels.slice(0, 2).join('; ')})`;
}

function formatCategorySummary(p: ProductRow): string {
  const cats = Array.isArray(p.categories) ? p.categories.filter(Boolean) : [];
  if (cats.length === 0) return 'Research Peptides';
  return cats
    .map((c) => c.replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()))
    .join(', ');
}

function fillTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => vars[key] ?? '');
}

function pageKeyForStatic(path: string): string {
  if (path === '/') return 'home';
  if (path === '/about-us') return 'about';
  return path.replace(/^\//, '');
}

function headingForStatic(path: string): string {
  const map: Record<string, string> = {
    '/': 'How & Where to Order Research Peptides in the UK',
    '/shop': 'How to Buy & Compare Peptides in This UK Shop',
    '/categories': 'How to Choose a Research Peptide Category',
    '/coas': 'How to Verify Peptide Purity & Batch COAs',
    '/shipping': 'UK & International Peptide Shipping Questions',
    '/contact': 'How to Reach UK Research & Oxford Support',
    '/about-us': 'About Research Peptides UK — Common Questions',
    '/peptide-guide': 'Peptide Storage & Laboratory Handling Q&A',
    '/peptide-information': 'Peptide Synthesis & Analytical Chemistry Q&A',
    '/peptide-research': 'Peptide Pathway Research Questions',
    '/peptide-calculator': 'How to Use the Peptide Reconstitution Calculator',
    '/refund-returns': 'Returns & Refund Policy Questions',
    '/terms': 'Research-Only Compliance & Ordering Questions',
    '/privacy': 'Researcher Privacy & UK GDPR Questions',
    '/blog': 'Peptide Research Journal Questions',
  };
  return map[path] || 'Frequently Asked Questions';
}

async function main() {
  if (!existsSync('seo/facts.json') || !existsSync('seo/questions.json')) {
    throw new Error('Missing seo/facts.json or seo/questions.json');
  }

  const factsRaw = readFileSync('seo/facts.json', 'utf8');
  const questionsRaw = readFileSync('seo/questions.json', 'utf8');
  const facts = JSON.parse(factsRaw);
  const bank = JSON.parse(questionsRaw) as QuestionBank;

  const readyQuestions = bank.questions.filter((q) => q.status === 'ready');
  const needsFactQuestions = bank.questions.filter((q) => q.status === 'needs-fact');

  const products = await supabaseRows<ProductRow>(
    'products',
    'id,slug,title,description,price,categories,inventory,variants,specifications',
  );
  const sortedProducts = [...products].sort((a, b) => productPath(a).localeCompare(productPath(b)));

  const pages: Record<string, PageQuestionPlan> = {};

  // 1. Static indexable pages (excluding /faq which has its own full 17-item FAQ hub)
  const staticTargets = staticSeoRoutes.filter((r) => r.index && r.path !== '/' ? !noindexSet.has(r.path) : r.index);
  for (const r of staticTargets) {
    if (r.path === '/faq') continue;
    const key = pageKeyForStatic(r.path);
    const matching = readyQuestions.filter((q) => q.appliesTo.includes(key));
    const fallbackPool = readyQuestions.filter(
      (q) => !q.appliesTo.includes('product') && !matching.includes(q),
    );

    const selected: QuestionRecord[] = [...matching];
    const start = stableHash(r.path) % Math.max(1, fallbackPool.length);
    for (let i = 0; i < fallbackPool.length && selected.length < 5; i += 1) {
      selected.push(fallbackPool[(start + i) % fallbackPool.length]);
    }
    const capped = selected.slice(0, 8);

    pages[r.path] = {
      path: r.path,
      heading: headingForStatic(r.path),
      items: capped.map((q) => ({
        id: q.id,
        type: q.type,
        q: q.question,
        a: q.answerTemplate,
        answerSource: q.answerSource,
      })),
    };
  }

  // 2. Product pages — 5 unique, product-fact-grounded questions per product
  const productPool = readyQuestions.filter((q) => q.appliesTo.includes('product'));
  const coreProductIds = ['q-how-order-product', 'q-how-much-product', 'q-where-buy-product'];
  const coreProductQs = coreProductIds
    .map((id) => productPool.find((q) => q.id === id))
    .filter((q): q is QuestionRecord => Boolean(q));
  const rotatingProductQs = productPool.filter((q) => !coreProductIds.includes(q.id));

  for (const prod of sortedProducts) {
    const pPath = normalizePath(productPath(prod));
    const title = String(prod.title || 'Research peptide').trim();
    const desc = String(prod.description || `${title} is a laboratory research compound supplied for non-clinical scientific workflows.`).trim();
    const vars: Record<string, string> = {
      product: title,
      brand: BRAND_NAME,
      priceSummary: formatPriceSummary(prod),
      variantSummary: formatVariantSummary(prod),
      categorySummary: formatCategorySummary(prod),
      stockStatus: Number(prod.inventory || 0) > 0 ? 'in stock for tracked UK dispatch' : 'currently out of stock',
      ukDeliveryTime: facts.shipping.ukDeliveryTime,
      productDescription: desc.endsWith('.') ? desc : `${desc}.`,
    };

    // Always include 3 core buying questions + 2 uniquely rotated product questions
    const seed = stableHash(pPath);
    const chosen: QuestionRecord[] = [...coreProductQs];
    const rLen = rotatingProductQs.length;
    if (rLen > 0) {
      const idxA = seed % rLen;
      const idxB = (seed + 3 + (seed % Math.max(1, rLen - 1))) % rLen;
      chosen.push(rotatingProductQs[idxA]);
      if (idxB !== idxA) chosen.push(rotatingProductQs[idxB]);
      else if (rLen > 1) chosen.push(rotatingProductQs[(idxA + 1) % rLen]);
    }

    pages[pPath] = {
      path: pPath,
      heading: `${title}: Frequently Asked Research & Buying Questions`,
      items: chosen.slice(0, 6).map((q) => ({
        id: q.id,
        type: q.type,
        q: fillTemplate(q.question, vars),
        a: fillTemplate(q.answerTemplate, vars),
        answerSource: q.answerSource,
      })),
    };
  }

  // 3. Title audit CSV (preserves top-performing GSC pages; documents compact <60 char patterns)
  const protectedTopGscPaths = new Set([
    '/',
    '/shop',
    '/contact',
    '/peptide-guide',
    '/coas',
    '/product/retatrutide',
    '/product/tirzepatide',
    '/product/testagen',
  ]);

  const titleRows: string[][] = [
    ['Path', 'Current Title', 'Current Len', 'Suggested Compact Pattern (<=60 chars)', 'Status'],
  ];
  for (const r of staticSeoRoutes.filter((item) => item.index)) {
    const status = protectedTopGscPaths.has(r.path)
      ? 'Preserved (Active GSC Traffic)'
      : r.title.length <= 60
        ? 'OK (<=60 chars)'
        : 'Review Optional';
    titleRows.push([r.path, r.title, String(r.title.length), r.title, status]);
  }
  for (const prod of sortedProducts.slice(0, 20)) {
    const pPath = normalizePath(productPath(prod));
    const title = String(prod.title || 'Research peptide').trim();
    const compact = `${title} | How to Buy & UK Price | Research Peptides UK`;
    const shortCompact =
      compact.length <= 60 ? compact : `${title} | UK Price & Dispatch | Research Peptides UK`;
    const status = protectedTopGscPaths.has(pPath)
      ? 'Preserved (Active GSC Traffic)'
      : 'Template Ready';
    titleRows.push([pPath, `${title} | How to Buy & UK Pricing | Research Peptides UK`, String(`${title} | How to Buy & UK Pricing | Research Peptides UK`.length), shortCompact, status]);
  }

  const byType: Record<string, number> = {};
  for (const q of bank.questions) {
    byType[q.type] = (byType[q.type] || 0) + 1;
  }

  const contentHash = createHash('sha256')
    .update(JSON.stringify({ factsRaw, questionsRaw, paths: Object.keys(pages).sort() }))
    .digest('hex');

  const fullPlan = {
    siteUrl: DEFAULT_SITE_URL,
    contentHash,
    stats: {
      totalBankQuestions: bank.questions.length,
      readyQuestions: readyQuestions.length,
      needsFactQuestions: needsFactQuestions.length,
      byType,
      pagesCovered: Object.keys(pages).length,
      staticPagesCovered: Object.keys(pages).filter((p) => !p.startsWith('/product/')).length,
      productPagesCovered: Object.keys(pages).filter((p) => p.startsWith('/product/')).length,
    },
    pages,
  };

  const runtimePlan = {
    contentHash,
    pages: Object.fromEntries(
      Object.entries(pages).map(([p, plan]) => [
        p,
        {
          heading: plan.heading,
          items: plan.items.map((item) => ({ q: item.q, a: item.a })),
        },
      ]),
    ),
  };

  if (DRY_RUN) {
    console.log('[questions:build --dry-run]', fullPlan.stats, 'hash:', contentHash.slice(0, 12));
    return;
  }

  ensureDir('seo/question-plan.json');
  writeFileSync('seo/question-plan.json', JSON.stringify(fullPlan, null, 2) + '\n', 'utf8');
  ensureDir('src/data/questionPlan.json');
  writeFileSync('src/data/questionPlan.json', JSON.stringify(runtimePlan, null, 2) + '\n', 'utf8');
  ensureDir('seo/question-title-audit.csv');
  writeFileSync(
    'seo/question-title-audit.csv',
    titleRows.map((row) => row.map(csvCell).join(',')).join('\n') + '\n',
    'utf8',
  );

  console.log(
    `[questions:build] Generated question plan for ${fullPlan.stats.pagesCovered} pages ` +
      `(${fullPlan.stats.readyQuestions} ready, ${fullPlan.stats.needsFactQuestions} needs-fact) ` +
      `hash=${contentHash.slice(0, 12)}.`,
  );
}

main().catch((err) => {
  console.error('[questions:build] Failed:', err);
  process.exit(1);
});
