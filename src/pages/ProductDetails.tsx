import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { supabase } from '../supabase';
import { useCartStore } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import { formatCurrency } from '../lib/utils';
import { ShoppingCart, Star, Heart, Share2, LinkIcon, ShieldCheck, Zap, Truck, CheckCircle2, ChevronDown } from 'lucide-react';
import { useWishlistStore } from '../store/useWishlistStore';
import { useToastStore } from '../store/useToastStore';
import { DetailedProductSkeleton } from '../components/Skeleton';
import { ProductBadge } from '../components/products/ProductBadge';
import { ProductImagePlaceholder } from '../components/products/ProductImagePlaceholder';
import { productPath } from '../lib/productUrl';
import Seo from '../components/Seo';
import { buildFaqPageJsonLd, buildProductJsonLd, excerpt } from '../lib/seo';
import { resolveProductPageSeo } from '../lib/ukBuyerQuestions';
import { QuestionFaqSection, getQuestionPlanForPath } from '../components/seo/QuestionFaqSection';
import { getProductSeoEnhancement } from '../lib/productSeoEnhancements';
import { fetchProductDetail, SHOP_PRODUCT_COLUMNS } from '../lib/shopCatalogQuery';
import { getPrerenderProductHint } from '../lib/prerenderHint';
import { trackViewItem } from '../lib/analytics';
import { ScientificTextRenderer } from '../components/ui/ScientificHoverCard';
import { GeoAnswerCapsule, getQuickAnswerForPath } from '../components/seo/GeoAnswerCapsule';
import { RelatedResearchLinks } from '../components/seo/RelatedResearchLinks';
import { getProductWhatsAppUrl } from '../lib/whatsapp';
import { WhatsAppIcon } from '../components/common/WhatsAppIcon';
import { filterProductSpecificationsForDisplay } from '../lib/productSpecifications';

const ResearchStackBuilder = React.lazy(() =>
  import('../components/products/ResearchStackBuilder').then((m) => ({ default: m.ResearchStackBuilder })),
);
const InteractiveReconstitutionCalculator = React.lazy(() =>
  import('../components/ui/InteractiveReconstitutionCalculator').then((m) => ({
    default: m.InteractiveReconstitutionCalculator,
  })),
);

