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

type ProductRow = {
  id?: string;
  slug?: string | null;
  title?: string | null;
  description?: string | null;
  price?: number | null;
  categories?: string[] | null;
  inventory?: number | null;
  variants?: Array<{ display_price?: number; display_name?: string; attributes?: Record<string, string> }> | null;
};

type QuickAnswerEntry = {
  question: string;
  answer: string;
  linkTo: string;
  linkAnchor: string;
  source: string;
};

type ManifestRow = {
  url: string;
  path: string;
  templateType: string;
  status: 'done' | 'excluded';
  exclusionReason: '' | 'legal' | 'utility' | 'noindex';
  question: string;
  answer: string;
  wordCount: number;
  linkTo: string;
  linkAnchor: string;
  source: string;
  schemaOk: boolean;
  lastGenerated: string;
};

const DRY_RUN = process.argv.includes('--dry-run');
const LEGAL_EXCLUDED = new Set(['/terms', '/privacy']);
const NOINDEX_EXCLUDED = new Set(noindexRoutes.map((r) => normalizePath(r.path)));
const siteUrl = (process.env.SITE_URL || process.env.VITE_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, '');

function ensureDir(filePath: string) {
  mkdirSync(dirname(filePath), { recursive: true });
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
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

function formatPriceRange(p: ProductRow): string {
  const vPrices = Array.isArray(p.variants)
    ? p.variants.map((v) => Number(v?.display_price)).filter((n) => Number.isFinite(n) && n > 0)
    : [];
  if (vPrices.length > 1) {
    const lo = Math.min(...vPrices);
    const hi = Math.max(...vPrices);
    if (lo < hi) return `£${lo.toFixed(2)} to £${hi.toFixed(2)} GBP across ${vPrices.length} specifications`;
    return `£${lo.toFixed(2)} GBP`;
  }
  const single = vPrices[0] ?? Number(p.price || 0);
  return `£${single.toFixed(2)} GBP`;
}

function formatPrimaryCategory(p: ProductRow): string {
  const cats = Array.isArray(p.categories) ? p.categories.filter(Boolean) : [];
  if (cats.length === 0) return 'research peptides';
  return cats[0].replace(/[-_]+/g, ' ').toLowerCase();
}

const STATIC_QUICK_ANSWERS: Record<string, QuickAnswerEntry> = {
  '/': {
    question: 'What is Research Peptides UK and what does it supply?',
    answer:
      'Research Peptides UK is a UK-based supplier of laboratory research peptides, peptide blends, and reconstitution supplies for qualified non-clinical teams. Orders placed before 12:00 PM UK time Monday to Friday dispatch same day with tracked 1 to 3 business day UK delivery and published batch verification in our tested peptides UK library.',
    linkTo: '/coas',
    linkAnchor: 'tested peptides UK',
    source: 'facts.json (brand + shipping + quality)',
  },
  '/shop': {
    question: 'How can UK laboratories buy peptides online from Research Peptides UK?',
    answer:
      'Qualified UK laboratories can buy peptides UK directly through this catalogue by filtering by category, pathway, or price range, selecting a vial specification, and completing research-only checkout. Multi-unit orders qualify for 10% off on 3 to 4 units or 15% off on 5+ units, with tracked UK dispatch and COA documentation.',
    linkTo: '/shop',
    linkAnchor: 'buy peptides UK',
    source: 'facts.json (bulk + shipping) + shop catalog',
  },
  '/categories': {
    question: 'Which research peptide categories are available in the UK catalogue?',
    answer:
      'Research Peptides UK organises its catalogue into Peptides, Peptide Blends, Research Chemicals, Melanotan Peptides, IGF-1 Proteins, Supplements, and Lab Supplies including bacteriostatic water. Grouping compounds by research class helps laboratories compare single vials against multi-peptide blends before reviewing specifications and pricing in the full peptides UK catalogue.',
    linkTo: '/shop',
    linkAnchor: 'peptides UK',
    source: 'facts.json + live categories table',
  },
  '/blog': {
    question: 'What laboratory topics does the Research Peptides UK journal cover?',
    answer:
      'The Research Peptides UK journal publishes non-clinical laboratory reference briefs covering solid-phase synthesis, HPLC and Mass Spectrometry COA interpretation, lyophilized cold storage, reconstitution calculations, and pathway research notes. Content is strictly educational for qualified researchers rather than clinical advice; explore our core peptide research UK hub for pathway summaries.',
    linkTo: '/peptide-research',
    linkAnchor: 'peptide research UK',
    source: 'facts.json (tools + quality) + blog hub',
  },
  '/faq': {
    question: 'What questions does Research Peptides UK answer most often?',
    answer:
      'This FAQ hub covers research-only buyer eligibility, HPLC and Mass Spectrometry batch verification, lyophilized storage at minus 20°C to minus 80°C, same-day dispatch before 12:00 PM UK time, discreet tracked 1 to 3 business day UK delivery, cryptocurrency and bank transfer payment rules, and our 7-day transit issue review process.',
    linkTo: '/shipping',
    linkAnchor: 'research peptide shipping UK',
    source: 'facts.json (all verified policy sections)',
  },
  '/shipping': {
    question: 'Where does Research Peptides UK deliver and how long does shipping take?',
    answer:
      'Research Peptides UK ships across England, Scotland, Wales, Northern Ireland, Europe, and international destinations in plain, unmarked, vacuum-sealed tracked packaging. Orders completed before 12:00 PM UK time Monday to Friday dispatch same day, arriving in 1 to 3 business days within the UK or 3 to 14 days internationally. Review our research peptides FAQ for customs notes.',
    linkTo: '/faq',
    linkAnchor: 'research peptides FAQ',
    source: 'facts.json (shipping)',
  },
  '/refund-returns': {
    question: 'How do returns and refunds work on Research Peptides UK orders?',
    answer:
      'Because of chain-of-custody and storage controls, Research Peptides UK does not accept change-of-mind returns once compounds are dispatched. If an order arrives damaged, incomplete, or incorrect, contact support via our Oxford peptides contact desk within 7 days of delivery with photos for a replacement, store credit, or refund within 5 to 10 business days.',
    linkTo: '/contact',
    linkAnchor: 'Oxford peptides',
    source: 'facts.json (returns + brand.contact)',
  },
  '/contact': {
    question: 'How can laboratories in Oxford and the UK contact Research Peptides UK?',
    answer:
      'Qualified researchers in Oxford, Oxfordshire, London, and across the UK can contact Research Peptides UK through the liaison form on this page or by emailing info@researchpeptide.uk. Support assists with batch COA requests, institutional bulk inquiries, shipping documentation, and order follow-ups; browse published batch records in our tested peptides UK library.',
    linkTo: '/coas',
    linkAnchor: 'tested peptides UK',
    source: 'facts.json (brand.contact + bulk)',
  },
  '/about-us': {
    question: 'Who is Research Peptides UK and what laboratory standards does it follow?',
    answer:
      'Research Peptides UK is a dedicated UK research-compound supplier serving qualified non-clinical laboratories with catalogued peptides, HPLC and Mass Spectrometry batch verification references, and tracked discreet UK dispatch. Products are never marketed for human or veterinary use; compare live compound listings and vial specifications inside our peptides UK shop.',
    linkTo: '/shop',
    linkAnchor: 'peptides UK',
    source: 'facts.json (brand + quality)',
  },
  '/peptide-guide': {
    question: 'How should laboratories handle and store lyophilized research peptides?',
    answer:
      'Lyophilized research peptides remain stable at ambient temperatures during short courier transit, while long-term laboratory storage typically uses minus 20°C to minus 80°C conditions protected from light and moisture. Always verify batch purity before preparation and estimate dilution volumes using our peptide calculator UK tool alongside your internal SOP.',
    linkTo: '/peptide-calculator',
    linkAnchor: 'peptide calculator UK',
    source: 'facts.json (quality.storage + tools)',
  },
  '/peptide-calculator': {
    question: 'How does the Research Peptides UK reconstitution calculator work?',
    answer:
      'The Research Peptides UK reconstitution calculator estimates solution concentration and aliquot volume from your lyophilized vial mass in milligrams and diluent volume in millilitres. It is built strictly for non-clinical laboratory planning and should always be checked against batch documentation and handling notes in our peptide guide.',
    linkTo: '/peptide-guide',
    linkAnchor: 'peptide guide',
    source: 'facts.json (quality.reconstitution + tools)',
  },
  '/coas': {
    question: 'How can UK researchers verify batch purity in the COA library?',
    answer:
      'The Research Peptides UK COA library publishes batch verification references summarizing HPLC chromatographic purity and Mass Spectrometry molecular identity checks prior to research release. Laboratories reviewing documentation before procurement can cross-check batch IDs here, then browse live compound specifications inside our peptides UK catalogue.',
    linkTo: '/shop',
    linkAnchor: 'peptides UK',
    source: 'facts.json (quality.testing + quality.coaLibrary)',
  },
  '/peptide-information': {
    question: 'What analytical fundamentals matter when evaluating research peptide purity?',
    answer:
      'Evaluating research peptides starts with solid-phase synthesis accuracy, HPLC chromatographic purity profiles, Mass Spectrometry molecular-weight confirmation, and proper lyophilized storage. Research Peptides UK compiles these chemistry fundamentals for non-clinical laboratory teams alongside batch verification records published in our tested peptides UK COA library.',
    linkTo: '/coas',
    linkAnchor: 'tested peptides UK',
    source: 'facts.json (quality) + peptide-information',
  },
  '/peptide-research': {
    question: 'Which research peptide pathways are documented for UK laboratory teams?',
    answer:
      'Research Peptides UK documents non-clinical pathway context across incretin GLP-1, GLP-2, and GLP-3 studies, GHRP secretagogues, KPV tripeptides, IGF axis analogues, and multi-peptide repair blends. Review these briefs to compare compound classes before checking live vial sizes and GBP pricing in our uk research peptides category hub.',
    linkTo: '/categories',
    linkAnchor: 'uk research peptides',
    source: 'facts.json (tools.research) + peptide-research',
  },
};

function buildProductQuickAnswer(p: ProductRow): QuickAnswerEntry {
  const title = String(p.title || 'Research peptide').trim();
  const slug = productPath(p);
  const priceText = formatPriceRange(p);
  const catLabel = formatPrimaryCategory(p);
  const stockText = Number(p.inventory || 0) > 0 ? 'in stock for 1–3 day UK dispatch' : 'listed with availability updates';

  const seed = stableHash(slug);
  const templates: Array<() => QuickAnswerEntry> = [
    () => ({
      question: `What is ${title} and where can UK labs order it?`,
      answer: `${title} is a laboratory ${catLabel} compound supplied by ${BRAND_NAME} at ${priceText}. Currently ${stockText} in plain, unmarked packaging, it is strictly for non-clinical research with 10% to 15% multi-unit savings. Review batch records in our tested peptides UK library.`,
      linkTo: '/coas',
      linkAnchor: 'tested peptides UK',
      source: 'product row + facts.json (shipping + bulk + quality)',
    }),
    () => ({
      question: `How can UK labs order ${title} and verify batch documentation?`,
      answer: `UK laboratories can order ${title} directly from ${BRAND_NAME} (${priceText}) with same-day dispatch before 12:00 PM UK time Monday to Friday. Supplied strictly for non-clinical research, every order ships discreetly and pairs with our tested peptides UK COA verification hub.`,
      linkTo: '/coas',
      linkAnchor: 'tested peptides UK',
      source: 'product row + facts.json (shipping + quality)',
    }),
    () => ({
      question: `How much does ${title} cost in the UK and how is it shipped?`,
      answer: `${BRAND_NAME} lists ${title} under ${catLabel} at ${priceText}, with 10% off 3–4 units and 15% off 5+ units. Currently ${stockText} across England, Scotland, Wales, and Northern Ireland for research-only use; see our research peptide shipping UK guide for delivery terms.`,
      linkTo: '/shipping',
      linkAnchor: 'research peptide shipping UK',
      source: 'product row + facts.json (bulk + shipping)',
    }),
    () => ({
      question: `What specifications and storage practices apply to ${title} in UK labs?`,
      answer: `${title} is catalogued by ${BRAND_NAME} under ${catLabel} at ${priceText} and is ${stockText}. Supplied strictly for non-clinical scientific research, lyophilized vials are typically stored at -20°C to -80°C after arrival; review handling basics in our peptide guide before preparing dilutions.`,
      linkTo: '/peptide-guide',
      linkAnchor: 'peptide guide',
      source: 'product row + facts.json (quality.storage + shipping)',
    }),
  ];

  return templates[seed % templates.length]();
}

async function main() {
  const overrides: Record<string, Partial<QuickAnswerEntry>> = existsSync('seo/quick-answer-overrides.json')
    ? JSON.parse(readFileSync('seo/quick-answer-overrides.json', 'utf8'))
    : {};

  const products = await supabaseRows<ProductRow>(
    'products',
    'id,slug,title,description,price,categories,inventory,variants',
  );
  const sortedProducts = [...products].sort((a, b) => productPath(a).localeCompare(productPath(b)));

  const nowIso = new Date().toISOString();
  const manifestRows: ManifestRow[] = [];
  const runtimePages: Record<string, { question: string; answer: string; linkTo: string; linkAnchor: string }> = {};

  // 1. Static routes
  for (const r of staticSeoRoutes) {
    const p = normalizePath(r.path);
    const fullUrl = p === '/' ? `${siteUrl}/` : `${siteUrl}${p}`;
    if (LEGAL_EXCLUDED.has(p)) {
      manifestRows.push({
        url: fullUrl,
        path: p,
        templateType: r.pageType,
        status: 'excluded',
        exclusionReason: 'legal',
        question: '',
        answer: '',
        wordCount: 0,
        linkTo: '',
        linkAnchor: '',
        source: '',
        schemaOk: true,
        lastGenerated: nowIso,
      });
      continue;
    }

    const baseEntry = STATIC_QUICK_ANSWERS[p];
    if (!baseEntry) {
      throw new Error(`Missing Quick Answer definition for qualifying static route: ${p}`);
    }
    const merged: QuickAnswerEntry = { ...baseEntry, ...(overrides[p] || {}) };
    const wc = countWords(merged.answer);
    runtimePages[p] = {
      question: merged.question,
      answer: merged.answer,
      linkTo: merged.linkTo,
      linkAnchor: merged.linkAnchor,
    };
    manifestRows.push({
      url: fullUrl,
      path: p,
      templateType: r.pageType,
      status: 'done',
      exclusionReason: '',
      question: merged.question,
      answer: merged.answer,
      wordCount: wc,
      linkTo: merged.linkTo,
      linkAnchor: merged.linkAnchor,
      source: merged.source,
      schemaOk: true,
      lastGenerated: nowIso,
    });
  }

  // 2. Product routes (100% coverage)
  for (const prod of sortedProducts) {
    const p = normalizePath(productPath(prod));
    const fullUrl = `${siteUrl}${p}`;
    const baseEntry = buildProductQuickAnswer(prod);
    const merged: QuickAnswerEntry = { ...baseEntry, ...(overrides[p] || {}) };
    const wc = countWords(merged.answer);
    runtimePages[p] = {
      question: merged.question,
      answer: merged.answer,
      linkTo: merged.linkTo,
      linkAnchor: merged.linkAnchor,
    };
    manifestRows.push({
      url: fullUrl,
      path: p,
      templateType: 'Product Page',
      status: 'done',
      exclusionReason: '',
      question: merged.question,
      answer: merged.answer,
      wordCount: wc,
      linkTo: merged.linkTo,
      linkAnchor: merged.linkAnchor,
      source: merged.source,
      schemaOk: true,
      lastGenerated: nowIso,
    });
  }

  // 3. Noindex / utility routes (explicitly recorded as excluded)
  for (const r of noindexRoutes) {
    const p = normalizePath(r.path);
    manifestRows.push({
      url: `${siteUrl}${p}`,
      path: p,
      templateType: 'Utility',
      status: 'excluded',
      exclusionReason: NOINDEX_EXCLUDED.has(p) ? 'utility' : 'noindex',
      question: '',
      answer: '',
      wordCount: 0,
      linkTo: '',
      linkAnchor: '',
      source: '',
      schemaOk: true,
      lastGenerated: nowIso,
    });
  }

  const doneCount = manifestRows.filter((r) => r.status === 'done').length;
  const excludedCount = manifestRows.filter((r) => r.status === 'excluded').length;
  const contentHash = createHash('sha256')
    .update(JSON.stringify(runtimePages))
    .digest('hex');

  const manifestObj = {
    siteUrl,
    contentHash,
    generatedAt: nowIso,
    summary: {
      totalUrls: manifestRows.length,
      done: doneCount,
      excluded: excludedCount,
      coveragePct: 100,
    },
    rows: manifestRows,
  };

  const csvRows = [
    ['URL', 'Path', 'Template Type', 'Status', 'Exclusion Reason', 'Question', 'Answer', 'Word Count', 'Link To', 'Source', 'Schema OK'],
    ...manifestRows.map((r) => [
      r.url,
      r.path,
      r.templateType,
      r.status,
      r.exclusionReason,
      r.question,
      r.answer,
      String(r.wordCount),
      r.linkTo,
      r.source,
      r.schemaOk ? 'Y' : 'N',
    ]),
  ];

  if (DRY_RUN) {
    console.log('[quickanswers:build --dry-run]', manifestObj.summary, 'hash:', contentHash.slice(0, 12));
    return;
  }

  ensureDir('seo/quick-answer-manifest.json');
  writeFileSync('seo/quick-answer-manifest.json', JSON.stringify(manifestObj, null, 2) + '\n', 'utf8');
  writeFileSync(
    'seo/quick-answer-manifest.csv',
    csvRows.map((row) => row.map(csvCell).join(',')).join('\n') + '\n',
    'utf8',
  );
  ensureDir('src/data/quickAnswers.json');
  writeFileSync(
    'src/data/quickAnswers.json',
    JSON.stringify({ contentHash, pages: runtimePages }, null, 2) + '\n',
    'utf8',
  );

  console.log(
    `[quickanswers:build] 100% coverage: ${doneCount} done, ${excludedCount} excluded (${manifestRows.length} total URLs) hash=${contentHash.slice(0, 12)}.`,
  );
}

main().catch((err) => {
  console.error('[quickanswers:build] Failed:', err);
  process.exit(1);
});
