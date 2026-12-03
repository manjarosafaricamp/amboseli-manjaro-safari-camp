import React, { useState } from 'react';
import { BedDouble, Check, Compass, Eye, EyeOff, Plus, Tent, Trash2 } from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { AccommodationItem, CampingRateItem, SafariPackageItem } from '../../types/cms';

type RatesSubTab = 'accommodation' | 'camping' | 'packages';

export const AdminRatesPackagesTab: React.FC = () => {
  const {
    accommodations,
    saveAccommodation,
    campingRates,
    saveCampingRate,
    deleteCampingRate,
    safariPackages,
    saveSafariPackage,
    deleteSafariPackage,
  } = useCampData();

  const [subTab, setSubTab] = useState<RatesSubTab>('accommodation');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Accommodation rate inline drafts keyed by suite ID
  const [suiteDrafts, setSuiteDrafts] = useState<
    Record<
      string,
      {
        currency: string;
        nightlyRate: string;
        priceDisplay: string;
        published: boolean;
      }
    >
  >({});
  const [savingSuiteId, setSavingSuiteId] = useState<string | null>(null);

  // Camping rate form state
  const [campEditId, setCampEditId] = useState<string | null>(null);
  const [campName, setCampName] = useState('');
  const [campIncluded, setCampIncluded] = useState('');
  const [campCurrency, setCampCurrency] = useState('USD');
  const [campNightlyRate, setCampNightlyRate] = useState('');
  const [campRateDisplay, setCampRateDisplay] = useState('');
  const [campNotes, setCampNotes] = useState('');
  const [campPublished, setCampPublished] = useState(true);
  const [savingCamp, setSavingCamp] = useState(false);

  // Safari package form state
  const [pkgEditId, setPkgEditId] = useState<string | null>(null);
  const [pkgName, setPkgName] = useState('');
  const [pkgDuration, setPkgDuration] = useState('');
  const [pkgInclusions, setPkgInclusions] = useState('');
  const [pkgCurrency, setPkgCurrency] = useState('USD');
  const [pkgRate, setPkgRate] = useState('');
  const [pkgRateDisplay, setPkgRateDisplay] = useState('');
  const [pkgNotes, setPkgNotes] = useState('');
  const [pkgPublished, setPkgPublished] = useState(true);
  const [savingPkg, setSavingPkg] = useState(false);

  const getSuiteDraft = (suite: AccommodationItem) => {
    return (
      suiteDrafts[suite.id] || {
        currency: suite.currency || 'USD',
        nightlyRate:
          typeof suite.nightlyRate === 'number' && Number.isFinite(suite.nightlyRate)
            ? String(suite.nightlyRate)
            : '',
        priceDisplay: suite.priceDisplay || '',
        published: suite.published,
      }
    );
  };

  const setSuiteDraftField = (
    suite: AccommodationItem,
    patch: Partial<{
      currency: string;
      nightlyRate: string;
      priceDisplay: string;
      published: boolean;
    }>
  ) => {
    const current = getSuiteDraft(suite);
    setSuiteDrafts((prev) => ({
      ...prev,
      [suite.id]: { ...current, ...patch },
    }));
  };

  const handleSaveSuiteRate = async (suite: AccommodationItem) => {
    setError(null);
    setNotice(null);
    const draft = getSuiteDraft(suite);
    let parsedNightly: number | null = null;
    if (draft.nightlyRate.trim() !== '') {
      const numeric = Number(draft.nightlyRate.trim());
      if (!Number.isFinite(numeric) || numeric < 0 || numeric > 10000000) {
        setError('Nightly rate must be a valid non-negative number or blank.');
        return;
      }
      parsedNightly = Math.round(numeric * 100) / 100;
    }

    setSavingSuiteId(suite.id);
    try {
      await saveAccommodation(
        {
          ...suite,
          currency: draft.currency.trim().toUpperCase().slice(0, 12) || 'USD',
          nightlyRate: parsedNightly,
          priceDisplay: draft.priceDisplay.trim(),
          published: draft.published,
        },
        suite.id
      );
      setNotice(`Updated rate for "${suite.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save accommodation rate.');
    } finally {
      setSavingSuiteId(null);
    }
  };

  const resetCampForm = () => {
    setCampEditId(null);
    setCampName('');
    setCampIncluded('');
    setCampCurrency('USD');
    setCampNightlyRate('');
    setCampRateDisplay('');
    setCampNotes('');
    setCampPublished(true);
  };

  const loadCampForEdit = (item: CampingRateItem) => {
    setCampEditId(item.id);
    setCampName(item.name);
    setCampIncluded(item.included || '');
    setCampCurrency(item.currency || 'USD');
    setCampNightlyRate(
      typeof item.nightlyRate === 'number' && Number.isFinite(item.nightlyRate)
        ? String(item.nightlyRate)
        : ''
    );
    setCampRateDisplay(item.rateDisplay || '');
    setCampNotes(item.notes || '');
    setCampPublished(item.published);
    setError(null);
    setNotice(null);
  };

  const handleCampSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (campName.trim().length < 2) {
      setError('Camping option name must be at least 2 characters.');
      return;
    }

    let parsedRate: number | null = null;
    if (campNightlyRate.trim() !== '') {
      const num = Number(campNightlyRate.trim());
      if (!Number.isFinite(num) || num < 0 || num > 10000000) {
        setError('Camping nightly rate must be a valid non-negative number.');
        return;
      }
      parsedRate = Math.round(num * 100) / 100;
    }

    const existing = campEditId ? campingRates.find((c) => c.id === campEditId) : undefined;
    setSavingCamp(true);
    try {
      await saveCampingRate(
        {
          name: campName,
          included: campIncluded,
          currency: campCurrency.trim().toUpperCase() || 'USD',
          nightlyRate: parsedRate,
          rateDisplay: campRateDisplay,
          notes: campNotes,
          published: campPublished,
          sortOrder: existing?.sortOrder ?? campingRates.length + 1,
        },
        campEditId || undefined
      );
      setNotice(campEditId ? 'Camping rate updated.' : 'Camping rate added.');
      resetCampForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save camping rate.');
    } finally {
      setSavingCamp(false);
    }
  };

  const resetPkgForm = () => {
    setPkgEditId(null);
    setPkgName('');
    setPkgDuration('');
    setPkgInclusions('');
    setPkgCurrency('USD');
    setPkgRate('');
    setPkgRateDisplay('');
    setPkgNotes('');
    setPkgPublished(true);
  };

  const loadPkgForEdit = (item: SafariPackageItem) => {
    setPkgEditId(item.id);
    setPkgName(item.name);
    setPkgDuration(item.duration);
    setPkgInclusions(item.inclusions || '');
    setPkgCurrency(item.currency || 'USD');
    setPkgRate(
      typeof item.packageRate === 'number' && Number.isFinite(item.packageRate)
        ? String(item.packageRate)
        : ''
    );
    setPkgRateDisplay(item.rateDisplay || '');
    setPkgNotes(item.notes || '');
    setPkgPublished(item.published);
    setError(null);
    setNotice(null);
  };

  const handlePkgSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (pkgName.trim().length < 2 || !pkgDuration.trim()) {
      setError('Package name and duration are required.');
      return;
    }

    let parsedRate: number | null = null;
    if (pkgRate.trim() !== '') {
      const num = Number(pkgRate.trim());
      if (!Number.isFinite(num) || num < 0 || num > 10000000) {
        setError('Package rate must be a valid non-negative number.');
        return;
      }
      parsedRate = Math.round(num * 100) / 100;
    }

    const existing = pkgEditId ? safariPackages.find((p) => p.id === pkgEditId) : undefined;
    setSavingPkg(true);
    try {
      await saveSafariPackage(
        {
          name: pkgName,
          duration: pkgDuration,
          inclusions: pkgInclusions,
          currency: pkgCurrency.trim().toUpperCase() || 'USD',
          packageRate: parsedRate,
          rateDisplay: pkgRateDisplay,
          notes: pkgNotes,
          published: pkgPublished,
          sortOrder: existing?.sortOrder ?? safariPackages.length + 1,
        },
        pkgEditId || undefined
      );
      setNotice(pkgEditId ? 'Safari package updated.' : 'Safari package added.');
      resetPkgForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save safari package.');
    } finally {
      setSavingPkg(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-3xl text-[#1B3328]">Rates &amp; Safari Packages</h2>
        <p className="text-xs text-[#6C523B] mt-1">
          Manage published accommodation tariffs, Amboseli National Park camping rates, and curated
          safari packages. Items without a numeric or display rate automatically show &ldquo;Rates on
          request&rdquo;.
        </p>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[#1D201D]/12 pb-4">
        {[
          {
            id: 'accommodation' as const,
            label: `Accommodation Rates (${accommodations.length})`,
            icon: <BedDouble className="w-3.5 h-3.5" />,
          },
          {
            id: 'camping' as const,
            label: `Camping Rates (${campingRates.length})`,
            icon: <Tent className="w-3.5 h-3.5" />,
          },
          {
            id: 'packages' as const,
            label: `Safari Packages (${safariPackages.length})`,
            icon: <Compass className="w-3.5 h-3.5" />,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSubTab(tab.id);
              setError(null);
              setNotice(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs tracking-[0.12em] uppercase cursor-pointer transition-colors ${
              subTab === tab.id
                ? 'bg-[#1B3328] text-[#F6F3EC]'
                : 'bg-white border border-[#1D201D]/12 text-[#1D201D]/75 hover:text-[#1B3328]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-xs text-red-900">
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-xs text-[#1B3328]"
        >
          {notice}
        </div>
      )}

      {/* Sub-panel 1: Accommodation Rates */}
      {subTab === 'accommodation' && (
        <div className="space-y-4">
          {accommodations.length === 0 ? (
            <div className="bg-white border border-[#1D201D]/12 p-8 text-center">
              <p className="font-serif text-2xl text-[#1B3328] mb-2">
                No accommodation suites configured yet
              </p>
              <p className="text-sm text-[#1D201D]/70">
                Create suites in the Accommodation tab first, then update their nightly rates here.
              </p>
            </div>
          ) : (
            accommodations.map((suite) => {
              const draft = getSuiteDraft(suite);
              const busy = savingSuiteId === suite.id;
              return (
                <div
                  key={suite.id}
                  className="bg-white border border-[#1D201D]/12 p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-2xl text-[#1B3328]">{suite.name}</h3>
                      {suite.subtitle && (
                        <p className="text-xs text-[#6C523B]">{suite.subtitle}</p>
                      )}
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-[#1D201D]/80 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.published}
                        onChange={(e) =>
                          setSuiteDraftField(suite, { published: e.target.checked })
                        }
                      />
                      <span>Published</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                        Currency
                      </label>
                      <input
                        type="text"
                        maxLength={12}
                        value={draft.currency}
                        onChange={(e) =>
                          setSuiteDraftField(suite, { currency: e.target.value.toUpperCase() })
                        }
                        className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                        Numeric Nightly Rate
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={draft.nightlyRate}
                        onChange={(e) =>
                          setSuiteDraftField(suite, { nightlyRate: e.target.value })
                        }
                        placeholder="Leave blank if on request"
                        className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                        Display Rate Label
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={draft.priceDisplay}
                        onChange={(e) =>
                          setSuiteDraftField(suite, { priceDisplay: e.target.value })
                        }
                        placeholder="Optional custom label"
                        className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveSuiteRate(suite)}
                      className="px-4 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{busy ? 'Saving...' : 'Save Rate'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Sub-panel 2: Camping Rates */}
      {subTab === 'camping' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleCampSubmit}
            className="lg:col-span-5 bg-white border border-[#1D201D]/12 p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#1D201D]/10">
              <h3 className="font-serif text-2xl text-[#1B3328]">
                {campEditId ? 'Edit Camping Rate' : 'Add Camping Option'}
              </h3>
              {campEditId && (
                <button
                  type="button"
                  onClick={resetCampForm}
                  className="text-xs text-[#6C523B] underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Camping Option Name *
              </label>
              <input
                type="text"
                required
                value={campName}
                onChange={(e) => setCampName(e.target.value)}
                placeholder="e.g., Own Tent Camping Pitch"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Included Details
              </label>
              <textarea
                rows={2}
                value={campIncluded}
                onChange={(e) => setCampIncluded(e.target.value)}
                placeholder="What is included with this camping option"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Nightly Rate (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={campNightlyRate}
                  onChange={(e) => setCampNightlyRate(e.target.value)}
                  placeholder="Blank = on request"
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Currency
                </label>
                <input
                  type="text"
                  maxLength={12}
                  value={campCurrency}
                  onChange={(e) => setCampCurrency(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Display Rate Label (Optional)
              </label>
              <input
                type="text"
                maxLength={120}
                value={campRateDisplay}
                onChange={(e) => setCampRateDisplay(e.target.value)}
                placeholder="e.g., KES 3,500 per person / night"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                maxLength={500}
                value={campNotes}
                onChange={(e) => setCampNotes(e.target.value)}
                placeholder="Seasonal or park fee note"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={campPublished}
                onChange={(e) => setCampPublished(e.target.checked)}
              />
              <span>Published on Website</span>
            </label>

            <button
              type="submit"
              disabled={savingCamp}
              className="w-full py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>
                {savingCamp
                  ? 'Saving...'
                  : campEditId
                  ? 'Update Camping Rate'
                  : 'Save Camping Rate'}
              </span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {campingRates.length === 0 ? (
              <div className="bg-white border border-[#1D201D]/12 p-8 text-center">
                <p className="font-serif text-2xl text-[#1B3328] mb-1">
                  No camping rates added yet
                </p>
                <p className="text-sm text-[#1D201D]/70">
                  Add camping options on the left when ready to publish official tariffs.
                </p>
              </div>
            ) : (
              campingRates.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-[#1D201D]/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C523B]">
                      <span>{item.published ? 'Published' : 'Draft'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-[#1B3328] tabular-nums">
                        {item.rateDisplay ||
                          (typeof item.nightlyRate === 'number'
                            ? `${item.currency || 'USD'} ${item.nightlyRate.toLocaleString()} / night`
                            : 'Rates on request')}
                      </span>
                    </div>
                    <h4 className="font-serif text-xl text-[#1B3328]">{item.name}</h4>
                    {item.included && (
                      <p className="text-xs text-[#1D201D]/75">{item.included}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void saveCampingRate({ ...item, published: !item.published }, item.id)
                      }
                      title={item.published ? 'Unpublish' : 'Publish'}
                      className="p-2 border border-[#1D201D]/15 hover:border-[#1B3328] cursor-pointer"
                    >
                      {item.published ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => loadCampForEdit(item)}
                      className="px-3 py-2 border border-[#1D201D]/15 text-xs uppercase tracking-wider hover:border-[#1B3328] cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteCampingRate(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="p-2 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Sub-panel 3: Safari Packages */}
      {subTab === 'packages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handlePkgSubmit}
            className="lg:col-span-5 bg-white border border-[#1D201D]/12 p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#1D201D]/10">
              <h3 className="font-serif text-2xl text-[#1B3328]">
                {pkgEditId ? 'Edit Safari Package' : 'Add Safari Package'}
              </h3>
              {pkgEditId && (
                <button
                  type="button"
                  onClick={resetPkgForm}
                  className="text-xs text-[#6C523B] underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Package Name *
              </label>
              <input
                type="text"
                required
                value={pkgName}
                onChange={(e) => setPkgName(e.target.value)}
                placeholder="e.g., 3-Day Amboseli Elephant Trail"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Duration *
              </label>
              <input
                type="text"
                required
                value={pkgDuration}
                onChange={(e) => setPkgDuration(e.target.value)}
                placeholder="e.g., 3 Days / 2 Nights"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Inclusions
              </label>
              <textarea
                rows={3}
                value={pkgInclusions}
                onChange={(e) => setPkgInclusions(e.target.value)}
                placeholder="Game drives, full-board camp meals, viewing deck access..."
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Package Rate (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={pkgRate}
                  onChange={(e) => setPkgRate(e.target.value)}
                  placeholder="Blank = on request"
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Currency
                </label>
                <input
                  type="text"
                  maxLength={12}
                  value={pkgCurrency}
                  onChange={(e) => setPkgCurrency(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Display Rate Label (Optional)
              </label>
              <input
                type="text"
                maxLength={120}
                value={pkgRateDisplay}
                onChange={(e) => setPkgRateDisplay(e.target.value)}
                placeholder="e.g., USD 540 per guest"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                maxLength={500}
                value={pkgNotes}
                onChange={(e) => setPkgNotes(e.target.value)}
                placeholder="Optional seasonal or park-fee note"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={pkgPublished}
                onChange={(e) => setPkgPublished(e.target.checked)}
              />
              <span>Published on Website</span>
            </label>

            <button
              type="submit"
              disabled={savingPkg}
              className="w-full py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>
                {savingPkg
                  ? 'Saving...'
                  : pkgEditId
                  ? 'Update Package'
                  : 'Save Safari Package'}
              </span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {safariPackages.length === 0 ? (
              <div className="bg-white border border-[#1D201D]/12 p-8 text-center">
                <p className="font-serif text-2xl text-[#1B3328] mb-1">
                  No safari packages added yet
                </p>
                <p className="text-sm text-[#1D201D]/70">
                  Add packages on the left when ready to publish curated safari offers.
                </p>
              </div>
            ) : (
              safariPackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="bg-white border border-[#1D201D]/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C523B]">
                      <span>{pkg.published ? 'Published' : 'Draft'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{pkg.duration}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-[#1B3328] tabular-nums">
                        {pkg.rateDisplay ||
                          (typeof pkg.packageRate === 'number'
                            ? `${pkg.currency || 'USD'} ${pkg.packageRate.toLocaleString()}`
                            : 'Rates on request')}
                      </span>
                    </div>
                    <h4 className="font-serif text-xl text-[#1B3328]">{pkg.name}</h4>
                    {pkg.inclusions && (
                      <p className="text-xs text-[#1D201D]/75 line-clamp-2">{pkg.inclusions}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void saveSafariPackage({ ...pkg, published: !pkg.published }, pkg.id)
                      }
                      title={pkg.published ? 'Unpublish' : 'Publish'}
                      className="p-2 border border-[#1D201D]/15 hover:border-[#1B3328] cursor-pointer"
                    >
                      {pkg.published ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => loadPkgForEdit(pkg)}
                      className="px-3 py-2 border border-[#1D201D]/15 text-xs uppercase tracking-wider hover:border-[#1B3328] cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSafariPackage(pkg.id)}
                      aria-label={`Delete ${pkg.name}`}
                      className="p-2 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
