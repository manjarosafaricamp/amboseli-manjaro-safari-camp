import React, { useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Eye, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CampDataProvider, useCampData } from './contexts/CampDataContext';
import { TranslationProvider, useTranslation } from './contexts/TranslationContext';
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
import { ReviewsPage } from './pages/ReviewsPage';
import { CommunityPage } from './pages/CommunityPage';
import { CareersPage } from './pages/CareersPage';
import { ReservePage } from './pages/ReservePage';
import { BookingTrackPage } from './pages/BookingTrackPage';
import { RatesPackagesPage } from './pages/RatesPackagesPage';
import { CampingPage } from './pages/CampingPage';
import { PartnersPage } from './pages/PartnersPage';
import { AdminPortal } from './pages/admin/AdminPortal';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const NotFoundPage: React.FC = () => (
  <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D] min-h-[70vh] flex items-center justify-center px-6 py-20">
    <div className="max-w-lg text-center space-y-5">
      <p className="text-xs tracking-[0.22em] uppercase text-[#6C523B]">
        AMBOSELI MANJARO · Game Lodge &amp; Camping Site
      </p>
      <h1 className="font-serif text-4xl md:text-5xl text-[#1B3328]">Page Not Found</h1>
      <div className="w-12 h-px bg-[#C5A267]/65 mx-auto" aria-hidden="true" />
      <p className="text-sm md:text-base text-[#1D201D]/75 leading-relaxed">
        The page you requested could not be found. Return home, view accommodation, or contact our team directly.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
        <Link
          to="/"
          className="px-6 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
        >
          Return Home
        </Link>
        <Link
          to="/contact"
          className="px-6 py-3 rounded-lg border border-[#1B3328]/35 text-[#1B3328] text-xs tracking-[0.16em] uppercase hover:border-[#1B3328] transition-colors"
        >
          Contact Us
        </Link>
      </div>
    </div>
  </div>
);

