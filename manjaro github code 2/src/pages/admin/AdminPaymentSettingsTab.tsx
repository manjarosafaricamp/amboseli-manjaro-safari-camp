import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Save, Search, Shield, Trash2 } from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import {
  fetchAdminPaymentSettings,
  fetchAdminReservations,
  saveAdminPaymentSettings,
} from '../../lib/reservationClient';
import {
  AdditionalChargeConfig,
  ChargeCalculationType,
  PaymentMethodConfig,
  PaymentMethodType,
  PaymentSettingsConfig,
  ReservationAuditEntry,
  ReservationRecord,
} from '../../types/cms';

const CHARGE_TYPE_LABELS: Record<ChargeCalculationType, string> = {
  per_stay: 'Flat per stay',
  per_night: 'Per night',
  per_guest: 'Per guest',
  per_guest_per_night: 'Per guest / night',
};

export const AdminPaymentSettingsTab: React.FC = () => {
  const { user, isOwner } = useCampData();

  const [settings, setSettings] = useState<PaymentSettingsConfig | null>(null);
  const [currenciesText, setCurrenciesText] = useState('USD, KES');
  const [newChargeLabel, setNewChargeLabel] = useState('');
  const [newChargeAmount, setNewChargeAmount] = useState('');
  const [newChargeType, setNewChargeType] = useState<ChargeCalculationType>('per_stay');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Payment Records & Audit History search
  const [txSearch, setTxSearch] = useState('');
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<ReservationAuditEntry[]>([]);

  const loadData = useCallback(async () => {
    if (!user || !isOwner) return;
    setLoading(true);
    setError(null);
    try {
      const [cfg, list] = await Promise.all([
        fetchAdminPaymentSettings(user),
        fetchAdminReservations(user, {}),
      ]);
      setSettings(cfg);
      setCurrenciesText((cfg.supportedCurrencies || [cfg.defaultCurrency]).join(', '));
      setReservations(list.reservations);
      setAuditLogs(list.auditLogs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load payment settings.');
    } finally {
      setLoading(false);
    }
  }, [user, isOwner]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateMethod = (methodId: string, patch: Partial<PaymentMethodConfig>) => {
    setSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        methods: prev.methods.map((m) => (m.id === methodId ? { ...m, ...patch } : m)),
      };
    });
  };

  const handleAddOtherMethod = () => {
    setSettings((prev) => {
      if (!prev || prev.methods.length >= 12) return prev;
      const newMethod: PaymentMethodConfig = {
        id: `other_${Date.now()}`,
        type: 'other' as PaymentMethodType,
        label: 'Administrator-Approved Method',
        enabled: false,
        instructions: '',
        accountDetails: '',
        referenceRules: 'Quote reservation reference',
        requireTransactionRef: true,
      };
      return {
        ...prev,
        methods: [...prev.methods, newMethod],
      };
    });
  };

  const handleRemoveMethod = (id: string) => {
    setSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        methods: prev.methods.filter((m) => m.id !== id),
      };
    });
  };

  const handleAddGlobalCharge = () => {
    setError(null);
    const label = newChargeLabel.trim();
    const amount = Number(newChargeAmount);
    if (!label) {
      setError('Enter a charge label before adding a global charge.');
      return;
    }
    if (!Number.isFinite(amount) || amount < 0) {
      setError('Enter a valid non-negative global charge amount.');
      return;
    }
    setSettings((prev) => {
      if (!prev || prev.globalCharges.length >= 10) return prev;
      const nextCharge: AdditionalChargeConfig = {
        id: `global_chg_${Date.now()}`,
        label: label.slice(0, 120),
        amount: Math.round(amount * 100) / 100,
        chargeType: newChargeType,
      };
      return {
        ...prev,
        globalCharges: [...prev.globalCharges, nextCharge],
      };
    });
    setNewChargeLabel('');
    setNewChargeAmount('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !settings) return;
    setError(null);
    setNotice(null);

    const parsedCurrencies = currenciesText
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length >= 3 && s.length <= 12);

    const payload: PaymentSettingsConfig = {
      ...settings,
      defaultCurrency: settings.defaultCurrency.trim().toUpperCase() || 'USD',
      supportedCurrencies:
        parsedCurrencies.length > 0 ? parsedCurrencies.slice(0, 12) : [settings.defaultCurrency],
      paymentHoldMinutes: Math.max(
        5,
        Math.min(1440, Math.floor(Number(settings.paymentHoldMinutes) || 45))
      ),
      verificationDeadlineHours: Math.max(
        1,
        Math.min(168, Math.floor(Number(settings.verificationDeadlineHours) || 24))
      ),
    };

    // Guardrail: cannot enable card method without authorized gateway confirmation
    for (const m of payload.methods) {
      if (m.type === 'card' && m.enabled && !m.gatewayConfigured) {
        setError(
          'Card payment can only be enabled once an authorized server payment gateway is configured.'
        );
        return;
      }
      if (m.enabled && !m.accountDetails.trim() && !m.instructions.trim()) {
        setError(`Enter official account details or instructions before enabling "${m.label}".`);
        return;
      }
    }

    setSaving(true);
    try {
      const saved = await saveAdminPaymentSettings(user, payload);
      setSettings(saved);
      setCurrenciesText(saved.supportedCurrencies.join(', '));
      setNotice('Payment settings saved and synchronized for public reservations.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save payment settings.');
    } finally {
      setSaving(false);
    }
  };

  const filteredPayments = useMemo(() => {
    const withPayment = reservations.filter(
      (r) => r.paymentSubmittedAt || r.transactionReference
    );
    const q = txSearch.trim().toLowerCase();
    if (!q) return withPayment;
    return withPayment.filter(
      (r) =>
        (r.transactionReference || '').toLowerCase().includes(q) ||
        r.reservationReference.toLowerCase().includes(q) ||
        (r.confirmationReference || '').toLowerCase().includes(q) ||
        r.guestName.toLowerCase().includes(q)
    );
  }, [reservations, txSearch]);

  if (!isOwner) {
    return (
      <div className="bg-white border border-[#1D201D]/12 p-8 text-sm text-[#1D201D]/75">
        Only camp owners may modify official payment instructions, accepted currencies, hold
        deadlines, or camp-wide reservation charges.
      </div>
    );
  }

  if (loading || !settings) {
    return (
      <div className="bg-white border border-[#1D201D]/12 p-8 text-xs uppercase tracking-widest text-[#6C523B]">
        Loading payment settings...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSave}
        className="bg-white border border-[#1D201D]/15 p-6 md:p-8 space-y-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1D201D]/10">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#6C523B] mb-1">
              Owner Financial Configuration
            </p>
            <h2 className="font-serif text-3xl text-[#1B3328]">
              Payment Methods, Deadlines &amp; Global Charges
            </h2>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#11211A] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Payment Settings'}</span>
          </button>
        </div>

        {error && (
          <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-red-900 text-xs">
            {error}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-[#1B3328] text-xs font-medium"
          >
            {notice}
          </div>
        )}

        {/* Currency & Hold Windows */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Default Currency
            </label>
            <input
              type="text"
              value={settings.defaultCurrency}
              onChange={(e) =>
                setSettings({ ...settings, defaultCurrency: e.target.value.toUpperCase() })
              }
              maxLength={12}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono uppercase"
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Supported Currencies (CSV)
            </label>
            <input
              type="text"
              value={currenciesText}
              onChange={(e) => setCurrenciesText(e.target.value.toUpperCase())}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono uppercase"
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Payment Hold Window (Mins)
            </label>
            <input
              type="number"
              min={5}
              max={1440}
              value={settings.paymentHoldMinutes}
              onChange={(e) =>
                setSettings({ ...settings, paymentHoldMinutes: Number(e.target.value) })
              }
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Verification Target (Hours)
            </label>
            <input
              type="number"
              min={1}
              max={168}
              value={settings.verificationDeadlineHours}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  verificationDeadlineHours: Number(e.target.value),
                })
              }
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        {/* Global Camp-Wide Additional Charges */}
        <div className="p-5 bg-[#FAF8F3] border border-[#1D201D]/12 space-y-4">
          <div>
            <h3 className="font-serif text-xl text-[#1B3328]">
              Camp-Wide Additional Charges (Optional)
            </h3>
            <p className="text-xs text-[#1D201D]/70 mt-0.5">
              Applied automatically on top of suite rates and suite-specific fees (for example,
              conservation levies or park transfer charges). Leave empty if none apply.
            </p>
          </div>

          {settings.globalCharges.length > 0 && (
            <ul className="space-y-2">
              {settings.globalCharges.map((chg) => (
                <li
                  key={chg.id}
                  className="flex items-center justify-between gap-4 bg-white border border-[#1D201D]/10 px-3.5 py-2 text-xs"
                >
                  <div>
                    <span className="font-medium text-[#1B3328]">{chg.label}</span>
                    <span className="ml-3 font-mono tabular-nums text-[#6C523B]">
                      {settings.defaultCurrency} {chg.amount.toLocaleString()} (
                      {CHARGE_TYPE_LABELS[chg.chargeType]})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        globalCharges: settings.globalCharges.filter((c) => c.id !== chg.id),
                      })
                    }
                    className="text-red-700 hover:text-red-900 p-1 cursor-pointer"
                    aria-label={`Remove ${chg.label}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              value={newChargeLabel}
              onChange={(e) => setNewChargeLabel(e.target.value)}
              placeholder="Charge label"
              className="px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
            />
            <input
              type="number"
              min={0}
              step="0.01"
              value={newChargeAmount}
              onChange={(e) => setNewChargeAmount(e.target.value)}
              placeholder="Amount"
              className="px-3 py-2 bg-white border border-[#1D201D]/15 text-xs font-mono tabular-nums"
            />
            <select
              value={newChargeType}
              onChange={(e) => setNewChargeType(e.target.value as ChargeCalculationType)}
              className="px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
            >
              <option value="per_stay">Flat per stay</option>
              <option value="per_night">Per night</option>
              <option value="per_guest">Per guest</option>
              <option value="per_guest_per_night">Per guest / night</option>
            </select>
            <button
              type="button"
              onClick={handleAddGlobalCharge}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-[#1B3328] text-xs uppercase tracking-wider text-[#1B3328] hover:bg-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Charge</span>
            </button>
          </div>
        </div>

        {/* Configurable Payment Methods */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-serif text-2xl text-[#1B3328]">Payment Methods</h3>
              <p className="text-xs text-[#1D201D]/70 mt-0.5">
                Configure only genuine camp payment channels verified by management. Leave gateway
                secrets strictly in server environment variables.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddOtherMethod}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#1B3328]/35 text-xs uppercase tracking-wider text-[#1B3328] hover:bg-[#FAF8F3] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Approved Method</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {settings.methods.map((method) => (
              <div
                key={method.id}
                className={`border p-5 space-y-4 ${
                  method.enabled
                    ? 'bg-[#FAF8F3] border-[#1B3328]/40'
                    : 'bg-white border-[#1D201D]/12'
                }`}
              >
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#1D201D]/10">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 bg-[#EFEAE0] text-[#6C523B]">
                      {method.type.replace('_', ' ')}
                    </span>
                    <input
                      type="text"
                      value={method.label}
                      onChange={(e) => updateMethod(method.id, { label: e.target.value })}
                      className="font-serif text-xl text-[#1B3328] bg-transparent border-b border-transparent focus:border-[#1B3328] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={method.enabled}
                        onChange={(e) => updateMethod(method.id, { enabled: e.target.checked })}
                      />
                      <span>{method.enabled ? 'Enabled' : 'Disabled'}</span>
                    </label>
                    {method.type === 'other' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMethod(method.id)}
                        className="text-red-700 hover:text-red-900 p-1 cursor-pointer"
                        aria-label={`Delete ${method.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {method.type === 'card' && (
                  <label className="flex items-center gap-2 text-xs text-[#6C523B] bg-white p-2.5 border border-[#1D201D]/10">
                    <input
                      type="checkbox"
                      checked={Boolean(method.gatewayConfigured)}
                      onChange={(e) =>
                        updateMethod(method.id, {
                          gatewayConfigured: e.target.checked,
                          enabled: e.target.checked ? method.enabled : false,
                        })
                      }
                    />
                    <span>
                      Authorized payment gateway is configured on the server (required before
                      enabling card payments)
                    </span>
                  </label>
                )}

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                    Account / Paybill / Transfer Details
                  </label>
                  <textarea
                    rows={2}
                    value={method.accountDetails}
                    onChange={(e) => updateMethod(method.id, { accountDetails: e.target.value })}
                    placeholder="Official camp account details entered by management"
                    className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                    Guest Payment Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={method.instructions}
                    onChange={(e) => updateMethod(method.id, { instructions: e.target.value })}
                    placeholder="Step-by-step instructions shown after the guest clicks RESERVE"
                    className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                    Reference Formatting Rules
                  </label>
                  <input
                    type="text"
                    value={method.referenceRules}
                    onChange={(e) => updateMethod(method.id, { referenceRules: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </form>

      {/* Searchable Payment Records & Full Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-[#1D201D]/15 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1D201D]/10">
            <h3 className="font-serif text-2xl text-[#1B3328]">Payment Records Search</h3>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6C523B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Transaction ref, reservation ref, guest..."
                className="pl-8 pr-3 py-1.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs w-64"
              />
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <p className="text-xs text-[#1D201D]/65 py-6 text-center">
              No submitted payment records match your search.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {filteredPayments.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3 bg-[#FAF8F3] border border-[#1D201D]/10 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="font-semibold text-[#1B3328]">
                      Tx: {rec.transactionReference || '—'}
                    </span>
                    <span className="text-[#6C523B]">{rec.paymentStatus}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      {rec.guestName} · {rec.reservationReference}
                    </span>
                    <span className="font-mono tabular-nums">
                      {rec.currency} {(rec.reportedAmountPaid ?? rec.totalAmount).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#1D201D]/65">
                    {rec.paymentMethodLabel}
                    {rec.verifiedByEmail ? ` · Verified by ${rec.verifiedByEmail}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-[#1D201D]/15 p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#1D201D]/10">
            <Shield className="w-4 h-4 text-[#6C523B]" />
            <h3 className="font-serif text-2xl text-[#1B3328]">Verification &amp; Stay Audit Log</h3>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-xs text-[#1D201D]/65 py-6 text-center">
              No reservation or verification audit activity recorded yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {auditLogs.slice(0, 60).map((entry) => (
                <div
                  key={entry.id}
                  className="p-2.5 bg-[#F6F3EC] border border-[#1D201D]/10 text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#6C523B]">
                    <span>
                      {entry.action}
                      {entry.reservationReference ? ` · ${entry.reservationReference}` : ''}
                    </span>
                    <span className="tabular-nums">
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[#1D201D]/85">{entry.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* External Camp Software Integration Architecture Reference */}
      <div className="bg-[#11211A] text-[#E8E1D3] border border-[#C5A267]/25 p-6 md:p-8 space-y-3">
        <p className="text-xs uppercase tracking-[0.2em] text-[#C5A267]">
          External Camp PMS / Integration Architecture
        </p>
        <h3 className="font-serif text-2xl text-[#F6F3EC]">
          Protected Integration Endpoints (Server Key Optional Until Activated)
        </h3>
        <p className="text-xs text-[#E8E1D3]/80 max-w-3xl leading-relaxed">
          Camp PMS / check-in software integrates via server-authenticated endpoints using{' '}
          <code className="text-[#C5A267]">CAMP_INTEGRATION_API_KEY</code> (set in server
          environment variables) passed via <code className="text-[#C5A267]">X-Camp-Api-Key</code>{' '}
          or <code className="text-[#C5A267]">Authorization: Bearer</code>. Check-in is strictly
          enforced only when <code className="text-[#C5A267]">paymentStatus == Payment Verified</code>{' '}
          and <code className="text-[#C5A267]">reservationStatus == Confirmed</code>.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono pt-1">
          <div className="bg-[#1B3328] px-3 py-2 border border-[#C5A267]/20">
            GET /api/integrations/availability
          </div>
          <div className="bg-[#1B3328] px-3 py-2 border border-[#C5A267]/20">
            GET /api/integrations/reservations/:reference
          </div>
          <div className="bg-[#1B3328] px-3 py-2 border border-[#C5A267]/20">
            POST /api/integrations/reservations/:reference/check-in
          </div>
          <div className="bg-[#1B3328] px-3 py-2 border border-[#C5A267]/20">
            POST /api/integrations/reservations/:reference/check-out
          </div>
        </div>
      </div>
    </div>
  );
};
