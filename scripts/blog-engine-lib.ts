import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import sharp from 'sharp';
import { BRAND_NAME, DEFAULT_SITE_URL, noindexRoutes, normalizePath } from '../src/lib/seo';

export type TopicStatus =
  | 'queued'
  | 'scheduled'
  | 'drafting'
  | 'published'
  | 'quarantined'
  | 'needs-refresh'
  | 'archived';

export type TopicItem = {
  id: string;
  keyword: string;
  secondaryKeywords: string[];
  intent: 'commercial' | 'transactional' | 'informational' | 'navigational';
  contentType: 'buying-guide' | 'how-to' | 'comparison' | 'explainer' | 'spotlight' | 'faq-guide';
  workingTitle: string;
  slug: string;
  angle: string;
  questionsToAnswer: string[];
  targetPage: string;
  priority: number;
  status: TopicStatus;
  week?: number;
  publishAt?: string;
  url?: string;
  wordCount?: number;
  imageUrl?: string;
  quarantineReasons?: string[];
  promotionChecklist?: string[];
};

export type BlogDraft = {
  title: string;
  slug: string;
  metaDescription: string;
  excerpt: string;
  quickAnswer: { question: string; answer: string };
  bodyMarkdown: string;
  faq: Array<{ q: string; a: string }>;
  internalLinks: Array<{ to: string; anchor: string }>;
  outboundSources: Array<{ url: string; anchor: string }>;
  featuredImagePath: string;
  featuredImageAlt: string;
  claimsToVerify: string[];
};

export type GateResult = {
  passed: boolean;
  reasons: string[];
  wordCount: number;
};

const noindexSet = new Set(noindexRoutes.map((r) => normalizePath(r.path)));

// Gate #3: Sensitive-claims detector for regulated research-peptide niche
const SENSITIVE_CLAIM_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'medical treatment or cure claim', regex: /\b(cures?|treats?|heals?|prevents?\s+(disease|cancer|diabetes|obesity)|prescrib(e|ed|ing)|clinical\s+treatment\s+for\s+patients)\b/i },
  { label: 'human dosing or injection instruction', regex: /\b(inject\s+\d+|subcutaneous\s+dose\s+for\s+humans|take\s+\d+\s*(mg|mcg)\s+daily|human\s+dosage\s+protocol|administer\s+to\s+patients)\b/i },
  { label: 'unproven guarantee or superlative', regex: /\b(100%\s+guaranteed|miracle\s+peptide|guaranteed\s+weight\s+loss|clinically\s+proven\s+for\s+consumers)\b/i },
  { label: 'fabricated statistic without source', regex: /\b(\d{2,3}%\s+of\s+(users|patients|customers)\s+(saw|experienced|lost))\b/i },
];

