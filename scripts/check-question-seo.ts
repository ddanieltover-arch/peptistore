import { existsSync, readFileSync } from 'node:fs';

type QaItem = {
  id: string;
  type: string;
  q: string;
  a: string;
  answerSource: string;
};

type PagePlan = {
  path: string;
  heading: string;
  items: QaItem[];
};

type FullPlan = {
  contentHash: string;
  stats: {
    totalBankQuestions: number;
    readyQuestions: number;
    needsFactQuestions: number;
    pagesCovered: number;
  };
  pages: Record<string, PagePlan>;
};

async function main() {
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const file of ['seo/facts.json', 'seo/facts.missing.md', 'seo/questions.json', 'seo/question-plan.json', 'src/data/questionPlan.json']) {
    if (!existsSync(file)) errors.push(`Missing required file: ${file}`);
  }
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
  }

  const bank = JSON.parse(readFileSync('seo/questions.json', 'utf8')) as {
    questions: Array<{ id: string; status: string }>;
  };
  const needsFactIds = new Set(bank.questions.filter((q) => q.status === 'needs-fact').map((q) => q.id));

  const plan = JSON.parse(readFileSync('seo/question-plan.json', 'utf8')) as FullPlan;
  const faqSetSignatures = new Map<string, string[]>();
  let totalPublishedQa = 0;

  for (const page of Object.values(plan.pages)) {
    const count = page.items.length;
    const isProduct = page.path.startsWith('/product/');
    if (isProduct && (count < 4 || count > 8)) {
      errors.push(`Product page ${page.path} has ${count} Q&As (expected 4-8)`);
    }
    if (!isProduct && (count < 4 || count > 10)) {
      errors.push(`Page ${page.path} has ${count} Q&As (expected 4-10)`);
    }

    const sig = page.items.map((i) => i.q).join(' || ');
    if (!faqSetSignatures.has(sig)) faqSetSignatures.set(sig, []);
    faqSetSignatures.get(sig)!.push(page.path);

    for (const item of page.items) {
      totalPublishedQa += 1;
      if (needsFactIds.has(item.id)) {
        errors.push(`Published needs-fact question ${item.id} on ${page.path}`);
      }
      if (!item.answerSource || !item.answerSource.trim()) {
        errors.push(`Missing answerSource for ${item.id} on ${page.path}`);
      }
      if (/\{[a-zA-Z0-9_]+\}/.test(item.q) || /\{[a-zA-Z0-9_]+\}/.test(item.a)) {
        errors.push(`Unresolved placeholder in ${item.id} on ${page.path}`);
      }
      if (item.a.trim().length < 30) {
        errors.push(`Too-short answer in ${item.id} on ${page.path}`);
      }
    }
  }

  let duplicateSets = 0;
  for (const [sig, paths] of faqSetSignatures.entries()) {
    if (paths.length > 1) {
      duplicateSets += 1;
      errors.push(`Identical FAQ set across multiple pages (${paths.join(', ')}): ${sig.slice(0, 80)}`);
    }
  }

  // Server HTML + JSON-LD check when dist/ exists
  if (existsSync('dist/index.html')) {
    const sampleFiles = [
      'dist/index.html',
      'dist/shop/index.html',
      'dist/categories/index.html',
      'dist/product/tirzepatide/index.html',
      'dist/product/retatrutide/index.html',
    ];
    for (const file of sampleFiles) {
      if (!existsSync(file)) continue;
      const html = readFileSync(file, 'utf8');
      if (!html.includes('data-qa-auto="1"') && !html.includes("data-qa-auto='1'")) {
        errors.push(`Prerendered HTML missing data-qa-auto="1" block: ${file}`);
      }
      if (!html.includes('<details') || !html.includes('<summary>')) {
        errors.push(`Prerendered HTML missing accessible <details>/<summary> Q&A markup: ${file}`);
      }
      if (!html.includes('"@type":"FAQPage"')) {
        errors.push(`Prerendered HTML missing FAQPage JSON-LD: ${file}`);
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        status: errors.length === 0 ? 'PASS' : 'FAIL',
        pagesCovered: Object.keys(plan.pages).length,
        totalPublishedQa,
        readyBankQuestions: plan.stats.readyQuestions,
        needsFactBankQuestions: plan.stats.needsFactQuestions,
        duplicateFaqSets: duplicateSets,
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
  console.error('[questions:check] Failed:', err);
  process.exit(1);
});
