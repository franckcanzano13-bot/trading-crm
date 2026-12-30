'use client';
import { tr } from '@/lib/tr';
import { useState } from 'react';
import { crmApi } from '@/lib/api';

export function TemplateEditorModal({
  editingTemplate, token, tenantId, onClose, setEmailTemplates,
}: {
  editingTemplate: any | null;
  token: string;
  tenantId: string;
  onClose: () => void;
  setEmailTemplates: (t: any[]) => void;
}) {
  const [tf, setTf] = useState(editingTemplate ? { name: editingTemplate.name, subject: editingTemplate.subject, body_html: editingTemplate.body_html, category: editingTemplate.category } : { name: '', subject: '', body_html: '', category: 'CUSTOM' });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const save = async () => {
    setSaving(true); setErr('');
    try {
      if (editingTemplate) { await crmApi.updateEmailTemplate(token, tenantId, editingTemplate.id, tf); }
      else { await crmApi.createEmailTemplate(token, tenantId, tf); }
      const r = await crmApi.getEmailTemplates(token, tenantId); setEmailTemplates(r || []);
      onClose();
    } catch (e: any) { setErr(e.message); }
    setSaving(false);
  };
  const VARS_LIST = ['{{first_name}}', '{{last_name}}', '{{full_name}}', '{{email}}', '{{company_name}}', '{{website}}', '{{support_email}}'];
  const inputCls = "w-full bg-background border border-border rounded-lg px-3.5 py-2.5 text-xs focus:border-foreground/30 focus:outline-none transition-colors";
  const labelCls = "text-[10px] uppercase tracking-[0.14em] text-muted-foreground mb-1.5 block";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div className="relative bg-card border border-border rounded-xl w-[640px] max-h-[90vh] overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="h-[2px] w-full bg-orange-600" />
        <div className="p-6">
          <div className="mb-5">
            <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1.5">{editingTemplate ? tr('Edit') : tr('New')} · {tr('Template')}</div>
            <h3 className="font-serif text-2xl tracking-tight">{editingTemplate ? tr('Edit Template') : tr('New Email Template')}</h3>
          </div>
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>{tr('Name')}</label>
                <input value={tf.name} onChange={e => setTf({ ...tf, name: e.target.value })} placeholder={tr('e.g. Welcome Email')} className={inputCls} /></div>
              <div><label className={labelCls}>{tr('Category')}</label>
                <select value={tf.category} onChange={e => setTf({ ...tf, category: e.target.value })} className={inputCls}>
                  {['GENERAL', 'WELCOME', 'KYC', 'DEPOSIT', 'RETENTION', 'PROMOTION', 'CUSTOM'].map(c => <option key={c}>{c}</option>)}
                </select></div>
            </div>
            <div><label className={labelCls}>{tr('Subject')}</label>
              <input value={tf.subject} onChange={e => setTf({ ...tf, subject: e.target.value })} placeholder={tr('Welcome to {{company_name}}, {{first_name}}!')} className={inputCls} /></div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className={labelCls + " mb-0"}>{tr('Body (HTML)')}</label>
                <button onClick={() => setPreview(!preview)} className="text-[10px] px-2.5 py-1 rounded-full border border-border uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">{preview ? tr('Edit') : tr('Preview')}</button>
              </div>
              {!preview ? (
                <textarea value={tf.body_html} onChange={e => setTf({ ...tf, body_html: e.target.value })} rows={12} placeholder="<h2>Hello {{first_name}},</h2><p>Welcome to our platform...</p>"
                  className="w-full bg-background border border-border rounded-lg px-3.5 py-2.5 text-xs font-mono resize-y focus:border-foreground/30 focus:outline-none transition-colors" />
              ) : (
                <div className="bg-white rounded-lg border border-border p-4 min-h-[200px] text-sm text-black" dangerouslySetInnerHTML={{ __html: tf.body_html.replace(/\{\{(\w+)\}\}/g, '<span style="background:#FFF4EC;color:#C2410C;padding:1px 4px;border-radius:3px;font-size:11px;font-family:monospace">$1</span>') }} />
              )}
            </div>
            <div className="flex flex-wrap gap-1 items-center">
              <span className="text-[9px] uppercase tracking-[0.14em] text-muted-foreground mr-1">{tr('Insert:')}</span>
              {VARS_LIST.map(v => <button key={v} onClick={() => setTf({ ...tf, body_html: tf.body_html + v })} className="text-[10px] px-2 py-1 rounded border border-border text-foreground/70 hover:border-foreground/40 font-mono transition-colors">{v}</button>)}
            </div>
            {err && <div className="text-xs text-rose-700 dark:text-rose-300 border border-rose-600/30 bg-rose-500/5 rounded-lg px-3 py-2">{err}</div>}
            <div className="flex gap-2 pt-3">
              <button onClick={onClose} className="px-5 py-2.5 rounded-full border border-border text-[11px] uppercase tracking-[0.14em] text-muted-foreground hover:bg-muted/50 transition-colors">{tr('Cancel')}</button>
              <button onClick={save} disabled={saving} className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 text-[11px] uppercase tracking-[0.14em] font-medium disabled:opacity-50 transition-all hover:opacity-90">
                {saving ? tr('Saving...') : editingTemplate ? tr('Update Template') : tr('Create Template')}
                {!saving && <span className="text-orange-500">→</span>}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
