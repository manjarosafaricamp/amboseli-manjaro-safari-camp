import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown, Globe, Loader2, Menu, X } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { useTranslation } from '../contexts/TranslationContext';
import { NavLinkItem } from '../types/cms';

const CORE_MENU_LINKS: readonly NavLinkItem[] = [
  { label: 'Home', to: '/' },
  { label: 'About Us', to: '/about' },
  { label: 'Accommodation', to: '/accommodation' },
  { label: 'Camping', to: '/camping' },
  { label: 'Safari & Wildlife Experiences', to: '/experiences' },
  { label: 'Gallery', to: '/gallery' },
  { label: 'Dining', to: '/dining' },
  { label: 'Rates & Packages', to: '/rates' },
  { label: 'Travel Partners', to: '/partners' },
  { label: 'Guest Reviews', to: '/reviews' },
  { label: 'Contact & Booking', to: '/contact' },
];

const SECONDARY_MENU_LINKS: readonly NavLinkItem[] = [
  { label: 'Wildlife Sightings', to: '/experiences#wildlife-around-camp' },
  { label: 'Reserve & Pay Online', to: '/reserve' },
  { label: 'Check Reservation', to: '/booking/track' },
  { label: 'Our Community', to: '/community' },
  { label: 'Careers', to: '/careers' },
  { label: 'Location & Directions', to: '/location' },
];