const DraftPreviewBar: React.FC = () => {
  const {
    isActiveStaff,
    canManageContent,
    previewMode,
    setPreviewMode,
    draftSectionKeys,
    publishAllDrafts,
  } = useCampData();
  const navigate = useNavigate();
  const [publishing, setPublishing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!isActiveStaff || !previewMode) return null;

  const handlePublishAll = async () => {
    setPublishing(true);
    setStatusMsg(null);
    try {
      const count = await publishAllDrafts();
      setStatusMsg(count > 0 ? `Published ${count} draft section(s) live.` : 'No pending drafts.');
      setPreviewMode(false);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to publish drafts.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div
      role="region"
      aria-label="Draft preview controls"
      className="fixed bottom-4 left-4 right-4 md:left-1/2 md:right-auto md:-translate-x-1/2 z-50 bg-[#11211A] text-[#F6F3EC] border border-[#C5A267] shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 max-w-3xl w-auto"
    >
      <div className="flex items-center gap-2.5 text-xs">
        <Eye className="w-4 h-4 text-[#C5A267] shrink-0" aria-hidden="true" />
        <div>
          <span className="font-semibold tracking-wider uppercase text-[#C5A267]">
            Draft Preview Mode
          </span>
          <span className="text-[#E8E1D3]/80 ml-2">
            {draftSectionKeys.length > 0
              ? `${draftSectionKeys.length} section(s) with saved draft changes`
              : 'Showing current draft state (staff only)'}
          </span>
          {statusMsg && <span className="ml-2 text-[#C5A267]">{statusMsg}</span>}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {canManageContent && draftSectionKeys.length > 0 && (
          <button
            type="button"
            disabled={publishing}
            onClick={() => void handlePublishAll()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#C5A267] text-[#11211A] text-[11px] font-semibold tracking-wider uppercase hover:bg-[#D7B882] cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{publishing ? 'Publishing...' : 'Publish Changes'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="px-3 py-1.5 border border-[#F6F3EC]/35 text-[11px] tracking-wider uppercase hover:border-[#C5A267] hover:text-[#C5A267] cursor-pointer"
        >
          Edit in Admin
        </button>
        <button
          type="button"
          onClick={() => setPreviewMode(false)}
          aria-label="Exit draft preview"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] tracking-wider uppercase text-[#E8E1D3]/75 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>Exit</span>
        </button>
      </div>
    </div>
  );
};

const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { seo, contact, isActiveStaff, setPreviewMode } = useCampData();
  const {
    language,
    languageMeta,
    status: translationStatus,
    unavailableMessage,
    dismissedNotice,
    isRtlActive,
    resetToEnglish,
    dismissUnavailableNotice,
  } = useTranslation();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    if (isActiveStaff && searchParams.get('preview') === 'draft') {
      setPreviewMode(true);
    }
  }, [isActiveStaff, searchParams, setPreviewMode]);

  if (!seo.sitePublished && !isActiveStaff) {
    return (
      <div className="min-h-screen bg-[#11211A] text-[#F6F3EC] flex items-center justify-center px-6 py-16">
        <div className="max-w-lg w-full text-center space-y-5">
          <p className="text-xs tracking-[0.24em] uppercase text-[#C5A267]">
            Game Lodge &amp; Camping Site
          </p>
          <h1 translate="no" className="notranslate font-serif text-4xl md:text-5xl">
            AMBOSELI MANJARO
          </h1>
          <p className="text-sm text-[#E8E1D3]/80 leading-relaxed">
            {seo.maintenanceMessage}
          </p>
          <p className="text-xs text-[#C5A267]">
            <a href={`mailto:${contact.officialEmail}`} translate="no" className="notranslate underline">
              {contact.officialEmail}
            </a>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      data-public-translatable="true"
      dir={isRtlActive ? 'rtl' : 'ltr'}
      className="min-h-screen flex flex-col"
    >
      <Navbar />
      {translationStatus === 'unavailable' &&
        language !== 'en' &&
        unavailableMessage &&
        !dismissedNotice && (
          <div
            role="status"
            translate="no"
            className="notranslate fixed bottom-4 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-md z-40 bg-[#FAF8F3] border border-[#C5A267] shadow-xl px-4 py-3 text-xs text-[#1D201D] flex flex-col gap-2"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="leading-relaxed">
                <strong className="text-[#1B3328] uppercase tracking-wider text-[11px] block mb-0.5">
                  Translation Notice ({languageMeta.label})
                </strong>
                {unavailableMessage}
              </p>
              <button
                type="button"
                onClick={dismissUnavailableNotice}
                aria-label="Dismiss translation notice"
                className="p-1 text-[#1D201D]/60 hover:text-[#1B3328] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={resetToEnglish}
                className="px-3 py-1 bg-[#1B3328] text-[#F6F3EC] text-[10px] font-semibold uppercase tracking-wider cursor-pointer"
              >
                Continue in English
              </button>
            </div>
          </div>
        )}
      <main className="flex-1">{children}</main>
      <Footer />
      <WhatsAppFloatingButton />
      <DraftPreviewBar />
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
          <TranslationProvider>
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
              path="/camping"
              element={
                <PublicLayout>
                  <CampingPage />
                </PublicLayout>
              }
            />
            <Route
              path="/rates"
              element={
                <PublicLayout>
                  <RatesPackagesPage />
                </PublicLayout>
              }
            />
            <Route
              path="/partners"
              element={
                <PublicLayout>
                  <PartnersPage />
                </PublicLayout>
              }
            />
            <Route
              path="/reserve"
              element={
                <PublicLayout>
                  <ReservePage />
                </PublicLayout>
              }
            />
            <Route
              path="/book"
              element={
                <PublicLayout>
                  <ReservePage />
                </PublicLayout>
              }
            />
            <Route
              path="/booking/track"
              element={
                <PublicLayout>
                  <BookingTrackPage />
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
              path="/reviews"
              element={
                <PublicLayout>
                  <ReviewsPage />
                </PublicLayout>
              }
            />
            <Route
              path="/community"
              element={
                <PublicLayout>
                  <CommunityPage />
                </PublicLayout>
              }
            />
            <Route
              path="/careers"
              element={
                <PublicLayout>
                  <CareersPage />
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
          </TranslationProvider>
        </BrowserRouter>
      </CampDataProvider>
    </ErrorBoundary>
  );
}
