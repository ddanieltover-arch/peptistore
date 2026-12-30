import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { ShoppingCart, Heart, User, LogOut, Menu, X, Search, ArrowUp } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { useCartStore } from '../store/useCartStore';
import { useSearchStore } from '../store/useSearchStore';
import { useWizardStore } from '../store/useWizardStore';
import ToastContainer from './ToastContainer';
import MobileBottomNav from './MobileBottomNav';
import SmartsuppChat from './chat/SmartsuppChat';
import logo from '../assets/logo.webp';
import { postNewsletterSubscribe } from '../lib/transactionalEmailApi';
import { trackEvent } from '../lib/analytics';
import { WHATSAPP_URL } from '../lib/seo';
import { SmartInternalLinks } from './seo/SmartInternalLinks';
import { QuestionFaqSection } from './seo/QuestionFaqSection';

const LiveTicker = React.lazy(() => import('./ticker/LiveTicker'));
const SalesNotification = React.lazy(() => import('./SalesNotification'));
const CartDrawer = React.lazy(() => import('./cart/CartDrawer'));
const Omnisearch = React.lazy(() => import('./search/Omnisearch'));
const SelectorWizard = React.lazy(() => import('./wizard/SelectorWizard'));
const RecentlyViewedSidebar = React.lazy(() => import('./products/RecentlyViewedSidebar'));

