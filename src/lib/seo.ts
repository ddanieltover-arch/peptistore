export const DEFAULT_SITE_URL = 'https://www.researchpeptide.uk';
export const BRAND_NAME = 'Research Peptides UK';
export const BRAND_EMAIL = 'info@researchpeptide.uk';
/** Leave empty until a WhatsApp contact is provided. Buttons stay hidden when this is blank. */
export const WHATSAPP_NUMBER: string = '';
export const WHATSAPP_URL = WHATSAPP_NUMBER
  ? `https://wa.me/${WHATSAPP_NUMBER.replace(/\D/g, '')}`
  : '';
export const DEFAULT_OG_IMAGE = '/og-image.png';
export const SEO_REVISED_DATE = '2026-12-30';

export type SeoPageType =
  | 'Homepage'
  | 'Product Listing'
  | 'Product Page'
  | 'Category Hub'
  | 'Blog Hub'
  | 'Article'
  | 'FAQ'
  | 'Guide'
  | 'Utility'
  | 'Trust'
  | 'Policy'
  | 'Support'
  | 'Private';

export type SeoRoute = {
  path: string;
  title: string;
  description: string;
  h1: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  pageType: SeoPageType;
  priority: number;
  changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  index: boolean;
  answer: string;
  revised: string;
};

export const seedKeywords = [
  'research peptides uk',
  'research peptides',
  'peptides buy uk',
  'buy peptides uk',
  'uk research peptides',
  'peptide research uk',
  'peptide science uk',
  'custom peptide synthesis',
  'semaglutide peptide uk',
  'glp-3',
  'buy ghrp 2',
  'peptides buy',
  'buy peptides online',
  'peptide buy',
  'peptides shop',
  'kpv peptide',
  'igf-1 peptide',
  'oxford peptides',
];

function route(
  path: string,
  title: string,
  description: string,
  h1: string,
  primaryKeyword: string,
  secondaryKeywords: string[],
  pageType: SeoPageType,
  priority: number,
  changefreq: SeoRoute['changefreq'],
  answer: string,
): SeoRoute {
  return { path, title, description, h1, primaryKeyword, secondaryKeywords, pageType, priority, changefreq, index: true, answer, revised: SEO_REVISED_DATE };
}

