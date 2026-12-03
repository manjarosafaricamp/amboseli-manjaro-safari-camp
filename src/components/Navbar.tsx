import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { NavLinkItem } from '../types/cms';

const CORE_MENU_LINKS: readonly NavLinkItem[] = [
  { label: 'Home', to: '/' },
  { label: 'About Us', to: '/about' },
  { label: 'Accommodation', to: '/accommodation' },
  { label: 'Camping', to: '/camping' },
  { label: 'Safari Experiences', to: '/experiences' },
  { label: 'Gallery', to: '/gallery' },
  { label: 'Dining', to: '/dining' },
  { label: 'Rates & Packages', to: '/rates' },
  { label: 'Travel Partners', to: '/partners' },
  { label: 'Guest Reviews', to: '/reviews' },
  { label: 'Contact & Booking', to: '/contact' },
];

const SECONDARY_MENU_LINKS: readonly NavLinkItem[] = [
  { label: 'Reserve & Pay Online', to: '/reserve' },
  { label: 'Check Reservation', to: '/booking/track' },
  { label: 'Our Community', to: '/community' },
  { label: 'Careers', to: '/careers' },
  { label: 'Location & Directions', to: '/location' },
];

export const Navbar: React.FC = () => {
  const { pathname } = useLocation();
  const { navigation } = useCampData();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const isHome = pathname === '/';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const overHero = isHome && !scrolled && !menuOpen;

  // Merge core 11 required routes with any additional CMS-configured custom links
  const seenPaths = new Set(CORE_MENU_LINKS.map((item) => item.to));
  const extraCmsLinks = (navigation.links || []).filter((item) => {
    if (!item.to || seenPaths.has(item.to)) return false;
    if (SECONDARY_MENU_LINKS.some((sec) => sec.to === item.to)) return false;
    seenPaths.add(item.to);
    return true;
  });

  const primaryDrawerLinks = [...CORE_MENU_LINKS, ...extraCmsLinks];

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-colors duration-300 motion-reduce:transition-none ${
        overHero
          ? 'bg-gradient-to-b from-[#11211A]/85 via-[#11211A]/40 to-transparent text-[#F6F3EC]'
          : 'bg-[#F6F3EC]/95 backdrop-blur-md text-[#1D201D] border-b border-[#1D201D]/10'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 md:px-10 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <Link
          to="/"
          className="flex items-baseline gap-3 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C5A267]"
        >
          <span className="font-serif text-base sm:text-lg md:text-xl tracking-[0.11em] uppercase">
            {navigation.brandWordmark || 'AMBOSELI MANJARO'}
          </span>
          <span
            className={`hidden md:inline text-[10px] tracking-[0.2em] uppercase ${
              overHero ? 'text-[#C5A267]' : 'text-[#6C523B]'
            }`}
          >
            Game Lodge &amp; Camping Site
          </span>
        </Link>

        {/* Zone 2: Quick Primary Action + Universal Three-Bar Menu Button */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
          <Link
            to="/rates"
            className={`hidden md:inline-flex items-center px-3.5 py-2 text-[11px] font-medium tracking-[0.16em] uppercase whitespace-nowrap transition-colors duration-200 ${
              overHero
                ? 'text-[#F6F3EC]/90 hover:text-[#C5A267]'
                : 'text-[#1D201D]/80 hover:text-[#1B3328]'
            }`}
          >
            Rates
          </Link>

          <Link
            to={navigation.ctaTo || '/contact'}
            className={`hidden sm:inline-flex items-center justify-center px-4 md:px-5 py-2 text-[11px] font-semibold tracking-[0.16em] uppercase whitespace-nowrap shrink-0 transition-colors duration-200 ${
              overHero
                ? 'bg-[#C5A267] text-[#11211A] hover:bg-[#D4B47D]'
                : 'bg-[#1B3328] text-[#F6F3EC] hover:bg-[#11211A]'
            }`}
          >
            {navigation.ctaLabel || 'Book / Enquire'}
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="manjaro-navigation-drawer"
            className={`min-w-[44px] min-h-[44px] px-3 inline-flex items-center justify-center gap-2 border transition-colors duration-200 motion-reduce:transition-none cursor-pointer ${
              overHero
                ? 'border-[#F6F3EC]/40 text-[#F6F3EC] hover:border-[#C5A267] hover:text-[#C5A267] bg-[#11211A]/40'
                : 'border-[#1D201D]/20 text-[#1B3328] hover:border-[#1B3328] bg-white/60'
            }`}
          >
            {menuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline text-[11px] font-medium tracking-[0.18em] uppercase">
              {menuOpen ? 'Close' : 'Menu'}
            </span>
          </button>
        </div>
      </div>

      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={() => setMenuOpen(false)}
        className={`fixed inset-0 top-16 z-30 bg-[#11211A]/55 backdrop-blur-xs transition-opacity duration-200 motion-reduce:transition-none ${
          menuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Lightweight Slide-Down / Slide-Over Accessible Navigation Drawer (stays in DOM for crawlability) */}
      <div
        id="manjaro-navigation-drawer"
        aria-hidden={!menuOpen}
        className={`fixed top-16 right-0 bottom-0 z-40 w-full max-w-md bg-[#FAF8F3] text-[#1D201D] border-l border-[#1D201D]/12 shadow-2xl overflow-y-auto transition-all duration-250 ease-out motion-reduce:transition-none ${
          menuOpen
            ? 'translate-x-0 opacity-100 visible pointer-events-auto'
            : 'translate-x-full opacity-0 invisible pointer-events-none'
        }`}
      >
        <div className="p-6 sm:p-8 flex flex-col justify-between min-h-full gap-8">
          <div className="space-y-6">
            <div className="pb-4 border-b border-[#1D201D]/12 flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] tracking-[0.2em] uppercase text-[#6C523B]">
                  Explore Camp
                </p>
                <p className="font-serif text-xl text-[#1B3328]">
                  {navigation.brandWordmark || 'AMBOSELI MANJARO'}
                </p>
              </div>
              <button
                type="button"
                tabIndex={menuOpen ? 0 : -1}
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
                className="w-9 h-9 border border-[#1D201D]/15 flex items-center justify-center text-[#1D201D]/70 hover:text-[#1B3328] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav aria-label="Primary site navigation" className="flex flex-col">
              {primaryDrawerLinks.map((item) => {
                const active =
                  pathname === item.to ||
                  (item.to === '/experiences' && pathname === '/our-camp');
                return (
                  <Link
                    key={`${item.to}-${item.label}`}
                    to={item.to}
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={() => setMenuOpen(false)}
                    className={`py-3 border-b border-[#1D201D]/8 flex items-center justify-between gap-3 text-sm tracking-[0.14em] uppercase transition-colors ${
                      active
                        ? 'text-[#1B3328] font-semibold'
                        : 'text-[#1D201D]/80 hover:text-[#1B3328]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {active && <span className="w-1.5 h-1.5 bg-[#C5A267]" aria-hidden="true" />}
                  </Link>
                );
              })}
            </nav>

            <div className="pt-2 space-y-3">
              <p className="text-[11px] tracking-[0.2em] uppercase text-[#6C523B]">
                Reservations &amp; Camp Life
              </p>
              <nav aria-label="Secondary camp links" className="grid grid-cols-1 gap-2">
                {SECONDARY_MENU_LINKS.map((item) => {
                  const active = pathname === item.to;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      tabIndex={menuOpen ? 0 : -1}
                      onClick={() => setMenuOpen(false)}
                      className={`text-xs tracking-[0.14em] uppercase py-1.5 transition-colors ${
                        active
                          ? 'text-[#1B3328] font-semibold'
                          : 'text-[#6C523B] hover:text-[#1B3328]'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>

          <div className="pt-6 border-t border-[#1D201D]/12 space-y-3">
            <Link
              to="/reserve"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => setMenuOpen(false)}
              className="w-full py-3.5 px-5 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors flex items-center justify-center gap-2"
            >
              <span>Reserve &amp; Pay Online</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to={navigation.ctaTo || '/contact'}
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => setMenuOpen(false)}
              className="w-full py-3 px-5 border border-[#1B3328]/35 text-[#1B3328] text-xs font-medium tracking-[0.18em] uppercase hover:border-[#1B3328] transition-colors flex items-center justify-center"
            >
              {navigation.ctaLabel || 'Book / Enquire'}
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
};
