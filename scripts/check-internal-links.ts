import { existsSync, readFileSync } from 'node:fs';
import { noindexRoutes, normalizePath } from '../src/lib/seo';

type LinkItem = {
  to: string;
  anchor: string;
  type: 'contextual' | 'related' | 'outbound';
  isExactKeyword?: boolean;
  keywordKey?: string;
  sourceId?: string;
};

type PagePlan = {
  path: string;
  title: string;
  pageType: string;
  breadcrumbs: Array<{ to: string; label: string }>;
  contextual: LinkItem[];
  related: LinkItem[];
  outbound: LinkItem[];
};

type FullPlan = {
  mode: string;
  keywordsHash: string;
  stats: Record<string, number>;
  pages: Record<string, PagePlan>;
};

const CHECK_EXTERNAL = process.argv.includes('--check-external');
const noindexSet = new Set(noindexRoutes.map((r) => normalizePath(r.path)));

async function main() {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!existsSync('seo/link-plan.json')) {
    console.error('[links:check] Missing seo/link-plan.json. Run npm run links:build first.');
    process.exit(1);
  }
  if (!existsSync('seo/keywords.json') || !existsSync('seo/outbound-sources.json')) {
    console.error('[links:check] Missing seo/keywords.json or seo/outbound-sources.json.');
    process.exit(1);
  }

  const plan = JSON.parse(readFileSync('seo/link-plan.json', 'utf8')) as FullPlan;
  const keywordRegistry = JSON.parse(readFileSync('seo/keywords.json', 'utf8')) as {
    keywords: Array<{ keyword: string; variants?: string[]; target: string }>;
  };
  const outboundRegistry = JSON.parse(readFileSync('seo/outbound-sources.json', 'utf8')) as {
    sources: Array<{ id: string; url: string; domain: string }>;
  };

  const allRegistryKeywords = new Set<string>();
  for (const k of keywordRegistry.keywords) {
    allRegistryKeywords.add(k.keyword.trim().toLowerCase());
    for (const v of k.variants || []) allRegistryKeywords.add(v.trim().toLowerCase());
  }

  const allPaths = Object.keys(plan.pages);
  const pathSet = new Set(allPaths);

  // Core nav/footer targets present on every page via Layout.tsx
  const coreSitewideLinks = [
    '/',
    '/shop',
    '/categories',
    '/blog',
    '/peptide-guide',
    '/contact',
    '/faq',
    '/shipping',
    '/about-us',
    '/peptide-calculator',
    '/coas',
    '/peptide-information',
    '/peptide-research',
    '/terms',
    '/privacy',
    '/refund-returns',
  ].filter((p) => pathSet.has(p));

  const inboundCounts = new Map<string, number>();
  allPaths.forEach((p) => inboundCounts.set(p, 0));

  // Graph adjacency (contextual + related + sitewide core + /shop -> all products)
  const adjacency = new Map<string, Set<string>>();
  for (const p of allPaths) {
    const out = new Set<string>(coreSitewideLinks.filter((c) => c !== p));
    if (p === '/shop') {
      allPaths.filter((x) => x.startsWith('/product/')).forEach((prod) => out.add(prod));
    }
    adjacency.set(p, out);
  }

  // Anchor tracking for cannibalization & exact-share checks
  const exactAnchorTargets = new Map<string, Set<string>>();
  const targetAnchorStats = new Map<string, { exact: number; total: number }>();

  for (const page of Object.values(plan.pages)) {
    const seenInternalTargets = new Set<string>();

    // Caps check
    if (page.contextual.length < 8 || page.contextual.length > 15) {
      errors.push(`Contextual link cap violation on ${page.path}: ${page.contextual.length} (expected 8-15)`);
    }
    if (page.related.length < 3 || page.related.length > 6) {
      errors.push(`Related link cap violation on ${page.path}: ${page.related.length} (expected 3-6)`);
    }
    if (page.outbound.length < 2 || page.outbound.length > 3) {
      errors.push(`Outbound link cap violation on ${page.path}: ${page.outbound.length} (expected 2-3)`);
    }

    for (const link of [...page.contextual, ...page.related]) {
      if (link.to === page.path) {
        errors.push(`Self-referencing link on ${page.path}`);
      }
      if (noindexSet.has(link.to)) {
        errors.push(`Link to noindex route ${link.to} on ${page.path}`);
      }
      if (!pathSet.has(link.to)) {
        errors.push(`Broken internal link target ${link.to} on ${page.path}`);
      }
      if (seenInternalTargets.has(link.to)) {
        errors.push(`Duplicate internal target ${link.to} on ${page.path}`);
      }
      seenInternalTargets.add(link.to);
      adjacency.get(page.path)?.add(link.to);
      inboundCounts.set(link.to, (inboundCounts.get(link.to) ?? 0) + 1);

      if (link.type === 'contextual') {
        const lowerAnchor = link.anchor.trim().toLowerCase();
        if (!exactAnchorTargets.has(lowerAnchor)) exactAnchorTargets.set(lowerAnchor, new Set());
        exactAnchorTargets.get(lowerAnchor)!.add(link.to);

        const stats = targetAnchorStats.get(link.to) ?? { exact: 0, total: 0 };
        stats.total += 1;
        if (link.isExactKeyword) stats.exact += 1;
        targetAnchorStats.set(link.to, stats);
      }
    }

    // Outbound checks
    const seenOutboundUrls = new Set<string>();
    for (const ext of page.outbound) {
      if (!ext.to.startsWith('https://')) {
        errors.push(`Non-HTTPS outbound link ${ext.to} on ${page.path}`);
      }
      if (seenOutboundUrls.has(ext.to)) {
        errors.push(`Duplicate outbound URL ${ext.to} on ${page.path}`);
      }
      seenOutboundUrls.add(ext.to);
      if (allRegistryKeywords.has(ext.anchor.trim().toLowerCase())) {
        errors.push(`Outbound anchor "${ext.anchor}" on ${page.path} reuses a target registry keyword`);
      }
    }
  }

  // Add /shop -> product inbound links (rendered in Shop catalog grid and prerender HTML)
  for (const p of allPaths) {
    if (p.startsWith('/product/')) {
      inboundCounts.set(p, (inboundCounts.get(p) ?? 0) + 1);
    }
  }

  // 1. Orphan & minimum inbound check (>= 3 inbound internal links)
  const orphans: string[] = [];
  for (const [p, count] of inboundCounts.entries()) {
    if (count < 3) {
      orphans.push(`${p} (${count})`);
      errors.push(`Page ${p} has fewer than 3 internal inbound links (${count})`);
    }
  }

  // 2. Reachability from homepage (<= 3 clicks)
  const bfsFrom = (start: string): Map<string, number> => {
    const dist = new Map<string, number>([[start, 0]]);
    const queue = [start];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const d = dist.get(cur)!;
      for (const nxt of adjacency.get(cur) || []) {
        if (!dist.has(nxt)) {
          dist.set(nxt, d + 1);
          queue.push(nxt);
        }
      }
    }
    return dist;
  };

  const homeDist = bfsFrom('/');
  let maxHomeDepth = 0;
  for (const p of allPaths) {
    const d = homeDist.get(p);
    if (d === undefined) {
      errors.push(`Unreachable page from homepage: ${p}`);
    } else {
      if (d > maxHomeDepth) maxHomeDepth = d;
      if (d > 3) errors.push(`Page ${p} is ${d} clicks from homepage (max 3)`);
    }
  }

  // Pairwise reachability (<= 2 clicks via core + page graph)
  let maxPairwiseDepth = 0;
  for (const p of allPaths) {
    const dist = bfsFrom(p);
    for (const target of allPaths) {
      const d = dist.get(target);
      if (d === undefined || d > 2) {
        errors.push(`Pairwise click depth ${p} -> ${target} is ${d ?? 'unreachable'} (max 2)`);
        break;
      }
      if (d > maxPairwiseDepth) maxPairwiseDepth = d;
    }
  }

  // 3. Cannibalization & exact-anchor share check
  for (const [anchor, targets] of exactAnchorTargets.entries()) {
    if (targets.size > 1) {
      errors.push(`Anchor cannibalization: "${anchor}" points to multiple URLs: ${[...targets].join(', ')}`);
    }
  }
  let maxExactShare = 0;
  for (const [target, stats] of targetAnchorStats.entries()) {
    if (stats.total >= 4) {
      const ratio = stats.exact / stats.total;
      if (ratio > maxExactShare) maxExactShare = ratio;
      if (ratio > 0.55) {
        warnings.push(`High exact-anchor share for ${target}: ${(ratio * 100).toFixed(1)}% (${stats.exact}/${stats.total})`);
      }
    }
  }

  // 4. Server-delivered prerender HTML check (when dist/ exists)
  if (existsSync('dist/index.html')) {
    const sampleFiles = [
      'dist/index.html',
      'dist/shop/index.html',
      'dist/faq/index.html',
      'dist/product/tirzepatide/index.html',
    ];
    for (const file of sampleFiles) {
      if (!existsSync(file)) continue;
      const html = readFileSync(file, 'utf8');
      if (!html.includes('data-autolink="1"') && !html.includes("data-autolink='1'")) {
        errors.push(`Prerendered HTML missing data-autolink="1" links: ${file}`);
      }
    }
  }

  // 5. Optional live outbound URL check
  let externalChecked = 0;
  if (CHECK_EXTERNAL) {
    for (const src of outboundRegistry.sources) {
      externalChecked += 1;
      try {
        const res = await fetch(src.url, {
          method: 'GET',
          redirect: 'follow',
          signal: AbortSignal.timeout(10_000),
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ResearchPeptidesUK-LinkCheck/1.0)' },
        });
        if (!res.ok) {
          errors.push(`Outbound source ${src.id} (${src.url}) returned HTTP ${res.status}`);
        }
      } catch (e) {
        errors.push(`Outbound source ${src.id} (${src.url}) fetch error: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  const minInbound = Math.min(...inboundCounts.values());
  console.log(
    JSON.stringify(
      {
        status: errors.length === 0 ? 'PASS' : 'FAIL',
        pagesChecked: allPaths.length,
        minInboundLinks: minInbound,
        orphans: orphans.length,
        maxClickDepthFromHome: maxHomeDepth,
        maxPairwiseClickDepth: maxPairwiseDepth,
        maxExactAnchorSharePct: Number((maxExactShare * 100).toFixed(1)),
        externalUrlsChecked: externalChecked,
        warnings: warnings.length,
        errors: errors.length,
      },
      null,
      2,
    ),
  );

  if (warnings.length > 0) console.warn('Warnings:\n' + warnings.join('\n'));
  if (errors.length > 0) {
    console.error('Errors:\n' + errors.slice(0, 30).join('\n'));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[links:check] Failed:', err);
  process.exit(1);
});
