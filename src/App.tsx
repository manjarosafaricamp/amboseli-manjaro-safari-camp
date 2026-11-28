import React, { useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CampDataProvider, useCampData } from './contexts/CampDataContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { SeoHeadManager } from './components/SeoHeadManager';
import { WhatsAppFloatingButton } from './components/WhatsAppFloatingButton';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { AccommodationPage } from './pages/AccommodationPage';
import { ExperiencesPage } from './pages/ExperiencesPage';
import { GalleryPage } from './pages/GalleryPage';
import { DiningPage } from './pages/DiningPage';
import { LocationPage } from './pages/LocationPage';
import { ContactPage } from './pages/ContactPage';
import { AdminPortal } from './pages/admin/AdminPortal';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const NotFoundPage: React.FC = () => (
  <div className="pt-20 bg-[#F6F3EC] text-[#1D201D] min-h-[70vh] flex items-center justify-center px-6 py-20">
    <div className="max-w-lg text-center space-y-5">
      <p className="text-xs tracking-[0.22em] uppercase text-[#6C523B]">
        Amboseli Manjaro Safari Camp · Amboseli, Kenya
      </p>
      <h1 className="font-serif text-4xl md:text-5xl text-[#1B3328]">Page Not Found</h1>
      <p className="text-sm md:text-base text-[#1D201D]/75 leading-relaxed">
        The page you requested could not be found. Explore our accommodation in Amboseli, camp
        facilities, or reach our reservations desk directly.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
        <Link
          to="/"
          className="px-6 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
        >
          Return Home
        </Link>
        <Link
          to="/contact"
          className="px-6 py-3 border border-[#1B3328]/35 text-[#1B3328] text-xs tracking-[0.16em] uppercase hover:border-[#1B3328] transition-colors"
        >
          Contact Us
        </Link>
      </div>
    </div>
  </div>
);

const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { seo, contact, isActiveStaff } = useCampData();

  if (!seo.sitePublished && !isActiveStaff) {
    return (
      <div className="min-h-screen bg-[#11211A] text-[#F6F3EC] flex items-center justify-center px-6 py-16">
        <div className="max-w-lg w-full text-center space-y-5">
          <p className="text-xs tracking-[0.24em] uppercase text-[#C5A267]">
            Amboseli, Kenya
          </p>
          <h1 className="font-serif text-4xl md:text-5xl">Amboseli Manjaro Safari Camp</h1>
          <p className="text-sm text-[#E8E1D3]/80 leading-relaxed">
            {seo.maintenanceMessage}
          </p>
          <p className="text-xs text-[#C5A267]">
            <a href={`mailto:${contact.officialEmail}`} className="underline">
              {contact.officialEmail}
            </a>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
      <WhatsAppFloatingButton />
    </div>
  );
};

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  return (
    <ErrorBoundary>
      <CampDataProvider>
        <BrowserRouter>
          <ScrollToTop />
          <SeoHeadManager />
          {mapsQuotaExceeded && (
            <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
              <span>
                Google Maps Platform quota reached. If you are the app owner, visit{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-950 hover:text-amber-800"
                >
                  maps developer site
                </a>{' '}
                for instructions to update your account.
              </span>
            </div>
          )}

          <Routes>
            <Route path="/admin" element={<AdminPortal />} />
            <Route
              path="/"
              element={
                <PublicLayout>
                  <HomePage />
                </PublicLayout>
              }
            />
            <Route
              path="/about"
              element={
                <PublicLayout>
                  <AboutPage />
                </PublicLayout>
              }
            />
            <Route
              path="/accommodation"
              element={
                <PublicLayout>
                  <AccommodationPage />
                </PublicLayout>
              }
            />
            <Route
              path="/our-camp"
              element={
                <PublicLayout>
                  <ExperiencesPage />
                </PublicLayout>
              }
            />
            <Route
              path="/experiences"
              element={
                <PublicLayout>
                  <ExperiencesPage />
                </PublicLayout>
              }
            />
            <Route
              path="/gallery"
              element={
                <PublicLayout>
                  <GalleryPage />
                </PublicLayout>
              }
            />
            <Route
              path="/dining"
              element={
                <PublicLayout>
                  <DiningPage />
                </PublicLayout>
              }
            />
            <Route
              path="/location"
              element={
                <PublicLayout>
                  <LocationPage />
                </PublicLayout>
              }
            />
            <Route
              path="/contact"
              element={
                <PublicLayout>
                  <ContactPage />
                </PublicLayout>
              }
            />
            <Route
              path="*"
              element={
                <PublicLayout>
                  <NotFoundPage />
                </PublicLayout>
              }
            />
          </Routes>
        </BrowserRouter>
      </CampDataProvider>
    </ErrorBoundary>
  );
}
