import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Zap, Truck, ShoppingCart, Star, Heart, Sparkles, Users, Globe, Activity, LifeBuoy, Send, Award } from 'lucide-react';
import { supabase } from '../supabase';
import { useCartStore } from '../store/useCartStore';
import { useToastStore } from '../store/useToastStore';
import { useWishlistStore } from '../store/useWishlistStore';
import { useAuthStore } from '../store/useAuthStore';
import { ProductSkeleton } from '../components/Skeleton';
import { useWizardStore } from '../store/useWizardStore';
import brandLabAnalystFocus from '../assets/brand/brand-lab-analyst-focus.webp';
import brandStorefrontDusk from '../assets/brand/brand-storefront-dusk.webp';
import { CatalogTrustStrip } from '../components/products/CatalogTrustStrip';
import { ProductCardRating } from '../components/products/ProductCardRating';
import { ProductImagePlaceholder } from '../components/products/ProductImagePlaceholder';
import { ProductCardPriceBlock } from '../components/products/ProductCardPriceBlock';
import { productPath } from '../lib/productUrl';
import { ProductBadge } from '../components/products/ProductBadge';
import { getPrimaryProductBadge } from '../lib/productBadges';
import { SHOP_PRODUCT_COLUMNS } from '../lib/shopCatalogQuery';
import { resolveProductImageUrl } from '../lib/productImages';
import { GeoAnswerCapsule } from '../components/seo/GeoAnswerCapsule';
import { HubBuyerQuestionsPanel } from '../components/seo/HubBuyerQuestionsPanel';
import { getProductWhatsAppUrl } from '../lib/whatsapp';
import { WhatsAppIcon } from '../components/common/WhatsAppIcon';

const HERO_CATALOG_IMAGE = '/hero-catalog.webp';

type HomeProduct = {
  id: string;
  slug?: string;
  title: string;
  price: number;
  images?: string[];
  categories?: string[];
  rating?: number;
  review_count?: number;
  inventory?: number;
  compare_at_price?: number;
  variants?: unknown;
  created_at?: string;
};

type HomeCatalogSection = {
  id: string;
  eyebrow: string;
  heading: string;
  accent: string;
  copy: string;
  href: string;
  cta: string;
  products: HomeProduct[];
};

const HOME_CATALOG_SECTIONS: Array<Omit<HomeCatalogSection, 'products'> & { match: string[] }> = [
  {
    id: 'repair',
    eyebrow: 'Recovery pathways',
    heading: 'TISSUE & REPAIR',
    accent: 'PEPTIDES',
    copy: 'BPC-157, TB-500, GHK-Cu, and thymosin listings for connective-tissue and regeneration studies.',
    href: '/search?q=BPC',
    cta: 'View repair peptides',
    match: ['bpc', 'tb-500', 'tb500', 'thymosin', 'ghk'],
  },
  {
    id: 'growth',
    eyebrow: 'GH axis',
    heading: 'GROWTH & IGF',
    accent: 'COMPOUNDS',
    copy: 'IGF-1, CJC-1295, Ipamorelin, and related secretagogue listings for growth-factor research.',
    href: '/search?q=IGF',
    cta: 'View growth peptides',
    match: ['igf', 'cjc', 'ipamorelin', 'ghrp', 'mk-677', 'ibutamoren'],
  },
  {
    id: 'metabolic',
    eyebrow: 'Incretin research',
    heading: 'METABOLIC PATHWAY',
    accent: 'LISTINGS',
    copy: 'Retatrutide, MOTS-c, tesofensine, and fragment listings beyond the two lead compounds above.',
    href: '/search?q=retatrutide',
    cta: 'View metabolic peptides',
    match: ['retatrutide', 'mots', 'tesofensine', 'hgh fragment', 'aod'],
  },
  {
    id: 'blends',
    eyebrow: 'Combined vials',
    heading: 'PEPTIDE',
    accent: 'BLENDS',
    copy: 'Multi-compound vials and blend packs for laboratories comparing combined research formulations.',
    href: '/search?category=peptide-blends',
    cta: 'View peptide blends',
    match: ['blend', 'peptide-blends'],
  },
];

