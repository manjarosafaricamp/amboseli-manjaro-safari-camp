import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  BedDouble,
  Binoculars,
  Briefcase,
  Check,
  Compass,
  CreditCard,
  Eye,
  FileEdit,
  Globe,
  HeartHandshake,
  Image as ImageIcon,
  Inbox,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  MessageSquareQuote,
  Tags,
  Users,
} from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { AdminEnquiriesTab } from './AdminEnquiriesTab';
import { AdminPaymentVerificationTab } from './AdminPaymentVerificationTab';
import { AdminPaymentSettingsTab } from './AdminPaymentSettingsTab';
import { AdminContentTab } from './AdminContentTab';
import { AdminWildlifeTab } from './AdminWildlifeTab';
import { AdminSiteChromeTab } from './AdminSiteChromeTab';
import { AdminSuitesTab } from './AdminSuitesTab';
import { AdminExperiencesTab } from './AdminExperiencesTab';
import { AdminGalleryTab } from './AdminGalleryTab';
import { AdminSeoStaffTab } from './AdminSeoStaffTab';
import { AdminReviewsTab } from './AdminReviewsTab';
import { AdminCommunityTab } from './AdminCommunityTab';
import { AdminCareersTab } from './AdminCareersTab';
import { AdminRatesPackagesTab } from './AdminRatesPackagesTab';
import { AdminPartnersTab } from './AdminPartnersTab';

type AdminTab =
  | 'overview'
  | 'reservations'
  | 'enquiries'
  | 'paymentSettings'
  | 'content'
  | 'wildlife'
  | 'chrome'
  | 'suites'
  | 'ratesPackages'
  | 'experiences'
  | 'gallery'
  | 'partners'
  | 'reviews'
  | 'community'
  | 'careers'
  | 'seo'
  | 'staff';

