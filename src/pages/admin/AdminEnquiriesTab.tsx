import React, { useMemo, useState } from 'react';
import { Mail, Phone, Search, Trash2 } from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { BookingEnquiry, EnquiryStatus } from '../../types/cms';

const STATUS_OPTIONS: ('all' | EnquiryStatus)[] = [
  'all',
  'new',
  'reviewing',
  'responded',
  'archived',
];

export const AdminEnquiriesTab: React.FC = () => {
  const { enquiries, isOwner, updateEnquiry, deleteEnquiry } = useCampData();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EnquiryStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState<EnquiryStatus>('new');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.guestName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.accommodationPreference || '').toLowerCase().includes(q)
      );
    });
  }, [enquiries, search, statusFilter]);

  const selected: BookingEnquiry | undefined = useMemo(
    () => enquiries.find((e) => e.id === selectedId) || filtered[0],
    [enquiries, selectedId, filtered]
  );

  const handleSelect = (item: BookingEnquiry) => {
    setSelectedId(item.id);
    setStatusDraft(item.status);
    setNotesDraft(item.internalNotes || '');
    setFeedback(null);
  };

  React.useEffect(() => {
    if (selected && selected.id !== selectedId) {
      setSelectedId(selected.id);
      setStatusDraft(selected.status);
      setNotesDraft(selected.internalNotes || '');
    }
  }, [selected, selectedId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateEnquiry(selected.id, statusDraft, notesDraft);
      setFeedback('Enquiry status and internal notes saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteEnquiry(id);
    setSelectedId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#1D201D]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search guest name, email, or reference..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E8E1D3]/60">
          {STATUS_OPTIONS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-[#1B3328] text-[#F6F3EC]'
                  : 'text-[#1D201D]/70 hover:text-[#1B3328]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#1D201D]/12 p-12 text-center">
          <p className="font-serif text-2xl text-[#1B3328] mb-2">No booking enquiries found</p>
          <p className="text-sm text-[#1D201D]/65">
            Guest stay enquiries submitted via the Contact &amp; Booking page appear here for
            availability review.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Enquiry Table / List */}
          <div className="lg:col-span-6 bg-white border border-[#1D201D]/12 divide-y divide-[#1D201D]/10">
            {filtered.map((item) => {
              const active = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    active ? 'bg-[#EFEAE0]' : 'hover:bg-[#F6F3EC]/70'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3 mb-1">
                    <span className="font-medium text-sm text-[#1B3328] truncate">
                      {item.guestName}
                    </span>
                    <span className="text-xs font-mono uppercase tracking-wider text-[#6C523B] shrink-0">
                      {item.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#1D201D]/65 tabular-nums">
                    <span>
                      {item.arrivalDate} → {item.departureDate}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {item.adults}A / {item.children}C
                    </span>
                    {item.accommodationPreference && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[180px]">
                          {item.accommodationPreference}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Enquiry Inspector */}
          {selected && (
            <form
              onSubmit={handleSave}
              className="lg:col-span-6 bg-white border border-[#1D201D]/12 p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#1D201D]/10">
                <div>
                  <p className="font-mono text-xs text-[#6C523B] mb-1">{selected.id}</p>
                  <h3 className="font-serif text-2xl text-[#1B3328]">{selected.guestName}</h3>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => handleDelete(selected.id)}
                    aria-label="Delete enquiry"
                    className="p-2 text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="flex items-center gap-2 text-[#1D201D]/80">
                  <Mail className="w-4 h-4 text-[#6C523B] shrink-0" />
                  <a href={`mailto:${selected.email}`} className="underline truncate">
                    {selected.email}
                  </a>
                </div>
                <div className="flex items-center gap-2 text-[#1D201D]/80">
                  <Phone className="w-4 h-4 text-[#6C523B] shrink-0" />
                  <span>{selected.telephone}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-[#F6F3EC] p-4 text-xs tabular-nums">
                <div>
                  <span className="text-[#6C523B] block uppercase tracking-wider mb-0.5">
                    Stay Dates
                  </span>
                  <span className="font-medium text-[#1D201D]">
                    {selected.arrivalDate} to {selected.departureDate}
                  </span>
                </div>
                <div>
                  <span className="text-[#6C523B] block uppercase tracking-wider mb-0.5">
                    Guests
                  </span>
                  <span className="font-medium text-[#1D201D]">
                    {selected.adults} Adults, {selected.children} Children
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[#6C523B] block uppercase tracking-wider mb-0.5">
                    Suite Preference
                  </span>
                  <span className="font-medium text-[#1D201D]">
                    {selected.accommodationPreference || 'Management Recommendation'}
                  </span>
                </div>
              </div>

              {selected.specialRequests && (
                <div>
                  <p className="text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-1.5">
                    Guest Requests
                  </p>
                  <p className="text-sm text-[#1D201D]/80 leading-relaxed bg-[#F6F3EC] p-3.5">
                    {selected.specialRequests}
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2">
                  Enquiry Status
                </label>
                <select
                  value={statusDraft}
                  onChange={(e) => setStatusDraft(e.target.value as EnquiryStatus)}
                  disabled={selected.status === 'archived' && !isOwner}
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                >
                  <option value="new">New (Awaiting Review)</option>
                  <option value="reviewing">Reviewing Availability</option>
                  <option value="responded">Responded to Guest</option>
                  <option value="archived">Archived</option>
                </select>
                {selected.status === 'archived' && !isOwner && (
                  <p className="text-xs text-[#6C523B] mt-1">
                    Archived enquiries are locked; only the Camp Owner may modify archived records.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2">
                  Internal Management Notes
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  disabled={selected.status === 'archived' && !isOwner}
                  placeholder="Record availability check results, quoted tariffs, or follow-up dates..."
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                />
              </div>

              {feedback && <p className="text-xs text-[#1B3328] font-medium">{feedback}</p>}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving || (selected.status === 'archived' && !isOwner)}
                  className="px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Update Enquiry'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