export const staticSeoRoutes: SeoRoute[] = [
  route('/', 'Research Peptides UK | Buy Research Peptides UK', 'Buy research peptides UK for laboratory use — how to buy, where to order, and UK pricing on catalogue listings with COA references and discreet dispatch.', 'Research Peptides UK for Laboratory Research', 'research peptides uk', ['research peptides', 'peptides buy uk', 'uk research peptides'], 'Homepage', 1, 'weekly', 'How to buy research peptides in the United Kingdom: compare this catalogue for COA references, variant pricing, and UK dispatch to London, Manchester, Scotland, Wales, and nationwide lab addresses. Where can UK laboratories order peptides? Through research-only product listings with documentation signals and discreet shipping — not for human or veterinary use.'),
  route('/shop', 'Buy Peptides UK | Research Peptide Catalog', 'Buy peptides UK online — how to buy, where to order in London, Manchester, Scotland and UK-wide, plus per-listing pricing with COA references.', 'Buy Research Peptides UK', 'buy peptides uk', ['peptides buy uk', 'buy peptides online', 'peptide buy', 'peptides shop'], 'Product Listing', 0.95, 'daily', 'How to buy peptides UK for laboratory research: use this shop to compare GLP, GHRP, KPV, IGF and specialist listings by class, COA documentation, variant size, and dispatch to London, Manchester, Wales, Scotland, and nationwide addresses. Where can I buy research peptides in the United Kingdom? Through research-only catalogue checkout with discreet shipping — not for human or veterinary use.'),
  route('/categories', 'UK Research Peptides | Category Hub', 'Browse UK research peptides by category — how to buy GLP, GHRP, KPV and IGF lines with UK pricing signals and catalog links.', 'UK Research Peptide Categories', 'uk research peptides', ['research peptides uk', 'glp-3', 'kpv peptide', 'igf-1 peptide'], 'Category Hub', 0.85, 'weekly', 'How to buy research peptides in the United Kingdom by category: shortlist GLP, GHRP, KPV, IGF and specialist classes, then open product pages for where to order in London, Manchester, Scotland, Wales, and UK-wide lab addresses. How much do peptides cost? Compare per-listing GBP prices and COA documentation before checkout — research-only supply.'),
  route('/blog', 'Peptide Research Blog UK | Scientific Insights', 'Read peptide research insights covering synthesis, purity, storage, GLP pathways, IGF signalling and laboratory protocol planning.', 'Peptide Research Insights', 'peptide research blog', ['research peptides', 'semaglutide peptide uk', 'igf-1 peptide'], 'Blog Hub', 0.8, 'weekly', 'The peptide research blog explains laboratory-focused concepts such as synthesis, analytical verification, peptide handling, and pathway research. It is designed as an educational source for non-clinical research planning, not as medical or consumption guidance.'),
  route('/faq', 'Research Peptides FAQ UK | Purity, Storage, Shipping', 'How to buy research peptides in the UK — purity, storage, shipping to London and Scotland, pricing, and research-only restrictions.', 'Researcher FAQ', 'research peptides faq', ['research peptides', 'uk research peptides', 'peptides buy uk'], 'FAQ', 0.75, 'monthly', 'How to buy research peptides in the United Kingdom, where UK laboratories order catalogue lines, and how much listings cost in GBP — plus purity checks, COA documentation, storage, dispatch to UK cities and nations, and research-only compliance for qualified buyers.'),
  route('/shipping', 'Research Peptide Shipping UK | Delivery Protocols', 'Review UK and international peptide shipping protocols, tracked dispatch, discreet packaging and customs responsibilities.', 'Shipping and Delivery', 'research peptide shipping uk', ['peptides buy uk', 'uk research peptides', 'peptides buy'], 'Support', 0.65, 'monthly', 'Research Peptides UK uses tracked and discreet logistics for research orders, with UK dispatch options and international delivery subject to customs clearance. Buyers remain responsible for verifying that imported research compounds comply with local laws and institutional rules.'),
  route('/contact', 'Oxford Peptides UK | Contact Research Peptides UK', 'Contact Research Peptides UK for Oxford and UK-wide research peptide support — COA requests, bulk orders, stability data, shipping and technical liaison.', 'Contact Research Peptides UK', 'oxford peptides', ['research peptides uk contact', 'uk research peptides', 'research peptides'], 'Support', 0.65, 'monthly', 'Researchers searching Oxford peptides or UK research peptide support can contact Research Peptides UK for batch documentation, COA references, institutional procurement, logistics questions, and technical liaison. We serve qualified laboratories across the UK including Oxfordshire with research-only compounds and discreet dispatch.'),
  route('/about-us', 'Peptide Lab UK | About Research Peptides UK', 'UK peptide lab supplier — how to buy research peptides, where UK teams order, and documentation-first dispatch nationwide.', 'About Research Peptides UK', 'peptide lab uk', ['uk research peptides', 'research peptides uk', 'research peptides'], 'Trust', 0.7, 'monthly', 'Where can I buy research peptides in the United Kingdom? Research Peptides UK supplies qualified laboratories with catalogue access, COA references, and UK dispatch to cities including London, Manchester, Edinburgh, and Cardiff. How to buy: compare listings, verify research-only terms, and checkout online — not for human or veterinary use.'),
  route('/peptide-guide', 'Peptide Guide UK | Research Handling Basics', 'Peptide guide UK — handling basics plus how to buy research peptides, where to order, and UK pricing checks before laboratory use.', 'Peptide Guide', 'peptide guide uk', ['research peptides', 'uk research peptides', 'peptides buy uk'], 'Guide', 0.85, 'monthly', 'How to buy research peptides in the UK starts with documentation and handling readiness: this guide covers synthesis, storage, reconstitution, and COA review, then links to the shop for where to order in the United Kingdom with research-only compliance.'),
  route('/peptide-calculator', 'Peptide Calculator | Research Reconstitution Tool', 'Use the peptide calculator for research planning estimates covering mass, diluent volume, concentration and target dose volume.', 'Peptide Calculator', 'peptide calculator', ['peptide guide uk', 'research peptides', 'uk research peptides'], 'Utility', 0.7, 'monthly', 'The peptide calculator estimates concentration and volume relationships for laboratory planning. Results should be checked against internal SOPs, batch documentation, and method-specific requirements before any research workflow is finalized.'),
  route('/coas', 'Tested Peptides UK | COA Library & Batch Verification', 'Tested peptides UK — COA library for how to verify batches before you buy research peptides in the United Kingdom.', 'Tested Peptides & COA Library', 'tested peptides', ['peptide coa uk', 'research peptides uk', 'uk research peptides'], 'Trust', 0.75, 'monthly', 'Before you buy research peptides in the UK, review tested peptide COA references here — batch IDs, HPLC purity, and test dates. Where can UK labs confirm quality? Use this library alongside product pages for London, Scotland, Wales, and nationwide dispatch listings.'),
  route('/peptide-information', 'Peptide Information UK | Synthesis and Purity Basics', 'Explore peptide chemistry information for research use, including synthesis, solubility, purification and analytical interpretation.', 'Peptide Information', 'peptide information uk', ['research peptides', 'uk research peptides', 'igf-1 peptide'], 'Guide', 0.8, 'monthly', 'Peptide information pages explain core laboratory concepts such as structure, synthesis, solubility, purification, and analytical review. The content is educational and intended to support non-clinical research workflows.'),
  route('/peptide-research', 'Peptide Research UK | GLP-3, KPV and IGF Briefs', 'Peptide research UK briefs — pathway education plus how to buy GLP, KPV and IGF research lines in the United Kingdom.', 'Peptide Research UK', 'peptide research uk', ['peptide research', 'peptide science uk', 'glp-3', 'kpv peptide', 'igf-1 peptide'], 'Guide', 0.85, 'monthly', 'Peptide research UK content covers GLP-3, KPV, IGF and related pathways for laboratory planning. When you are ready to order, use the catalog to see how to buy each compound in the United Kingdom, where UK dispatch applies, and how much specific listings cost in GBP — research-only.'),
  route('/terms', 'Terms and Conditions | Research Peptides UK', 'Read Research Peptides UK terms covering research-only use, buyer eligibility, compliance responsibilities and order policies.', 'Terms and Conditions', 'research peptides terms', ['research peptides', 'uk research peptides', 'peptides buy uk'], 'Policy', 0.35, 'yearly', 'The terms explain that Research Peptides UK products are sold strictly for laboratory research and scientific use, not human or veterinary use. Buyers are responsible for legal compliance, safe handling, and appropriate research qualifications.'),
  route('/privacy', 'Privacy Policy | Research Peptides UK', 'Review how Research Peptides UK handles researcher data, order information, security, retention and UK privacy rights.', 'Privacy Policy', 'research peptides privacy', ['research peptides', 'uk research peptides', 'peptides buy uk'], 'Policy', 0.35, 'yearly', 'The privacy policy describes how Research Peptides UK collects, protects, and retains researcher information for orders, support, compliance, and platform improvement, with UK GDPR and Data Protection Act principles in view.'),
  route('/refund-returns', 'Refunds and Returns | Research Peptides UK', 'Understand Research Peptides UK refund and returns policy for research compounds, shipping issues and batch concerns.', 'Refunds and Returns', 'research peptides returns', ['peptides buy uk', 'uk research peptides', 'research peptides'], 'Policy', 0.35, 'yearly', 'The refunds and returns policy explains how Research Peptides UK handles research-compound order issues, including the limits created by product integrity, chain-of-custody, and controlled logistics requirements.'),
];

