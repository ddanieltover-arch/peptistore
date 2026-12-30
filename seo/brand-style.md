# Brand Visual Style Guide — Research Peptides UK Blog

## Palette & Mood
- **Primary backdrop:** Deep laboratory navy (`#0A0F1E`) and slate (`#111827`)
- **Primary accent:** Clinical cobalt blue (`#2563EB`) and soft sky glow (`#60A5FA`)
- **Surface neutrals:** Crisp lab white (`#FFFFFF`) and cool light grey (`#F8FAFC`)
- **Mood:** Clean, precise, institutional UK analytical chemistry — never consumer supplement hype.

## Subjects to Use
- Analytical laboratory glassware, HPLC chromatograms (abstract geometric curves), cold-storage cryo racks, clean sterile benches, molecular ribbon/lattice illustrations, minimalist frosted glass lighting.
- For posts about specific catalogued products, use the **real product vial photos** from Supabase Storage (`products/catalog/<slug>/0.webp`) rather than AI-invented packaging.

## Subjects to Avoid
- Real people's likenesses, celebrities, minors, syringes/injections, clinical patient scenes, weight-loss/body-transformation imagery, third-party logos/trademarks, and embedded text inside AI-generated images.

## Technical Budgets
- **Featured image:** `1200×630` WebP, ≤ `250 KB`, EXIF stripped, `fetchpriority="high"`, eager load.
- **In-post images:** `1200×675` WebP, ≤ `150 KB`, EXIF stripped, `loading="lazy"`.
- **Fallback chain:** AI image provider → deterministic `sharp` branded WebP graphic → static branded library (`/og-image.png`). Never publish a post without a verified image.
