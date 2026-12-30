import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { Link, useSearchParams } from 'react-router-dom';
import { formatCurrency } from '../lib/utils';
import { ShoppingCart, Heart, Filter, X, ChevronDown, ShieldCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCartStore } from '../store/useCartStore';
import { useWishlistStore } from '../store/useWishlistStore';
import { useAuthStore } from '../store/useAuthStore';
import { useToastStore } from '../store/useToastStore';
import { motion, AnimatePresence } from 'motion/react';
import { ProductSkeleton } from '../components/Skeleton';
import { sortProducts, type CatalogSortKey } from '../lib/productSort';
import { catalogPriceSliderMax, productEffectiveMaxPrice } from '../lib/catalogPriceSlider';
import { SHOP_PRODUCT_COLUMNS } from '../lib/shopCatalogQuery';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { CatalogTrustStrip } from '../components/products/CatalogTrustStrip';
import { ProductCardRating } from '../components/products/ProductCardRating';
import { ProductImagePlaceholder } from '../components/products/ProductImagePlaceholder';
import { ProductCardPriceBlock } from '../components/products/ProductCardPriceBlock';
import { productPath } from '../lib/productUrl';
import { ProductBadge } from '../components/products/ProductBadge';
import { getPrimaryProductBadge } from '../lib/productBadges';
import brandLabOperationsWide from '../assets/brand/brand-lab-operations-wide.webp';
import { PathwayFilters } from '../components/products/PathwayFilters';
import { PATHWAYS } from '../lib/scientificPathways';
import { GeoAnswerCapsule } from '../components/seo/GeoAnswerCapsule';
import { HubBuyerQuestionsPanel } from '../components/seo/HubBuyerQuestionsPanel';
import { getProductWhatsAppUrl } from '../lib/whatsapp';
import { WhatsAppIcon } from '../components/common/WhatsAppIcon';

const PRODUCTS_PER_PAGE = 30;

function getPageNumbers(current: number, total: number): (number | string)[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, '...', total];
  }
  if (current >= total - 3) {
    return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, '...', current - 1, current, current + 1, '...', total];
}

type CategoryOption = { name: string; slug: string };

function normalizeCategoryKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '-');
}