export const AdminPortal: React.FC = () => {
  const {
    user,
    authReady,
    authLoading,
    authError,
    staffAccount,
    isPrimaryOwner,
    isOwner,
    isActiveStaff,
    canManageContent,
    canManageMedia,
    canManageBookings,
    canManageSeo,
    signInWithGoogle,
    signOutUser,
    accommodations,
    experiences,
    gallery,
    enquiries,
    staffAccounts,
    seo,
    wildlife,
    reviews,
    communityPosts,
    jobVacancies,
    jobApplications,
    draftSectionKeys,
    setPreviewMode,
    publishAllDrafts,
  } = useCampData();

  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [publishingAll, setPublishingAll] = useState(false);
  const [portalNotice, setPortalNotice] = useState<string | null>(null);
  const [portalError, setPortalError] = useState<string | null>(null);

  const navItems = useMemo(() => {
    const list: { id: AdminTab; label: string; icon: React.ReactNode; allowed: boolean }[] = [
      {
        id: 'overview',
        label: 'Overview',
        icon: <LayoutDashboard className="w-4 h-4" />,
        allowed: isActiveStaff,
      },
      {
        id: 'reservations',
        label: 'Reservations & Payments',
        icon: <BadgeCheck className="w-4 h-4" />,
        allowed: canManageBookings,
      },
      {
        id: 'enquiries',
        label: 'Booking Enquiries',
        icon: <Inbox className="w-4 h-4" />,
        allowed: canManageBookings,
      },
      {
        id: 'paymentSettings',
        label: 'Booking & Payment Settings',
        icon: <CreditCard className="w-4 h-4" />,
        allowed: isOwner,
      },
      {
        id: 'content',
        label: 'Hero, Who We Are & Copy',
        icon: <FileEdit className="w-4 h-4" />,
        allowed: canManageContent,
      },
      {
        id: 'wildlife',
        label: 'Wildlife Sightings',
        icon: <Binoculars className="w-4 h-4" />,
        allowed: canManageContent,
      },
      {
        id: 'chrome',
        label: 'Nav, Footer & Headers',
        icon: <LayoutTemplate className="w-4 h-4" />,
        allowed: canManageContent,
      },
      {
        id: 'suites',
        label: 'Accommodation',
        icon: <BedDouble className="w-4 h-4" />,
        allowed: canManageContent,
      },
      {
        id: 'ratesPackages',
        label: 'Rates & Packages',
        icon: <Tags className="w-4 h-4" />,
        allowed: canManageContent,
      },
      {
        id: 'experiences',
        label: 'Experiences',
        icon: <Compass className="w-4 h-4" />,
        allowed: canManageContent,
      },
      {
        id: 'gallery',
        label: 'Gallery & Media',
        icon: <ImageIcon className="w-4 h-4" />,
        allowed: canManageMedia,
      },
      {
        id: 'partners',
        label: 'Travel Partners',
        icon: <HeartHandshake className="w-4 h-4" />,
        allowed: canManageContent,
      },
      {
        id: 'reviews',
        label: 'Guest Reviews',
        icon: <MessageSquareQuote className="w-4 h-4" />,
        allowed: canManageContent,
      },
      {
        id: 'community',
        label: 'Our Community',
        icon: <HeartHandshake className="w-4 h-4" />,
        allowed: canManageContent,
      },
      {
        id: 'careers',
        label: 'Careers & Applications',
        icon: <Briefcase className="w-4 h-4" />,
        allowed: canManageContent,
      },
      {
        id: 'seo',
        label: 'SEO & Publishing',
        icon: <Globe className="w-4 h-4" />,
        allowed: canManageSeo,
      },
      {
        id: 'staff',
        label: 'Staff & Roles',
        icon: <Users className="w-4 h-4" />,
        allowed: isPrimaryOwner,
      },
    ];
    return list.filter((item) => item.allowed);
  }, [isActiveStaff, canManageBookings, isOwner, canManageContent, canManageMedia, canManageSeo, isPrimaryOwner]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F3EC] flex items-center justify-center p-6">
        <p className="text-sm text-[#6C523B] tracking-widest uppercase">
          Verifying management session...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#11211A] text-[#F6F3EC] flex items-center justify-center px-6 py-16">
        <div className="max-w-md w-full bg-[#1B3328] border border-[#C5A267]/30 p-8 md:p-10">
          <p className="text-xs tracking-[0.22em] uppercase text-[#C5A267] mb-3">
            AMBOSELI MANJARO
          </p>
          <h1 className="font-serif text-3xl md:text-4xl text-[#F6F3EC] mb-3">
            Camp Management Portal
          </h1>
          <p className="text-sm text-[#E8E1D3]/80 leading-relaxed mb-8">
            Sign in with your authorized camp Google account to manage website content, suites,
            photography, enquiries, and staff permissions.
          </p>

          {authError && (
            <div className="p-3.5 bg-red-950/60 border border-red-400/40 text-red-100 text-xs mb-6">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={authLoading}
            className="w-full py-3.5 bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#D7B882] transition-colors cursor-pointer"
          >
            {authLoading ? 'Signing In...' : 'Sign In with Google'}
          </button>

          <div className="mt-6 pt-5 border-t border-[#E8E1D3]/15 text-center">
            <Link
              to="/"
              className="text-xs tracking-[0.14em] uppercase text-[#E8E1D3]/70 hover:text-[#F6F3EC]"
            >
              Return to Public Website
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isActiveStaff) {
    const isSuspended = staffAccount?.status === 'suspended';
    return (
      <div className="min-h-screen bg-[#F6F3EC] text-[#1D201D] flex items-center justify-center px-6 py-16">
        <div className="max-w-lg w-full bg-white border border-[#1D201D]/15 p-8 md:p-10">
          <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-2">
            Access Restricted
          </p>
          <h1 className="font-serif text-3xl text-[#1B3328] mb-3">
            {isSuspended ? 'Staff Account Suspended' : 'Authorization Required'}
          </h1>
          <p className="text-sm text-[#1D201D]/75 leading-relaxed mb-6">
            {isSuspended
              ? 'Your staff management access has been suspended by the camp owner.'
              : `Signed in as ${user.email}. This account has not yet been invited to the AMBOSELI MANJARO management team.`}
          </p>
          <div className="flex flex-wrap gap-4">
            <button
              type="button"
              onClick={signOutUser}
              className="px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase cursor-pointer"
            >
              Sign Out
            </button>
            <Link
              to="/"
              className="px-6 py-2.5 border border-[#1D201D]/25 text-xs tracking-[0.16em] uppercase"
            >
              Public Website
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const newEnquiriesCount = enquiries.filter((e) => e.status === 'new').length;
  const publishedSuitesCount = accommodations.filter((a) => a.published).length;
  const verifiedExpCount = experiences.filter((e) => e.verifiedByManagement).length;
  const pendingReviewsCount = reviews.filter(
    (r) => r.status === 'pending' || r.status === 'imported'
  ).length;
  const publishedCommunityCount = communityPosts.filter((p) => p.published).length;
  const openVacanciesCount = jobVacancies.filter((v) => v.status === 'open').length;
  const receivedApplicationsCount = jobApplications.filter((a) => a.status === 'received').length;

  return (
    <div className="min-h-screen bg-[#F6F3EC] text-[#1D201D] flex flex-col md:flex-row">
      {/* Sidebar (256px) */}
      <aside className="w-full md:w-64 bg-[#11211A] text-[#E8E1D3] shrink-0 flex flex-col justify-between border-b md:border-b-0 md:border-r border-[#C5A267]/20">
        <div>
          <div className="p-6 border-b border-[#E8E1D3]/10">
            <Link to="/" className="font-serif text-lg tracking-[0.05em] uppercase text-[#F6F3EC] block">
              Amboseli Manjaro
            </Link>
            <p className="text-[11px] tracking-[0.14em] uppercase text-[#C5A267] mt-1">
              {isPrimaryOwner ? 'Primary Camp Owner' : staffAccount?.role?.replace('_', ' ')}
            </p>
          </div>

          <nav aria-label="Admin sections" className="p-3 space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs tracking-[0.1em] uppercase transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1B3328] text-[#C5A267]'
                      : 'text-[#E8E1D3]/75 hover:bg-[#1B3328]/50 hover:text-[#F6F3EC]'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-[#E8E1D3]/10 space-y-3">
          <p className="text-xs text-[#E8E1D3]/65 truncate">{user.email}</p>
          <div className="flex items-center justify-between gap-2">
            <Link
              to="/"
              className="text-xs text-[#C5A267] hover:underline whitespace-nowrap"
            >
              View Live Site
            </Link>
            <button
              type="button"
              onClick={signOutUser}
              className="inline-flex items-center gap-1.5 text-xs text-[#E8E1D3]/75 hover:text-[#F6F3EC] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-[#1D201D]/10 px-6 md:px-10 min-h-16 py-2 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs tracking-[0.12em] uppercase text-[#6C523B]">
            <span>Management Portal</span>
            <span aria-hidden="true" className="mx-2">
              /
            </span>
            <span className="text-[#1B3328] font-semibold">
              {navItems.find((i) => i.id === activeTab)?.label || 'Overview'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canManageContent && (
              <button
                type="button"
                onClick={() => {
                  setPreviewMode(true);
                  navigate('/');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#1B3328]/30 text-[#1B3328] text-[11px] uppercase tracking-wider hover:bg-[#EFEAE0] cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>
                  {draftSectionKeys.length > 0
                    ? `Preview Drafts (${draftSectionKeys.length})`
                    : 'Preview Website'}
                </span>
              </button>
            )}

            {canManageContent && draftSectionKeys.length > 0 && (
              <button
                type="button"
                disabled={publishingAll}
                onClick={async () => {
                  setPublishingAll(true);
                  setPortalError(null);
                  setPortalNotice(null);
                  try {
                    const count = await publishAllDrafts();
                    setPortalNotice(
                      `Published ${count} saved draft section(s) live to the public website.`
                    );
                  } catch (err) {
                    setPortalError(
                      err instanceof Error ? err.message : 'Unable to publish pending drafts.'
                    );
                  } finally {
                    setPublishingAll(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#1B3328] text-[#F6F3EC] text-[11px] uppercase tracking-wider hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{publishingAll ? 'Publishing...' : 'Publish All Drafts'}</span>
              </button>
            )}

            <div className="text-xs text-[#1D201D]/65 hidden lg:block">
              Site Status:{' '}
              <span className="font-medium text-[#1B3328]">
                {seo.sitePublished ? 'Published' : 'Unpublished (Maintenance)'}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 md:p-10 max-w-[1200px] w-full">
          {portalError && (
            <div role="alert" className="mb-6 p-3.5 bg-red-50 border border-red-200 text-xs font-medium text-red-900">
              {portalError}
            </div>
          )}
          {portalNotice && (
            <div role="status" className="mb-6 p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-xs font-medium text-[#1B3328]">
              {portalNotice}
            </div>
          )}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div>
                <h1 className="font-serif text-3xl md:text-4xl text-[#1B3328] mb-2">
                  Camp Operations &amp; Content Overview
                </h1>
                <p className="text-sm text-[#1D201D]/70">
                  Direct owner and staff administration for AMBOSELI MANJARO – Game Lodge &amp; Camping Site (Manjaro Wildlife Eco Camp).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {canManageBookings && (
                  <div className="bg-white border border-[#1D201D]/12 p-6">
                    <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-2">
                      New Enquiries
                    </p>
                    <p className="font-mono text-3xl text-[#1B3328] tabular-nums">
                      {newEnquiriesCount}
                    </p>
                    <p className="text-xs text-[#1D201D]/60 mt-1 tabular-nums">
                      {enquiries.length} total recorded
                    </p>
                  </div>
                )}

                <div className="bg-white border border-[#1D201D]/12 p-6">
                  <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-2">
                    Published Suites
                  </p>
                  <p className="font-mono text-3xl text-[#1B3328] tabular-nums">
                    {publishedSuitesCount}
                  </p>
                  <p className="text-xs text-[#1D201D]/60 mt-1 tabular-nums">
                    {accommodations.length} total listings
                  </p>
                </div>

                <div className="bg-white border border-[#1D201D]/12 p-6">
                  <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-2">
                    Special Wildlife
                  </p>
                  <p className="font-mono text-3xl text-[#1B3328] tabular-nums">
                    {wildlife.filter((w) => w.published).length}
                  </p>
                  <p className="text-xs text-[#1D201D]/60 mt-1 tabular-nums">
                    {wildlife.length} species ({verifiedExpCount} verified camp activities)
                  </p>
                </div>

                <div className="bg-white border border-[#1D201D]/12 p-6">
                  <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-2">
                    Gallery Media
                  </p>
                  <p className="font-mono text-3xl text-[#1B3328] tabular-nums">
                    {gallery.length}
                  </p>
                  <p className="text-xs text-[#1D201D]/60 mt-1">
                    {isOwner ? `${staffAccounts.length} staff active` : 'Curated assets'}
                  </p>
                </div>

                {canManageContent && (
                  <>
                    <div className="bg-white border border-[#1D201D]/12 p-6">
                      <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-2">
                        Guest Reviews
                      </p>
                      <p className="font-mono text-3xl text-[#1B3328] tabular-nums">
                        {pendingReviewsCount}
                      </p>
                      <p className="text-xs text-[#1D201D]/60 mt-1 tabular-nums">
                        pending approval · {reviews.filter((r) => r.status === 'published').length}{' '}
                        published
                      </p>
                    </div>

                    <div className="bg-white border border-[#1D201D]/12 p-6">
                      <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-2">
                        Our Community
                      </p>
                      <p className="font-mono text-3xl text-[#1B3328] tabular-nums">
                        {publishedCommunityCount}
                      </p>
                      <p className="text-xs text-[#1D201D]/60 mt-1 tabular-nums">
                        published · {communityPosts.length} total stories
                      </p>
                    </div>

                    <div className="bg-white border border-[#1D201D]/12 p-6">
                      <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-2">
                        Careers &amp; Applicants
                      </p>
                      <p className="font-mono text-3xl text-[#1B3328] tabular-nums">
                        {receivedApplicationsCount}
                      </p>
                      <p className="text-xs text-[#1D201D]/60 mt-1 tabular-nums">
                        new applications · {openVacanciesCount} open roles
                      </p>
                    </div>
                  </>
                )}
              </div>

              <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-4">
                <h2 className="font-serif text-2xl text-[#1B3328]">Quick Management Actions</h2>
                <div className="flex flex-wrap gap-3">
                  {canManageBookings && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveTab('reservations')}
                        className="px-5 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.14em] uppercase cursor-pointer"
                      >
                        Verify Payments &amp; Reservations
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('enquiries')}
                        className="px-5 py-2.5 border border-[#1B3328] text-[#1B3328] text-xs tracking-[0.14em] uppercase cursor-pointer"
                      >
                        Review Enquiries
                      </button>
                    </>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('paymentSettings')}
                      className="px-5 py-2.5 border border-[#C5A267] text-[#6C523B] text-xs tracking-[0.14em] uppercase cursor-pointer"
                    >
                      Booking &amp; Payment Settings
                    </button>
                  )}
                  {canManageContent && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveTab('reviews')}
                        className="px-5 py-2.5 border border-[#1B3328] text-[#1B3328] text-xs tracking-[0.14em] uppercase cursor-pointer"
                      >
                        Moderate Guest Reviews
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('community')}
                        className="px-5 py-2.5 border border-[#1D201D]/25 text-xs tracking-[0.14em] uppercase cursor-pointer"
                      >
                        Our Community
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('careers')}
                        className="px-5 py-2.5 border border-[#1D201D]/25 text-xs tracking-[0.14em] uppercase cursor-pointer"
                      >
                        Careers &amp; Applications
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('content')}
                        className="px-5 py-2.5 border border-[#1D201D]/25 text-xs tracking-[0.14em] uppercase cursor-pointer"
                      >
                        Edit Hero, Who We Are &amp; Attractions
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('wildlife')}
                        className="px-5 py-2.5 border border-[#1D201D]/25 text-xs tracking-[0.14em] uppercase cursor-pointer"
                      >
                        Manage Wildlife Sightings
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('chrome')}
                        className="px-5 py-2.5 border border-[#1D201D]/25 text-xs tracking-[0.14em] uppercase cursor-pointer"
                      >
                        Navigation &amp; Footer
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('suites')}
                        className="px-5 py-2.5 border border-[#1D201D]/25 text-xs tracking-[0.14em] uppercase cursor-pointer"
                      >
                        Manage Accommodation
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('ratesPackages')}
                        className="px-5 py-2.5 border border-[#1D201D]/25 text-xs tracking-[0.14em] uppercase cursor-pointer"
                      >
                        Rates &amp; Packages
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('partners')}
                        className="px-5 py-2.5 border border-[#1D201D]/25 text-xs tracking-[0.14em] uppercase cursor-pointer"
                      >
                        Travel Partners
                      </button>
                    </>
                  )}
                  {canManageMedia && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('gallery')}
                      className="px-5 py-2.5 border border-[#1D201D]/25 text-xs tracking-[0.14em] uppercase cursor-pointer"
                    >
                      Manage Gallery &amp; Media
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'reservations' && canManageBookings && <AdminPaymentVerificationTab />}
          {activeTab === 'enquiries' && canManageBookings && <AdminEnquiriesTab />}
          {activeTab === 'paymentSettings' && isOwner && <AdminPaymentSettingsTab />}
          {activeTab === 'content' && canManageContent && <AdminContentTab />}
          {activeTab === 'wildlife' && canManageContent && <AdminWildlifeTab />}
          {activeTab === 'chrome' && canManageContent && <AdminSiteChromeTab />}
          {activeTab === 'suites' && canManageContent && <AdminSuitesTab />}
          {activeTab === 'ratesPackages' && canManageContent && <AdminRatesPackagesTab />}
          {activeTab === 'experiences' && canManageContent && <AdminExperiencesTab />}
          {activeTab === 'gallery' && canManageMedia && <AdminGalleryTab />}
          {activeTab === 'partners' && canManageContent && <AdminPartnersTab />}
          {activeTab === 'reviews' && canManageContent && <AdminReviewsTab />}
          {activeTab === 'community' && canManageContent && <AdminCommunityTab />}
          {activeTab === 'careers' && canManageContent && <AdminCareersTab />}
          {activeTab === 'seo' && canManageSeo && <AdminSeoStaffTab mode="seo" />}
          {activeTab === 'staff' && isPrimaryOwner && <AdminSeoStaffTab mode="staff" />}
        </main>
      </div>
    </div>
  );
};
