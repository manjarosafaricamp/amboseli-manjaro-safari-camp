import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';

const NAV_LINKS = [
  { to: '/about', label: 'About' },
  { to: '/accommodation', label: 'Accommodation' },
  { to: '/our-camp', label: 'Our Camp' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/location', label: 'Location' },
] as const;

export const Navbar: React.FC = () => {
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isHome = pathname === '/';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const overHero = isHome && !scrolled && !mobileOpen;

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-colors duration-300 ${
        overHero
          ? 'bg-gradient-to-b from-[#11211A]/80 via-[#11211A]/35 to-transparent text-[#F6F3EC]'
          : 'bg-[#F6F3EC]/95 backdrop-blur-md text-[#1D201D] border-b border-[#1D201D]/10'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 md:px-8 xl:px-10 h-16 md:h-20 flex items-center justify-between gap-4 xl:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          to="/"
          className="font-serif text-sm sm:text-base lg:text-[16px] xl:text-xl tracking-[0.05em] uppercase whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C5A267]"
        >
          Amboseli Manjaro Safari Camp
        </Link>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-5 xl:gap-8 text-[12px] xl:text-[13px] tracking-[0.13em] uppercase"
        >
          {NAV_LINKS.map((item) => {
            const active =
              pathname === item.to || (item.to === '/our-camp' && pathname === '/experiences');
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors duration-200 ${
                  active
                    ? 'border-[#C5A267] text-[#C5A267]'
                    : overHero
                    ? 'border-transparent text-[#F6F3EC]/90 hover:text-white hover:border-[#C5A267]/60'
                    : 'border-transparent text-[#1D201D]/80 hover:text-[#1B3328] hover:border-[#1B3328]/40'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/contact"
            className={`hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-xs font-medium tracking-[0.16em] uppercase whitespace-nowrap shrink-0 transition-colors duration-200 ${
              overHero
                ? 'bg-[#C5A267] text-[#11211A] hover:bg-[#D4B47D]'
                : 'bg-[#1B3328] text-[#F6F3EC] hover:bg-[#11211A]'
            }`}
          >
            Enquire
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-[#F6F3EC] text-[#1D201D] border-t border-[#1D201D]/10 px-6 py-6">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {[
              { to: '/', label: 'Home' },
              { to: '/about', label: 'About' },
              { to: '/accommodation', label: 'Accommodation' },
              { to: '/our-camp', label: 'Our Camp' },
              { to: '/dining', label: 'Dining' },
              { to: '/gallery', label: 'Gallery' },
              { to: '/location', label: 'Location' },
              { to: '/contact', label: 'Contact & Booking' },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`py-3 text-sm tracking-[0.14em] uppercase border-b border-[#1D201D]/8 ${
                  pathname === item.to ? 'text-[#1B3328] font-semibold' : 'text-[#1D201D]/80'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
};
