# 30 / 60 / 90-Day SEO + GEO Roadmap — Research Peptides UK

Target: `https://www.researchpeptide.uk`  
Updated: `2026-12-30`

## Days 1–30: Technical Hygiene & Clean Baseline
- **Owner: Dev / Ops** — Deploy latest build containing `og-image.png`, `manifest.webmanifest`, custom `404.html`, enriched prerender HTML (`/shop`, `/categories`, `/faq`, `/product/*`), fixed `robots.txt` (`Google-Extended`, AI search bots), and clean `sitemap.xml` (98 live URLs, 0 stale/404 entries).
- **Owner: Dev / Ops** — Fix root `.env` key names (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, remove malformed bare JWT line) and ensure Vercel build env sets `SEO_FETCH_REMOTE=true`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`.
- **Owner: Owner** — Decide on `blog_posts`: restore the 20 previously published articles in Supabase (or create redirects for legacy URLs if intentionally removed).
- **Owner: Owner** — Decide on trust compliance: remove simulated `SalesNotification.tsx` popups and verify/replace unverified homepage claims (`"15k+ Happy Researchers"`, `"85+ Countries Shipped"`).
- **Owner: Owner** — Re-submit `https://www.researchpeptide.uk/sitemap.xml` in Google Search Console and verify/submit in Bing Webmaster Tools (supports Microsoft Copilot).
- **Owner: Owner** — Configure the **AI Search & Assistants** channel group in GA4 (see `seo/analytics_setup.md` §11).
- **Owner: Owner** — Run the first 25-prompt baseline check across Google AI Overviews, ChatGPT Search, Perplexity, Gemini, Claude, and Copilot in `seo/ai_citation_log.csv`.

**Day-30 KPIs:**
- 0 broken (`404`) URLs in `sitemap.xml`
- `og-image.png`, `manifest.webmanifest`, and custom `404.html` verified live
- Valid Rich Results Test for `/`, `/shop`, `/faq`, and 2 product pages (0 critical errors)
- 25/25 AI citation baseline prompts logged

## Days 31–60: Content Depth, E-E-A-T & Entity Clarity
- **Owner: Content** — Publish/restore core pillar guides with real author bylines, review dates, primary literature citations (PubMed/DOI), and internal links to live product pages:
  - *What Are Research Peptides?*
  - *How to Buy Research Peptides in the UK*
  - *How UK Laboratories Review Peptide COA References*
  - *Bacteriostatic Water vs Saline for Laboratory Dilution*
- **Owner: Product / Ops** — Populate real `specifications` and unique lab-context descriptions across top 20 commercial listings (Tirzepatide, Semaglutide, Retatrutide, BPC-157, TB-500, KPV, IGF-1 LR3, GHRP-2, CJC-1295/Ipamorelin, NAD+, Bacteriostatic Water).
- **Owner: Owner** — Upload genuine batch COA PDFs/references to `/coas` and verify every claim matches visible documentation.
- **Owner: Owner** — Set up verified social/directory profiles and add genuine `sameAs` URLs to `Organization` JSON-LD (only real, active profiles).
- **Owner: Dev** — Measure Core Web Vitals (Lighthouse mobile & desktop + GSC CrUX if sufficient traffic) and record in `seo/core_web_vitals_baseline.json`.

**Day-60 KPIs:**
- Top 20 product pages have unique specs, FAQs, and `AggregateOffer`/shipping schema
- 4+ pillar guides live and indexed with author credentials and external primary sources
- Mobile LCP ≤ 2.5s, CLS ≤ 0.1, INP ≤ 200ms on `/`, `/shop`, and sample PDP

## Days 61–90: Authority, Mentions & Iterative GEO
- **Owner: Owner / Outreach** — Earn genuine third-party mentions (academic/lab directories, supplier listings, biotech resource pages, press/guest expertise) — zero paid link schemes.
- **Owner: Ops** — Launch post-purchase email workflow inviting real researchers to leave authentic product reviews on Supabase (`reviews` table now feeds visible reviews and `AggregateRating`/`Review` schema automatically).
- **Owner: Dev / Content** — Run quarterly accuracy audit (prices, stock, discontinued SKUs, vial image label alignment — notably `hgh-191aa-somatropin` and `tirzepatide` mapped vials).
- **Owner: Owner** — Re-run all 25 prompts in `seo/ai_citation_log.csv` (month 3) and fix factual gaps or missing passages on cited competitor topics.
- **Owner: Dev** — Optional: add IndexNow ping script triggered on product/blog publishes.

**Day-90 KPIs:**
- Organic impressions & clicks growth vs May/Dec baseline in GSC
- Indexed coverage ≥ 95% of `sitemap.xml` URLs
- Real customer reviews collected and reflected cleanly in PDP + JSON-LD
- Measurable improvement in AI referral sessions (GA4 custom channel group) and brand citation rate
