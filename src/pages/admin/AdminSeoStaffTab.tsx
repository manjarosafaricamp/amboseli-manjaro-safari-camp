import React, { useEffect, useState } from 'react';
import { RefreshCw, Shield, Trash2, UserPlus } from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { CmsSectionActions } from '../../components/CmsSectionActions';
import { validateCanonicalUrl } from '../../lib/mediaUrls';
import {
  DEFAULT_PERMISSIONS_BY_ROLE,
  PRIMARY_OWNER_EMAIL,
  SeoContent,
  StaffPermissions,
  StaffRole,
} from '../../types/cms';

const EDITABLE_SEO_ROUTES = [
  { path: '/about', label: 'About Page (/about)' },
  { path: '/accommodation', label: 'Accommodation Page (/accommodation)' },
  { path: '/our-camp', label: 'Our Camp Page (/our-camp)' },
  { path: '/experiences', label: 'Experiences Page (/experiences)' },
  { path: '/dining', label: 'Dining & Viewing Deck (/dining)' },
  { path: '/gallery', label: 'Gallery Page (/gallery)' },
  { path: '/location', label: 'Location Page (/location)' },
  { path: '/contact', label: 'Contact & Booking (/contact)' },
  { path: '/reviews', label: 'Guest Reviews (/reviews)' },
  { path: '/community', label: 'Our Community (/community)' },
  { path: '/careers', label: 'Careers Page (/careers)' },
  { path: '/reserve', label: 'Reservations Page (/reserve)' },
] as const;

