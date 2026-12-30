'use client';
/**
 * SuperAdmin → Broker wizard (24/12/2026).
 *
 * Creates a broker end-to-end in one flow:
 *   1. Broker details      — name, execution mode, plan
 *   2. Admin account       — name, email, password (shared across brands)
 *   3. Brands               — one or more, each with its own custom domain,
 *                             colour and logo (never a *.tradexlabel.com subdomain)
 *   4. Review              — final check
 *   5. Done                — list of the per-brand URLs to hand over
 *
 * The brand concept is backed by the existing `tenants` table: each brand in
 * the wizard creates one tenant row with a shared admin email. When we later
 * introduce a proper `brokers` parent table (see
 * docs/BROKER-BRAND-ARCHITECTURE.md), this wizard will group them under the
 * same broker_id — no UI change required at that point.
 */
import { useState } from 'react';
import { tr } from '@/lib/tr';
import { superAdminApi } from '@/lib/api';

type Step = 1 | 2 | 3 | 4 | 5;

interface Brand {
  key: string;
  name: string;
  domain: string;
  slug: string;
  primary_color: string;
  logo_url: string;
}

interface CreatedBrand {
  name: string;
  domain: string;
  slug: string;
  tenant_id: string;
}

const PRIMARY_PRESETS = ['#FF640A', '#2563eb', '#059669', '#dc2626', '#9333ea', '#0ea5e9'];
const EXECUTION_MODES: Array<{ value: string; label: string; detail: string }> = [
  { value: 'B_BOOK', label: 'B-Book', detail: 'Broker is the counterparty, no dealer intervention.' },
  { value: 'A_BOOK', label: 'A-Book / STP', detail: 'Orders routed to a liquidity provider.' },
  { value: 'B_BOOK_DEALER', label: 'B-Book + Dealer Desk', detail: 'Counterparty with dealing-desk intervention (isolated plugin).' },
];