export default function Layout() {
  const { user, profile } = useAuthStore();
  const { items, openCart, isOpen: isCartOpen } = useCartStore();
  const { isOpen: isSearchOpen, openSearch } = useSearchStore();
  const { isOpen: isWizardOpen } = useWizardStore();
  const [mountDeferredUi, setMountDeferredUi] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSubmitting, setNewsletterSubmitting] = useState(false);
  const [newsletterMessage, setNewsletterMessage] = useState<string | null>(null);
  const [newsletterError, setNewsletterError] = useState<string | null>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogin = () => {
    navigate('/login');
  };

  const handleLogout = async () => {
    try {
      const { supabase } = await import('../supabase');
      await supabase.auth.signOut();
      navigate('/');
    } catch (error) {
      console.error('Logout failed', error);
    }
  };

  const cartItemCount = items.reduce((acc, item) => acc + item.quantity, 0);

  useEffect(() => {
    const delayId = window.setTimeout(() => setMountDeferredUi(true), 2500);
    const idleId =
      'requestIdleCallback' in window
        ? window.requestIdleCallback(() => setMountDeferredUi(true), { timeout: 4000 })
        : undefined;
    return () => {
      window.clearTimeout(delayId);
      if (idleId !== undefined && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleId);
      }
    };
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isMenuOpen]);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 500);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleBackToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNewsletterSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (newsletterSubmitting) return;

    const email = newsletterEmail.trim();
    if (!email) {
      setNewsletterError('Enter an email address to subscribe.');
      setNewsletterMessage(null);
      return;
    }

    setNewsletterSubmitting(true);
    setNewsletterError(null);
    setNewsletterMessage(null);

    try {
      await postNewsletterSubscribe({ email });
      trackEvent('generate_lead', { lead_type: 'newsletter' });
      setNewsletterMessage('Subscription confirmed. Check your inbox for confirmation.');
      setNewsletterEmail('');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not subscribe right now. Please try again.';
      setNewsletterError(message);
    } finally {
      setNewsletterSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 text-gray-900 font-sans">
      <a
        href="#main-content"
        className="absolute left-4 -top-20 z-[100] rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-gray-900 shadow-lg ring-2 ring-blue-600 transition-[top] focus:top-4 focus:outline-none"
      >
        Skip to main content
      </a>
      <Suspense fallback={null}>
        <LiveTicker />
      </Suspense>
      {/* Navbar */}
      <header className="bg-white shadow-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center">
              <Link to="/" className="group flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2" aria-label="Research Peptides UK home">
                <img src={logo} alt="" className="h-8 md:h-10 w-auto" />
              </Link>
            </div>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex space-x-10" aria-label="Primary">
              <Link to="/shop" className="text-gray-500 hover:text-gray-900 font-bold uppercase tracking-widest text-[11px] transition-colors relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 rounded-sm">
                Shop
                <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-blue-600 transition-all group-hover:w-full" aria-hidden />
              </Link>
              <Link to="/categories" className="text-gray-500 hover:text-gray-900 font-bold uppercase tracking-widest text-[11px] transition-colors relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 rounded-sm">
                Categories
                <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-blue-600 transition-all group-hover:w-full" aria-hidden />
              </Link>
              <Link to="/blog" className="text-gray-500 hover:text-gray-900 font-bold uppercase tracking-widest text-[11px] transition-colors relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 rounded-sm">
                Research Blog
                <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-blue-600 transition-all group-hover:w-full" aria-hidden />
              </Link>
              <Link to="/peptide-guide" className="text-gray-500 hover:text-gray-900 font-bold uppercase tracking-widest text-[11px] transition-colors relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 rounded-sm">
                Guide
                <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-blue-600 transition-all group-hover:w-full" aria-hidden />
              </Link>
              <Link to="/contact" className="text-gray-500 hover:text-gray-900 font-bold uppercase tracking-widest text-[11px] transition-colors relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 rounded-sm">
                Contact
                <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-blue-600 transition-all group-hover:w-full" aria-hidden />
              </Link>
            </nav>

            <div className="hidden md:flex items-center space-x-6" role="navigation" aria-label="Search, wishlist, and cart">
              <button
                type="button"
                onClick={openSearch}
                className="rounded-lg text-gray-500 hover:text-blue-600 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                aria-label="Open product search"
              >
                <Search className="h-5 w-5" aria-hidden />
              </button>
              
              {user && (
                <Link to="/wishlist" className="rounded-lg text-gray-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2" aria-label="Wishlist">
                  <Heart className="h-5 w-5" aria-hidden />
                </Link>
              )}

              <button 
                type="button"
                onClick={openCart}
                className="relative rounded-lg text-gray-500 hover:text-blue-600 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                aria-label={
                  cartItemCount > 0
                    ? `Open cart, ${cartItemCount} items`
                    : 'Open cart'
                }
              >
                <ShoppingCart className="h-5 w-5" aria-hidden />
                {cartItemCount > 0 && (
                  <span className="absolute -top-2 -right-2 bg-blue-600 text-white text-xs font-bold rounded-full h-4 w-4 flex items-center justify-center" aria-hidden>
                    {cartItemCount}
                  </span>
                )}
              </button>

              {user ? (
                <div className="relative" ref={accountMenuRef}>
                  <button
                    type="button"
                    className="flex items-center space-x-1 text-gray-500 hover:text-blue-600 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                    aria-expanded={accountMenuOpen}
                    aria-haspopup="menu"
                    aria-controls="account-menu-dropdown"
                    aria-label="Account menu"
                    onClick={() => setAccountMenuOpen((o) => !o)}
                  >
                    {profile?.photo_url ? (
                      <img src={profile.photo_url} alt="" className="h-8 w-8 rounded-full" referrerPolicy="no-referrer" />
                    ) : (
                      <User className="h-5 w-5" aria-hidden />
                    )}
                  </button>
                  {accountMenuOpen && (
                    <div
                      id="account-menu-dropdown"
                      role="menu"
                      aria-orientation="vertical"
                      className="absolute right-0 w-48 mt-2 py-2 bg-white rounded-md shadow-xl border border-gray-100 z-50"
                    >
                      {profile?.role === 'admin' && (
                        <Link to="/admin" role="menuitem" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100" onClick={() => setAccountMenuOpen(false)}>Admin Dashboard</Link>
                      )}
                      <Link to="/profile" role="menuitem" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100" onClick={() => setAccountMenuOpen(false)}>My Profile</Link>
                      <Link to="/orders" role="menuitem" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100" onClick={() => setAccountMenuOpen(false)}>My Orders</Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setAccountMenuOpen(false); handleLogout(); }}
                        className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-100 flex items-center"
                      >
                        <LogOut className="h-4 w-4 mr-2" aria-hidden /> Logout
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button type="button" onClick={handleLogin} className="text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white">
                  Login
                </button>
              )}
            </div>

            {/* Mobile: search + cart + menu */}
            <div className="flex md:hidden items-center gap-3" role="navigation" aria-label="Search and cart">
              <button
                type="button"
                onClick={openSearch}
                className="rounded-lg text-gray-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                aria-label="Open product search"
              >
                <Search className="h-6 w-6" aria-hidden />
              </button>
              <button 
                type="button"
                onClick={openCart}
                aria-label={cartItemCount > 0 ? `Open cart, ${cartItemCount} items` : 'Open cart'}
                className="relative rounded-lg text-gray-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
              >
                <ShoppingCart className="h-6 w-6" aria-hidden />
                {cartItemCount > 0 && (
                  <span className="absolute -top-2 -right-2 bg-blue-600 text-white text-xs font-bold rounded-full h-4 w-4 flex items-center justify-center" aria-hidden>
                    {cartItemCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                aria-expanded={isMenuOpen}
                aria-controls="mobile-nav-menu"
                aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="rounded-lg text-gray-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
              >
                {isMenuOpen ? <X className="h-6 w-6" aria-hidden /> : <Menu className="h-6 w-6" aria-hidden />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu */}
        {isMenuOpen && (
          <nav id="mobile-nav-menu" className="md:hidden bg-white border-t border-gray-100 px-4 pt-2 pb-4 space-y-1 shadow-lg" aria-label="Mobile primary">
            <Link to="/shop" className="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset">Shop</Link>
            <Link to="/categories" className="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset">Categories</Link>
            <Link to="/blog" className="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset">Blog</Link>
            <Link to="/peptide-guide" className="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset">Guide</Link>
            <Link to="/contact" className="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset">Contact</Link>
            <button 
              type="button"
              onClick={() => { openSearch(); setIsMenuOpen(false); }}
              className="block w-full text-left px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset"
            >
              Search
            </button>
            {user && (
              <>
                <Link to="/wishlist" className="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset">Wishlist</Link>
                <Link to="/orders" className="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset">My Orders</Link>
                {profile?.role === 'admin' && (
                  <Link to="/admin" className="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-blue-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset">Admin Dashboard</Link>
                )}
                <button type="button" onClick={handleLogout} className="block w-full text-left px-3 py-2 rounded-md text-base font-medium text-red-600 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-inset">Logout</button>
              </>
            )}
            {!user && (
              <button type="button" onClick={handleLogin} className="block w-full text-left px-3 py-2 rounded-md text-base font-medium text-blue-600 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset">Login</button>
            )}
          </nav>
        )}
      </header>

      {/* Main Content - ensure padding on mobile to clear bottom nav */}
      <main id="main-content" className="flex-grow pb-20 md:pb-0 relative" tabIndex={-1}>
        <Outlet />
        <QuestionFaqSection skipDedicatedPages />
        <SmartInternalLinks />
      </main>

      {/* Footer */}
      <footer className="bg-slate-950 text-white py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-blue-900/10 via-transparent to-transparent opacity-50" />
        
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-12 md:gap-8">
            <div className="md:col-span-4">
              <span className="text-3xl font-black tracking-tighter uppercase italic mb-6 block">
                RESEARCH <span className="text-blue-600">PEPTIDES UK</span>
              </span>
              <p className="text-gray-400 text-sm leading-relaxed max-w-sm">
                The global benchmark in research-grade peptide synthesis and distribution. 
                Our laboratory-first approach ensures 99.8%+ purity on every compound shipped.
              </p>
              <address className="not-italic text-gray-500 text-sm leading-relaxed mt-8 max-w-sm">
                Contact: info@researchpeptide.uk
              </address>
            </div>
            
            <div className="md:col-span-2">
              <h4 className="text-xs font-black uppercase tracking-[0.3em] text-blue-500 mb-6">Inventory</h4>
              <ul className="space-y-4 text-sm text-gray-400 font-medium">
                <li><Link to="/shop" className="hover:text-white transition-colors">Full Catalog</Link></li>
                <li><Link to="/categories" className="hover:text-white transition-colors">By Application</Link></li>
                <li><Link to="/search" className="hover:text-white transition-colors">Advanced Search</Link></li>
              </ul>
            </div>
            
            <div className="md:col-span-2">
              <h4 className="text-xs font-black uppercase tracking-[0.3em] text-blue-500 mb-6">Assistance</h4>
              <ul className="space-y-4 text-sm text-gray-400 font-medium">
                <li><Link to="/faq" className="hover:text-white transition-colors">Researcher FAQ</Link></li>
                <li><Link to="/shipping" className="hover:text-white transition-colors">Stealth Logistics</Link></li>
                <li><Link to="/contact" className="hover:text-white transition-colors">Liaison Contact</Link></li>
              </ul>
            </div>
            
            <div className="md:col-span-4">
              <h4 className="text-xs font-black uppercase tracking-[0.3em] text-blue-500 mb-6">Researcher Newsletter</h4>
              <p className="text-gray-400 text-sm mb-6 leading-relaxed">
                Receive prioritized updates on supply chains, stability reports, and newly synthesized compounds.
              </p>
              <form
                className="flex flex-wrap gap-2 bg-white/5 backdrop-blur-md rounded-2xl p-1 border border-white/10 ring-1 ring-white/5 focus-within:ring-blue-500/50 transition-all"
                onSubmit={handleNewsletterSubmit}
              >
                <label htmlFor="footer-newsletter-email" className="sr-only">
                  Email for researcher newsletter
                </label>
                <input 
                  id="footer-newsletter-email"
                  type="email" 
                  placeholder="Official Email Address"
                  autoComplete="email"
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  disabled={newsletterSubmitting}
                  required
                  className="min-w-0 flex-1 px-4 py-3 bg-transparent text-white placeholder:text-gray-500 focus:outline-none text-sm font-medium" 
                />
                <button
                  type="submit"
                  disabled={newsletterSubmitting}
                  className="bg-blue-600 px-6 py-3 rounded-xl hover:bg-blue-700 disabled:opacity-70 disabled:cursor-not-allowed font-bold text-sm tracking-wide transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                >
                  {newsletterSubmitting ? 'Subscribing...' : 'Subscribe'}
                </button>
              </form>
              {newsletterMessage ? (
                <p className="mt-2 text-[11px] text-emerald-300 font-medium" role="status" aria-live="polite">
                  {newsletterMessage}
                </p>
              ) : null}
              {newsletterError ? (
                <p className="mt-2 text-[11px] text-red-300 font-medium" role="alert">
                  {newsletterError}
                </p>
              ) : null}
            </div>
          </div>
        </div>
        
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-24 pt-8 border-t border-white/5 relative z-10">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">
            <span>&copy; {new Date().getFullYear()} Research Peptides UK Operations. Global Logistics.</span>
            <div className="flex gap-6">
              <Link to="/about-us" className="hover:text-blue-500 transition-colors">About</Link>
              <Link to="/peptide-guide" className="hover:text-blue-500 transition-colors">Guide</Link>
              <Link to="/peptide-calculator" className="hover:text-blue-500 transition-colors">Calculator</Link>
              <Link to="/coas" className="hover:text-blue-500 transition-colors">COAs</Link>
              <Link to="/peptide-information" className="hover:text-blue-500 transition-colors">Peptide Info</Link>
              <Link to="/peptide-research" className="hover:text-blue-500 transition-colors">Research</Link>
              <Link to="/terms" className="hover:text-blue-500 transition-colors">Protocols</Link>
              <Link to="/privacy" className="hover:text-blue-500 transition-colors">Confidentiality</Link>
              <Link to="/refund-returns" className="hover:text-blue-500 transition-colors">Returns</Link>
            </div>
          </div>
        </div>
      </footer>
      {location.pathname !== '/admin' ? (
        <div className="fixed bottom-24 md:bottom-8 left-4 md:left-8 z-50 flex items-center gap-3">
          {showBackToTop ? (
            <button
              type="button"
              onClick={handleBackToTop}
              className="bg-blue-600 hover:bg-blue-700 text-white rounded-full p-3 shadow-xl shadow-blue-600/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
              aria-label="Back to top"
            >
              <ArrowUp className="h-5 w-5" aria-hidden />
            </button>
          ) : null}
          {WHATSAPP_URL ? (
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-[#25D366] hover:bg-[#1ebe5d] text-white rounded-full p-3 shadow-xl shadow-emerald-600/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
            aria-label="Chat on WhatsApp"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
              <path d="M20.52 3.48A11.8 11.8 0 0 0 12.06 0C5.5 0 .16 5.33.16 11.89c0 2.1.55 4.15 1.6 5.96L0 24l6.3-1.65a11.86 11.86 0 0 0 5.76 1.47h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.16-3.45-8.44zM12.07 21.3h-.01a9.4 9.4 0 0 1-4.79-1.31l-.34-.2-3.74.98 1-3.64-.22-.37a9.36 9.36 0 0 1-1.44-5c0-5.18 4.22-9.4 9.42-9.4 2.51 0 4.87.98 6.65 2.76a9.35 9.35 0 0 1 2.75 6.64c0 5.18-4.22 9.4-9.28 9.54zm5.16-7.03c-.28-.14-1.67-.82-1.93-.92-.26-.1-.45-.14-.64.14-.19.28-.73.92-.9 1.1-.16.19-.33.21-.61.07-.28-.14-1.17-.43-2.23-1.37-.82-.73-1.38-1.64-1.54-1.92-.16-.28-.02-.43.12-.57.13-.13.28-.33.42-.5.14-.16.19-.28.28-.47.1-.19.05-.35-.02-.5-.07-.14-.64-1.54-.88-2.11-.23-.55-.47-.48-.64-.49h-.55c-.19 0-.5.07-.76.35-.26.28-1 1-1 2.43s1.02 2.82 1.16 3.01c.14.19 2.01 3.07 4.87 4.3.68.29 1.21.47 1.62.6.68.22 1.3.19 1.79.11.55-.08 1.67-.68 1.9-1.34.24-.66.24-1.22.17-1.34-.07-.12-.26-.19-.54-.33z" />
            </svg>
          </a>
          ) : null}
        </div>
      ) : null}
      <MobileBottomNav />
      {location.pathname !== '/admin' && (
        <Suspense fallback={null}>
          <SalesNotification />
        </Suspense>
      )}
      {(isCartOpen || mountDeferredUi) && (
        <Suspense fallback={null}>
          <CartDrawer />
        </Suspense>
      )}
      {isSearchOpen && (
        <Suspense fallback={null}>
          <Omnisearch />
        </Suspense>
      )}
      {isWizardOpen && (
        <Suspense fallback={null}>
          <SelectorWizard />
        </Suspense>
      )}
      {mountDeferredUi && (
        <Suspense fallback={null}>
          <RecentlyViewedSidebar />
        </Suspense>
      )}
      <ToastContainer />
      <SmartsuppChat enabled={location.pathname !== '/admin'} />
    </div>
  );
}
