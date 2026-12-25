'use client';
import { tr } from '@/lib/tr';
import { useState } from 'react';
import { crmApi } from '@/lib/api';
import { fmtDate, PlusIcon } from './helpers';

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
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold">{tr('Email Templates')}</h3>
        <div className="flex gap-2">
          <button onClick={async () => { await crmApi.seedEmailTemplates(token, tenantId); const r = await crmApi.getEmailTemplates(token, tenantId); setEmailTemplates(r || []); }}
            className="text-[10px] px-3 py-2 rounded-xl bg-secondary/20 text-muted-foreground hover:text-foreground font-semibold">{tr('Load Defaults')}</button>
          <button onClick={() => onShowTemplateEditor(null)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold shadow-lg shadow-orange-500/20">
            <PlusIcon /> {tr('New Template')}
          </button>
        </div>
      </div>

      {/* Broker Config Card — admins, or the Broker configuration page (crm.config) */}
      {canEditConfig && brokerConfig && (
        <div className="bg-card border border-border rounded-2xl p-5">
          <h4 className="text-xs font-bold mb-3">{tr('Broker Branding & SMTP')}</h4>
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
            <h5 className="text-[11px] font-bold uppercase tracking-[0.18em] mb-3">{tr('Trader deposit page')}</h5>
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
              className="text-[10px] px-4 py-1.5 rounded-lg bg-primary/15 text-primary font-semibold hover:bg-primary/25">{tr('Save Config')}</button>
            {configMsg && <span role="status" className="text-[10px] text-muted-foreground">{configMsg}</span>}
          </div>
        </div>
      )}

      {/* Templates grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {emailTemplates.map(t => (
          <div key={t.id} className="bg-card border border-border rounded-2xl overflow-hidden hover:border-primary/20 transition-colors">
            <div className="px-5 py-3 border-b border-border/50 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold">{t.name}</div>
                <div className="text-[10px] text-muted-foreground">{t.category} · {fmtDate(t.created_at)}</div>
              </div>
              <div className="flex gap-1">
                <button onClick={() => onShowTemplateEditor(t)}
                  className="text-[10px] px-2.5 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 font-semibold">{tr('Edit')}</button>
                <button onClick={async () => { await crmApi.deleteEmailTemplate(token, tenantId, t.id); setEmailTemplates(emailTemplates.filter(x => x.id !== t.id)); }}
                  className="text-[10px] px-2.5 py-1 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 font-semibold">{tr('Delete')}</button>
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
      <div className="bg-secondary/5 rounded-xl p-4 text-[10px]">
        <div className="font-semibold mb-2">{tr('Available Variables')}</div>
        <div className="flex flex-wrap gap-1.5">
          {VARS.map(v => <code key={v} className="px-2 py-0.5 rounded bg-primary/10 text-primary font-mono">{v}</code>)}
        </div>
      </div>
    </div>
  );
}