export const AdminSeoStaffTab: React.FC<{ mode: 'seo' | 'staff' }> = ({ mode }) => {
  const {
    liveSections,
    draftSections,
    saveSiteDraft,
    publishSiteDraft,
    isPrimaryOwner,
    claimsStatus,
    staffInvites,
    staffAccounts,
    inviteStaffMember,
    updateStaffInvite,
    deleteStaffInvite,
    updateStaffAccount,
    deleteStaffAccount,
    syncStaffClaims,
  } = useCampData();

  const [seoDraft, setSeoDraft] = useState<SeoContent>(
    draftSections.seo ?? liveSections.seo
  );
  const [seoSaving, setSeoSaving] = useState(false);
  const [seoNotice, setSeoNotice] = useState<string | null>(null);
  const [seoError, setSeoError] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffRole>('WEBSITE_ADMIN');
  const [invitePerms, setInvitePerms] = useState<StaffPermissions>(
    DEFAULT_PERMISSIONS_BY_ROLE.WEBSITE_ADMIN
  );
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffNotice, setStaffNotice] = useState<string | null>(null);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [syncingUid, setSyncingUid] = useState<string | null>(null);

  useEffect(() => {
    setSeoDraft(draftSections.seo ?? liveSections.seo);
  }, [draftSections.seo, liveSections.seo]);

  const handleRolePresetChange = (nextRole: StaffRole) => {
    setInviteRole(nextRole);
    setInvitePerms({ ...DEFAULT_PERMISSIONS_BY_ROLE[nextRole] });
  };

  const persistSeo = async (publishMode: 'draft' | 'publish'): Promise<boolean> => {
    setSeoNotice(null);
    setSeoError(null);

    const canonicalCheck = validateCanonicalUrl(seoDraft.canonicalUrl);
    if (!canonicalCheck.valid) {
      setSeoError(canonicalCheck.error || 'Canonical URL must be a valid https:// URL.');
      return false;
    }

    const payload = {
      ...seoDraft,
      canonicalUrl: canonicalCheck.normalizedUrl,
    } as unknown as Record<string, unknown>;

    setSeoSaving(true);
    try {
      if (publishMode === 'draft') {
        await saveSiteDraft('seo', payload);
        setSeoNotice('SEO metadata saved as a draft. Click Preview Changes to test titles and descriptions.');
      } else {
        await publishSiteDraft('seo', payload);
        setSeoNotice('SEO metadata and website publishing settings published live.');
      }
      return true;
    } catch (err) {
      setSeoError(err instanceof Error ? err.message : 'Unable to save SEO settings.');
      return false;
    } finally {
      setSeoSaving(false);
    }
  };

  const runStaffAction = async (action: () => Promise<void>, successMessage: string) => {
    setStaffError(null);
    setStaffNotice(null);
    try {
      await action();
      setStaffNotice(successMessage);
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Unable to update staff authorization.');
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setStaffSaving(true);
    setStaffNotice(null);
    setStaffError(null);
    try {
      await inviteStaffMember({
        email: inviteEmail,
        displayName: inviteName,
        role: inviteRole,
        permissions: invitePerms,
      });
      setInviteEmail('');
      setInviteName('');
      setStaffNotice('Single-use staff invitation issued via trusted server.');
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Unable to issue staff invitation.');
    } finally {
      setStaffSaving(false);
    }
  };

  if (mode === 'seo') {
    return (
      <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#1D201D]/10">
          <div>
            <h3 className="font-serif text-2xl text-[#1B3328]">
              Search Engine Optimization &amp; Publishing
            </h3>
            <p className="text-xs text-[#6C523B] mt-1">
              Controls global and per-page titles, OpenGraph metadata, and public website availability.
            </p>
          </div>
          <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#1B3328]">
            <input
              type="checkbox"
              checked={seoDraft.sitePublished}
              onChange={(e) => setSeoDraft({ ...seoDraft, sitePublished: e.target.checked })}
            />
            <span>Public Website Live</span>
          </label>
        </div>

        {seoError && (
          <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-xs font-medium text-red-900">
            {seoError}
          </div>
        )}

        {seoNotice && (
          <div role="status" className="p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-xs font-medium text-[#1B3328]">
            {seoNotice}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Homepage / Default Site Title
            </label>
            <input
              type="text"
              value={seoDraft.siteTitle}
              onChange={(e) => setSeoDraft({ ...seoDraft, siteTitle: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              OpenGraph Share Title
            </label>
            <input
              type="text"
              value={seoDraft.ogTitle}
              onChange={(e) => setSeoDraft({ ...seoDraft, ogTitle: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
            Homepage Meta Description (120–160 characters recommended)
          </label>
          <textarea
            rows={2}
            value={seoDraft.metaDescription}
            onChange={(e) => setSeoDraft({ ...seoDraft, metaDescription: e.target.value })}
            className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
            OpenGraph Share Description
          </label>
          <textarea
            rows={2}
            value={seoDraft.ogDescription}
            onChange={(e) => setSeoDraft({ ...seoDraft, ogDescription: e.target.value })}
            className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Keywords
            </label>
            <input
              type="text"
              value={seoDraft.keywords}
              onChange={(e) => setSeoDraft({ ...seoDraft, keywords: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Canonical Domain URL
            </label>
            <input
              type="url"
              value={seoDraft.canonicalUrl}
              onChange={(e) => setSeoDraft({ ...seoDraft, canonicalUrl: e.target.value })}
              placeholder="https://manjarowildlife.com"
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
        </div>

        {!seoDraft.sitePublished && (
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Unpublished / Maintenance Notice
            </label>
            <textarea
              rows={2}
              value={seoDraft.maintenanceMessage}
              onChange={(e) =>
                setSeoDraft({ ...seoDraft, maintenanceMessage: e.target.value })
              }
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
        )}

        {/* Per-Page SEO Titles & Meta Descriptions */}
        <div className="pt-4 border-t border-[#1D201D]/10 space-y-4">
          <div>
            <h4 className="font-serif text-xl text-[#1B3328]">
              Per-Page SEO Titles &amp; Meta Descriptions
            </h4>
            <p className="text-xs text-[#6C523B] mt-0.5">
              Customize browser tab titles and search engine descriptions for each public page.
            </p>
          </div>
          <div className="space-y-3">
            {EDITABLE_SEO_ROUTES.map(({ path, label }) => {
              const entry = seoDraft.pageSeo?.[path] || { title: '', description: '' };
              const updateEntry = (field: 'title' | 'description', value: string) => {
                setSeoDraft((prev) => ({
                  ...prev,
                  pageSeo: {
                    ...(prev.pageSeo || {}),
                    [path]: {
                      ...(prev.pageSeo?.[path] || { title: '', description: '' }),
                      [field]: value,
                    },
                  },
                }));
              };
              return (
                <div
                  key={path}
                  className="bg-[#F6F3EC] border border-[#1D201D]/10 p-4 space-y-2.5"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#1B3328]">
                    {label}
                  </p>
                  <input
                    type="text"
                    value={entry.title}
                    onChange={(e) => updateEntry('title', e.target.value)}
                    placeholder="Page Title"
                    className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-sm"
                  />
                  <textarea
                    rows={2}
                    value={entry.description}
                    onChange={(e) => updateEntry('description', e.target.value)}
                    placeholder="Meta description"
                    className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                  />
                </div>
              );
            })}
          </div>
        </div>

        <CmsSectionActions
          sectionKeys={['seo']}
          previewPath="/"
          saving={seoSaving}
          publishLabel="Publish SEO Settings"
          onSaveDraft={() => persistSeo('draft')}
          onPublishLive={() => persistSeo('publish')}
          onAfterDiscard={() => {
            setSeoDraft(liveSections.seo);
            setSeoNotice('Discarded SEO draft and restored published settings.');
          }}
        />
      </div>
    );
  }

  if (!isPrimaryOwner) {
    return (
      <div className="bg-white border border-[#1D201D]/12 p-8">
        <p className="text-sm text-[#1D201D]/75">
          Staff account invitations, role changes, custom claims, and suspensions are restricted
          exclusively to the Primary Camp Owner ({PRIMARY_OWNER_EMAIL}).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {claimsStatus.iamBlockedReason && (
        <div className="p-4 bg-[#1B3328]/5 border border-[#1B3328]/20 text-[#1B3328] text-xs space-y-1">
          <p className="font-semibold">
            Spark-Plan Firestore RBAC Active (No Blaze Upgrade Required)
          </p>
          <p className="text-[#1D201D]/75">
            Staff invitations, single-use claiming, role assignments, suspensions, and URL media permissions are enforced directly through Firebase Authentication and Firestore Security Rules.
          </p>
        </div>
      )}

      {/* Invite New Staff Member */}
      <form
        onSubmit={handleInviteSubmit}
        className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-5"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-[#1D201D]/10">
          <UserPlus className="w-5 h-5 text-[#1B3328]" />
          <h3 className="font-serif text-2xl text-[#1B3328]">
            Invite Authorized Staff by Email
          </h3>
        </div>

        {staffError && (
          <div className="p-3.5 bg-red-50 border border-red-200 text-xs font-medium text-red-900">
            {staffError}
          </div>
        )}

        {staffNotice && (
          <div className="p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-xs font-medium text-[#1B3328]">
            {staffNotice}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Staff Email *
            </label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@example.com"
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Optional display name"
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Role
            </label>
            <select
              value={inviteRole}
              onChange={(e) => handleRolePresetChange(e.target.value as StaffRole)}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            >
              <option value="WEBSITE_ADMIN">Website Administrator</option>
              <option value="BOOKING_MANAGER">Booking Manager</option>
              <option value="GALLERY_MANAGER">Gallery Manager</option>
              <option value="OWNER">Co-Owner (Full Access)</option>
            </select>
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <div className="flex flex-wrap gap-6 text-xs">
            {[
              { key: 'canEditContent', label: 'Edit Content, Suites & Experiences' },
              { key: 'canManageMedia', label: 'Manage Gallery & Videos' },
              { key: 'canManageBookings', label: 'Manage Enquiries' },
              { key: 'canManageSeo', label: 'Manage SEO & Publishing' },
            ].map((perm) => {
              const lockedForGalleryManager =
                inviteRole === 'GALLERY_MANAGER' && perm.key !== 'canManageMedia';
              const checked = lockedForGalleryManager
                ? false
                : invitePerms[perm.key as keyof StaffPermissions];
              return (
                <label
                  key={perm.key}
                  className={`inline-flex items-center gap-2 ${
                    lockedForGalleryManager ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={lockedForGalleryManager}
                    checked={checked}
                    onChange={(e) =>
                      setInvitePerms({
                        ...invitePerms,
                        [perm.key]: e.target.checked,
                      })
                    }
                  />
                  <span>{perm.label}</span>
                </label>
              );
            })}
          </div>
          <p className="text-[11px] text-[#6C523B]">
            Invitations are single-use and expire after 7 days. Gallery Managers are restricted strictly to gallery and media management.
          </p>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={staffSaving}
            className="px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase cursor-pointer"
          >
            {staffSaving ? 'Inviting...' : 'Issue Staff Invitation'}
          </button>
        </div>
      </form>

      {/* Active Staff Accounts */}
      <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-[#1D201D]/10">
          <Shield className="w-5 h-5 text-[#1B3328]" />
          <h3 className="font-serif text-2xl text-[#1B3328]">Active &amp; Suspended Staff Accounts</h3>
        </div>

        {staffAccounts.length === 0 ? (
          <p className="text-sm text-[#1D201D]/65">
            Signed-in staff accounts will appear here once invited staff log in.
          </p>
        ) : (
          <div className="divide-y divide-[#1D201D]/10">
            {staffAccounts.map((acc) => {
              const isPrimaryOwner = acc.email.toLowerCase() === PRIMARY_OWNER_EMAIL;
              return (
                <div
                  key={acc.id}
                  className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-medium text-sm text-[#1B3328]">
                      {acc.displayName || acc.email}
                    </p>
                    <p className="text-xs text-[#6C523B]">
                      <span>{acc.email}</span>
                      <span aria-hidden="true" className="mx-1.5">
                        ·
                      </span>
                      <span className="font-mono">{acc.role}</span>
                      <span aria-hidden="true" className="mx-1.5">
                        ·
                      </span>
                      <span
                        className={
                          acc.status === 'suspended' ? 'text-red-700 font-semibold' : 'text-[#1B3328]'
                        }
                      >
                        {acc.status === 'suspended' ? 'Suspended' : 'Active'}
                      </span>
                      <span aria-hidden="true" className="mx-1.5">
                        ·
                      </span>
                      <span className="font-mono text-[#1D201D]/65">
                        claims v{acc.authVersion ?? 1}
                      </span>
                    </p>
                  </div>

                  {!isPrimaryOwner && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={acc.role}
                        onChange={(e) => {
                          const role = e.target.value as StaffRole;
                          void runStaffAction(
                            () =>
                              updateStaffAccount(acc.id, {
                                displayName: acc.displayName || acc.email,
                                role,
                                permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE[role] },
                                status: acc.status,
                              }),
                            `Updated ${acc.email} role to ${role} and re-issued custom claims.`
                          );
                        }}
                        className="px-3 py-1.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs"
                      >
                        <option value="WEBSITE_ADMIN">Website Admin</option>
                        <option value="BOOKING_MANAGER">Booking Manager</option>
                        <option value="GALLERY_MANAGER">Gallery Manager</option>
                        <option value="OWNER">Owner</option>
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          void runStaffAction(
                            () =>
                              updateStaffAccount(acc.id, {
                                displayName: acc.displayName || acc.email,
                                role: acc.role,
                                permissions: acc.permissions,
                                status: acc.status === 'active' ? 'suspended' : 'active',
                              }),
                            acc.status === 'active'
                              ? `Suspended ${acc.email} and revoked active refresh tokens.`
                              : `Reactivated ${acc.email} and restored custom claims.`
                          )
                        }
                        className="px-3 py-1.5 border border-[#1D201D]/20 text-xs uppercase tracking-wider cursor-pointer"
                      >
                        {acc.status === 'active' ? 'Suspend' : 'Reactivate'}
                      </button>

                      <button
                        type="button"
                        disabled={syncingUid === acc.id}
                        onClick={async () => {
                          setSyncingUid(acc.id);
                          try {
                            await runStaffAction(
                              () => syncStaffClaims(acc.id),
                              `Synced custom claims for ${acc.email} from Firestore.`
                            );
                          } finally {
                            setSyncingUid(null);
                          }
                        }}
                        title="Re-sync Firebase Auth custom claims from Firestore record"
                        className="px-2.5 py-1.5 border border-[#1D201D]/20 text-xs uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{syncingUid === acc.id ? 'Syncing' : 'Sync Claims'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void runStaffAction(
                            () => deleteStaffAccount(acc.id),
                            `Removed ${acc.email}, revoked linked invitations, and cleared custom claims.`
                          )
                        }
                        aria-label="Remove staff account"
                        className="p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Issued Invites */}
      <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-4">
        <h3 className="font-serif text-xl text-[#1B3328] pb-3 border-b border-[#1D201D]/10">
          Email Invitations (Single-Use)
        </h3>
        {staffInvites.length === 0 ? (
          <p className="text-sm text-[#1D201D]/65">No pending or issued staff invitations.</p>
        ) : (
          <div className="divide-y divide-[#1D201D]/10">
            {staffInvites.map((inv) => {
              const canToggleInvite = inv.status === 'active' || inv.status === 'suspended';
              return (
                <div
                  key={inv.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[#1B3328]">{inv.email}</p>
                    <p className="text-xs text-[#6C523B]">
                      <span>{inv.role}</span>
                      <span aria-hidden="true" className="mx-1.5">
                        ·
                      </span>
                      <span
                        className={
                          inv.status === 'revoked' || inv.status === 'suspended'
                            ? 'text-red-700 font-medium'
                            : inv.status === 'claimed'
                            ? 'text-[#1B3328] font-medium'
                            : ''
                        }
                      >
                        {inv.status}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {canToggleInvite && (
                      <button
                        type="button"
                        onClick={() =>
                          void runStaffAction(
                            () =>
                              updateStaffInvite(inv.id, {
                                displayName: inv.displayName || inv.email,
                                role: inv.role,
                                permissions: inv.permissions,
                                status: inv.status === 'active' ? 'suspended' : 'active',
                              }),
                            inv.status === 'active'
                              ? `Suspended invitation for ${inv.email}.`
                              : `Re-activated invitation for ${inv.email}.`
                          )
                        }
                        className="px-3 py-1.5 border border-[#1D201D]/20 text-xs uppercase tracking-wider cursor-pointer"
                      >
                        {inv.status === 'active' ? 'Suspend Invite' : 'Activate Invite'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void runStaffAction(
                          () => deleteStaffInvite(inv.id),
                          `Removed invitation record for ${inv.email}.`
                        )
                      }
                      aria-label="Revoke invite"
                      className="p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
