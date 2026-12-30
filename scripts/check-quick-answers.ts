import { existsSync, readFileSync } from 'node:fs';
import { noindexRoutes, normalizePath, staticSeoRoutes } from '../src/lib/seo';

type ManifestRow = {
  url: string;
  path: string;
  templateType: string;
  status: 'done' | 'excluded';
  exclusionReason: string;
  question: string;
  answer: string;
  wordCount: number;
  linkTo: string;
  linkAnchor: string;
  source: string;
  schemaOk: boolean;
};

type Manifest = {
  contentHash: string;
  summary: { totalUrls: number; done: number; excluded: number; coveragePct: number };
  rows: ManifestRow[];
};

const LEGAL_EXCLUDED = new Set(['/terms', '/privacy']);
const NOINDEX_EXCLUDED = new Set(noindexRoutes.map((r) => normalizePath(r.path)));

function main() {
  const errors: string[] = [];

  for (const file of ['seo/quick-answer-manifest.json', 'seo/quick-answer-manifest.csv', 'src/data/quickAnswers.json']) {
    if (!existsSync(file)) errors.push(`Missing required file: ${file}`);
  }
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
  }

  const manifest = JSON.parse(readFileSync('seo/quick-answer-manifest.json', 'utf8')) as Manifest;
  const rowsByPath = new Map(manifest.rows.map((r) => [r.path, r]));

  // Verify every static & noindex route is accounted for
  for (const r of [...staticSeoRoutes, ...noindexRoutes]) {
    const p = normalizePath(r.path);
    if (!rowsByPath.has(p)) errors.push(`Route missing from quick-answer manifest: ${p}`);
  }

  const seenQuestions = new Map<string, string>();
  const seenAnswers = new Map<string, string>();
  let minWords = Infinity;
  let maxWords = 0;

  for (const row of manifest.rows) {
    const isExcludedExpected = LEGAL_EXCLUDED.has(row.path) || NOINDEX_EXCLUDED.has(row.path);

    if (isExcludedExpected) {
      if (row.status !== 'excluded' || !row.exclusionReason) {
        errors.push(`Excluded page ${row.path} must have status="excluded" and exclusionReason`);
      }
      if (row.question || row.answer) {
        errors.push(`Excluded page ${row.path} must not contain Quick Answer text`);
      }
      continue;
    }

    if (row.status !== 'done') {
      errors.push(`Qualifying page ${row.path} is not done (status=${row.status})`);
      continue;
    }
    if (!row.question || !row.question.trim().endsWith('?')) {
      errors.push(`Invalid question on ${row.path}: "${row.question}"`);
    }
    if (row.answer.includes('...') || row.answer.includes('…')) {
      errors.push(`Truncated ellipsis detected in answer on ${row.path}`);
    }
    if (/\{[a-zA-Z0-9_]+\}/.test(row.question) || /\{[a-zA-Z0-9_]+\}/.test(row.answer)) {
      errors.push(`Unresolved placeholder on ${row.path}`);
    }
    if (row.wordCount < 40 || row.wordCount > 65) {
      errors.push(`Word count out of range (40-65) on ${row.path}: ${row.wordCount} words`);
    }
    minWords = Math.min(minWords, row.wordCount);
    maxWords = Math.max(maxWords, row.wordCount);

    const qKey = row.question.trim().toLowerCase();
    if (seenQuestions.has(qKey)) {
      errors.push(`Duplicate question on ${row.path} and ${seenQuestions.get(qKey)}`);
    } else {
      seenQuestions.set(qKey, row.path);
    }

    const aKey = row.answer.trim().toLowerCase();
    if (seenAnswers.has(aKey)) {
      errors.push(`Duplicate answer on ${row.path} and ${seenAnswers.get(aKey)}`);
    } else {
      seenAnswers.set(aKey, row.path);
    }
  }

  // Server HTML & single-FAQPage schema verification when dist/ exists
  if (existsSync('dist/index.html')) {
    const mustHaveQa = [
      'dist/index.html',
      'dist/shop/index.html',
      'dist/categories/index.html',
      'dist/shipping/index.html',
      'dist/refund-returns/index.html',
      'dist/product/tirzepatide/index.html',
      'dist/product/retatrutide/index.html',
    ];
    for (const file of mustHaveQa) {
      if (!existsSync(file)) continue;
      const html = readFileSync(file, 'utf8');
      if (!html.includes('data-quick-answer="1"') && !html.includes("data-quick-answer='1'")) {
        errors.push(`Prerendered HTML missing data-quick-answer="1": ${file}`);
      }
      const faqCount = (html.match(/"@type":"FAQPage"/g) || []).length;
      if (faqCount !== 1) {
        errors.push(`Expected exactly 1 FAQPage JSON-LD in ${file}, found ${faqCount}`);
      }
    }

    for (const excludedFile of ['dist/terms/index.html', 'dist/privacy/index.html']) {
      if (!existsSync(excludedFile)) continue;
      const html = readFileSync(excludedFile, 'utf8');
      if (html.includes('data-quick-answer="1"') || html.includes("data-quick-answer='1'")) {
        errors.push(`Excluded legal page must not have Quick Answer block: ${excludedFile}`);
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        status: errors.length === 0 ? 'PASS' : 'FAIL',
        totalUrls: manifest.summary.totalUrls,
        done: manifest.summary.done,
        excluded: manifest.summary.excluded,
        coveragePct: manifest.summary.coveragePct,
        wordCountRange: `${minWords}–${maxWords}`,
        errors: errors.length,
      },
      null,
      2,
    ),
  );

  if (errors.length > 0) {
    console.error('Errors:\n' + errors.slice(0, 30).join('\n'));
    process.exit(1);
  }
}

main();