export const Navbar: React.FC = () => {
  const { pathname } = useLocation();
  const { navigation, contact } = useCampData();
  const {
    language,
    languageMeta,
    supportedLanguages,
    status: translationStatus,
    setLanguage,
  } = useTranslation();

  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langPickerRef = useRef<HTMLDivElement>(null);

  const isHome = pathname === '/';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setLangMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen && !langMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setLangMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, langMenuOpen]);

  useEffect(() => {
    if (!langMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (langPickerRef.current && !langPickerRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [langMenuOpen]);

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

  const desktopBarLinks: readonly NavLinkItem[] = [
    { label: 'Accommodation', to: '/accommodation' },
    { label: 'Camping', to: '/camping' },
    { label: 'Experiences', to: '/experiences' },
    { label: 'Dining', to: '/dining' },
    { label: 'Rates', to: '/rates' },
  ];

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 motion-reduce:transition-none ${
        overHero
          ? 'bg-gradient-to-b from-[#0E1C16]/80 via-[#0E1C16]/35 to-transparent text-[#F6F3EC]'
          : 'bg-[#F6F3EC]/96 backdrop-blur-md text-[#1D201D] border-b border-[#1D201D]/10 shadow-[0_6px_24px_-18px_rgba(17,33,26,0.22)]'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 md:px-10 lg:px-12 h-16 md:h-[72px] flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Clean Single-Line Editorial Brand Wordmark */}
        <Link
          to="/"
          className="inline-flex items-center whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C5A267]"
        >
          <span
            translate="no"
            className="notranslate font-serif font-medium text-lg sm:text-xl md:text-[1.35rem] tracking-[0.14em] uppercase"
          >
            {navigation.brandWordmark || 'AMBOSELI MANJARO'}
          </span>
        </Link>

        {/* Zone 2: Calm Single-Line Primary Navigation (Desktop) */}
        <nav
          aria-label="Header quick navigation"
          className="hidden lg:flex items-center gap-7"
        >
          {desktopBarLinks.map((item) => {
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative py-1.5 text-[11px] font-medium tracking-[0.18em] uppercase whitespace-nowrap shrink-0 transition-colors duration-200 ${
                  overHero
                    ? active
                      ? 'text-[#C5A267]'
                      : 'text-[#F6F3EC]/90 hover:text-[#C5A267]'
                    : active
                    ? 'text-[#1B3328] font-semibold'
                    : 'text-[#1D201D]/78 hover:text-[#1B3328]'
                }`}
              >
                <span>{item.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 right-0 bottom-0 h-px ${
                      overHero ? 'bg-[#C5A267]' : 'bg-[#1B3328]'
                    }`}
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Language Switcher, Primary Booking CTA & Full Menu Drawer Trigger */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Compact Globe Language Selector */}
          <div ref={langPickerRef} className="relative">
            <button
              type="button"
              onClick={() => setLangMenuOpen((prev) => !prev)}
              aria-label={`Select website language (current: ${languageMeta.label})`}
              aria-haspopup="listbox"
              aria-expanded={langMenuOpen}
              className={`min-h-[40px] px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 border text-[11px] font-medium tracking-[0.14em] uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                overHero
                  ? 'border-[#F6F3EC]/30 text-[#F6F3EC] hover:border-[#C5A267] hover:text-[#C5A267] bg-[#11211A]/35'
                  : 'border-[#1D201D]/15 text-[#1B3328] hover:border-[#1B3328] bg-white/80'
              }`}
            >
              {translationStatus === 'translating' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C5A267]" aria-hidden="true" />
              ) : (
                <Globe className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
              )}
              <span translate="no" className="notranslate">
                {languageMeta.shortCode}
              </span>
              <ChevronDown
                className={`w-3 h-3 opacity-75 transition-transform duration-150 ${
                  langMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {langMenuOpen && (
              <div
                role="listbox"
                aria-label="Website language"
                className="absolute right-0 mt-2 w-56 rounded-xl bg-[#FAF8F3] text-[#1D201D] border border-[#1D201D]/15 shadow-2xl py-1.5 z-50 max-h-[75vh] overflow-y-auto"
              >
                <div className="px-3.5 py-2 border-b border-[#1D201D]/10 flex items-center justify-between">
                  <span className="text-[10px] tracking-[0.18em] uppercase text-[#6C523B] font-semibold">
                    Language
                  </span>
                  {language !== 'en' && (
                    <button
                      type="button"
                      translate="no"
                      onClick={() => {
                        setLanguage('en');
                        setLangMenuOpen(false);
                      }}
                      className="notranslate text-[10px] tracking-[0.12em] uppercase text-[#1B3328] underline underline-offset-2 cursor-pointer"
                    >
                      English
                    </button>
                  )}
                </div>

                {supportedLanguages.map((lang) => {
                  const selected = lang.code === language;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setLanguage(lang.code);
                        setLangMenuOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#1B3328] text-[#F6F3EC] font-semibold'
                          : 'hover:bg-[#EFEAE0] text-[#1D201D]'
                      }`}
                    >
                      <span translate="no" className="notranslate flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] opacity-75 w-6 shrink-0">
                          {lang.shortCode}
                        </span>
                        <span className="truncate">{lang.nativeLabel}</span>
                      </span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#C5A267] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <Link
            to={navigation.ctaTo || '/contact'}
            className={`hidden sm:inline-flex items-center justify-center px-4 md:px-5 py-2.5 rounded-lg text-[11px] font-semibold tracking-[0.16em] uppercase whitespace-nowrap shrink-0 transition-colors duration-200 ${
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
            className={`min-w-[44px] min-h-[40px] px-3 rounded-lg inline-flex items-center justify-center gap-2 border transition-colors duration-200 motion-reduce:transition-none cursor-pointer whitespace-nowrap shrink-0 ${
              overHero
                ? 'border-[#F6F3EC]/35 text-[#F6F3EC] hover:border-[#C5A267] hover:text-[#C5A267] bg-[#11211A]/35'
                : 'border-[#1D201D]/18 text-[#1B3328] hover:border-[#1B3328] bg-white/75'
            }`}
          >
            {menuOpen ? (
              <X className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Menu className="w-4 h-4" aria-hidden="true" />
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

      {/* Lightweight Slide-Over Accessible Navigation Drawer */}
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
                <p translate="no" className="notranslate font-serif text-xl text-[#1B3328]">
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

            {/* Quick Language Selector inside Drawer */}
            <div className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] tracking-[0.2em] uppercase text-[#6C523B] inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
                  <span>Translate Website</span>
                </p>
                {language !== 'en' && (
                  <button
                    type="button"
                    translate="no"
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={() => setLanguage('en')}
                    className="notranslate text-[10px] tracking-[0.14em] uppercase text-[#1B3328] underline cursor-pointer"
                  >
                    Back to English
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {supportedLanguages.map((lang) => {
                  const selected = lang.code === language;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      tabIndex={menuOpen ? 0 : -1}
                      onClick={() => setLanguage(lang.code)}
                      className={`px-2.5 py-1.5 text-left text-xs border transition-colors cursor-pointer flex items-center justify-between gap-1 ${
                        selected
                          ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328] font-semibold'
                          : 'bg-white text-[#1D201D]/85 border-[#1D201D]/12 hover:border-[#1B3328]'
                      }`}
                    >
                      <span translate="no" className="notranslate truncate">
                        {lang.nativeLabel}
                      </span>
                      <span translate="no" className="notranslate font-mono text-[10px] opacity-65">
                        {lang.shortCode}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-[#1D201D]/12 space-y-3">
            <Link
              to="/reserve"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => setMenuOpen(false)}
              className="w-full py-3.5 px-5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors flex items-center justify-center gap-2"
            >
              <span>Reserve &amp; Pay Online</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to={navigation.ctaTo || '/contact'}
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => setMenuOpen(false)}
              className="w-full py-3 px-5 rounded-lg border border-[#1B3328]/35 text-[#1B3328] text-xs font-medium tracking-[0.18em] uppercase hover:border-[#1B3328] transition-colors flex items-center justify-center"
            >
              {navigation.ctaLabel || 'Book / Enquire'}
            </Link>
            {contact.officialEmail && (
              <p className="pt-2 text-center text-xs text-[#6C523B]">
                Direct Enquiries:{' '}
                <a
                  href={`mailto:${contact.officialEmail}`}
                  translate="no"
                  tabIndex={menuOpen ? 0 : -1}
                  className="notranslate text-[#1B3328] font-medium underline underline-offset-4 hover:text-[#6C523B]"
                >
                  {contact.officialEmail}
                </a>
              </p>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