function slugify(s: string) {
  return s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

function newBrand(name = '', color = PRIMARY_PRESETS[0]): Brand {
  return { key: Math.random().toString(36).slice(2, 10), name, domain: '', slug: slugify(name), primary_color: color, logo_url: '' };
}

export function BrokerWizard({ token, plans, onDone }: {
  token: string;
  plans: Array<{ id: string; name: string; price_cents: number; max_users: number; max_instruments: number }>;
  onDone: () => void;
}) {
  const [step, setStep] = useState<Step>(1);
  const [broker, setBroker] = useState({ name: '', execution_mode: 'B_BOOK', plan_id: '', trial: true, admin_domain: '', admin_ip_allowlist: '' });
  const [admin, setAdmin] = useState({ name: '', email: '', password: '' });
  const [brands, setBrands] = useState<Brand[]>([newBrand()]);
  const [creating, setCreating] = useState(false);
  const [progress, setProgress] = useState('');
  const [createdBrands, setCreatedBrands] = useState<CreatedBrand[]>([]);
  const [createdAdminDomain, setCreatedAdminDomain] = useState('');
  const [error, setError] = useState('');

  const step1Valid = broker.name.trim().length >= 2;
  const step2Valid = admin.name.trim().length > 0 && /.+@.+\..+/.test(admin.email) && admin.password.length >= 8;
  const step3Valid = brands.length > 0 && brands.every(b => b.name.trim() && b.domain.trim() && b.slug.trim());

  const addBrand = () => setBrands(b => [...b, newBrand('', broker.name ? `#FF640A` : PRIMARY_PRESETS[b.length % PRIMARY_PRESETS.length])]);
  const removeBrand = (key: string) => setBrands(b => b.length > 1 ? b.filter(x => x.key !== key) : b);
  const patchBrand = (key: string, patch: Partial<Brand>) => setBrands(b => b.map(x => x.key === key ? { ...x, ...patch } : x));

  const handleCreateAll = async () => {
    setCreating(true);
    setError('');
    const created: CreatedBrand[] = [];
    try {
      // Option C: one broker row (parent), then N tenants (brands) attached to
      // it. If brand creation fails halfway, the parent broker survives with
      // the brands that did land — the operator can finish or hard-delete it.
      setProgress(tr('Creating broker...'));
      const brokerSlug = slugify(broker.name) || `broker_${Math.random().toString(36).slice(2, 8)}`;
      // Broker admin plane (28/12/2026) — one admin row per broker, created
      // alongside the broker and reused for every brand underneath.
      const brokerRes: any = await superAdminApi.createBroker(token, {
        name: broker.name,
        slug: brokerSlug,
        admin_domain: broker.admin_domain.trim() || undefined,
        admin_ip_allowlist: broker.admin_ip_allowlist.trim() || undefined,
        admin_email: admin.email,
        admin_password: admin.password,
        admin_name: admin.name,
      });
      const brokerBody = brokerRes?.data ?? brokerRes;
      const brokerId: string = brokerBody.id;
      setCreatedAdminDomain(brokerBody.admin_domain || '');

      for (let i = 0; i < brands.length; i++) {
        const brand = brands[i];
        setProgress(`${i + 1} / ${brands.length} — ${brand.name}`);
        const res: any = await superAdminApi.createTenant(token, {
          name: brand.name,
          slug: brand.slug,
          domain: brand.domain.replace(/^https?:\/\//, '').replace(/\/$/, ''),
          execution_mode: broker.execution_mode,
          primary_color: brand.primary_color,
          logo_url: brand.logo_url || undefined,
          plan_id: broker.plan_id || undefined,
          trial: broker.plan_id ? broker.trial : false,
          broker_id: brokerId,
        });
        const t = res?.data ?? res;
        created.push({ name: brand.name, domain: brand.domain, slug: brand.slug, tenant_id: t.id });
      }
      setCreatedBrands(created);
      setStep(5);
    } catch (err: any) {
      setError(err?.message || tr('Something went wrong while creating the brands.'));
    } finally {
      setCreating(false);
      setProgress('');
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      {/* Stepper */}
      <div className="mb-6 flex items-center gap-3">
        {([1, 2, 3, 4] as Step[]).map((n, idx) => (
          <div key={n} className="flex items-center gap-3">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full font-serif text-sm tabular-nums ${
              step === n ? 'bg-orange-600 text-white' :
              step > n || step === 5 ? 'bg-orange-500/15 text-orange-600 ring-1 ring-orange-500/30' :
              'bg-secondary/30 text-muted-foreground'
            }`}>{n}</div>
            <span className={`text-[10px] font-semibold uppercase tracking-[0.2em] ${
              step === n ? 'text-foreground' : 'text-muted-foreground'
            }`}>
              {n === 1 ? tr('Broker') : n === 2 ? tr('Admin') : n === 3 ? tr('Brands') : tr('Review')}
            </span>
            {idx < 3 && <span className="h-px w-8 bg-border" />}
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
        {/* ─────────── STEP 1: Broker ─────────── */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-serif text-2xl tracking-tight text-foreground">{tr('New broker')}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{tr('The contractual entity. One broker may operate several brands on different domains.')}</p>
            </div>

            <Field label={tr('Broker name')}>
              <input autoFocus value={broker.name} onChange={e => setBroker({ ...broker, name: e.target.value })}
                placeholder="AlphaFX Group" className={inputCls} />
            </Field>

            <div>
              <span className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">{tr('Execution mode')}</span>
              <div className="space-y-2">
                {EXECUTION_MODES.map(m => (
                  <label key={m.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 transition-colors ${
                      broker.execution_mode === m.value ? 'border-orange-500 bg-orange-500/5' : 'border-border hover:border-orange-500/40'
                    }`}>
                    <input type="radio" name="exec" value={m.value} checked={broker.execution_mode === m.value}
                      onChange={() => setBroker({ ...broker, execution_mode: m.value })}
                      className="mt-0.5 accent-orange-600" />
                    <div className="min-w-0">
                      <div className="font-serif text-base leading-none tracking-tight">{m.label}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{m.detail}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {plans.length > 0 && (
              <Field label={tr('Plan (optional)')}>
                <select value={broker.plan_id} onChange={e => setBroker({ ...broker, plan_id: e.target.value })} className={inputCls}>
                  <option value="">{tr('No plan (unlimited, sandbox)')}</option>
                  {plans.map(p => <option key={p.id} value={p.id}>{p.name} — ${(p.price_cents / 100).toFixed(0)}{tr('/mo')} · {p.max_users} {tr('users')}</option>)}
                </select>
                {broker.plan_id && (
                  <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                    <input type="checkbox" checked={broker.trial} onChange={e => setBroker({ ...broker, trial: e.target.checked })} className="accent-orange-600" />
                    {tr('Start with a 14-day trial')}
                  </label>
                )}
              </Field>
            )}

            <Field label={tr('Admin domain (optional)')}>
              <input
                value={broker.admin_domain}
                onChange={e => setBroker({ ...broker, admin_domain: e.target.value })}
                placeholder="admin-alphafx.broker-root.com"
                className={`${inputCls} font-mono text-xs`}
              />
              <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                {tr('Host where the admin/CRM team logs in. Separate from every brand so the admin surface is not discoverable from a brand marketing site. Leave empty to use the default from BROKER_ADMIN_ROOT.')}
              </p>
            </Field>

            <Field label={tr('Admin/CRM IP allowlist (optional)')}>
              <textarea
                value={broker.admin_ip_allowlist}
                onChange={e => setBroker({ ...broker, admin_ip_allowlist: e.target.value })}
                rows={2}
                placeholder="203.0.113.0/24, 198.51.100.42"
                className={`${inputCls} font-mono text-xs`}
              />
              <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                {tr('Comma-separated IPv4 addresses or CIDR ranges. Only these IPs can sign in as admin or commercial. Empty = no restriction. Traders are never affected.')}
              </p>
            </Field>

            <StepNav canNext={step1Valid} onNext={() => setStep(2)} />
          </div>
        )}

        {/* ─────────── STEP 2: Admin ─────────── */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-serif text-2xl tracking-tight text-foreground">{tr('Admin account')}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{tr('These credentials log the admin into every brand under this broker.')}</p>
            </div>

            <Field label={tr('Admin name')}>
              <input autoFocus value={admin.name} onChange={e => setAdmin({ ...admin, name: e.target.value })}
                placeholder="Jane Doe" className={inputCls} />
            </Field>
            <Field label={tr('Admin email')}>
              <input type="email" value={admin.email} onChange={e => setAdmin({ ...admin, email: e.target.value })}
                placeholder="jane@alphafx.com" className={inputCls} />
            </Field>
            <Field label={`${tr('Admin password')} — ${tr('min. 8 characters')}`}>
              <input type="password" value={admin.password} onChange={e => setAdmin({ ...admin, password: e.target.value })}
                minLength={8} className={inputCls} />
            </Field>

            <StepNav canBack onBack={() => setStep(1)} canNext={step2Valid} onNext={() => setStep(3)} />
          </div>
        )}

        {/* ─────────── STEP 3: Brands ─────────── */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-serif text-2xl tracking-tight text-foreground">{tr('Brands')}</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {tr('Each brand has its own custom domain, logo and colour. Never a subdomain of tradexlabel.com.')}
              </p>
            </div>

            <div className="space-y-4">
              {brands.map((b, idx) => (
                <div key={b.key} className="rounded-md border border-border bg-background p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                      {tr('Brand')} · {idx + 1}
                    </span>
                    {brands.length > 1 && (
                      <button type="button" onClick={() => removeBrand(b.key)}
                        className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sell hover:underline">
                        {tr('Remove')}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <Field label={tr('Brand name')}>
                      <input value={b.name}
                        onChange={e => patchBrand(b.key, { name: e.target.value, slug: b.slug === '' || b.slug === slugify(b.name) ? slugify(e.target.value) : b.slug })}
                        placeholder="FX Elite" className={inputCls} />
                    </Field>
                    <Field label={tr('Custom domain')}>
                      <input value={b.domain} onChange={e => patchBrand(b.key, { domain: e.target.value })}
                        placeholder="fx-elite.com" className={inputCls} />
                    </Field>
                    <Field label={tr('Slug')}>
                      <input value={b.slug} onChange={e => patchBrand(b.key, { slug: e.target.value.toLowerCase() })}
                        placeholder="fx-elite" className={inputCls} />
                    </Field>
                    <Field label={tr('Logo URL (optional)')}>
                      <input value={b.logo_url} onChange={e => patchBrand(b.key, { logo_url: e.target.value })}
                        placeholder="https://cdn.fx-elite.com/logo.png" className={inputCls} />
                    </Field>
                  </div>

                  <div className="mt-3">
                    <span className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">{tr('Primary colour')}</span>
                    <div className="flex items-center gap-3">
                      <div className="flex gap-1.5">
                        {PRIMARY_PRESETS.map(c => (
                          <button key={c} type="button" onClick={() => patchBrand(b.key, { primary_color: c })}
                            aria-label={c}
                            className={`h-7 w-7 rounded-full ring-2 transition-all ${b.primary_color === c ? 'ring-foreground scale-110' : 'ring-transparent hover:ring-border'}`}
                            style={{ backgroundColor: c }} />
                        ))}
                      </div>
                      <input type="color" value={b.primary_color} onChange={e => patchBrand(b.key, { primary_color: e.target.value })}
                        className="h-9 w-16 cursor-pointer rounded-md border border-border bg-transparent" />
                      <code className="text-xs font-mono text-muted-foreground">{b.primary_color}</code>
                    </div>
                  </div>

                  {/* Brand preview */}
                  <div className="mt-4 flex items-center gap-3 rounded-md border border-border bg-card px-3 py-2">
                    <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-stone-950 text-stone-50">
                      {b.logo_url ? (
                        <img src={b.logo_url} alt="" className="h-full w-full object-contain p-1" />
                      ) : (
                        <span className="font-serif text-[15px] font-medium leading-none tracking-tight">
                          {(b.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2) || 'B').toUpperCase()}
                        </span>
                      )}
                      <span className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full" style={{ backgroundColor: b.primary_color }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-serif text-base leading-none tracking-tight">{b.name || tr('Brand name')}</div>
                      <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em]" style={{ color: b.primary_color }}>
                        {b.domain || tr('custom-domain.com')}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button type="button" onClick={addBrand}
              className="w-full rounded-md border border-dashed border-border py-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:border-orange-500 hover:text-orange-600">
              + {tr('Add a brand')}
            </button>

            <StepNav canBack onBack={() => setStep(2)} canNext={step3Valid} onNext={() => setStep(4)} />
          </div>
        )}

        {/* ─────────── STEP 4: Review ─────────── */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-serif text-2xl tracking-tight text-foreground">{tr('Review and create')}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{tr('One tenant will be created per brand with the shared admin credentials.')}</p>
            </div>

            <ReviewRow label={tr('Broker')} value={broker.name} />
            <ReviewRow label={tr('Execution mode')} value={broker.execution_mode.replace(/_/g, ' ')} />
            <ReviewRow label={tr('Plan')} value={broker.plan_id ? (plans.find(p => p.id === broker.plan_id)?.name || broker.plan_id) + (broker.trial ? ' · 14-day trial' : '') : '—'} />
            <ReviewRow label={tr('Admin')} value={`${admin.name} · ${admin.email}`} />
            <ReviewRow label={tr('Admin domain')} value={broker.admin_domain.trim() || tr('Default (<slug>.<platform admin root>)')} />

            <div className="space-y-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">{tr('Brands')} ({brands.length})</span>
              {brands.map((b) => (
                <div key={b.key} className="flex items-center gap-3 rounded-md border border-border bg-background px-3 py-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: b.primary_color }} />
                  <span className="font-serif text-sm tracking-tight">{b.name}</span>
                  <span className="text-xs text-muted-foreground">·</span>
                  <code className="text-xs font-mono text-muted-foreground">https://{b.domain}</code>
                </div>
              ))}
            </div>

            {error && (
              <div className="rounded-md border border-sell/30 bg-sell/10 px-3 py-2 text-xs text-sell">{error}</div>
            )}
            {creating && (
              <div className="rounded-md border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-xs text-orange-600">
                {tr('Creating')}… {progress}
              </div>
            )}

            <StepNav canBack={!creating} onBack={() => setStep(3)}
              canNext={!creating}
              nextLabel={creating ? tr('Creating') + '…' : tr('Create everything')}
              onNext={handleCreateAll} />
          </div>
        )}

        {/* ─────────── STEP 5: Done ─────────── */}
        {step === 5 && (
          <div className="space-y-5">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-buy">{tr('Done')}</span>
              <h2 className="mt-1 font-serif text-2xl tracking-tight text-foreground">
                {createdBrands.length === 1 ? tr('Brand created') : `${createdBrands.length} ${tr('brands created')}`}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">{tr('Hand each link over to the broker. The admin logs in on the admin domain and sees every brand.')}</p>
            </div>

            {createdAdminDomain && (
              <div className="rounded-md border border-orange-500/30 bg-orange-500/5 px-3 py-2.5">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-orange-600">{tr('Admin login')}</span>
                <a href={`https://${createdAdminDomain}/admin/login`} target="_blank" rel="noreferrer"
                  className="mt-1 block truncate text-xs font-mono text-orange-600 hover:underline">
                  https://{createdAdminDomain}/admin/login
                </a>
              </div>
            )}

            <div className="space-y-2">
              {createdBrands.map(b => (
                <div key={b.tenant_id} className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="font-serif text-base leading-none tracking-tight">{b.name}</div>
                    <a href={`https://${b.domain}/login`} target="_blank" rel="noreferrer"
                      className="mt-1 block truncate text-xs font-mono text-orange-600 hover:underline">
                      https://{b.domain}/login
                    </a>
                  </div>
                  <button onClick={() => navigator.clipboard.writeText(`https://${b.domain}/login`)}
                    className="rounded-full bg-secondary/40 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-secondary">
                    {tr('Copy')}
                  </button>
                </div>
              ))}
            </div>

            <button onClick={onDone}
              className="w-full rounded-full bg-orange-600 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors hover:bg-orange-700">
              {tr('Back to brokers')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const inputCls = 'w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 transition-colors';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border/50 py-2">
      <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">{label}</span>
      <span className="font-serif text-sm tracking-tight text-foreground">{value}</span>
    </div>
  );
}

function StepNav({ canBack, onBack, canNext, onNext, nextLabel }: {
  canBack?: boolean; onBack?: () => void; canNext: boolean; onNext: () => void; nextLabel?: string;
}) {
  return (
    <div className="flex items-center justify-between pt-4">
      <button type="button" onClick={onBack} disabled={!canBack}
        className="rounded-full px-5 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground disabled:opacity-0">
        ← {tr('Back')}
      </button>
      <button type="button" onClick={onNext} disabled={!canNext}
        className="rounded-full bg-orange-600 px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-500">
        {nextLabel || tr('Continue')} →
      </button>
    </div>
  );
}