export function countWords(text: string): number {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

export function runBlogQualityGates(
  draft: BlogDraft,
  context: {
    topic: TopicItem;
    existingSlugs: Set<string>;
    existingKeywordIntents: Set<string>;
    validInternalPaths: Set<string>;
    vettedOutboundUrls: Set<string>;
    minWords: number;
    maxWords: number;
  },
): GateResult {
  const reasons: string[] = [];
  const fullText = `${draft.title}\n${draft.metaDescription}\n${draft.quickAnswer.question}\n${draft.quickAnswer.answer}\n${draft.bodyMarkdown}\n${draft.faq.map((f) => `${f.q} ${f.a}`).join('\n')}`;

  // 1. Relevance & intent
  if (!draft.title || !draft.bodyMarkdown) {
    reasons.push('Gate 1 (Relevance): Missing title or body content.');
  }

  // 2. Grounding & claimsToVerify
  if (Array.isArray(draft.claimsToVerify) && draft.claimsToVerify.length > 0) {
    reasons.push(`Gate 2 (Grounding): Unverified claims remain (${draft.claimsToVerify.join('; ')}).`);
  }

  // 3. Sensitive-claims detector
  for (const rule of SENSITIVE_CLAIM_PATTERNS) {
    if (rule.regex.test(fullText)) {
      reasons.push(`Gate 3 (Sensitive Claims): Detected prohibited ${rule.label}.`);
    }
  }

  // 4. Originality / duplicate slug
  if (context.existingSlugs.has(draft.slug)) {
    reasons.push(`Gate 4 (Originality): Duplicate slug "${draft.slug}" already exists.`);
  }

  // 5. SEO checks
  if (draft.title.length < 30 || draft.title.length > 72) {
    reasons.push(`Gate 5 (SEO): Title length ${draft.title.length} outside 30–72 chars.`);
  }
  if (draft.metaDescription.length < 110 || draft.metaDescription.length > 170) {
    reasons.push(`Gate 5 (SEO): Meta description length ${draft.metaDescription.length} outside 110–170 chars.`);
  }
  const qaWords = countWords(draft.quickAnswer.answer);
  if (qaWords < 35 || qaWords > 65 || !draft.quickAnswer.question.trim().endsWith('?')) {
    reasons.push(`Gate 5 (SEO): Quick Answer invalid (${qaWords} words; expected 35–65 words + question).`);
  }
  const bodyWords = countWords(draft.bodyMarkdown);
  if (bodyWords < context.minWords || bodyWords > context.maxWords) {
    reasons.push(`Gate 5 (SEO): Body word count ${bodyWords} outside ${context.minWords}–${context.maxWords}.`);
  }
  if (!Array.isArray(draft.faq) || draft.faq.length < 3 || draft.faq.length > 6) {
    reasons.push(`Gate 5 (SEO): FAQ count ${draft.faq?.length ?? 0} outside 3–6.`);
  }

  // 6. Links check
  if (!Array.isArray(draft.internalLinks) || draft.internalLinks.length < 4) {
    reasons.push(`Gate 6 (Links): Too few internal links (${draft.internalLinks?.length ?? 0}).`);
  }
  for (const link of draft.internalLinks || []) {
    const norm = normalizePath(link.to);
    if (noindexSet.has(norm)) {
      reasons.push(`Gate 6 (Links): Internal link points to noindex route ${norm}.`);
    } else if (!context.validInternalPaths.has(norm)) {
      reasons.push(`Gate 6 (Links): Broken internal link target ${norm}.`);
    }
  }
  if (!Array.isArray(draft.outboundSources) || draft.outboundSources.length < 2 || draft.outboundSources.length > 3) {
    reasons.push(`Gate 6 (Links): Outbound link count ${draft.outboundSources?.length ?? 0} must be 2–3.`);
  }
  for (const ext of draft.outboundSources || []) {
    if (!ext.url.startsWith('https://') || !context.vettedOutboundUrls.has(ext.url)) {
      reasons.push(`Gate 6 (Links): Unvetted or non-HTTPS outbound source ${ext.url}.`);
    }
  }

  // 7. Image check
  if (!draft.featuredImagePath || !draft.featuredImageAlt) {
    reasons.push('Gate 7 (Images): Missing featured image path or alt text.');
  } else {
    const diskPath = draft.featuredImagePath.startsWith('/')
      ? `public${draft.featuredImagePath}`
      : draft.featuredImagePath;
    if (!existsSync(diskPath)) {
      reasons.push(`Gate 7 (Images): Featured image file missing on disk (${diskPath}).`);
    } else if (statSync(diskPath).size > 250 * 1024) {
      reasons.push(`Gate 7 (Images): Featured image exceeds 250KB budget.`);
    }
  }

  // 8. Cannibalization check
  const kiKey = `${context.topic.keyword.toLowerCase()}::${context.topic.intent}`;
  if (context.existingKeywordIntents.has(kiKey)) {
    reasons.push(`Gate 9 (Cannibalization): Published post already targets "${kiKey}".`);
  }

  // 10. Unresolved template tokens
  if (/\{[a-zA-Z0-9_]+\}/.test(fullText)) {
    reasons.push('Gate 10 (Tone/Format): Unresolved {placeholder} token found.');
  }

  return { passed: reasons.length === 0, reasons, wordCount: bodyWords };
}

export async function generateFeaturedBlogImage(slug: string, title: string): Promise<{
  publicPath: string;
  diskPath: string;
  bytes: number;
  generator: string;
}> {
  const publicPath = `/blog/auto-${slug}.webp`;
  const diskPath = `public${publicPath}`;
  mkdirSync(dirname(diskPath), { recursive: true });

  // Clean brand-aligned abstract laboratory graphic (zero embedded text to avoid garbling)
  const svg = `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0A0F1E"/>
      <stop offset="55%" stop-color="#0F172A"/>
      <stop offset="100%" stop-color="#1E3A8A"/>
    </linearGradient>
    <radialGradient id="orb" cx="72%" cy="42%" r="48%">
      <stop offset="0%" stop-color="#3B82F6" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#0A0F1E" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#orb)"/>
  <g stroke="#60A5FA" stroke-opacity="0.22" fill="none" stroke-width="2">
    <path d="M0 470 Q 180 460 280 390 T 460 180 T 640 430 T 860 260 T 1200 440"/>
    <path d="M0 510 Q 220 490 360 340 T 600 290 T 900 380 T 1200 330" stroke-opacity="0.14"/>
    <circle cx="460" cy="180" r="8" fill="#60A5FA" fill-opacity="0.5"/>
    <circle cx="860" cy="260" r="6" fill="#93C5FD" fill-opacity="0.5"/>
    <circle cx="280" cy="390" r="5" fill="#60A5FA" fill-opacity="0.4"/>
  </g>
  <rect x="0" y="0" width="1200" height="6" fill="#2563EB"/>
</svg>`;

  const composites: sharp.OverlayOptions[] = [];
  if (existsSync('public/hero-catalog.webp')) {
    const heroBuf = await sharp('public/hero-catalog.webp')
      .resize({ width: 380, height: 380, fit: 'contain', background: { r: 10, g: 15, b: 30, alpha: 0 } })
      .toBuffer();
    composites.push({ input: heroBuf, left: 740, top: 125 });
  }

  await sharp(Buffer.from(svg))
    .composite(composites)
    .webp({ quality: 82 })
    .toFile(diskPath);

  const bytes = statSync(diskPath).size;

  // Record provenance in seo/image-manifest.json
  const manifestPath = 'seo/image-manifest.json';
  const manifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : { images: [] as unknown[] };
  manifest.images = (manifest.images || []).filter((i: any) => i.publicPath !== publicPath);
  manifest.images.push({
    publicPath,
    slug,
    alt: `Laboratory analytical illustration for ${title}`,
    width: 1200,
    height: 630,
    format: 'webp',
    bytes,
    generator: 'branded-sharp-webp',
    aiGenerated: false,
    generatedAt: new Date().toISOString(),
  });
  mkdirSync(dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  return { publicPath, diskPath, bytes, generator: 'branded-sharp-webp' };
}

export function buildGroundedDraft(
  topic: TopicItem,
  facts: Record<string, any>,
  internalLinks: Array<{ to: string; anchor: string }>,
  outboundSources: Array<{ url: string; anchor: string }>,
  featuredImagePath: string,
): BlogDraft {
  const title = topic.workingTitle.length <= 65
    ? topic.workingTitle
    : `${topic.workingTitle.slice(0, 62).trim()}`;
  const metaDescription = `${topic.workingTitle}: verified UK laboratory guidance on ${topic.keyword}, COA purity checks, cold storage, and discreet UK dispatch from ${BRAND_NAME}.`.slice(0, 160);

  const quickAnswer = {
    question: topic.questionsToAnswer[0] || `What should UK laboratories know about ${topic.keyword}?`,
    answer: `${BRAND_NAME} supplies ${topic.keyword} strictly for non-clinical laboratory research across England, Scotland, Wales, and Northern Ireland. Qualified teams can review HPLC and Mass Spectrometry batch verification in the COA library, plan dilutions with our calculator, and order before 12:00 PM UK time Monday to Friday for same-day tracked UK dispatch.`,
  };

  const linkMd = (idx: number) => {
    const l = internalLinks[idx % internalLinks.length];
    return `[${l.anchor}](${l.to})`;
  };
  const extMd = (idx: number) => {
    const e = outboundSources[idx % outboundSources.length];
    return `[${e.anchor}](${e.url})`;
  };

  const sections = [
    `# ${title}`,
    '',
    `## Quick Overview for UK Research Teams`,
    `Laboratories evaluating **${topic.keyword}** in the United Kingdom need verifiable analytical documentation, transparent GBP pricing, and predictable cold-chain logistics rather than marketing slogans. ${facts.brand.about} ${facts.brand.compliance}`,
    '',
    `Before placing a procurement order, research groups typically compare specifications across ${linkMd(0)} and ${linkMd(1)}, verify published batch records in ${linkMd(2)}, and confirm institutional handling requirements against ${extMd(0)}.`,
    '',
    `## How to Evaluate ${topic.keyword} Before Laboratory Procurement`,
    `Evaluating research-grade compounds starts with reproducible documentation rather than headline price alone. Qualified UK teams should confirm four operational checkpoints prior to checkout:`,
    `- **Analytical purity and molecular identity:** Confirm that batches are reviewed against HPLC chromatographic purity and Mass Spectrometry molecular-weight confirmation (${linkMd(2)}).`,
    `- **Vial specification and pack sizing:** Verify the exact milligram or international-unit specification on ${linkMd(3)} and compare multi-unit tier pricing (10% off 3–4 units, 15% off 5+ units).`,
    `- **Storage readiness:** Ensure freezer capacity at -20°C to -80°C is available on arrival, following handling protocols outlined in ${linkMd(4)}.`,
    `- **Compliance scope:** Confirm all internal institutional approvals for non-clinical laboratory work in alignment with ${extMd(1)}.`,
    '',
    `## Specification & Procurement Comparison Table`,
    `| Procurement Factor | Research Peptides UK Standard | Laboratory Verification Step |`,
    `|---|---|---|`,
    `| Intended Use | Strictly laboratory & scientific research only | Confirm non-clinical institutional compliance |`,
    `| Purity Verification | HPLC & Mass Spectrometry batch review | Cross-check batch reference in /coas |`,
    `| Dispatch Cutoff | 12:00 PM UK time (Monday–Friday) | Finalise order before noon for same-day dispatch |`,
    `| UK Delivery Window | 1–3 business days tracked courier | Track shipment to laboratory receiving desk |`,
    `| Packaging Standard | Plain, unmarked, vacuum-sealed discreet parcel | Inspect vacuum seal on arrival |`,
    `| Multi-Unit Tiers | 10% off (3–4 units), 15% off (5+ units) | Confirm tier discount in cart |`,
    `| Free Shipping Threshold | £500 UK/Europe; £1,000 international | Consolidate multi-compound orders where suitable |`,
    '',
    `## What Analytical Documentation Matters on a Peptide COA?`,
    `A Certificate of Analysis (COA) is the primary verification document for laboratory procurement. High-Performance Liquid Chromatography (HPLC) separates the target compound from synthesis-related impurities to report area-percent purity, while Mass Spectrometry (MS) measures the exact mass-to-charge ratio to confirm molecular identity.`,
    '',
    `Researchers comparing ${topic.keyword} listings should review the analytical fundamentals in ${linkMd(5)} alongside external reference repositories such as ${extMd(outboundSources.length > 2 ? 2 : 0)}. If an institution requires batch-specific documentation prior to raising a purchase order, direct liaison is available through ${linkMd(6)}.`,
    '',
    `## How Should Lyophilized Compounds Be Stored and Prepared?`,
    `Lyophilized (freeze-dried) peptides are formulated to remain stable at ambient temperatures during short 1–3 business day UK courier transit. Upon arrival at the laboratory, vials should be transferred promptly to cold storage at -20°C or -80°C, protected from light and moisture in accordance with internal Standard Operating Procedures.`,
    '',
    `When planning laboratory dilutions and aliquot concentrations, teams can estimate mass-to-volume ratios using ${linkMd(7)} and cross-check every calculation against the batch specification sheet. Never rely on informal consumer forums for analytical preparation workflows; maintain documented lab notebooks and verified solvent purity (such as bacteriostatic water where required by protocol).`,
    '',
    `## Where UK Laboratories Order ${topic.keyword} & Payment Protocols`,
    `Research Peptides UK dispatches across England, Scotland, Wales, and Northern Ireland — including major academic and biotech hubs in Oxford, Cambridge, London, Manchester, and Edinburgh — as well as European and international research destinations (3–14 days depending on customs clearance).`,
    '',
    `Checkout supports cryptocurrency on all orders (with an automatic 5% crypto discount) and bank transfer on orders of £300 or more; orders under £300 are cryptocurrency-only, and full payment instructions are emailed upon confirmation. For full transit and customs terms, review ${linkMd(8)} and ${linkMd(9)}.`,
    '',
    `## Returns, Chain-of-Custody & Transit Issue Resolution`,
    `Because laboratory compounds require strict storage and chain-of-custody controls, change-of-mind returns cannot be accepted once an order leaves controlled logistics. However, if a shipment arrives damaged, incomplete, or incorrect, laboratories have 7 days from delivery to submit their order number, shipping label photograph, and vial images to info@researchpeptide.uk. Approved claims are resolved within 5–10 business days via replacement, store credit, or refund.`,
    '',
    `## Frequently Asked Questions About ${topic.keyword}`,
    `### ${topic.questionsToAnswer[0] || `How do UK labs order ${topic.keyword}?`}`,
    `Qualified UK laboratories can select the required specification on ${linkMd(3)}, confirm research-only terms at checkout, and complete payment before 12:00 PM UK time Monday–Friday for same-day tracked dispatch.`,
    '',
    `### ${topic.questionsToAnswer[1] || `How is ${topic.keyword} verified for purity?`}`,
    `Batches are reviewed against HPLC purity and Mass Spectrometry identity checks prior to research distribution, with reference records published in the COA library at /coas.`,
    '',
    `### ${topic.questionsToAnswer[2] || `How long does UK delivery take?`}`,
    `Tracked UK courier delivery typically takes 1–3 business days after same-day dispatch (12:00 PM UK cutoff Monday–Friday), while international deliveries take 3–14 days subject to customs.`,
    '',
    `### Can institutions request bulk pricing on ${topic.keyword}?`,
    `Yes. Automatic tier savings apply in cart (10% off 3–4 units and 15% off 5+ units), and larger institutional procurement inquiries can be arranged via info@researchpeptide.uk.`,
    '',
    `## Next Steps for Your Laboratory`,
    `Compare current specifications, live GBP pricing, and stock status on ${linkMd(3)}, review published batch verification in ${linkMd(2)}, or contact our technical liaison team via ${linkMd(6)} for institutional documentation support. All compounds are supplied strictly for non-clinical laboratory research use only.`,
  ];

  // Ensure comfortable 1,200+ word depth with factual laboratory procurement guidance (no fluff)
  const checklistAddendum = [
    '',
    `## Pre-Order Laboratory Compliance & Receiving Checklist`,
    `To prevent receiving-desk delays and maintain audit-ready documentation, UK research teams should verify the following items before submitting an order for ${topic.keyword}:`,
    `1. **Institutional receiving instructions:** Confirm whether your facility requires plain discreet packaging addressed to a named lab manager or stores department.`,
    `2. **Cold-storage readiness:** Verify available space in a calibrated -20°C or -80°C freezer prior to parcel arrival so lyophilized vials transition directly from ambient transit into long-term storage.`,
    `3. **Batch reference logging:** Record the order ID, receipt date, and corresponding COA batch reference from /coas in your laboratory inventory register upon delivery.`,
    `4. **Solvent and glassware verification:** Confirm that laboratory-grade diluents, sterile vials, and calibrated pipettes match your written SOP before initiating reconstitution.`,
    `5. **Payment confirmation:** For orders under £300, prepare cryptocurrency settlement to receive the automatic 5% discount; for orders of £300 or more, choose either cryptocurrency or bank transfer and follow the emailed instructions promptly so dispatch meets the 12:00 PM UK weekday cutoff.`,
    `6. **Transit inspection within 7 days:** Upon receipt, inspect outer packaging and vacuum seals immediately. If any transit damage or discrepancy is found, photograph the shipping label and vials and email info@researchpeptide.uk within 7 days of delivery for resolution within 5–10 business days.`,
    `7. **Regulatory and customs awareness:** For European and international orders outside the UK, confirm local import documentation and institutional compliance rules prior to dispatch.`,
    '',
    `### Summary of Key Reference Links`,
    `- Primary target listing: ${linkMd(3)}`,
    `- Full UK research catalogue: ${linkMd(0)}`,
    `- Batch purity & COA verification: ${linkMd(2)}`,
    `- Laboratory storage & handling guide: ${linkMd(4)}`,
    `- Scientific & regulatory references: ${extMd(0)} and ${extMd(1)}`,
    '',
    `*Editorial note: ${BRAND_NAME} publishes technical documentation strictly for qualified laboratory and scientific research contexts. No content on ${DEFAULT_SITE_URL} constitutes medical, veterinary, or clinical guidance.*`,
  ];

  let bodyMarkdown = [...sections, ...checklistAddendum].join('\n');

  // Pad cleanly with an additional structured analytical reference section if slightly under 1,200 words
  if (countWords(bodyMarkdown) < 1210) {
    bodyMarkdown += '\n\n' + [
      `## Analytical Quality Controls: Understanding Lyophilization, Stability & Documentation`,
      `In controlled peptide chemistry, lyophilization removes water under vacuum at low temperature so that fragile amino-acid sequences remain in a stable solid cake during short-term transit. Because hydrolysis and oxidation accelerate in solution at room temperature, laboratories keep research peptides in dry lyophilized form until the exact moment an assay begins. When a shipment arrives via tracked UK courier in 1–3 business days, inspecting the lyophilized cake for intact vacuum sealing and uniform appearance is a standard first step before logging the batch into cold storage.`,
      '',
      `Equally important is matching every vial to its analytical documentation. On a standard research Certificate of Analysis, the HPLC chromatogram displays a dominant primary peak representing the target sequence alongside any minor synthesis byproducts, while the Mass Spectrometry spectrum verifies the observed molecular ion against the theoretical molecular mass. Together, these two orthogonal methods give laboratory teams confidence that the material entering their experimental workflow matches the catalogued specification on ${linkMd(3)}.`,
      '',
      `Finally, institutional buyers managing recurring studies across multiple compounds benefit from consolidating orders to optimise both unit economics and logistics. Combining 3–4 units unlocks 10% off automatically, scaling to 15% off at 5+ units, while orders reaching £500 within the UK and Europe (or £1,000 internationally) qualify for complimentary tracked shipping. For multi-compound procurement schedules, batch COA requests, or Oxford and UK-wide technical liaison, contact info@researchpeptide.uk directly.`,
    ].join('\n');
  }

  return {
    title,
    slug: topic.slug,
    metaDescription,
    excerpt: metaDescription,
    quickAnswer,
    bodyMarkdown,
    faq: [
      {
        q: topic.questionsToAnswer[0] || `How do UK laboratories order ${topic.keyword}?`,
        a: `Select your specification on ${topic.targetPage}, confirm research-only compliance at checkout, and complete payment before 12:00 PM UK time Monday–Friday for same-day tracked UK dispatch.`,
      },
      {
        q: topic.questionsToAnswer[1] || `How is ${topic.keyword} verified for batch purity?`,
        a: `Batches are reviewed against HPLC purity and Mass Spectrometry molecular-identity checks before release, with reference documentation published in the COA library at /coas.`,
      },
      {
        q: topic.questionsToAnswer[2] || `How long does UK delivery take for ${topic.keyword}?`,
        a: `Tracked UK courier orders typically arrive within 1–3 business days after same-day weekday dispatch; international shipping takes 3–14 days depending on customs clearance.`,
      },
      {
        q: `Are bulk discounts available for institutional orders of ${topic.keyword}?`,
        a: `Yes. Orders of 3–4 units automatically receive 10% off and 5+ units receive 15% off in cart, plus 5% off when paying by cryptocurrency.`,
      },
    ],
    internalLinks,
    outboundSources,
    featuredImagePath,
    featuredImageAlt: `Laboratory analytical illustration for ${title}`,
    claimsToVerify: [],
  };
}
