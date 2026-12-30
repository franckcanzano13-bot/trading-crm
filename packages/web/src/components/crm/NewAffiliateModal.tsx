'use client';
import { tr } from '@/lib/tr';
import { useState } from 'react';
import { crmApi } from '@/lib/api';
import { PhoneInput } from './PhoneCountryInputs';

export function NewAffiliateModal({ token, tenantId, onClose, onLoadAffiliates }: {
  token: string;
  tenantId: string;
  onClose: () => void;
  onLoadAffiliates: () => void;
}) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', commission_type: 'CPA', cpa_amount: 25000, cpl_amount: 0, revenue_share: 0 });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const handleSave = async () => { setSaving(true); setError(''); try { await crmApi.createAffiliate(token, tenantId, form); onClose(); onLoadAffiliates(); } catch (e: any) { setError(e.message); } setSaving(false); };
  const inputCls = "w-full bg-background border border-border rounded-lg px-3.5 py-2.5 text-xs focus:border-foreground/30 focus:outline-none transition-colors";
  const labelCls = "text-[10px] uppercase tracking-[0.14em] text-muted-foreground mb-1.5 block";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div className="relative bg-card border border-border rounded-xl w-[460px] shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="h-[2px] w-full bg-orange-600" />
        <div className="p-6">
          <div className="mb-5">
            <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1.5">{tr('New')} · {tr('Partner')}</div>
            <h3 className="font-serif text-2xl tracking-tight">{tr('New Affiliate Partner')}</h3>
          </div>
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>{tr('Name')}</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={inputCls} /></div>
              <div><label className={labelCls}>{tr('Email')}</label><input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className={inputCls} /></div>
            </div>
            <div>
              <label className={labelCls}>{tr('Phone')}</label>
              <PhoneInput value={form.phone} country="" onChange={phone => setForm({ ...form, phone })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>{tr('Company')}</label><input value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} className={inputCls} /></div>
              <div><label className={labelCls}>{tr('Commission Type')}</label>
                <select value={form.commission_type} onChange={e => setForm({ ...form, commission_type: e.target.value })} className={inputCls}>
                  {['CPA', 'CPL', 'REVENUE_SHARE', 'HYBRID'].map(t => <option key={t}>{t}</option>)}
                </select></div>
            </div>
            <div><label className={labelCls}>{tr('CPA Amount (cents)')}</label>
              <input type="number" value={form.cpa_amount} onChange={e => setForm({ ...form, cpa_amount: Number(e.target.value) })} className={inputCls} /></div>
            {error && <div className="text-xs text-rose-700 dark:text-rose-300 border border-rose-600/30 bg-rose-500/5 rounded-lg px-3 py-2">{error}</div>}
            <div className="flex gap-2 pt-3">
              <button onClick={onClose} className="px-5 py-2.5 rounded-full border border-border text-[11px] uppercase tracking-[0.14em] text-muted-foreground hover:bg-muted/50 transition-colors">{tr('Cancel')}</button>
              <button onClick={handleSave} disabled={saving} className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 text-[11px] uppercase tracking-[0.14em] font-medium disabled:opacity-50 transition-all hover:opacity-90">
                {saving ? tr('Creating...') : tr('Create Affiliate')}
                {!saving && <span className="text-orange-500">→</span>}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