export const noindexRoutes: SeoRoute[] = [
  ['/cart', 'Cart'],
  ['/checkout', 'Checkout'],
  ['/admin', 'Admin'],
  ['/login', 'Login'],
  ['/profile', 'Profile'],
  ['/orders', 'Orders'],
  ['/wishlist', 'Wishlist'],
  ['/search', 'Search Results'],
].map(([path, title]) => ({
  path,
  title: title + ' | ' + BRAND_NAME,
  description: title + ' page for ' + BRAND_NAME + '.',
  h1: title,
  primaryKeyword: title.toLowerCase(),
  secondaryKeywords: [],
  pageType: 'Private' as const,
  priority: 0,
  changefreq: 'yearly' as const,
  index: false,
  answer: 'This private or duplicate utility page is not intended for search indexing.',
  revised: SEO_REVISED_DATE,
}));

const allKnownRoutes = [...staticSeoRoutes, ...noindexRoutes];

export function normalizePath(pathname: string): string {
  if (!pathname) return '/';
  const [pathOnly] = pathname.split(/[?#]/);
  if (!pathOnly || pathOnly === '/') return '/';
  return pathOnly.replace(/\/+$/, '') || '/';
}

export function getSeoForPath(pathname: string): SeoRoute {
  const normalized = normalizePath(pathname);
  const exact = allKnownRoutes.find((candidate) => candidate.path === normalized);
  if (exact) return exact;
  if (normalized.startsWith('/product/')) {
    return route(normalized, 'Research Peptide Product | Research Peptides UK', 'How to buy this research peptide in the UK — pricing, where to order, COA signals, and UK dispatch.', 'Research Peptide Product', 'research peptides', ['peptides buy uk', 'uk research peptides'], 'Product Page', 0.8, 'weekly', 'How to buy this research peptide in the United Kingdom: review variant pricing, documentation signals, and research-only terms on the product page, then checkout for UK-wide dispatch including major cities and devolved nations — laboratory use only.');
  }
  if (normalized.startsWith('/blog/')) {
    return route(normalized, 'Peptide Research Article | Research Peptides UK', 'Read a peptide research article from Research Peptides UK covering laboratory-use peptide concepts and protocol planning.', 'Peptide Research Article', 'peptide research article', ['research peptides', 'uk research peptides'], 'Article', 0.7, 'monthly', 'Research articles explain peptide science topics for laboratory education and protocol planning, while avoiding medical or consumer-use claims.');
  }
  return {
    path: normalized,
    title: 'Page Not Found | ' + BRAND_NAME,
    description: 'The requested ' + BRAND_NAME + ' page could not be found.',
    h1: 'Page not found',
    primaryKeyword: 'page not found',
    secondaryKeywords: [],
    pageType: 'Private',
    priority: 0,
    changefreq: 'yearly',
    index: false,
    answer: 'This URL is not part of the current catalog or research library.',
    revised: SEO_REVISED_DATE,
  };
}

export function absoluteUrl(path = '/', siteUrl = DEFAULT_SITE_URL): string {
  const cleanBase = siteUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : '/' + path;
  return cleanBase + cleanPath;
}

export function assetUrl(path = DEFAULT_OG_IMAGE, siteUrl = DEFAULT_SITE_URL): string {
  if (/^https?:\/\//i.test(path)) return path;
  return absoluteUrl(path, siteUrl);
}

export function buildOrganizationJsonLd(siteUrl = DEFAULT_SITE_URL) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': siteUrl + '#organization',
    name: BRAND_NAME,
    url: siteUrl,
    email: BRAND_EMAIL,
    logo: {
      '@type': 'ImageObject',
      url: assetUrl('/favicon.webp', siteUrl),
    },
    areaServed: [{ '@type': 'Country', name: 'United Kingdom' }, { '@type': 'Place', name: 'Global research logistics' }],
    contactPoint: { '@type': 'ContactPoint', email: BRAND_EMAIL, contactType: 'Technical support', availableLanguage: 'English' },
    knowsAbout: seedKeywords,
  };
}

export function buildWebPageJsonLd(
  pathname: string,
  title: string,
  description: string,
  pageType: SeoPageType = 'Utility',
  siteUrl = DEFAULT_SITE_URL,
  revised = SEO_REVISED_DATE,
) {
  const normalized = normalizePath(pathname);
  const canonical = absoluteUrl(normalized, siteUrl);
  let schemaType: 'WebPage' | 'AboutPage' | 'ContactPage' | 'CollectionPage' = 'WebPage';
  if (normalized === '/about-us') schemaType = 'AboutPage';
  else if (normalized === '/contact') schemaType = 'ContactPage';
  else if (
    normalized === '/shop' ||
    normalized === '/categories' ||
    normalized === '/blog' ||
    pageType === 'Product Listing' ||
    pageType === 'Category Hub' ||
    pageType === 'Blog Hub'
  ) {
    schemaType = 'CollectionPage';
  }
  return {
    '@context': 'https://schema.org',
    '@type': schemaType,
    '@id': canonical + '#webpage',
    url: canonical,
    name: title,
    description,
    inLanguage: 'en-GB',
    isPartOf: { '@id': siteUrl + '#website' },
    about: { '@id': siteUrl + '#organization' },
    dateModified: revised,
  };
}

export function buildWebsiteJsonLd(siteUrl = DEFAULT_SITE_URL) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': siteUrl + '#website',
    url: siteUrl,
    name: BRAND_NAME,
    publisher: { '@id': siteUrl + '#organization' },
    inLanguage: 'en-GB',
    potentialAction: { '@type': 'SearchAction', target: siteUrl + '/search?q={search_term_string}', 'query-input': 'required name=search_term_string' },
  };
}

