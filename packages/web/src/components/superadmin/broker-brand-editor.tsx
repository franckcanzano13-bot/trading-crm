'use client';
/**
 * Post-creation editors for the broker → brand hierarchy (29/12/2026).
 *
 * Three modals shown from the Brokers tab:
 *   - EditBrokerModal     — change broker name, admin_domain, admin_ip_allowlist
 *   - AddBrandModal       — attach a new brand (tenant) under an existing broker
 *   - EditBrandModal      — change a brand's name, exec_mode, colour, logo, active
 *
 * The create flow lives in broker-wizard.tsx. These modals cover everything
 * that comes after: the operator never has to hit the API by hand once the
 * broker is in prod.
 *
 * Each outer wrapper only renders the inner form when a target is set and
 * keys it on target.id, so the inner useState initialisers run on every
 * open — no useEffect prefill, no setState-in-effect warnings.
 */
import { useState } from 'react';
import { tr } from '@/lib/tr';
import { superAdminApi } from '@/lib/api';

const PRIMARY_PRESETS = ['#FF640A', '#2563EB', '#059669', '#DC2626', '#7C3AED', '#0891B2'];
type ExecMode = 'A_BOOK' | 'B_BOOK' | 'B_BOOK_DEALER';
type ApiError = { message?: string };

function errMsg(e: unknown, fallback: string): string {
  if (e && typeof e === 'object' && 'message' in e) {
    const m = (e as ApiError).message;
    if (typeof m === 'string' && m) return m;
  }
  return fallback;
}

// ─────────────────────────────────────────────────────────────────────────
// Edit broker
// ─────────────────────────────────────────────────────────────────────────

export type BrokerForEdit = {
  id: string;
  name: string;
  slug: string;
  admin_domain: string;
  admin_ip_allowlist: string;
};