function preloadHeroImage(url: string) {
  if (!url || document.querySelector(`link[rel="preload"][href="${url}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'image';
  link.href = url;
  document.head.appendChild(link);
}

export default function ProductDetails() {
  const { slug, id } = useParams<{ slug?: string; id?: string }>();
  const [prerenderHint] = useState(() => getPrerenderProductHint());
  const [product, setProduct] = useState<any | null>(() =>
    prerenderHint.image
      ? { title: prerenderHint.title || 'Research peptide', images: [prerenderHint.image] }
      : null,
  );
  const [reviews, setReviews] = useState<any[]>([]);
  const [recommended, setRecommended] = useState<any[]>([]);
  const [loading, setLoading] = useState(() => !prerenderHint.image);
  const [fetchingDetails, setFetchingDetails] = useState(() => Boolean(prerenderHint.image));
  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState<any>(null);
  const [reviewText, setReviewText] = useState('');
  const [rating, setRating] = useState(5);
  const [showShare, setShowShare] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [recentlyViewed, setRecentlyViewed] = useState<any[]>([]);
  const viewedIdRef = useRef<string | null>(null);
  
  const productReady = Boolean(product?.id);
  const addItem = useCartStore(state => state.addItem);
  const { user, profile } = useAuthStore();
  const { productIds, toggleWishlist } = useWishlistStore();
  const addToast = useToastStore(state => state.addToast);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;

    const loadSecondaryData = async (pData: { id: string | number }) => {
      const stored = localStorage.getItem('recentlyViewed');
      let prevIds: string[] = stored ? JSON.parse(stored) : [];
      prevIds = [String(pData.id), ...prevIds.filter((pid) => pid !== String(pData.id))].slice(0, 10);
      localStorage.setItem('recentlyViewed', JSON.stringify(prevIds));

      const displayIds = prevIds.filter((pid) => pid !== String(pData.id)).slice(0, 4);
      const productId = String(pData.id);

      const [reviewsResult, recommendedResult, recentlyViewedResult] = await Promise.all([
        supabase.from('reviews').select('*').eq('product_id', productId),
        supabase.from('products').select(SHOP_PRODUCT_COLUMNS).limit(4),
        displayIds.length > 0
          ? supabase.from('products').select(SHOP_PRODUCT_COLUMNS).in('id', displayIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      if (cancelled) return;

      if (reviewsResult.data) setReviews(reviewsResult.data);
      if (recommendedResult.data) {
        setRecommended(recommendedResult.data.filter((p) => String(p.id) !== productId).slice(0, 3));
      }
      if (recentlyViewedResult.data) setRecentlyViewed(recentlyViewedResult.data);
    };

    const fetchProduct = async () => {
      if (!slug && !id) return;

      if (prerenderHint.image) {
        setFetchingDetails(true);
      } else {
        setLoading(true);
        setProduct(null);
      }
      setReviews([]);
      setRecommended([]);
      setRecentlyViewed([]);

      try {
        const pData = slug
          ? await fetchProductDetail(slug, true)
          : await fetchProductDetail(id as string, false);

        if (cancelled) return;

        if (!pData) {
          setProduct(null);
          setLoading(false);
          return;
        }

        const heroImage = pData.images?.[0];
        if (heroImage) preloadHeroImage(heroImage);

        const canonical = productPath(pData);
        if (canonical !== window.location.pathname) {
          navigate(canonical, { replace: true });
        }

        setProduct(pData);
        if (pData.id && viewedIdRef.current !== String(pData.id)) {
          viewedIdRef.current = String(pData.id);
          trackViewItem({
            item_id: String(pData.id),
            item_name: String(pData.title || 'product'),
            price: Number(pData.price) || 0,
            quantity: 1,
          });
        }
        if (pData.variants && pData.variants.length > 0) {
          setSelectedVariant(pData.variants[0]);
        }
        setActiveImage(0);
        setLoading(false);
        setFetchingDetails(false);

        void loadSecondaryData(pData);
      } catch (error) {
        console.error('Error fetching product:', error);
        if (!cancelled) {
          setLoading(false);
          setFetchingDetails(false);
        }
      }
    };

    fetchProduct();
    window.scrollTo(0, 0);
    return () => {
      cancelled = true;
    };
  }, [slug, id, navigate, prerenderHint.image]);

  const handleAddToCart = () => {
    if (product && product.id) {
      let pricePerUnit = selectedVariant ? selectedVariant.display_price : product.price;
      
      // Apply Tier Discounts
      if (quantity >= 5) pricePerUnit = pricePerUnit * 0.85; // 15% off
      else if (quantity >= 3) pricePerUnit = pricePerUnit * 0.90; // 10% off

      addItem({
        productId: product.id,
        title: product.title,
        price: pricePerUnit,
        quantity,
        imageUrl: product.images?.[0] || '',
        specification: selectedVariant ? (selectedVariant.attributes?.attribute_pa_peptides || selectedVariant.display_name) : undefined
      });
      
      // If user selected 3 or 5, we can show a special toast
      if (quantity >= 5) addToast(`Bulk discount (15%) applied to ${product.title}!`);
      else if (quantity >= 3) addToast(`Bulk discount (10%) applied to ${product.title}!`);
      else addToast(`${product.title} added to cart!`);
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !product?.id) return;

    try {
      const newReview = {
        product_id: product.id,
        user_id: user.id,
        author_name: profile.display_name || user.email?.split('@')[0] || 'Anonymous',
        rating,
        comment: reviewText
      };
      const { data, error } = await supabase.from('reviews').insert([newReview]).select().single();
      if (data) {
        setReviews([...reviews, data]);
      }
      setReviewText('');
      setRating(5);
    } catch (error) {
      console.error("Error adding review:", error);
    }
  };

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setShowShare(false);
    alert('Link copied to clipboard!');
  };

  if (loading && !product) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <DetailedProductSkeleton />
      </div>
    );
  }
  if (!product) return (
    <div className="max-w-7xl mx-auto px-4 py-20 text-center">
       <h2 className="text-2xl font-bold text-gray-900 mb-4">Product Not Found</h2>
       <Link to="/shop" className="text-blue-600 font-bold hover:underline">Return to Shop</Link>
    </div>
  );

  const currentPrice = selectedVariant ? selectedVariant.display_price : product.price;
  const currentNum = Number(currentPrice) || 0;
  const listCompare = Number(product.compare_at_price ?? product.compare_at);
  const variantCompare = selectedVariant
    ? Number(selectedVariant.original_price ?? selectedVariant.regular_price)
    : NaN;
  const compareWas =
    Number.isFinite(listCompare) && listCompare > currentNum
      ? listCompare
      : Number.isFinite(variantCompare) && variantCompare > currentNum
        ? variantCompare
        : null;

  const displaySpecifications = filterProductSpecificationsForDisplay(product.specifications);

  const productSeo = getProductSeoEnhancement(product);
  const pageSeo = resolveProductPageSeo(product, productSeo, { displayPrice: currentPrice });
  const seoTitle = pageSeo.seoTitle;
  const seoDescription =
    pageSeo.seoDescription ||
    excerpt(String(product.title || 'Research peptide') + ' research peptide for laboratory research use. ' + String(product.description || ''), 155);
  const plannedQa = getQuestionPlanForPath(productPath(product));
  const activeFaqs = plannedQa && plannedQa.items.length > 0 ? plannedQa.items : pageSeo.faqs;
  const quickAnswer = getQuickAnswerForPath(productPath(product));
  const schemaFaqs = [
    ...(quickAnswer ? [{ q: quickAnswer.question, a: quickAnswer.answer }] : []),
    ...activeFaqs,
  ].filter((item, idx, all) => all.findIndex((x) => x.q === item.q) === idx);
  const productFaqJsonLd = buildFaqPageJsonLd(schemaFaqs, undefined, productPath(product));

  const parsedMassMatch = product.title?.match(/(\d+)mg/i);
  const initialMass = parsedMassMatch ? Number(parsedMassMatch[1]) : 10;

  return (
    <>
      <Seo
        title={seoTitle}
        description={seoDescription}
        path={productPath(product)}
        image={product.images?.[0]}
        preloadImage={product.images?.[0]}
        type='product'
        jsonLd={[buildProductJsonLd(product, reviews), productFaqJsonLd]}
      />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <article>
          <div className="grid grid-cols-1 md:grid-cols-2 md:gap-x-12 gap-y-8 mb-16">
        <div className="order-1 space-y-4 md:col-start-1 md:row-start-1">
          <div className="bg-white rounded-3xl aspect-square overflow-hidden flex items-center justify-center border border-gray-100 shadow-sm relative group">
            {product.images && product.images.length > 0 ? (
              <img
                id="product-hero-image"
                key={activeImage}
                src={product.images[activeImage]}
                alt={product.title}
                width={800}
                height={800}
                decoding={activeImage === 0 ? 'sync' : 'async'}
                fetchPriority={activeImage === 0 ? 'high' : 'auto'}
                loading={activeImage === 0 ? 'eager' : 'lazy'}
                className="w-full h-full object-cover"
              />
            ) : (
              <ProductImagePlaceholder productId={String(product.id)} title={product.title} className="h-full w-full min-h-[16rem]" />
            )}
            
            <div className="absolute top-6 left-6 flex flex-col gap-2">
               <ProductBadge type="elite" size="md" />
               {product.inventory < 50 && (
                 <ProductBadge type="low_stock" size="md" />
               )}
            </div>
          </div>

          {/* Thumbnail Switcher */}
          {product.images && product.images.length > 1 && (
            <div className="flex gap-4 p-1 overflow-x-auto pb-2 no-scrollbar">
              {product.images.map((img: string, i: number) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveImage(i)}
                  className={`w-20 h-20 rounded-xl overflow-hidden flex-shrink-0 border-2 transition-all ${
                    activeImage === i ? 'border-blue-600 shadow-md scale-105' : 'border-transparent hover:border-gray-200'
                  }`}
                  aria-label={`Show product image ${i + 1} of ${product.images.length}`}
                  aria-current={activeImage === i ? 'true' : undefined}
                >
                  <img
                    src={img}
                    alt=""
                    width={80}
                    height={80}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="order-2 md:col-start-2 md:row-start-1 md:row-span-2">
          <div className="flex justify-between items-start gap-4">
            <div className="min-w-0 flex-1">
              <h1 className="text-3xl font-bold text-gray-900 mb-2">{product.title}</h1>
              {pageSeo.subtitle ? (
                <p className="text-sm text-gray-500 font-medium leading-relaxed mb-2 max-w-xl">{pageSeo.subtitle}</p>
              ) : null}
            </div>
            <div className="flex shrink-0 space-x-2 relative">
              <button 
                type="button"
                onClick={() => setShowShare(!showShare)}
                className="p-2 rounded-full border border-gray-200 text-gray-400 hover:text-blue-600 hover:bg-blue-50"
                aria-expanded={showShare}
                aria-haspopup="true"
                aria-label="Share product"
              >
                <Share2 className="h-6 w-6" aria-hidden />
              </button>
              {showShare && (
                <div className="absolute right-0 top-12 bg-white border border-gray-200 shadow-lg rounded-md p-2 flex space-x-2 z-10" role="menu">
                  <button type="button" onClick={copyLink} className="p-2 text-gray-600 hover:bg-gray-100 rounded-md" aria-label="Copy link to clipboard"><LinkIcon className="h-5 w-5" aria-hidden /></button>
                </div>
              )}
              <button 
                type="button"
                onClick={() => toggleWishlist(product.id, user?.id || '')}
                className={`p-2 rounded-full border ${productIds.includes(product.id) ? 'border-red-200 bg-red-50 text-red-500' : 'border-gray-200 text-gray-400 hover:text-red-500 hover:bg-red-50'}`}
                aria-label={productIds.includes(product.id) ? `Remove ${product.title} from wishlist` : `Add ${product.title} to wishlist`}
              >
                <Heart className="h-6 w-6" fill={productIds.includes(product.id) ? "currentColor" : "none"} aria-hidden />
              </button>
            </div>
          </div>
          
          <div className="flex items-center mb-4">
            <div className="flex text-yellow-400 mr-2">
              {[...Array(5)].map((_, i) => (
                <Star key={i} className={`h-5 w-5 ${i < (product.rating || 5) ? 'fill-current' : 'text-gray-300'}`} />
              ))}
            </div>
            <span className="text-gray-500 text-sm">({reviews.length} reviews)</span>
          </div>
          
          <div className="flex items-center gap-4 mb-6">
            <div className="flex flex-col gap-0.5">
              {compareWas != null && (
                <span className="text-lg font-bold text-gray-400 line-through tabular-nums">
                  {formatCurrency(compareWas)}
                </span>
              )}
              <div className="text-4xl font-black text-gray-900 tabular-nums">
                {formatCurrency(currentPrice)}
              </div>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1 bg-green-50 rounded-full border border-green-100">
               <ShieldCheck className="h-4 w-4 text-green-500" />
               <span className="text-[10px] font-black text-green-700 uppercase tracking-widest">Price Verified</span>
            </div>
          </div>
          
          <p className="text-gray-600 text-sm md:text-[15px] leading-relaxed mb-6 font-medium">{pageSeo.intro}</p>

          <div className="text-gray-600 mb-8 whitespace-pre-line">
            <Suspense fallback={<p>{product.description}</p>}>
              <ScientificTextRenderer text={product.description} />
            </Suspense>
          </div>

          {/* New Variant Selector Section */}
          {product.variants && product.variants.length > 0 && (
            <div className="mb-8 p-4 bg-gray-50 rounded-xl border border-gray-100">
              <label htmlFor="product-specification" className="block text-sm font-bold text-gray-900 uppercase tracking-wider mb-4">
                Specification
              </label>
              <div className="relative">
                <select
                  id="product-specification"
                  value={String(selectedVariant?.variation_id ?? product.variants[0]?.variation_id ?? '')}
                  onChange={(e) => {
                    const next = product.variants.find((v: any) => String(v.variation_id) === e.target.value);
                    if (next) setSelectedVariant(next);
                  }}
                  className="w-full appearance-none pl-4 pr-10 py-3 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  {product.variants.map((v: any, i: number) => {
                    const label = v.attributes?.attribute_pa_peptides || v.display_name;
                    return (
                      <option key={v.variation_id || i} value={String(v.variation_id ?? i)}>
                        {label}
                      </option>
                    );
                  })}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" aria-hidden />
              </div>
            </div>
          )}

          {/* Bundle Selection UI */}
          <div className="mb-10">
            <div className="flex items-center gap-2 mb-6">
              <ProductBadge type="verified" size="sm" />
              <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-400">
                Choose Your Research Bundle
              </h3>
            </div>
            <div className="grid grid-cols-3 gap-2 md:gap-4">
              {[
                { id: 'standard', qty: 1, range: '1-2 Units', label: 'STANDARD', discount: 0, tagColor: 'bg-gray-100 text-gray-600' },
                { id: 'save', qty: 3, range: '3-5 Units', label: 'SAVE 10%', discount: 0.10, tagColor: 'bg-amber-100 text-amber-700' },
                { id: 'value', qty: 5, range: '6+ Units', label: 'BEST VALUE', discount: 0.15, tagColor: 'bg-emerald-100 text-emerald-700' }
              ].map((tier) => {
                const basePrice = selectedVariant ? selectedVariant.display_price : product.price;
                const unitPrice = basePrice * (1 - tier.discount);
                const isSelected = (tier.qty === 1 && quantity < 3) || 
                                  (tier.qty === 3 && quantity >= 3 && quantity < 5) || 
                                  (tier.qty === 5 && quantity >= 5);
                
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setQuantity(tier.qty)}
                    className={`relative p-3 md:p-6 rounded-2xl md:rounded-[2rem] border-2 transition-all duration-300 text-center group ${
                      isSelected 
                        ? 'border-blue-600 bg-blue-50/50 shadow-xl shadow-blue-500/10 md:scale-[1.02]' 
                        : 'border-gray-100 bg-white hover:border-gray-300 hover:shadow-lg hover:shadow-gray-200/50'
                    }`}
                    aria-pressed={isSelected}
                    aria-label={`${tier.label}: ${tier.range}, ${formatCurrency(unitPrice)} per unit`}
                  >
                    {isSelected && (
                      <div className="absolute top-2 right-2 md:top-4 md:right-4 text-blue-600">
                        <CheckCircle2 className="h-4 w-4 md:h-6 md:w-6 fill-white" />
                      </div>
                    )}

                    <div className="flex flex-col items-center">
                      <span className={`px-2 py-0.5 md:px-4 md:py-1 rounded-full text-[8px] md:text-[10px] font-black tracking-widest mb-2 md:mb-4 inline-block ${tier.tagColor}`}>
                        {tier.label}
                      </span>
                      
                      <span className="text-[10px] md:text-sm font-bold text-gray-500 mb-1 leading-tight">
                        {tier.range}
                      </span>
                      
                      <div className="flex flex-col md:flex-row items-center md:items-baseline md:gap-1 mb-2">
                        <span className={`text-base md:text-2xl font-black ${isSelected ? 'text-blue-600' : 'text-gray-900'}`}>
                          {formatCurrency(unitPrice)}
                        </span>
                        <span className="text-[8px] md:text-xs font-bold text-gray-400">/ unit</span>
                      </div>

                      <p className={`hidden sm:block text-[11px] font-bold ${tier.discount > 0 ? 'text-gray-500' : 'text-gray-400'}`}>
                        {tier.discount > 0 
                          ? `Total (×${tier.qty}): ${formatCurrency(unitPrice * tier.qty)}` 
                          : 'No discount'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Trust Signals */}
          <div className="grid grid-cols-3 gap-2 md:gap-4 mb-8">
            <div className="flex flex-col items-center p-2 md:p-4 bg-blue-50/50 rounded-2xl border border-blue-100 text-center">
              <ShieldCheck className="h-4 w-4 md:h-6 md:w-6 text-blue-600 mb-2" />
              <span className="text-[8px] md:text-[10px] font-bold text-blue-900 uppercase tracking-[0.15em] leading-tight">HPLC <br className="md:hidden" /> Tested</span>
            </div>
            <div className="flex flex-col items-center p-2 md:p-4 bg-blue-50/50 rounded-2xl border border-blue-100 text-center">
              <Truck className="h-4 w-4 md:h-6 md:w-6 text-blue-600 mb-2" />
              <span className="text-[8px] md:text-[10px] font-bold text-blue-900 uppercase tracking-[0.15em] leading-tight">Stealth <br className="md:hidden" /> Ship</span>
            </div>
            <div className="flex flex-col items-center p-2 md:p-4 bg-blue-50/50 rounded-2xl border border-blue-100 text-center">
              <Zap className="h-4 w-4 md:h-6 md:w-6 text-blue-600 mb-2" />
              <span className="text-[8px] md:text-[10px] font-bold text-blue-900 uppercase tracking-[0.15em] leading-tight">Express <br className="md:hidden" /> Purity</span>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <div className="flex items-center border border-gray-300 rounded-xl overflow-hidden shadow-sm">
              <button type="button" onClick={() => setQuantity(Math.max(1, quantity - 1))} className="px-4 py-3 text-gray-600 hover:bg-gray-100 transition-colors" aria-label="Decrease quantity">−</button>
              <label htmlFor="product-quantity" className="sr-only">Quantity</label>
              <input
                id="product-quantity"
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-16 px-2 py-3 font-bold text-gray-900 border-x border-gray-300 bg-white text-center focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button type="button" onClick={() => setQuantity(quantity + 1)} className="px-4 py-3 text-gray-600 hover:bg-gray-100 transition-colors" aria-label="Increase quantity">+</button>
            </div>
            <button 
              type="button"
              onClick={handleAddToCart}
              disabled={!productReady || fetchingDetails}
              className="flex-1 bg-blue-600 text-white py-4 px-6 rounded-xl font-bold hover:bg-blue-700 flex items-center justify-center transition-all shadow-lg hover:shadow-xl active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
            >
                 <ShoppingCart className="mr-2 h-5 w-5" aria-hidden /> {fetchingDetails ? 'Loading…' : 'Add to Cart'}
            </button>
            {getProductWhatsAppUrl(product, selectedVariant?.attributes?.attribute_pa_peptides || selectedVariant?.display_name) ? (
            <a
              href={getProductWhatsAppUrl(product, selectedVariant?.attributes?.attribute_pa_peptides || selectedVariant?.display_name) || undefined}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-[#25D366] hover:bg-[#1ebe5d] text-white py-4 px-5 rounded-xl font-bold flex items-center justify-center transition-all shadow-lg hover:shadow-xl active:scale-95 gap-2 shrink-0"
              aria-label={`Inquire about ${product.title} on WhatsApp`}
              title="Order / Inquire via WhatsApp"
            >
              <WhatsAppIcon className="h-5 w-5" />
              <span className="hidden sm:inline text-sm">WhatsApp</span>
            </a>
            ) : null}
          </div>
        </div>

        {displaySpecifications.length > 0 && (
          <div className="order-3 md:col-start-1 md:row-start-2">
            <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">Product Profile</h3>
            <div className="grid grid-cols-1 gap-3">
              {displaySpecifications.map((spec: string, i: number) => (
                <div key={i} className="flex items-start text-sm text-gray-600 bg-gray-50 px-4 py-2 rounded-lg border border-gray-100">
                  <CheckCircle2 className="h-4 w-4 text-blue-500 mr-2 mt-0.5 flex-shrink-0" />
                  <span>{spec}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

          <GeoAnswerCapsule
            answer={
              pageSeo.answerCapsule ||
              `This page details the research profile, documentation signals, and compliance context for ${product.title}. It is supplied exclusively for non-human laboratory workflows and scientific evaluation.`
            }
          />

          <QuestionFaqSection
            heading={plannedQa?.heading || `${product.title}: Frequently Asked Questions`}
            items={activeFaqs}
            className="mt-12 rounded-[2rem] border border-gray-100"
          />

          <RelatedResearchLinks className="mt-6 mb-2" />

      {/* Dynamic Research Stack Bundle Builder */}
      {productReady && (
      <Suspense fallback={<div className="mt-12 h-48 rounded-3xl bg-gray-50 border border-gray-100 animate-pulse" aria-hidden />}>
        <ResearchStackBuilder
          baseProduct={product}
          basePrice={currentPrice}
          recommendedProducts={recommended}
        />
      </Suspense>
      )}

      {/* Interactive Reconstitution Calculator */}
      <div className="mt-12">
        <Suspense fallback={<div className="h-64 rounded-3xl bg-gray-50 border border-gray-100 animate-pulse" aria-hidden />}>
          <InteractiveReconstitutionCalculator initialMassMg={initialMass} />
        </Suspense>
      </div>

      {/* Researcher Reviews Section (real database reviews only) */}
      <section className="mt-16 bg-white rounded-[2.5rem] border border-gray-100 p-8 md:p-12 shadow-sm">
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
            <div>
               <div className="flex items-center gap-2 mb-2">
                  <div className="h-1 w-8 bg-blue-600 rounded-full" />
                  <span className="text-xs font-black text-blue-600 uppercase tracking-widest">Scientific Community</span>
               </div>
               <h2 className="text-3xl font-black text-gray-900">Researcher Reviews</h2>
            </div>
            {reviews.length > 0 ? (() => {
              const validRatings = reviews.map((r) => Number(r.rating)).filter((n) => Number.isFinite(n) && n > 0);
              const avg = validRatings.length > 0
                ? validRatings.reduce((sum, n) => sum + n, 0) / validRatings.length
                : 0;
              return (
                <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                   <div className="text-right">
                      <p className="text-sm font-black text-gray-900">{avg.toFixed(1)} / 5.0</p>
                      <p className="text-[10px] font-bold text-gray-400 uppercase">{reviews.length} {reviews.length === 1 ? 'Review' : 'Reviews'}</p>
                   </div>
                   <div className="h-10 w-[1px] bg-gray-200" />
                   <div className="flex text-yellow-400" aria-hidden>
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className={`h-4 w-4 ${i < Math.round(avg) ? 'fill-current' : 'text-gray-300'}`} />
                      ))}
                   </div>
                </div>
              );
            })() : null}
         </div>

         {reviews.length > 0 ? (
           <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
              {reviews.map((review, i) => {
                const reviewRating = Math.min(5, Math.max(0, Math.round(Number(review.rating) || 0)));
                const dateLabel = review.created_at
                  ? new Date(review.created_at).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' })
                  : '';
                return (
                  <div key={review.id || i} className="space-y-4 p-6 rounded-[2rem] bg-gray-50 border border-gray-100 text-gray-700">
                    <div className="flex items-center gap-1 text-yellow-400" aria-label={`Rated ${reviewRating} out of 5`}>
                      {[...Array(5)].map((_, starIdx) => (
                        <Star key={starIdx} className={`h-4 w-4 ${starIdx < reviewRating ? 'fill-current' : 'text-gray-300'}`} aria-hidden />
                      ))}
                    </div>
                    <p className="leading-relaxed font-medium text-sm">{review.comment}</p>
                    <div className="flex justify-between items-center pt-4 border-t border-gray-200/50">
                      <p className="text-sm font-black text-gray-900">{review.author_name || 'Verified Researcher'}</p>
                      {dateLabel ? (
                        <span className="text-[10px] font-black text-blue-600 uppercase bg-blue-50 px-3 py-1 rounded-full">{dateLabel}</span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
           </div>
         ) : (
           <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-8 text-center mb-10">
             <p className="text-sm font-medium text-gray-600">No researcher reviews submitted for {product.title} yet.</p>
           </div>
         )}

         {user ? (
           <form onSubmit={submitReview} className="space-y-4 p-6 rounded-2xl bg-gray-50 border border-gray-100">
             <h3 className="text-sm font-black uppercase tracking-wider text-gray-900">Submit a Research Review</h3>
             <div className="flex items-center gap-2">
               <span className="text-xs font-bold text-gray-600">Rating:</span>
               <div className="flex items-center gap-1">
                 {[1, 2, 3, 4, 5].map((n) => (
                   <button
                     key={n}
                     type="button"
                     onClick={() => setRating(n)}
                     aria-label={`Set rating to ${n} stars`}
                     className="p-1 text-yellow-400"
                   >
                     <Star className={`h-5 w-5 ${n <= rating ? 'fill-current' : 'text-gray-300'}`} />
                   </button>
                 ))}
               </div>
             </div>
             <label htmlFor="product-review-comment" className="sr-only">Review comment</label>
             <textarea
               id="product-review-comment"
               value={reviewText}
               onChange={(e) => setReviewText(e.target.value)}
               required
               rows={3}
               placeholder="Share your laboratory observation (handling, packaging, documentation)..."
               className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
             />
             <button
               type="submit"
               className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 transition-colors"
             >
               Post Review
             </button>
           </form>
         ) : (
           <p className="text-sm text-gray-500">
             <Link to="/login" className="text-blue-600 font-semibold hover:underline">Sign in</Link> to submit a review for this research listing.
           </p>
         )}
      </section>

      {recommended.length > 0 && (
        <div className="mb-20 mt-16">
          <div className="flex items-center justify-between mb-8">
            <h2>Recommended for you</h2>
            <Link to="/shop" className="text-blue-600 font-bold hover:underline">View all results</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-10">
            {recommended.map(rec => (
              <Link key={rec.id} to={productPath(rec)} className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden group hover:shadow-xl transition-all duration-500">
                <div className="h-48 bg-gray-100 overflow-hidden relative">
                  {rec.images && rec.images.length > 0 ? (
                     <img
                       src={rec.images[0]}
                       alt={rec.title}
                       width={320}
                       height={192}
                       loading="lazy"
                       decoding="async"
                       className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                     />
                  ) : (
                     <ProductImagePlaceholder productId={String(rec.id)} title={rec.title} className="h-full min-h-[12rem]" />
                  )}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
                </div>
                <div className="p-6">
                  <h3 className="group-hover:text-blue-600 transition-colors truncate">{rec.title}</h3>
                  <p className={`text-blue-600 font-black ${rec.variants && rec.variants.length > 1 ? 'text-lg' : 'text-xl'} mt-2`}>
                    {rec.variants && rec.variants.length > 1 
                      ? `${formatCurrency(Math.min(...rec.variants.map((v: any) => v.display_price)))} – ${formatCurrency(Math.max(...rec.variants.map((v: any) => v.display_price)))}`
                      : formatCurrency(rec.price)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Recently Viewed (Phase 2) */}
      {recentlyViewed.length > 0 && (
        <div className="mb-12 pt-12 border-t border-gray-100">
          <h2 className="text-gray-500 uppercase tracking-widest mb-8">Recently viewed</h2>
          <div className="flex gap-6 overflow-x-auto pb-6 no-scrollbar">
            {recentlyViewed.map(rv => (
              <Link key={`rv-${rv.id}`} to={productPath(rv)} className="flex-shrink-0 w-48 group">
                <div className="h-48 rounded-2xl bg-gray-100 overflow-hidden border border-gray-50 group-hover:shadow-lg transition-all">
                  {rv.images?.[0] ? (
                    <img
                      src={rv.images[0]}
                      alt={rv.title}
                      width={192}
                      height={192}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <ProductImagePlaceholder productId={String(rv.id)} title={rv.title} className="h-full min-h-[12rem] rounded-2xl" />
                  )}
                </div>
                <h4 className="mt-3 group-hover:text-blue-600 line-clamp-1">{rv.title}</h4>
                <p className={`text-gray-400 ${rv.variants && rv.variants.length > 1 ? 'text-[10px]' : 'text-xs'} font-medium mt-1`}>
                  {rv.variants && rv.variants.length > 1 
                    ? `${formatCurrency(Math.min(...rv.variants.map((v: any) => v.display_price)))} – ${formatCurrency(Math.max(...rv.variants.map((v: any) => v.display_price)))}`
                    : formatCurrency(rv.price)}
                </p>
              </Link>
            ))}
          </div>
        </div>
      )}
      </article>
    </main>
  </>
  );
}