function productHaystack(product: HomeProduct) {
  return `${product.title || ''} ${product.slug || ''} ${(product.categories || []).join(' ')}`.toLowerCase();
}

function isBlendProduct(product: HomeProduct) {
  const haystack = productHaystack(product);
  return haystack.includes('blend') || (product.categories || []).some((category) => category.toLowerCase().includes('blend'));
}

function takeMatching(products: HomeProduct[], needles: string[], used: Set<string>, limit = 4, skip?: (product: HomeProduct) => boolean) {
  const picked: HomeProduct[] = [];
  for (const product of products) {
    if (used.has(String(product.id)) || skip?.(product)) continue;
    const haystack = productHaystack(product);
    if (!needles.some((needle) => haystack.includes(needle))) continue;
    picked.push(product);
    used.add(String(product.id));
    if (picked.length === limit) break;
  }
  return picked;
}

function HomeCatalogCard({
  product,
  wished,
  onToggleWishlist,
  onAddToCart,
}: {
  product: HomeProduct;
  wished: boolean;
  onToggleWishlist: () => void;
  onAddToCart: () => void;
}) {
  const primaryBadge = getPrimaryProductBadge(product);
  return (
    <div className="group relative bg-white rounded-[3rem] p-4 shadow-xl shadow-gray-200/40 border border-gray-100 hover:shadow-2xl hover:shadow-blue-500/10 transition-all duration-500 hover:-translate-y-3">
      <div className="absolute top-4 left-4 md:top-8 md:left-8 z-20 flex flex-col items-start gap-1">
        {primaryBadge ? <ProductBadge type={primaryBadge} size="sm" className="animate-pulse" /> : <ProductBadge type="elite" size="sm" className="animate-pulse" />}
        {Number(product.inventory) < 10 ? <ProductBadge type="low_stock" size="sm" /> : null}
      </div>

      <Link to={productPath(product)} className="block relative aspect-[4/5] rounded-[2.5rem] overflow-hidden bg-gray-50 mb-8">
        {product.images?.[0] ? (
          <img
            src={resolveProductImageUrl(product)}
            alt={product.title}
            width={320}
            height={400}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000"
          />
        ) : (
          <ProductImagePlaceholder productId={String(product.id)} title={product.title} className="h-full min-h-full rounded-[2.5rem]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-gray-900/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            onToggleWishlist();
          }}
          className="absolute top-4 right-4 p-4 rounded-full bg-white/90 backdrop-blur-md text-gray-300 hover:text-red-500 transition-all active:scale-75 shadow-xl hover:shadow-red-100"
          aria-label={wished ? `Remove ${product.title} from wishlist` : `Add ${product.title} to wishlist`}
        >
          <Heart className="h-5 w-5" fill={wished ? 'currentColor' : 'none'} />
        </button>
      </Link>

      <div className="px-6 pb-8">
        <div className="flex items-center gap-2 mb-3">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">In Stock: UK Dispatch</span>
        </div>

        <Link to={productPath(product)} className="text-xl font-black text-gray-900 group-hover:text-blue-600 transition-colors line-clamp-1 mb-2">
          {product.title}
        </Link>
        <ProductCardRating
          rating={product.rating}
          reviewCount={product.review_count}
          className="mb-3"
          starClassName="h-3.5 w-3.5"
        />

        <div className="flex items-center justify-between mt-4 pt-6 border-t border-gray-50">
          <div>
            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Stock Verified</p>
            <ProductCardPriceBlock product={product} />
          </div>
          <div className="flex items-center gap-2">
            {getProductWhatsAppUrl(product) ? (
            <a
              href={getProductWhatsAppUrl(product) || undefined}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-[#25D366] hover:bg-[#1ebe5d] text-white p-5 rounded-2xl hover:shadow-2xl hover:shadow-emerald-200 transition-all active:scale-95 flex items-center justify-center shrink-0"
              aria-label={`Inquire about ${product.title} on WhatsApp`}
              title="Inquire via WhatsApp"
            >
              <WhatsAppIcon className="h-6 w-6" />
            </a>
            ) : null}
            <button
              type="button"
              onClick={onAddToCart}
              className="bg-gray-900 text-white p-5 rounded-2xl hover:bg-blue-600 hover:shadow-2xl hover:shadow-blue-200 transition-all active:scale-95 group/btn shrink-0"
              aria-label={`Add ${product.title} to cart`}
            >
              <ShoppingCart className="h-6 w-6 transition-transform group-hover/btn:scale-110" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [featured, setFeatured] = useState<HomeProduct[]>([]);
  const [catalogSections, setCatalogSections] = useState<HomeCatalogSection[]>([]);
  const [loading, setLoading] = useState(true);
  const addItem = useCartStore(state => state.addItem);
  const addToast = useToastStore(state => state.addToast);
  const { productIds, toggleWishlist } = useWishlistStore();
  const { user } = useAuthStore();
  const { openWizard } = useWizardStore();

  useEffect(() => {
    const prioritySlugs = ['tirzepatide', 'semaglutide'];
    const fetchCatalog = async () => {
      const [{ data: priority }, { data: catalog }] = await Promise.all([
        supabase.from('products').select(SHOP_PRODUCT_COLUMNS).in('slug', prioritySlugs),
        supabase.from('products').select(SHOP_PRODUCT_COLUMNS).order('created_at', { ascending: false }).limit(36),
      ]);
      const merged = new Map<string, HomeProduct>();
      for (const product of [...(priority || []), ...(catalog || [])] as HomeProduct[]) {
        merged.set(String(product.id), product);
      }
      const products = [...merged.values()];
      const bySlug = new Map(products.map((product) => [product.slug, product]));
      const orderedPriority = prioritySlugs.map((slug) => bySlug.get(slug)).filter(Boolean) as HomeProduct[];
      const rest = products.filter((product) => !prioritySlugs.includes(product.slug || ''));
      const featuredProducts = [...orderedPriority, ...rest].slice(0, 4);
      const used = new Set(featuredProducts.map((product) => String(product.id)));
      const sections = HOME_CATALOG_SECTIONS
        .map((section) => ({
          id: section.id,
          eyebrow: section.eyebrow,
          heading: section.heading,
          accent: section.accent,
          copy: section.copy,
          href: section.href,
          cta: section.cta,
          products: takeMatching(
            products,
            section.match,
            used,
            4,
            section.id === 'blends' ? undefined : isBlendProduct,
          ),
        }))
        .filter((section) => section.products.length > 0);

      const leftovers = products.filter((product) => !used.has(String(product.id)));
      if (leftovers.length > 0 && sections.length < 2) {
        const more = leftovers.slice(0, 4);
        more.forEach((product) => used.add(String(product.id)));
        sections.push({
          id: 'more',
          eyebrow: 'Full catalogue',
          heading: 'MORE RESEARCH',
          accent: 'LISTINGS',
          copy: 'Additional compounds from the same UK research catalogue, supplied for non-clinical laboratory use.',
          href: '/shop',
          cta: 'Explore full catalog',
          products: more,
        });
      }

      setFeatured(featuredProducts);
      setCatalogSections(sections);
      setLoading(false);
    };
    fetchCatalog();
  }, []);

  return (
    <main className="overflow-hidden">
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-[#0A0F1E]">
        {/* Desktop-only gradient accent (hero_bg.png removed — 750 KiB hurt image delivery score) */}
        <div
          className="absolute inset-0 hidden md:block bg-gradient-to-br from-blue-950/50 via-[#0A0F1E] to-indigo-950/40"
          aria-hidden={true}
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 py-16 md:py-24">
          {/* Glassmorphic Card — no backdrop-blur on mobile (expensive paint) */}
          <div className="bg-slate-900/90 md:bg-slate-900/50 md:backdrop-blur-2xl border border-white/10 rounded-[2rem] md:rounded-[3rem] overflow-hidden shadow-2xl shadow-black/40">
            <div className="grid grid-cols-1 md:grid-cols-2 items-center">
              {/* Left: Text Content */}
              <div className="p-8 md:p-12 lg:p-16">
                <h1 className="text-3xl md:text-4xl lg:text-5xl font-black text-white leading-[1.1] tracking-tight mb-6">
                  PREMIUM{' '}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-blue-600">
                    RESEARCH PEPTIDES UK.
                  </span>
                </h1>

                <p className="text-gray-400 text-sm md:text-base leading-relaxed mb-4 max-w-md">
                  Research-grade peptides for UK laboratories — catalog access, batch documentation,
                  discreet dispatch, and research-only compliance.
                </p>

                <p className="text-sm text-gray-500 mb-3 max-w-md leading-relaxed">
                  Most requested:{' '}
                  <Link to="/product/tirzepatide" className="text-blue-400 hover:text-blue-300 font-semibold underline-offset-2 hover:underline">
                    Tirzepatide
                  </Link>
                  <span className="text-gray-600"> · </span>
                  <Link to="/product/semaglutide" className="text-blue-400 hover:text-blue-300 font-semibold underline-offset-2 hover:underline">
                    Semaglutide
                  </Link>
                </p>

                <p className="text-sm text-gray-500 mb-8 max-w-md leading-relaxed">
                  <Link to="/shop" className="text-blue-400 hover:text-blue-300 font-semibold underline-offset-2 hover:underline">
                    Buy research peptides UK
                  </Link>
                  <span className="text-gray-600"> · </span>
                  <Link to="/coas" className="text-blue-400 hover:text-blue-300 font-semibold underline-offset-2 hover:underline">
                    Tested peptides COA library
                  </Link>
                  <span className="text-gray-600"> · </span>
                  <Link to="/peptide-research" className="text-blue-400 hover:text-blue-300 font-semibold underline-offset-2 hover:underline">
                    Peptide research UK
                  </Link>
                  <span className="text-gray-600"> · </span>
                  <Link to="/about-us" className="text-blue-400 hover:text-blue-300 font-semibold underline-offset-2 hover:underline">
                    Peptide lab UK
                  </Link>
                </p>

                <div className="flex flex-col sm:flex-row gap-3">
                  <Link
                    to="/shop"
                    className="inline-flex items-center gap-3 bg-blue-600 text-white font-bold py-4 px-8 rounded-xl hover:bg-blue-700 transition-all hover:scale-105 active:scale-95 shadow-lg shadow-blue-600/30 uppercase text-sm tracking-wider"
                  >
                    Explore the Catalog
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={openWizard}
                    className="inline-flex items-center gap-3 bg-blue-600/20 backdrop-blur-md border border-blue-500/30 text-white font-bold py-4 px-8 rounded-xl hover:bg-blue-600 transition-all hover:scale-105 active:scale-95 shadow-lg shadow-blue-500/10 uppercase text-sm tracking-wider group"
                  >
                    <Sparkles className="h-4 w-4 text-blue-400 group-hover:text-white" />
                    Compound Selector
                  </button>
                </div>
              </div>

              {/* Right: Product Vials Image */}
              <div className="relative flex items-center justify-center p-6 md:p-10">
                <img
                  id="home-hero-lcp"
                  src={HERO_CATALOG_IMAGE}
                  alt="Research Peptides laboratory with catalogued research compounds"
                  width={640}
                  height={640}
                  decoding="sync"
                  fetchPriority="high"
                  loading="eager"
                  className="w-full max-w-md object-contain drop-shadow-[0_20px_40px_rgba(37,99,235,0.15)]"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 mb-4">
        <GeoAnswerCapsule />
      </div>

      <CatalogTrustStrip />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <HubBuyerQuestionsPanel path="/" />
      </div>

      {/* Trust Stats Section */}
      <section className="bg-gray-50 py-16">
        <div className="max-w-7xl mx-auto px-4">
          <div className="bg-white rounded-[2.5rem] p-8 md:p-12 shadow-xl shadow-blue-900/5 flex flex-wrap justify-between items-center gap-8 border border-gray-100">
            {[
              { label: 'Purity Level', value: '99.8%', icon: ShieldCheck },
              { label: 'Happy Researchers', value: '15k+', icon: Users },
              { label: 'Countries Shipped', value: '85+', icon: Globe },
              { label: 'Crypto Privacy', value: 'Verified', icon: Zap }
            ].map((stat, i) => (
              <div key={i} className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center">
                  <stat.icon className="h-6 w-6 text-blue-600" />
                </div>
                <div className="flex flex-col">
                  <span className="text-gray-900 font-black text-2xl">{stat.value}</span>
                  <span className="text-gray-400 text-[10px] font-bold uppercase tracking-widest">{stat.label}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Commitment to Excellence - New Section */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="text-blue-600 font-black uppercase tracking-[0.3em] text-[10px] mb-4 block">Institutional Standards</span>
            <h2 className="text-3xl md:text-4xl font-black text-gray-900 mb-6">UNRIVALLED RESEARCH <span className="text-blue-600">INTEGRITY.</span></h2>
            <p className="text-gray-500 font-medium">We uphold the most stringent laboratory protocols in the industry, ensuring your scientific pursuits are built on a foundation of absolute precision.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              { 
                icon: Activity, 
                title: 'Analytical Excellence', 
                desc: 'Every compound undergoes rigorous HPLC and MS analysis to guarantee 99%+ chemical purity and molecular consistency.' 
              },
              { 
                icon: LifeBuoy, 
                title: 'Scientific Consultation', 
                desc: 'Our technical support team provide comprehensive research documentation and logistical guidance for complex study protocols.' 
              },
              { 
                icon: Send, 
                title: 'Priority Dispatch', 
                desc: 'Logistics optimized for research timelines, featuring temperature-controlled tracking and guaranteed next-day dispatch protocols.' 
              },
              { 
                icon: Award, 
                title: 'Regulatory Integrity', 
                desc: 'Fully compliant with international research chemical standards, ensuring the highest echelon of quality for your laboratory.' 
              }
            ].map((item, i) => (
              <div
                key={i}
                className="group p-8 rounded-[2.5rem] bg-gray-50/50 border border-gray-100 hover:bg-white hover:shadow-2xl hover:shadow-blue-500/10 hover:border-blue-100 transition-all duration-500"
              >
                <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center mb-6 shadow-sm group-hover:bg-blue-600 group-hover:shadow-lg group-hover:shadow-blue-200 transition-all duration-500">
                  <item.icon className="h-8 w-8 text-blue-600 group-hover:text-white transition-colors duration-500" />
                </div>
                <h3 className="text-xl font-black text-gray-900 mb-4 group-hover:text-blue-600 transition-colors">{item.title}</h3>
                <p className="text-gray-500 text-sm leading-relaxed font-medium">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Elite Formulations Showcase */}
      <section className="py-24 bg-white relative overflow-hidden">
        {/* Subtle background glow */}
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-50 rounded-full blur-[120px] -z-10" />
        
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-16 gap-8">
            <div className="max-w-2xl">
              <span className="text-blue-600 font-black uppercase tracking-[0.3em] text-[10px] mb-4 block">Proven Efficacy</span>
              <h2 className="text-3xl md:text-5xl font-black text-gray-900 leading-tight">MOST ACCLAIMED <br /><span className="text-blue-600 uppercase">Research Compounds</span></h2>
              <p className="mt-4 text-gray-500 font-medium leading-relaxed">
                Tirzepatide and semaglutide lead this row. The other cards are additional research listings from the same catalogue, supplied for non-clinical laboratory use.
              </p>
            </div>
            <Link to="/shop" className="group flex items-center gap-4 bg-gray-50 px-8 py-4 rounded-2xl text-xs font-black uppercase tracking-widest text-gray-900 hover:bg-blue-600 hover:text-white transition-all duration-300 shadow-sm">
              Explore Full Catalog <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-2" />
            </Link>
          </div>

          {/* Mobile-optimized grid: 2 columns starting from base */}
          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-10">
              {[...Array(4)].map((_, i) => <ProductSkeleton key={i} />)}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-10">
              {featured.map((product) => (
                <HomeCatalogCard
                  key={product.id}
                  product={product}
                  wished={productIds.includes(product.id)}
                  onToggleWishlist={() => toggleWishlist(product.id, user?.id || '')}
                  onAddToCart={() => {
                    addItem({
                      productId: product.id,
                      title: product.title,
                      price: product.price,
                      quantity: 1,
                      imageUrl: product.images?.[0] || '',
                    });
                    addToast(`${product.title} secured in cart`);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {catalogSections.map((section, index) => (
        <section key={section.id} className={`py-24 ${index % 2 === 0 ? 'bg-gray-50' : 'bg-white'}`}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-16 gap-8">
              <div className="max-w-2xl">
                <span className="text-blue-600 font-black uppercase tracking-[0.3em] text-[10px] mb-4 block">{section.eyebrow}</span>
                <h2 className="text-3xl md:text-5xl font-black text-gray-900 leading-tight">
                  {section.heading} <br />
                  <span className="text-blue-600 uppercase">{section.accent}</span>
                </h2>
                <p className="mt-4 text-gray-500 font-medium leading-relaxed">{section.copy}</p>
              </div>
              <Link to={section.href} className="group flex items-center gap-4 bg-white px-8 py-4 rounded-2xl text-xs font-black uppercase tracking-widest text-gray-900 hover:bg-blue-600 hover:text-white transition-all duration-300 shadow-sm border border-gray-100">
                {section.cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-2" />
              </Link>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-10">
              {section.products.map((product) => (
                <HomeCatalogCard
                  key={product.id}
                  product={product}
                  wished={productIds.includes(product.id)}
                  onToggleWishlist={() => toggleWishlist(product.id, user?.id || '')}
                  onAddToCart={() => {
                    addItem({
                      productId: product.id,
                      title: product.title,
                      price: product.price,
                      quantity: 1,
                      imageUrl: product.images?.[0] || '',
                    });
                    addToast(`${product.title} secured in cart`);
                  }}
                />
              ))}
            </div>
          </div>
        </section>
      ))}

      {/* Features Multi-Grid */}
      <section className="py-24 bg-gray-900 text-white relative overflow-hidden">
        <div className="absolute top-0 right-0 w-1/2 h-full bg-blue-600/5 -skew-x-12 translate-x-1/2" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-16 items-center">
            <div>
              <h2 className="mb-8 leading-tight">
                WHY RESEARCHERS <br />
                <span className="text-blue-500">TRUST RESEARCH PEPTIDES UK</span>
              </h2>
              <div className="space-y-8">
                {[
                  { icon: ShieldCheck, title: '99% Purity Protocols', desc: '' },
                  { icon: Zap, title: 'Crypto Privacy', desc: 'Accepting BTC, ETH, USDT for complete transaction anonymity.' },
                  { icon: Truck, title: 'Guaranteed Stealth', desc: 'Bypass delays with our proprietary stealth shipping methods.' }
                ].map((item, i) => (
                  <div
                    key={i}
                    className="flex gap-6"
                  >
                    <div className="flex-shrink-0 w-14 h-14 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-500/20">
                      <item.icon className="h-7 w-7 text-white" />
                    </div>
                    <div>
                      <h4 className="text-xl font-bold mb-2">{item.title}</h4>
                      <p className="text-gray-400 text-sm leading-relaxed">
                        {item.title === '99% Purity Protocols' ? (
                          <>
                            Each batch is logged with{' '}
                            <Link to="/coas" className="text-blue-400 font-semibold hover:underline">
                              tested peptide COA references
                            </Link>
                            .
                          </>
                        ) : (
                          item.desc
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative">
              {/* Reduced height aspect ratio: aspect-video or aspect-[16/10] */}
              <div className="aspect-video lg:aspect-[4/3] bg-gray-800 rounded-[3rem] overflow-hidden border border-white/5 relative group">
                <img src={brandLabAnalystFocus} alt="Scientists at work in a peptide research laboratory" loading="lazy" decoding="async" width={800} height={500} className="w-full h-full object-cover opacity-60 group-hover:scale-105 transition-transform duration-1000" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-center p-8 bg-black/40 backdrop-blur-xl border border-white/10 rounded-[2rem] w-3/4 mx-auto">
                    <Star className="h-10 w-10 text-blue-500 mx-auto mb-4 fill-current" />
                    <p className="text-lg font-medium italic mb-4">"The purity levels are consistent, shipping is exceptional. 5/5 stars for research reliability."</p>
                    <span className="text-xs font-black uppercase tracking-widest text-blue-500">Dr. Sarah K. — Pharma Research</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* UK research supply */}
      <section className="py-24 bg-white overflow-hidden border-t border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-20 px-4">
             <span className="text-blue-600 font-black uppercase tracking-[0.3em] text-[10px] mb-4 block">UK Dispatch</span>
             <h2 className="text-3xl md:text-5xl font-black text-gray-900 leading-tight">
               RESEARCH PEPTIDES UK — <br />
               <span className="text-blue-600 uppercase">Catalog &amp; Documentation</span>
             </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">
            <div className="relative">
               <div className="relative z-10 rounded-[4rem] overflow-hidden shadow-2xl shadow-blue-900/10 border-[12px] border-white group">
                  <img
                    src={brandStorefrontDusk}
                    alt="Research Peptides UK — buy research peptides UK"
                    loading="lazy"
                    decoding="async"
                    width={800}
                    height={600}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000"
                  />
                  <div className="absolute inset-0 bg-gradient-to-tr from-blue-900/20 via-transparent to-transparent" />
               </div>
               <div className="absolute -top-12 -right-12 w-64 h-64 bg-blue-100/40 rounded-full blur-3xl -z-10" />
            </div>

            <div className="space-y-12">
               <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { title: 'Browse the catalog', href: '/shop', bg: 'bg-amber-50 border-amber-100 text-amber-900', icon: '💎' },
                    { title: 'Peptide lab UK', href: '/about-us', bg: 'bg-blue-50 border-blue-100 text-blue-900', icon: '🔬' },
                    { title: 'Tested peptide COAs', href: '/coas', bg: 'bg-emerald-50 border-emerald-100 text-emerald-900', icon: '📋' },
                    { title: 'Research briefs', href: '/peptide-research', bg: 'bg-slate-50 border-slate-100 text-slate-900', icon: '📚' }
                  ].map((block) => (
                    <Link
                      key={block.href}
                      to={block.href}
                      className={`p-6 rounded-[2rem] border ${block.bg} flex items-center gap-4 hover:-translate-y-1 hover:shadow-lg transition-all duration-300`}
                    >
                      <span className="text-2xl">{block.icon}</span>
                      <span className="text-[10px] font-black uppercase tracking-widest leading-tight">{block.title}</span>
                    </Link>
                  ))}
               </div>

               <div className="space-y-8">
                  <div className="p-1 rounded-full bg-blue-50 w-fit px-4 border border-blue-100 mb-6">
                    <span className="text-[10px] font-black uppercase tracking-widest text-blue-600">Research-only supply</span>
                  </div>
                  <div className="space-y-6 text-gray-500 font-medium leading-[1.8]">
                     <p className="text-lg text-gray-900 font-bold leading-relaxed">
                       Order research peptides UK with batch documentation, discreet shipping, and technical support for qualified laboratory buyers.
                     </p>
                     <p>
                       Educational content — peptide science, pathway briefs, and synthesis guides — lives on our{' '}
                       <Link to="/peptide-research" className="text-blue-600 font-semibold hover:underline">
                         peptide research hub
                       </Link>{' '}
                       and{' '}
                       <Link to="/peptide-guide" className="text-blue-600 font-semibold hover:underline">
                         peptide guide
                       </Link>
                       , keeping this homepage focused on catalog access and ordering.
                     </p>
                  </div>
               </div>

               <div className="pt-4">
                 <Link 
                   to="/shop" 
                   className="inline-flex items-center gap-4 bg-gray-900 text-white font-black text-xs uppercase tracking-[0.3em] px-12 py-7 rounded-3xl hover:bg-blue-600 hover:shadow-2xl hover:shadow-blue-200 transition-all active:scale-95 group"
                 >
                   Buy research peptides UK
                   <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-3" />
                 </Link>
               </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
