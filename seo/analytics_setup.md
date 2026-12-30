# Analytics & Search Console Setup — Research Peptides UK

**Site:** https://www.researchpeptide.uk  
**GA4 account:** Research Peptides UK (`395411140`)  
**GA4 property:** `538450148`  
**Search Console:** `researchpeptide.uk` (verified — 43+ clicks in overview)

---

## 1. Google Search Console ✅

| Task | Status |
|------|--------|
| Property verified (`researchpeptide.uk`) | ✅ Done |
| Sitemap submitted (`/sitemap.xml`) | ✅ Done |
| Linked to GA4 property `538450148` | ✅ Done |

---

## 2. Google Analytics 4 ✅

| Task | Status |
|------|--------|
| Measurement ID `G-XXTCQPY79Y` in Vercel | ✅ Done |
| Production deploy | ✅ Done |
| Realtime hits confirmed | ✅ Done |
| `purchase` + `generate_lead` marked as key events | ✅ Done |

### Reference (already configured)

## 3. Link GSC ↔ GA4 ✅

Association complete between Search Console and GA4 property `538450148`.

---

## 4. Events implemented in code

| Event | Trigger |
|-------|---------|
| `page_view` | Every route change (SPA) |
| `add_to_cart` | Product added to cart |
| `begin_checkout` | Checkout page loaded with items |
| `purchase` | Order successfully created |
| `generate_lead` | Contact form or newsletter signup |
| `sign_up` | New account registration |
| `view_item` | Product detail page loaded |
| `search` | Omnisearch or `/search?q=` with results |

### Mark conversions in GA4

After events appear in **Reports → Realtime** or **DebugView**:

1. **Admin → Events** — confirm `purchase`, `generate_lead`, `begin_checkout` are listed.
2. Toggle **Mark as key event** (conversion) for:
   - `purchase`
   - `generate_lead`
   - `begin_checkout` (optional)

---

## 5. Enhanced measurement (GA4 UI)

In your **Web data stream** → **Enhanced measurement**, enable:

- Page views (supplement to manual SPA tracking)
- Scrolls
- Outbound clicks
- Site search (if you add `search` events later)
- Form interactions
- File downloads

---

## 6. Optional: GTM instead of direct GA4

If you prefer Google Tag Manager:

1. Create a GTM container at [tagmanager.google.com](https://tagmanager.google.com).
2. Set `VITE_GTM_ID=GTM-XXXXXXX` in Vercel.
3. Configure GA4 Configuration tag inside GTM.
4. Remove or leave `VITE_GA4_MEASUREMENT_ID` unset to avoid double-loading.

---

## 7. Local development

Add to `.env` (never commit real IDs to git if the repo is public):

```env
VITE_GA4_MEASUREMENT_ID=G-XXTCQPY79Y
```

Restart `npm run dev`. Events only fire in the browser when this variable is set.

---

## 8. KPI baseline (from GSC screenshot)

| Metric | Baseline (May 2026) | 90-day target |
|--------|---------------------|---------------|
| Search clicks | ~43 total | +30% organic sessions (GA4) |
| Indexed pages | Check GSC → Pages | Full sitemap coverage |
| CTR | GSC Performance | > 3% |
| Conversions | Set after GA4 live | Track `purchase` + `generate_lead` |

Update `seo/seo_baseline.json` after GA4 is live and GSC is linked.

---

## 9. Build-time prerender (Option B) ✅

Each production build runs `seo:generate --dist` after Vite, writing static HTML snapshots into `dist/` for crawlers and AI bots.

| Route type | Count (typical) | Example |
|------------|-----------------|---------|
| Static SEO pages | 16 | `/shop`, `/faq`, `/peptide-guide` |
| Product pages | ~146 | `/product/adamax` |
| Blog articles | 11 | `/blog/{slug}` |

### What crawlers receive

- Full `<title>`, meta description, canonical, OG/Twitter tags
- JSON-LD (`Product`, `Article`, `BreadcrumbList`, etc.)
- Visible `<h1>` and answer capsule in `#seo-prerender` (no JS required)

### Vercel env (build)

```env
SEO_FETCH_REMOTE=true
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...   # server-only; enables product + blog fetch
```

### After deploy — verify in GSC

1. **URL Inspection** → test `/product/adamax` and `/blog/what-are-research-peptides`.
2. Confirm **Google-selected canonical** and rendered HTML show product/article content (not empty SPA shell).
3. **Request indexing** for priority URLs (see §10).
4. Check `seo/prerender_manifest.json` in the repo after build logs (`Prerendered N HTML snapshots`).

### Notes

- Vercel serves static files from `dist/` before the SPA rewrite, so prerender HTML is returned for matching paths.
- Blog URLs use SEO slugs (`blog_posts.slug`); legacy UUID URLs still resolve.
- Local builds need `server/.env` or root `.env` with Supabase credentials; anon key works for public tables.

---

## 10. Off-page & measurement runbook

### Blocked on paid tools (Ahrefs / SEMrush / Moz)

| Asset | File | Status |
|-------|------|--------|
| Competitor backlink gaps | `seo/link_gap_opportunities.csv` | Pending tool export |
| Outreach CRM | `seo/link_building_crm.csv` | Pending prospect list |
| Guest posts | `seo/guest_post_pipeline.csv` | Not started |
| Domain authority baseline | `seo/seo_baseline.json` | Pending Ahrefs/Moz |
| Disavow list | `seo/disavow.txt` | Empty until toxic links confirmed |

**When you have access:** export referring domains for `researchpeptide.co.uk`, `oxfordpeptides.com`, and `cambridge-research-biochemicals.com`, then fill the CSVs and start outreach using `seo/email_templates.md`.

### Blocked on traffic / time

| Metric | Why | Workaround |
|--------|-----|------------|
| CrUX field data (PSI “No Data”) | Needs sustained real-user volume | Use Lighthouse lab scores; re-check monthly |
| AI citation rate | No standard free dashboard | Manual monthly spot-check (Perplexity, ChatGPT, Google AI Overviews) |

### You can do now (no extra tools)

**Weekly monitoring:** run `npm run seo:monitoring` and follow `seo/weekly_monitoring_runbook.md`.

| Tracker | File |
|---------|------|
| Semrush ranks (10 kw) | `seo/rank_tracker.csv` |
| GSC impressions/clicks | `seo/gsc_weekly_tracker.csv` |
| AI citations (monthly) | `seo/ai_citation_log.csv` |
| Link outreach CRM | `seo/link_building_crm.csv` |
| Guest posts | `seo/guest_post_pipeline.csv` |
| KPI targets | `seo/kpis_dashboard.md` |

**GSC — request indexing** (after each deploy with new content):

| Priority | URL |
|----------|-----|
| Pillar | `https://www.researchpeptide.uk/blog/what-are-research-peptides` |
| Pillar | `https://www.researchpeptide.uk/blog/how-to-buy-research-peptides-in-the-uk` |
| Commercial | `https://www.researchpeptide.uk/shop` |
| Product sample | `https://www.researchpeptide.uk/product/adamax` |
| Trust | `https://www.researchpeptide.uk/peptide-guide` |

**GA4 — monthly review** (`seo/kpis_dashboard.md`):

1. **Reports → Acquisition → Traffic acquisition** — organic sessions vs prior month.
2. **Reports → Engagement → Events** — `purchase`, `generate_lead`, `view_item`, `search`.
3. **Admin → Data display → Search Console links** — top queries and CTR.
4. Record snapshots in `seo/seo_baseline.json` (`organicSessions`, `topQueries`, `indexedPages`).

**PSI lab baseline** — run mobile on `/`, `/shop`, one product; paste scores into `seo/core_web_vitals_baseline.json`.

**Free off-page (manual, ~2 hrs/week):**

- Unlinked brand mentions → template in `seo/email_templates.md`
- UK lab / biotech resource pages that link to competitors → polite resource inclusion pitch
- Google Business Profile (if you have a physical presence) — NAP consistency with site footer


---

## 11. GA4 AI Search Referral Channel Group

Segment referrals from AI search and assistant engines separately from classic Organic Search:

1. In GA4, open **Admin → Data display → Channel groups → Create new channel group** (copy Default Channel Group).
2. Add a channel named **AI Search & Assistants** above **Referral**.
3. Match **Session source** with regex (case-insensitive):
   ```regex
   (chatgpt\.com|chat\.openai\.com|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|claude\.ai|you\.com|phind\.com|kagi\.com)
   ```
4. Save and apply the channel group in **Reports → Acquisition → Traffic acquisition** and **Explore**.
5. Pair this monthly with manual prompt checks logged in `seo/ai_citation_log.csv`.

---

## 12. Bing Webmaster Tools & IndexNow

Bing's index feeds Microsoft Copilot and several AI retrieval systems.

1. Verify `https://www.researchpeptide.uk` in [Bing Webmaster Tools](https://www.bing.com/webmasters) (fastest: import directly from Google Search Console).
2. Submit `https://www.researchpeptide.uk/sitemap.xml` and inspect `/`, `/shop`, and top product pages.
3. Optional: enable **IndexNow** by generating a verification key, placing `<key>.txt` in `public/`, and pinging `https://api.indexnow.org/indexnow` after catalog/content updates.
4. Submit `https://www.researchpeptide.uk/product-feed.xml` to Google Merchant Center (and review compliance policies for research-chemical listings before enabling paid surfaces).
