'use client';
import { tr } from '@/lib/tr';
import { useState } from 'react';
import { crmApi } from '@/lib/api';
import { fmtDate } from './helpers';

export function EmailsTab({
  emailTemplates, setEmailTemplates, brokerConfig, setBrokerConfig,
  canEditConfig, token, tenantId, onShowTemplateEditor,
}: {
  emailTemplates: any[];
  setEmailTemplates: (t: any[]) => void;
  brokerConfig: any;
  setBrokerConfig: (c: any) => void;
  /** May edit broker branding & SMTP (admins, or the crm.config page). */
  canEditConfig: boolean;
  token: string;
  tenantId: string;
  onShowTemplateEditor: (template: any | null) => void;
}) {
  const [configMsg, setConfigMsg] = useState('');
  const VARS = ['{{first_name}}', '{{last_name}}', '{{full_name}}', '{{email}}', '{{phone}}', '{{company_name}}', '{{website}}', '{{support_email}}'];
  return (
    <div className="space-y-6">
      <div className="border-t-[2px] border-orange-600 pt-5 flex items-start justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1.5">CRM · {tr('Emails')}</div>
          <h3 className="font-serif text-3xl tracking-tight">{tr('Email Templates')}</h3>
        </div>
        <div className="flex gap-2">
          <button onClick={async () => { await crmApi.seedEmailTemplates(token, tenantId); const r = await crmApi.getEmailTemplates(token, tenantId); setEmailTemplates(r || []); }}
            className="px-4 py-2.5 rounded-full border border-border text-[11px] uppercase tracking-[0.14em] text-muted-foreground hover:bg-muted/50 transition-colors">{tr('Load Defaults')}</button>
          <button onClick={() => onShowTemplateEditor(null)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 text-[11px] uppercase tracking-[0.14em] font-medium transition-all hover:opacity-90">
            {tr('New Template')} <span className="text-orange-500">→</span>
          </button>
        </div>
      </div>

      {/* Broker Config Card — admins, or the Broker configuration page (crm.config) */}
      {canEditConfig && brokerConfig && (
        <div className="relative bg-card border border-border rounded-xl p-5 pt-6 overflow-hidden">
          <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/70" />
          <div className="mb-4">
            <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1">{tr('Broker')}</div>
            <h4 className="font-serif text-xl tracking-tight">{tr('Broker Branding & SMTP')}</h4>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              { key: 'company_name', label: tr('Company Name') }, { key: 'logo_url', label: tr('Logo URL') }, { key: 'website', label: tr('Website') },
              { key: 'support_email', label: tr('Support Email') }, { key: 'support_phone', label: tr('Support Phone') }, { key: 'primary_color', label: tr('Brand Color') },
              { key: 'smtp_host', label: tr('SMTP Host') }, { key: 'smtp_user', label: tr('SMTP User') }, { key: 'smtp_from_email', label: tr('From Email') },
            ].map(f => (
              <div key={f.key}>
                <label className="text-[10px] text-muted-foreground mb-1 block">{f.label}</label>
                <input value={brokerConfig[f.key] || ''} onChange={e => setBrokerConfig({ ...brokerConfig, [f.key]: e.target.value })}
                  className="w-full bg-background border border-border rounded-lg px-3 py-1.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-primary/30" />
              </div>
            ))}
          </div>
          {/* IP Whitelist & SIP Domain */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 text-xs mt-3">
            <div className="col-span-2">
              <label className="text-[10px] text-muted-foreground mb-1 block">{tr('Allowed IPs (comma-separated, empty = allow all)')}</label>
              <textarea value={brokerConfig.ip_whitelist || ''} onChange={e => setBrokerConfig({ ...brokerConfig, ip_whitelist: e.target.value })}
                placeholder={tr('e.g. 203.0.113.10, 198.51.100.20')}
                className="w-full bg-background border border-border rounded-lg px-3 py-1.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-primary/30 h-16 resize-none font-mono" />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground mb-1 block">{tr('SIP Domain (Zoiper)')}</label>
              <input value={brokerConfig.sip_domain || ''} onChange={e => setBrokerConfig({ ...brokerConfig, sip_domain: e.target.value })}
                placeholder="sip.example.com"
                className="w-full bg-background border border-border rounded-lg px-3 py-1.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-primary/30" />
            </div>
          </div>

          {/* Deposit page customisation — payment methods + default currency */}
          <div className="mt-5 pt-5 border-t border-border">
            <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1">{tr('Section')}</div>
            <h5 className="font-serif text-base tracking-tight mb-3">{tr('Trader deposit page')}</h5>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
              <div>
                <label className="text-[10px] text-muted-foreground mb-2 block">{tr('Payment methods shown')}</label>
                <div className="flex flex-wrap gap-2">
                  {(() => {
                    const raw: string = brokerConfig.deposit_methods ?? '';
                    const enabled = (id: string) => {
                      if (raw === '') return true;
                      if (raw === 'none') return false;
                      return raw.split(',').map(s => s.trim()).includes(id);
                    };
                    const setEnabled = (id: string, on: boolean) => {
                      const current = raw === '' ? ['card', 'bank', 'crypto']
                        : raw === 'none' ? []
                        : raw.split(',').map(s => s.trim()).filter(Boolean);
                      const next = on ? Array.from(new Set([...current, id])) : current.filter(x => x !== id);
                      const serialised = next.length === 0 ? 'none'
                        : next.length === 3 ? ''
                        : next.join(',');
                      setBrokerConfig({ ...brokerConfig, deposit_methods: serialised });
                    };
                    return (['card', 'bank', 'crypto'] as const).map(id => {
                      const on = enabled(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setEnabled(id, !on)}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors ${
                            on ? 'bg-orange-500/15 text-orange-600 border-orange-500/40'
                              : 'bg-secondary/40 text-muted-foreground border-border hover:text-foreground'
                          }`}
                        >
                          {on ? '✓ ' : ''}
                          {id === 'card' ? tr('Card') : id === 'bank' ? tr('Bank Transfer') : tr('Crypto')}
                        </button>
                      );
                    });
                  })()}
                </div>
                <p className="text-[10px] text-muted-foreground mt-2">
                  {tr('Uncheck all to hide the payment-methods block entirely on the deposit page.')}
                </p>
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground mb-2 block">{tr('Default account currency')}</label>
                <div className="flex gap-2">
                  {(['USD', 'EUR'] as const).map((cur) => {
                    const active = (brokerConfig.default_currency || 'USD') === cur;
                    return (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => setBrokerConfig({ ...brokerConfig, default_currency: cur })}
                        className={`px-4 py-2 rounded-xl text-sm font-bold border transition-colors ${
                          active ? 'bg-orange-500/15 text-orange-600 border-orange-500/40'
                            : 'bg-secondary/40 text-muted-foreground border-border hover:text-foreground'
                        }`}
                      >
                        {cur === 'USD' ? '$ USD' : '€ EUR'}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-muted-foreground mt-2">
                  {tr('New trader accounts are opened in this currency.')}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <button onClick={async () => {
              // Only the editable fields (the server rejects anything else);
              // the masked SMTP password '***' is left out so it is not overwritten.
              const editable = ['company_name', 'logo_url', 'website', 'support_email', 'support_phone', 'primary_color',
                'smtp_host', 'smtp_user', 'smtp_from_email', 'ip_whitelist', 'sip_domain',
                'deposit_methods'] as const;
              const payload: Record<string, unknown> = Object.fromEntries(editable.map(k => [k, brokerConfig[k] ?? '']));
              // default_currency is an enum on the server: only send a valid value.
              if (brokerConfig.default_currency === 'USD' || brokerConfig.default_currency === 'EUR') {
                payload.default_currency = brokerConfig.default_currency;
              }
              try {
                const saved = await crmApi.updateBrokerConfig(token, tenantId, payload);
                setBrokerConfig(saved);
                setConfigMsg(tr('Saved'));
              } catch (e) {
                setConfigMsg((e as Error).message || tr('Save failed'));
              }
            }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 text-[10px] uppercase tracking-[0.14em] font-medium transition-all hover:opacity-90">{tr('Save Config')} <span className="text-orange-500">→</span></button>
            {configMsg && <span role="status" className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{configMsg}</span>}
          </div>
        </div>
      )}

      {/* Templates grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {emailTemplates.map(t => (
          <div key={t.id} className="relative bg-card border border-border rounded-xl overflow-hidden hover:border-foreground/20 transition-colors">
            <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/70" />
            <div className="px-5 pt-5 pb-3 border-b border-border/50 flex items-center justify-between">
              <div>
                <div className="font-serif text-lg tracking-tight">{t.name}</div>
                <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground mt-0.5">{t.category} · {fmtDate(t.created_at)}</div>
              </div>
              <div className="flex gap-1.5">
                <button onClick={() => onShowTemplateEditor(t)}
                  className="px-3 py-1.5 rounded-full border border-border text-[10px] uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">{tr('Edit')}</button>
                <button onClick={async () => { await crmApi.deleteEmailTemplate(token, tenantId, t.id); setEmailTemplates(emailTemplates.filter(x => x.id !== t.id)); }}
                  className="px-3 py-1.5 rounded-full border border-rose-600/30 text-[10px] uppercase tracking-[0.14em] text-rose-700 dark:text-rose-300 hover:bg-rose-500/5 transition-colors">{tr('Delete')}</button>
              </div>
            </div>
            <div className="px-5 py-3">
              <div className="text-[11px] font-medium mb-1">Subject: {t.subject}</div>
              <div className="text-[10px] text-muted-foreground line-clamp-3" dangerouslySetInnerHTML={{ __html: t.body_html.replace(/<[^>]*>/g, ' ').substring(0, 200) }} />
            </div>
          </div>
        ))}
        {emailTemplates.length === 0 && (
          <div className="col-span-2 text-center py-12 text-muted-foreground text-sm">{tr('No templates yet. Click "Load Defaults" to create starter templates or "New Template" to create your own.')}</div>
        )}
      </div>

      {/* Available variables reference */}
      <div className="border border-border rounded-xl p-4 text-[10px]">
        <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-2">{tr('Available Variables')}</div>
        <div className="flex flex-wrap gap-1.5">
          {VARS.map(v => <code key={v} className="px-2 py-1 rounded border border-border text-foreground/80 font-mono">{v}</code>)}
        </div>
      </div>
    </div>
  );
}