export function EditBrokerModal({
  token, broker, onClose, onSaved,
}: {
  token: string;
  broker: BrokerForEdit | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  if (!broker) return null;
  return <EditBrokerForm key={broker.id} token={token} broker={broker} onClose={onClose} onSaved={onSaved} />;
}

function EditBrokerForm({
  token, broker, onClose, onSaved,
}: {
  token: string;
  broker: BrokerForEdit;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(broker.name);
  const [adminDomain, setAdminDomain] = useState(broker.admin_domain || '');
  const [adminAllowlist, setAdminAllowlist] = useState(broker.admin_ip_allowlist || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!name.trim()) { setError(tr('Name is required')); return; }
    setSaving(true);
    setError('');
    try {
      await superAdminApi.updateBroker(token, broker.id, {
        name: name.trim(),
        admin_domain: adminDomain.trim() || undefined,
        admin_ip_allowlist: adminAllowlist.trim(),
      });
      onSaved();
      onClose();
    } catch (e: unknown) {
      setError(errMsg(e, tr('Failed to update broker')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => !saving && onClose()}>
      <div className="bg-card border border-border rounded-xl shadow-2xl max-w-lg w-full p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold text-foreground mb-1">{tr('Edit broker')}</h3>
        <p className="text-xs text-muted-foreground mb-4">{tr('Slug')}: <code className="bg-secondary/60 px-1.5 py-0.5 rounded">{broker.slug}</code> · {tr('slug is immutable')}</p>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Name')}</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} disabled={saving}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-orange-500 disabled:opacity-50" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Admin domain')}</label>
            <input type="text" value={adminDomain} onChange={(e) => setAdminDomain(e.target.value)} disabled={saving}
              placeholder="crm.alphafx.com"
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-orange-500 disabled:opacity-50 font-mono" />
            <p className="text-[10px] text-muted-foreground mt-1">{tr('Host where this broker\u2019s admins sign in. Changing it re-routes every admin login.')}</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Admin IP allowlist (CSV CIDRs)')}</label>
            <input type="text" value={adminAllowlist} onChange={(e) => setAdminAllowlist(e.target.value)} disabled={saving}
              placeholder="203.0.113.0/24,198.51.100.42"
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-orange-500 disabled:opacity-50 font-mono" />
            <p className="text-[10px] text-muted-foreground mt-1">{tr('Empty = any IP. Validated as a comma-separated list of IPv4 CIDRs.')}</p>
          </div>
        </div>

        {error && <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">{error}</div>}

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} disabled={saving} className="flex-1 px-4 py-2 rounded-lg border border-border text-sm text-foreground hover:bg-secondary/50 transition disabled:opacity-50">{tr('Cancel')}</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 px-4 py-2 rounded-lg bg-orange-600 text-white text-sm font-medium hover:bg-orange-700 transition disabled:opacity-40">
            {saving ? tr('Saving\u2026') : tr('Save')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Add brand to existing broker
// ─────────────────────────────────────────────────────────────────────────

export function AddBrandModal({
  token, broker, onClose, onCreated,
}: {
  token: string;
  broker: { id: string; name: string } | null;
  onClose: () => void;
  onCreated: (brand: { id: string; name: string; domain: string }) => void;
}) {
  if (!broker) return null;
  return <AddBrandForm key={broker.id} token={token} broker={broker} onClose={onClose} onCreated={onCreated} />;
}

function AddBrandForm({
  token, broker, onClose, onCreated,
}: {
  token: string;
  broker: { id: string; name: string };
  onClose: () => void;
  onCreated: (brand: { id: string; name: string; domain: string }) => void;
}) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [domain, setDomain] = useState('');
  const [execMode, setExecMode] = useState<ExecMode>('B_BOOK');
  const [primaryColor, setPrimaryColor] = useState(PRIMARY_PRESETS[0]);
  const [logoUrl, setLogoUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!name.trim()) { setError(tr('Name is required')); return; }
    if (!slug.trim()) { setError(tr('Slug is required')); return; }
    if (!domain.trim()) { setError(tr('Domain is required')); return; }
    setSaving(true);
    setError('');
    try {
      const res = await superAdminApi.createTenant(token, {
        name: name.trim(),
        slug: slug.trim(),
        domain: domain.replace(/^https?:\/\//, '').replace(/\/$/, '').trim(),
        execution_mode: execMode,
        primary_color: primaryColor,
        logo_url: logoUrl.trim() || undefined,
        broker_id: broker.id,
      }) as { data?: { id: string }; id?: string };
      const newId = res.data?.id ?? res.id ?? '';
      onCreated({ id: newId, name: name.trim(), domain: domain.trim() });
      onClose();
    } catch (e: unknown) {
      setError(errMsg(e, tr('Failed to create brand')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => !saving && onClose()}>
      <div className="bg-card border border-border rounded-xl shadow-2xl max-w-lg w-full p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold text-foreground mb-1">{tr('Add brand')}</h3>
        <p className="text-xs text-muted-foreground mb-4">{tr('Under broker')}: <strong className="text-foreground">{broker.name}</strong></p>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Brand name')}</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} disabled={saving}
                placeholder="AlphaFX EU"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-orange-500 disabled:opacity-50" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Slug')}</label>
              <input type="text" value={slug} onChange={(e) => setSlug(e.target.value)} disabled={saving}
                placeholder="alphafx_eu"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-orange-500 disabled:opacity-50 font-mono" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Trader domain')}</label>
            <input type="text" value={domain} onChange={(e) => setDomain(e.target.value)} disabled={saving}
              placeholder="alphafx.eu"
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-orange-500 disabled:opacity-50 font-mono" />
            <p className="text-[10px] text-muted-foreground mt-1">{tr('Public host where this brand\u2019s traders sign in.')}</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Execution mode')}</label>
            <select value={execMode} onChange={(e) => setExecMode(e.target.value as ExecMode)} disabled={saving}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-orange-500 disabled:opacity-50">
              <option value="A_BOOK">A_BOOK</option>
              <option value="B_BOOK">B_BOOK</option>
              <option value="B_BOOK_DEALER">B_BOOK_DEALER</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Primary colour')}</label>
            <div className="flex items-center gap-2">
              <div className="flex gap-1">
                {PRIMARY_PRESETS.map((c) => (
                  <button key={c} type="button" onClick={() => setPrimaryColor(c)} disabled={saving}
                    className={`w-7 h-7 rounded-full border-2 transition ${primaryColor === c ? 'border-foreground' : 'border-transparent'}`}
                    style={{ backgroundColor: c }} aria-label={c} />
                ))}
              </div>
              <input type="text" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} disabled={saving}
                className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-orange-500 disabled:opacity-50 font-mono" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Logo URL (optional)')}</label>
            <input type="text" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} disabled={saving}
              placeholder="https://cdn.example.com/logo.svg"
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-orange-500 disabled:opacity-50 font-mono" />
          </div>
        </div>

        {error && <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">{error}</div>}

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} disabled={saving} className="flex-1 px-4 py-2 rounded-lg border border-border text-sm text-foreground hover:bg-secondary/50 transition disabled:opacity-50">{tr('Cancel')}</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 px-4 py-2 rounded-lg bg-orange-600 text-white text-sm font-medium hover:bg-orange-700 transition disabled:opacity-40">
            {saving ? tr('Creating\u2026') : tr('Create brand')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Edit existing brand
// ─────────────────────────────────────────────────────────────────────────

export type BrandForEdit = {
  id: string;
  name: string;
  slug: string;
  domain: string;
  execution_mode: string;
  is_active: boolean;
};

export function EditBrandModal({
  token, brand, onClose, onSaved,
}: {
  token: string;
  brand: BrandForEdit | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  if (!brand) return null;
  return <EditBrandForm key={brand.id} token={token} brand={brand} onClose={onClose} onSaved={onSaved} />;
}

function EditBrandForm({
  token, brand, onClose, onSaved,
}: {
  token: string;
  brand: BrandForEdit;
  onClose: () => void;
  onSaved: () => void;
}) {
  const initialMode: ExecMode = (['A_BOOK', 'B_BOOK', 'B_BOOK_DEALER'] as const).includes(brand.execution_mode as ExecMode)
    ? brand.execution_mode as ExecMode
    : 'B_BOOK';
  const [name, setName] = useState(brand.name);
  const [execMode, setExecMode] = useState<ExecMode>(initialMode);
  const [primaryColor, setPrimaryColor] = useState(PRIMARY_PRESETS[0]);
  const [logoUrl, setLogoUrl] = useState('');
  const [isActive, setIsActive] = useState(brand.is_active);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!name.trim()) { setError(tr('Name is required')); return; }
    setSaving(true);
    setError('');
    try {
      await superAdminApi.updateTenant(token, brand.id, {
        name: name.trim(),
        execution_mode: execMode,
        is_active: isActive,
        primary_color: primaryColor,
        logo_url: logoUrl.trim(),
      });
      onSaved();
      onClose();
    } catch (e: unknown) {
      setError(errMsg(e, tr('Failed to update brand')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => !saving && onClose()}>
      <div className="bg-card border border-border rounded-xl shadow-2xl max-w-lg w-full p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold text-foreground mb-1">{tr('Edit brand')}</h3>
        <p className="text-xs text-muted-foreground mb-4">
          {tr('Slug')}: <code className="bg-secondary/60 px-1.5 py-0.5 rounded">{brand.slug}</code> · {tr('Domain')}: <code className="bg-secondary/60 px-1.5 py-0.5 rounded">{brand.domain}</code>
        </p>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Brand name')}</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} disabled={saving}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-orange-500 disabled:opacity-50" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Execution mode')}</label>
            <select value={execMode} onChange={(e) => setExecMode(e.target.value as ExecMode)} disabled={saving}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-orange-500 disabled:opacity-50">
              <option value="A_BOOK">A_BOOK</option>
              <option value="B_BOOK">B_BOOK</option>
              <option value="B_BOOK_DEALER">B_BOOK_DEALER</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Primary colour')}</label>
            <div className="flex items-center gap-2">
              <div className="flex gap-1">
                {PRIMARY_PRESETS.map((c) => (
                  <button key={c} type="button" onClick={() => setPrimaryColor(c)} disabled={saving}
                    className={`w-7 h-7 rounded-full border-2 transition ${primaryColor === c ? 'border-foreground' : 'border-transparent'}`}
                    style={{ backgroundColor: c }} aria-label={c} />
                ))}
              </div>
              <input type="text" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} disabled={saving}
                className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-orange-500 disabled:opacity-50 font-mono" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{tr('Logo URL')}</label>
            <input type="text" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} disabled={saving}
              placeholder={tr('Empty = keep current')}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-orange-500 disabled:opacity-50 font-mono" />
          </div>
          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} disabled={saving}
              className="w-4 h-4 rounded border-border" />
            {tr('Active')}
          </label>
        </div>

        {error && <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">{error}</div>}

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} disabled={saving} className="flex-1 px-4 py-2 rounded-lg border border-border text-sm text-foreground hover:bg-secondary/50 transition disabled:opacity-50">{tr('Cancel')}</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 px-4 py-2 rounded-lg bg-orange-600 text-white text-sm font-medium hover:bg-orange-700 transition disabled:opacity-40">
            {saving ? tr('Saving\u2026') : tr('Save')}
          </button>
        </div>
      </div>
    </div>
  );
}