export function buildBreadcrumbJsonLd(pathname: string, title: string, siteUrl = DEFAULT_SITE_URL) {
  const normalized = normalizePath(pathname);
  if (normalized === '/') return null;
  const segments = normalized.split('/').filter(Boolean);
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    '@id': absoluteUrl(normalized, siteUrl) + '#breadcrumb',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl },
      ...segments.map((segment, index) => {
        const path = '/' + segments.slice(0, index + 1).join('/');
        const isLast = index === segments.length - 1;
        return { '@type': 'ListItem', position: index + 2, name: isLast ? title.replace(/\s+\|\s+Research Peptides UK$/i, '') : titleCase(segment), item: absoluteUrl(path, siteUrl) };
      }),
    ],
  };
}

export function buildFaqPageJsonLd(questions: Array<{ q: string; a: string }>, siteUrl = DEFAULT_SITE_URL, path = '/faq') {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': absoluteUrl(path, siteUrl) + '#faq',
    mainEntity: questions.map((item) => ({ '@type': 'Question', name: item.q, acceptedAnswer: { '@type': 'Answer', text: item.a } })),
  };
}

export function buildProductJsonLd(product: any, reviews: any[] = [], siteUrl = DEFAULT_SITE_URL) {
  const path = '/product/' + (product?.slug || slugify(String(product?.title || 'product')));
  const url = absoluteUrl(path, siteUrl);
  const availability = Number(product?.inventory || 0) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock';
  const variantPrices = Array.isArray(product?.variants)
    ? product.variants
        .map((v: any) => Number(v?.display_price))
        .filter((n: number) => Number.isFinite(n) && n > 0)
    : [];
  const basePrice = Number(product?.price || 0);
  const validPrices = variantPrices.length > 0 ? variantPrices : basePrice > 0 ? [basePrice] : [0];
  const minPrice = Math.min(...validPrices);
  const maxPrice = Math.max(...validPrices);

  const sharedOfferMeta = {
    priceCurrency: 'GBP',
    availability,
    url,
    seller: { '@id': siteUrl + '#organization' },
    shippingDetails: {
      '@type': 'OfferShippingDetails',
      shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'GB' },
      deliveryTime: {
        '@type': 'ShippingDeliveryTime',
        handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' },
        transitTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 3, unitCode: 'DAY' },
      },
    },
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: 'GB',
      returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted',
    },
  };

  const offers =
    variantPrices.length > 1 && minPrice < maxPrice
      ? {
          '@type': 'AggregateOffer',
          lowPrice: minPrice.toFixed(2),
          highPrice: maxPrice.toFixed(2),
          offerCount: String(variantPrices.length),
          ...sharedOfferMeta,
        }
      : {
          '@type': 'Offer',
          price: minPrice.toFixed(2),
          itemCondition: 'https://schema.org/NewCondition',
          ...sharedOfferMeta,
        };

  const validReviews = Array.isArray(reviews)
    ? reviews.filter((r) => Number.isFinite(Number(r?.rating)) && Number(r?.rating) > 0)
    : [];
  const averageRating =
    validReviews.length > 0
      ? Math.round((validReviews.reduce((sum, review) => sum + Number(review.rating), 0) / validReviews.length) * 10) / 10
      : undefined;

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': url + '#product',
    name: product?.title || 'Research peptide',
    image: Array.isArray(product?.images) ? product.images.filter(Boolean) : [],
    description: product?.description || 'Research-use peptide product listing.',
    sku: String(product?.sku || product?.id || ''),
    brand: { '@type': 'Brand', name: BRAND_NAME },
    category: Array.isArray(product?.categories) ? product.categories.join(', ') : 'Research peptides',
    url,
    offers,
    ...(averageRating
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: String(averageRating),
            reviewCount: String(validReviews.length),
          },
          review: validReviews.slice(0, 10).map((r) => ({
            '@type': 'Review',
            author: { '@type': 'Person', name: String(r.author_name || 'Verified Researcher') },
            datePublished: r.created_at ? new Date(r.created_at).toISOString().slice(0, 10) : SEO_REVISED_DATE,
            reviewBody: String(r.comment || ''),
            reviewRating: {
              '@type': 'Rating',
              ratingValue: String(Number(r.rating)),
              bestRating: '5',
              worstRating: '1',
            },
          })),
        }
      : {}),
  };
}

export function buildArticleJsonLd(post: any, siteUrl = DEFAULT_SITE_URL) {
  const path = '/blog/' + (post?.slug || post?.id || slugify(String(post?.title || 'article')));
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': absoluteUrl(path, siteUrl) + '#article',
    headline: post?.title || 'Peptide research article',
    description: excerpt(post?.content || post?.summary || post?.title || '', 155),
    image: post?.image_url ? [post.image_url] : [assetUrl(DEFAULT_OG_IMAGE, siteUrl)],
    author: { '@type': 'Organization', name: BRAND_NAME + ' Editorial Board', url: siteUrl },
    publisher: { '@id': siteUrl + '#organization' },
    datePublished: post?.created_at || SEO_REVISED_DATE,
    dateModified: post?.updated_at || post?.created_at || SEO_REVISED_DATE,
    mainEntityOfPage: { '@type': 'WebPage', '@id': absoluteUrl(path, siteUrl) },
  };
}

export function excerpt(value: string, maxLength: number): string {
  const normalized = String(value || '').replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  return normalized.slice(0, maxLength - 3).trim() + '...';
}

export function titleCase(value: string): string {
  return value.replace(/[-_]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()).trim();
}

export function slugify(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-').slice(0, 90) || 'page';
}
