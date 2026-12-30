'use client';
import { tr } from '@/lib/tr';
import { useState } from 'react';
import { crmApi } from '@/lib/api';
import { PhoneInput, CountrySelect } from './PhoneCountryInputs';

export function NewLeadModal({ token, tenantId, department, onClose, onLoadLeads, onLoadDashboard }: {
  token: string;
  tenantId: string;
  department: 'ALL' | 'SELLER' | 'RETENTION';
  onClose: () => void;
  onLoadLeads: () => void;
  onLoadDashboard: () => void;
}) {
  const [form, setForm] = useState({ email: '', first_name: '', last_name: '', phone: '', country: '', source: 'DIRECT', department: (department === 'ALL' ? 'SELLER' : department) as string, priority: 'MEDIUM' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const handleSave = async () => { setSaving(true); setError(''); try { await crmApi.createLead(token, tenantId, form); onClose(); onLoadLeads(); onLoadDashboard(); } catch (e: any) { setError(e.message); } setSaving(false); };
  const inputCls = "w-full bg-background border border-border rounded-lg px-3.5 py-2.5 text-xs focus:border-foreground/30 focus:outline-none transition-colors";
  const labelCls = "text-[10px] uppercase tracking-[0.14em] text-muted-foreground mb-1.5 block";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div className="relative bg-card border border-border rounded-xl w-[460px] shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="h-[2px] w-full bg-orange-600" />
        <div className="p-6">
          <div className="mb-5">
            <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1.5">{tr('New')} · CRM</div>
            <h3 className="font-serif text-2xl tracking-tight">{tr('New Lead')}</h3>
          </div>
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>{tr('First Name')}</label><input value={form.first_name} onChange={e => setForm({ ...form, first_name: e.target.value })} className={inputCls} /></div>
              <div><label className={labelCls}>{tr('Last Name')}</label><input value={form.last_name} onChange={e => setForm({ ...form, last_name: e.target.value })} className={inputCls} /></div>
            </div>
            <div><label className={labelCls}>{tr('Email')}</label><input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className={inputCls} /></div>
            <div>
              <label className={labelCls}>{tr('Country')}</label>
              <CountrySelect value={form.country} onChange={country => setForm({ ...form, country })} />
            </div>
            <div>
              <label className={labelCls}>{tr('Phone')}</label>
              <PhoneInput value={form.phone} country={form.country} onChange={phone => setForm({ ...form, phone })} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><label className={labelCls}>{tr('Source')}</label>
                <select value={form.source} onChange={e => setForm({ ...form, source: e.target.value })} className={inputCls}>
                  {['DIRECT', 'GOOGLE', 'FACEBOOK', 'AFFILIATE', 'REFERRAL', 'EMAIL', 'OTHER'].map(s => <option key={s}>{s}</option>)}
                </select></div>
              <div><label className={labelCls}>{tr('Department')}</label>
                <select value={form.department} onChange={e => setForm({ ...form, department: e.target.value })} className={inputCls}>
                  <option value="SELLER">{tr('Seller')}</option><option value="RETENTION">{tr('Retention')}</option>
                </select></div>
              <div><label className={labelCls}>{tr('Priority')}</label>
                <select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })} className={inputCls}>
                  {['LOW', 'MEDIUM', 'HIGH', 'VIP'].map(p => <option key={p}>{p}</option>)}
                </select></div>
            </div>
            {error && <div className="text-xs text-rose-700 dark:text-rose-300 border border-rose-600/30 bg-rose-500/5 rounded-lg px-3 py-2">{error}</div>}
            <div className="flex gap-2 pt-3">
              <button onClick={onClose} className="px-5 py-2.5 rounded-full border border-border text-[11px] uppercase tracking-[0.14em] text-muted-foreground hover:bg-muted/50 transition-colors">{tr('Cancel')}</button>
              <button onClick={handleSave} disabled={saving} className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 text-[11px] uppercase tracking-[0.14em] font-medium disabled:opacity-50 transition-all hover:opacity-90">
                {saving ? tr('Creating...') : tr('Create Lead')}
                {!saving && <span className="text-orange-500">→</span>}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