function formatCategorySlugLabel(slug: string): string {
  return slug
    .trim()
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export default function Shop() {
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [searchParams, setSearchParams] = useSearchParams();
  const catalogTopRef = useRef<HTMLDivElement>(null);
  
  // Filters State
  const [selectedCategories, setSelectedCategories] = useState<string[]>(() => {
    const param = searchParams.get('category');
    return param ? [normalizeCategoryKey(param)] : [];
  });
  const [priceRange, setPriceRange] = useState<number>(500);
  const [sortBy, setSortBy] = useState<CatalogSortKey>('newest');
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [selectedPathway, setSelectedPathway] = useState<string | null>(null);
  const mobileFilterPanelRef = useRef<HTMLDivElement>(null);

  const pageParam = parseInt(searchParams.get('page') || '1', 10);
  const currentPage = isNaN(pageParam) || pageParam < 1 ? 1 : pageParam;

  const addItem = useCartStore(state => state.addItem);
  const { productIds, toggleWishlist } = useWishlistStore();
  const { user } = useAuthStore();

  const fetchInitialData = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const [prodResult, catResult] = await Promise.all([
        supabase.from('products').select(SHOP_PRODUCT_COLUMNS).order('created_at', { ascending: false }),
        supabase.from('categories').select('name, slug').order('name'),
      ]);

      const prodData = prodResult.data;

      if (prodResult.error) {
        console.error('Error fetching shop products:', prodResult.error);
        setFetchError(prodResult.error.message || 'Unable to load products right now.');
      } else if (prodData) {
        setAllProducts(prodData);
        setPriceRange(catalogPriceSliderMax(prodData));
      }

      const categoryMap = new Map<string, CategoryOption>();
      const catData = catResult.data;
      if (!catResult.error && catData) {
        for (const c of catData) {
          const slug = normalizeCategoryKey(c.slug || c.name || '');
          if (slug) categoryMap.set(slug, { name: c.name, slug });
        }
      }
      if (prodData) {
        for (const p of prodData) {
          if (!Array.isArray(p.categories)) continue;
          for (const raw of p.categories) {
            const slug = normalizeCategoryKey(String(raw || ''));
            if (slug && !categoryMap.has(slug)) {
              categoryMap.set(slug, { name: formatCategorySlugLabel(slug), slug });
            }
          }
        }
      }
      setCategories([...categoryMap.values()].sort((a, b) => a.name.localeCompare(b.name)));
    } catch (error) {
      console.error('Error fetching shop data:', error);
      setFetchError(error instanceof Error ? error.message : 'Unable to load products right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  const categoryLabelBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.slug, c.name);
    }
    return map;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    let result = [...allProducts];

    if (selectedCategories.length > 0) {
      const selectedSet = new Set(selectedCategories.map(normalizeCategoryKey));
      result = result.filter(
        (p) =>
          Array.isArray(p.categories) &&
          p.categories.some((c: string) => selectedSet.has(normalizeCategoryKey(String(c)))),
      );
    }

    if (selectedPathway) {
      const pathway = PATHWAYS.find(p => p.id === selectedPathway);
      if (pathway) {
        result = result.filter(p => {
          const searchableText = `${p.title} ${p.description || ''}`.toLowerCase();
          return pathway.keywords.some(kw => searchableText.includes(kw.toLowerCase()));
        });
      }
    }

    result = result.filter((p) => productEffectiveMaxPrice(p) <= priceRange);
    return sortProducts(result, sortBy);
  }, [allProducts, selectedCategories, selectedPathway, priceRange, sortBy]);

  const priceSliderMax = useMemo(() => catalogPriceSliderMax(allProducts), [allProducts]);
  const priceSliderStep = priceSliderMax > 2000 ? 50 : 10;

  useFocusTrap(showMobileFilters, mobileFilterPanelRef, () => setShowMobileFilters(false));

  const addToast = useToastStore(state => state.addToast);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));

  const paginatedProducts = useMemo(() => {
    const startIndex = (currentPage - 1) * PRODUCTS_PER_PAGE;
    return filteredProducts.slice(startIndex, startIndex + PRODUCTS_PER_PAGE);
  }, [filteredProducts, currentPage]);

  const setPage = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (newPage <= 1) {
          next.delete('page');
        } else {
          next.set('page', String(newPage));
        }
        return next;
      },
      { replace: false },
    );
    catalogTopRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const resetPage = () => {
    if (searchParams.has('page')) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('page');
          return next;
        },
        { replace: true },
      );
    }
  };

  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      setPage(1);
    }
  }, [totalPages, currentPage]);

  const toggleCategory = (catSlug: string) => {
    const normalized = normalizeCategoryKey(catSlug);
    setSelectedCategories(prev => 
      prev.includes(normalized) ? prev.filter(c => c !== normalized) : [...prev, normalized]
    );
    resetPage();
  };

  const clearFilters = () => {
    setSelectedCategories([]);
    setSelectedPathway(null);
    setPriceRange(catalogPriceSliderMax(allProducts));
    setSortBy('newest');
    resetPage();
  };

  if (loading) return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex justify-between items-center mb-12">
        <div className="h-10 w-48 bg-gray-200 animate-pulse rounded-lg"></div>
        <div className="h-10 w-32 bg-gray-200 animate-pulse rounded-lg"></div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        <div className="hidden lg:block space-y-8">
           <div className="h-40 bg-gray-100 animate-pulse rounded-2xl"></div>
           <div className="h-40 bg-gray-100 animate-pulse rounded-2xl"></div>
        </div>
        <div className="lg:col-span-3 grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
          {[...Array(6)].map((_, i) => <ProductSkeleton key={i} />)}
        </div>
      </div>
    </div>
  );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1>Buy Research Peptides UK</h1>
          <p className="text-gray-500 mt-1">
            Buy peptides UK —{' '}
            <span className="font-semibold text-gray-700">{filteredProducts.length}</span> of{' '}
            <span className="font-semibold text-gray-700">{allProducts.length}</span> research compounds in this peptides shop
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <button 
            type="button"
            onClick={() => setShowMobileFilters(true)}
            className="md:hidden flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-bold text-gray-700 hover:bg-gray-50 active:scale-95 transition-all"
            aria-expanded={showMobileFilters}
            aria-controls="shop-mobile-filters"
          >
            <Filter className="h-4 w-4" aria-hidden /> Filters
          </button>
          
          <div className="relative group">
            <label htmlFor="shop-sort" className="sr-only">
              Sort products
            </label>
            <select 
              id="shop-sort"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as CatalogSortKey);
                resetPage();
              }}
              className="appearance-none pl-4 pr-10 py-2 bg-white border border-gray-200 rounded-lg text-sm font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
            >
              <option value="featured">Featured</option>
              <option value="rating-desc">Best rated</option>
              <option value="newest">Newest arrivals</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" aria-hidden />
          </div>
        </div>
      </div>

      <GeoAnswerCapsule />

      <section id="peptides-buy-uk" className="mb-8 max-w-3xl">
        <p className="text-sm text-gray-600 leading-relaxed mb-4">
          When you <strong>peptides buy UK</strong> for laboratory work, shortlist compounds by pathway class, documented purity,
          variant mass, and dispatch reliability — not headline price alone. This catalog lists research-grade peptides for
          qualified non-clinical workflows only, including GLP incretin mimetics, GHRP secretagogues, KPV tripeptides,
          IGF axis peptides, and specialist research lines.
        </p>
        <p className="text-sm text-gray-600 leading-relaxed mb-4">
          UK laboratories typically compare batch COA references in our{' '}
          <Link to="/coas" className="text-blue-600 font-semibold hover:underline">
            peptide COA library
          </Link>
          , review{' '}
          <Link to="/categories" className="text-blue-600 font-semibold hover:underline">
            UK research peptide categories
          </Link>
          , and read our{' '}
          <Link
            to="/blog/how-to-buy-research-peptides-in-the-uk"
            className="text-blue-600 font-semibold hover:underline"
          >
            how to buy research peptides in the UK
          </Link>{' '}
          guide before checkout. Products are not for human or veterinary use.
        </p>
        <p className="text-sm text-gray-600 leading-relaxed">
          Filter by category or pathway below, open a product page for variant detail, then add compounds to cart for
          discreet UK dispatch. Questions on storage, shipping, or documentation? See the{' '}
          <Link to="/faq" className="text-blue-600 font-semibold hover:underline">
            research peptide FAQ
          </Link>{' '}
          or{' '}
          <Link to="/contact" className="text-blue-600 font-semibold hover:underline">
            contact support
          </Link>
          .
        </p>
      </section>

      <nav aria-label="Most requested research listings" className="mb-8 flex flex-col sm:flex-row gap-3">
        <Link
          to="/product/tirzepatide"
          className="flex-1 rounded-2xl border border-blue-100 bg-blue-50 px-5 py-4 text-sm font-bold text-blue-800 hover:border-blue-300"
        >
          Tirzepatide
          <span className="mt-1 block text-xs font-medium text-blue-600">Most requested research listing</span>
        </Link>
        <Link
          to="/product/semaglutide"
          className="flex-1 rounded-2xl border border-blue-100 bg-blue-50 px-5 py-4 text-sm font-bold text-blue-800 hover:border-blue-300"
        >
          Semaglutide peptide UK
          <span className="mt-1 block text-xs font-medium text-blue-600">Most requested research listing</span>
        </Link>
      </nav>

      <HubBuyerQuestionsPanel path="/shop" className="mb-10" heading="Where to buy peptides in the UK" />

      <motion.figure
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="mb-10 rounded-[2rem] overflow-hidden border border-gray-100 shadow-lg"
      >
        <img
          src={brandLabOperationsWide}
          alt="Research Peptides operations laboratory — purity, precision, performance"
          width={1200}
          height={224}
          loading="lazy"
          decoding="async"
          className="w-full h-40 sm:h-48 md:h-56 object-cover"
        />
        <figcaption className="sr-only">
          Branded research facility supporting catalog quality and documentation standards.
        </figcaption>
      </motion.figure>

      <CatalogTrustStrip />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Sidebar Filters - Desktop */}
        <aside className="hidden lg:block space-y-8 sticky top-24 self-start">
          <div>
            <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-4">Categories</h3>
            <div className="space-y-2">
              {categories.map(cat => (
                <label key={cat.slug} className="flex items-center group cursor-pointer">
                  <input 
                    type="checkbox" 
                    className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    checked={selectedCategories.includes(cat.slug)}
                    onChange={() => toggleCategory(cat.slug)}
                  />
                  <span className={`ml-3 text-sm font-medium transition-colors ${selectedCategories.includes(cat.slug) ? 'text-blue-600 font-bold' : 'text-gray-600 group-hover:text-gray-900'}`}>{cat.name}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">Price Range</h3>
              <span className="text-blue-600 font-bold text-sm">Under {formatCurrency(priceRange)}</span>
            </div>
            <input 
              type="range" 
              min="0" 
              max={priceSliderMax}
              step={priceSliderStep}
              value={Math.min(priceRange, priceSliderMax)}
              onChange={(e) => {
                setPriceRange(parseInt(e.target.value, 10));
                resetPage();
              }}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
              aria-label="Maximum price filter"
            />
            <div className="flex justify-between text-[10px] text-gray-400 mt-2 font-bold uppercase">
              <span>{formatCurrency(0)}</span>
              <span>{formatCurrency(priceSliderMax)}+</span>
            </div>
          </div>

          <button 
            type="button"
            onClick={clearFilters}
            className="w-full py-2 text-sm font-bold text-gray-500 hover:text-red-600 transition-colors flex items-center justify-center gap-2 border border-gray-100 rounded-lg hover:bg-red-50"
          >
            <X className="h-4 w-4" /> Clear All Filters
          </button>
        </aside>

        {/* Mobile Filter Drawer */}
        <AnimatePresence>
          {showMobileFilters && (
            <>
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowMobileFilters(false)}
                className="fixed inset-0 bg-black/50 z-50 md:hidden"
                aria-hidden={true}
              />
              <motion.div 
                ref={mobileFilterPanelRef}
                id="shop-mobile-filters"
                role="dialog"
                aria-modal="true"
                aria-label="Product filters"
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                className="fixed inset-y-0 right-0 w-80 bg-white z-[60] p-6 shadow-2xl md:hidden"
              >
                <div className="flex justify-between items-center mb-8">
                  <h2 className="text-xl font-bold">Filters</h2>
                  <button type="button" onClick={() => setShowMobileFilters(false)} aria-label="Close filters"><X className="h-6 w-6" /></button>
                </div>
                {/* Mobile Category Sidebar Content Replicated */}
                <div className="space-y-8">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-4">Categories</h3>
                    <div className="space-y-3">
                      {categories.map(cat => (
                        <label key={`mobile-${cat.slug}`} className="flex items-center">
                          <input 
                            type="checkbox" 
                            className="h-6 w-6 rounded border-gray-300 text-blue-600"
                            checked={selectedCategories.includes(cat.slug)}
                            onChange={() => toggleCategory(cat.slug)}
                          />
                          <span className="ml-3 text-base font-medium">{cat.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-4">Price Range</h3>
                    <input 
                      type="range" 
                      min="0" 
                      max={priceSliderMax}
                      step={priceSliderStep}
                      value={Math.min(priceRange, priceSliderMax)}
                      onChange={(e) => {
                        setPriceRange(parseInt(e.target.value, 10));
                        resetPage();
                      }}
                      className="w-full"
                      aria-label="Maximum price filter"
                    />
                    <div className="text-center mt-2 font-bold text-blue-600">{formatCurrency(priceRange)}</div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => { clearFilters(); setShowMobileFilters(false); }}
                    className="w-full bg-gray-100 py-4 rounded-xl font-bold text-gray-600"
                  >
                    Clear All
                  </button>
                  <button 
                    type="button"
                    onClick={() => setShowMobileFilters(false)}
                    className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold"
                  >
                    Show Result
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Product Grid & Active Filters */}
        <div ref={catalogTopRef} className="lg:col-span-3 scroll-mt-24">
          {/* Scientific Pathway Filters */}
          <PathwayFilters 
            selectedPathway={selectedPathway} 
            onSelectPathway={(id) => {
              setSelectedPathway(id);
              resetPage();
            }} 
          />

          {/* Active Filter Chips */}
          {(selectedCategories.length > 0 || priceRange < priceSliderMax || selectedPathway) && (
            <div className="flex flex-wrap gap-2 mb-6">
              {selectedPathway && (
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-blue-600 text-white text-xs font-bold shadow-sm">
                  {PATHWAYS.find(p => p.id === selectedPathway)?.label}
                  <button type="button" onClick={() => { setSelectedPathway(null); resetPage(); }} className="ml-2 hover:text-blue-200" aria-label="Remove pathway filter"><X className="h-3 w-3" /></button>
                </span>
              )}
              {selectedCategories.map(catSlug => {
                const label = categoryLabelBySlug.get(catSlug) || formatCategorySlugLabel(catSlug);
                return (
                <span key={`chip-${catSlug}`} className="inline-flex items-center px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold border border-blue-100">
                  {label}
                  <button type="button" onClick={() => toggleCategory(catSlug)} className="ml-2 hover:text-blue-900" aria-label={`Remove ${label} category filter`}><X className="h-3 w-3" /></button>
                </span>
                );
              })}
              {priceRange < priceSliderMax && (
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold border border-blue-100">
                  Under {formatCurrency(priceRange)}
                  <button type="button" onClick={() => { setPriceRange(priceSliderMax); resetPage(); }} className="ml-2 hover:text-blue-900" aria-label="Remove maximum price filter"><X className="h-3 w-3" /></button>
                </span>
              )}
            </div>
          )}

          {fetchError ? (
            <div
              className="bg-red-50 rounded-2xl p-12 text-center border border-red-200"
              role="alert"
            >
              <h3 className="text-xl font-bold text-red-900 mb-2">Unable to load products</h3>
              <p className="text-red-700 mb-6 text-sm">{fetchError}</p>
              <button
                type="button"
                onClick={fetchInitialData}
                className="inline-flex items-center px-5 py-2.5 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 transition-colors"
              >
                Retry
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div
              className="bg-gray-50 rounded-2xl p-12 text-center border-2 border-dashed border-gray-200"
              role="status"
              aria-live="polite"
            >
              <div className="mx-auto w-16 h-16 bg-white rounded-full flex items-center justify-center mb-4 shadow-sm">
                 <Filter className="h-8 w-8 text-gray-300" aria-hidden />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">No products match your filters</h3>
              <p className="text-gray-500 mb-6">Try adjusting your price range or categories</p>
              <button 
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center font-bold text-blue-600 hover:underline"
              >
                Clear all filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
              {paginatedProducts.map((product) => {
                const primaryBadge = getPrimaryProductBadge(product);
                return (
                <div
                  key={product.id}
                  className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden group hover:shadow-xl transition-shadow duration-300"
                >
                  <Link to={productPath(product)} className="block relative h-64 bg-gray-100 overflow-hidden">
                    {product.images && product.images.length > 0 ? (
                      <img
                        src={product.images[0]}
                        alt={product.title}
                        loading="lazy"
                        decoding="async"
                        fetchPriority="low"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <ProductImagePlaceholder productId={String(product.id)} title={product.title} className="h-full min-h-[16rem]" />
                    )}
                    <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 flex flex-col items-start gap-1 z-10 pointer-events-none">
                      {primaryBadge ? <ProductBadge type={primaryBadge} size="sm" /> : null}
                      {product.inventory < 10 ? <ProductBadge type="low_stock" size="sm" /> : null}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        toggleWishlist(product.id, user?.id || '');
                      }}
                      className={`absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-20 p-2.5 rounded-full backdrop-blur-sm transition-all duration-300 active:scale-75 ${
                        productIds.includes(product.id)
                          ? 'bg-red-50/95 text-red-500 shadow-inner'
                          : 'bg-white/90 text-gray-400 hover:text-red-500 hover:bg-white'
                      }`}
                      aria-label={productIds.includes(product.id) ? `Remove ${product.title} from wishlist` : `Add ${product.title} to wishlist`}
                    >
                      <Heart className="h-5 w-5" fill={productIds.includes(product.id) ? "currentColor" : "none"} aria-hidden />
                    </button>
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-500" />
                  </Link>

                  <div className="p-6">
                    <div className="mb-3">
                      <div>
                        <Link to={productPath(product)} className="text-lg font-bold text-gray-900 hover:text-blue-600 transition-colors line-clamp-1">
                          {product.title}
                        </Link>
                        {product.categories && (
                          <span className="text-[10px] font-bold text-blue-500 uppercase tracking-widest">{product.categories[0]}</span>
                        )}
                        <ProductCardRating
                          rating={product.rating}
                          reviewCount={product.review_count}
                          className="mt-2"
                        />
                      </div>
                    </div>

                    <p className="text-gray-500 text-xs mb-6 line-clamp-2 leading-relaxed font-medium">{product.description}</p>

                    <div className="flex items-center justify-between pt-2 mt-2 border-t border-gray-50">
                      <div>
                        <div className="flex items-center gap-1 mb-1">
                          <ShieldCheck className="h-3 w-3 text-green-500" aria-hidden />
                          <span className="text-[10px] text-green-600 font-bold uppercase tracking-tight">Verified Price</span>
                        </div>
                        <ProductCardPriceBlock product={product} />
                      </div>
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        {getProductWhatsAppUrl(product) ? (
                        <a
                          href={getProductWhatsAppUrl(product) || undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bg-[#25D366] hover:bg-[#1ebe5d] text-white p-3.5 rounded-xl transition-all shadow-md hover:shadow-emerald-200/50 active:scale-95 flex items-center justify-center shrink-0"
                          aria-label={`Inquire about ${product.title} on WhatsApp`}
                          title="Inquire via WhatsApp"
                        >
                          <WhatsAppIcon className="h-5 w-5" />
                        </a>
                        ) : null}
                        <button 
                          type="button"
                          onClick={() => {
                            addItem({
                              productId: product.id,
                              title: product.title,
                              price: product.price,
                              quantity: 1,
                              imageUrl: product.images?.[0] || ''
                            });
                            addToast(`${product.title} added to cart!`);
                          }}
                          className="bg-blue-600 text-white p-3.5 rounded-xl hover:bg-blue-700 transition-all shadow-md hover:shadow-blue-200/50 active:scale-95 shrink-0"
                          aria-label={`Add ${product.title} to cart`}
                        >
                          <ShoppingCart className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )})}
            </div>

            {totalPages > 1 && (
              <nav
                aria-label="Shop catalog pagination"
                className="mt-12 pt-8 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4"
              >
                <p className="text-sm text-gray-500 order-2 sm:order-1">
                  Showing <span className="font-semibold text-gray-800">{(currentPage - 1) * PRODUCTS_PER_PAGE + 1}</span>–
                  <span className="font-semibold text-gray-800">
                    {Math.min(currentPage * PRODUCTS_PER_PAGE, filteredProducts.length)}
                  </span>{' '}
                  of <span className="font-semibold text-gray-800">{filteredProducts.length}</span> compounds
                </p>

                <div className="flex items-center gap-1.5 order-1 sm:order-2">
                  <button
                    type="button"
                    onClick={() => setPage(currentPage - 1)}
                    disabled={currentPage <= 1}
                    className="px-3 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent flex items-center gap-1 transition-colors"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden />
                    <span className="hidden sm:inline">Previous</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {getPageNumbers(currentPage, totalPages).map((p, idx) => {
                      if (p === '...') {
                        return (
                          <span key={`ellipsis-${idx}`} className="px-2 py-1 text-gray-400 select-none">
                            …
                          </span>
                        );
                      }
                      const pageNum = Number(p);
                      const isActive = pageNum === currentPage;
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setPage(pageNum)}
                          aria-current={isActive ? 'page' : undefined}
                          className={`min-w-[40px] h-10 rounded-lg text-sm font-bold transition-all ${
                            isActive
                              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                              : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setPage(currentPage + 1)}
                    disabled={currentPage >= totalPages}
                    className="px-3 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent flex items-center gap-1 transition-colors"
                    aria-label="Next page"
                  >
                    <span className="hidden sm:inline">Next</span>
                    <ChevronRight className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </nav>
            )}
          </>
        )}
        </div>
      </div>
    </main>
  );
}
