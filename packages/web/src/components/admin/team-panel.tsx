'use client';
/**
 * Broker team and page permissions (17 Dec 2026), for the broker admin.
 * - TeamTab: create seller / retention / admin accounts, deactivate,
 *   reset a password (temporary password shown once).
 * - PermissionsTab: one row per seller / retention account, one checkbox per
 *   CRM or back-office page. The server enforces the same list.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApi } from '@/lib/api';
import { tr } from '@/lib/tr';

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'seller' | 'retention';
  is_active: boolean;
  permissions: string[];
  totp_enabled: boolean;
  created_at: string;
}
interface PermissionDef { key: string; area: 'crm' | 'admin'; label: string }
interface Catalogue { permissions: PermissionDef[]; defaults: Record<'seller' | 'retention', string[]> }

const ROLE_LABEL: Record<StaffMember['role'], string> = { admin: 'Admin', seller: 'Seller', retention: 'Retention' };
const ROLE_STYLE: Record<StaffMember['role'], string> = {
  admin: 'bg-primary/10 text-primary',
  seller: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
  retention: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
};
const input = 'w-full bg-background border border-border rounded-lg text-sm px-3 py-2 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30';

function useTeam(token: string, tenantId: string) {
  const [team, setTeam] = useState<StaffMember[]>([]);
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    adminApi.getTeam(token, tenantId).then(setTeam).catch((e: Error) => setError(e.message));
  }, [token, tenantId]);
  useEffect(() => {
    reload();
    adminApi.getPermissionCatalogue(token, tenantId).then(setCatalogue).catch((e: Error) => setError(e.message));
  }, [reload, token, tenantId]);
  return { team, setTeam, catalogue, error, setError, reload };
}

/** A temporary password, shown once with a copy button. */
function PasswordNotice({ who, password, onClose }: { who: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="border border-green-500/30 bg-green-500/10 rounded-xl p-4 text-sm">
      <div className="font-semibold text-foreground">{tr('Temporary password for {who}', { who })}</div>
      <div className="text-muted-foreground text-xs mt-1">{tr('Shown only once. Give it to the person through a private channel; they should change it after signing in.')}</div>
      <div className="flex items-center gap-2 mt-3">
        <code className="font-mono text-base bg-background border border-border rounded-lg px-3 py-1.5 select-all">{password}</code>
        <button type="button" className="text-xs px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/70"
          onClick={() => { navigator.clipboard.writeText(password).then(() => setCopied(true)).catch(() => {}); }}>
          {copied ? tr('Copied') : tr('Copy')}
        </button>
        <button type="button" className="ml-auto text-xs text-muted-foreground hover:text-foreground" onClick={onClose}>{tr('Done')}</button>
      </div>
    </div>
  );
}

export function TeamTab({ token, tenantId, myId }: { token: string; tenantId: string; myId: string }) {
  const { team, catalogue, error, setError, reload } = useTeam(token, tenantId);
  const [form, setForm] = useState({ name: '', email: '', role: 'seller' as StaffMember['role'], password: '' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ who: string; password: string } | null>(null);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const created = await adminApi.createStaff(token, tenantId, {
        name: form.name, email: form.email, role: form.role, ...(form.password ? { password: form.password } : {}),
      });
      if (created.temporary_password) setNotice({ who: created.email, password: created.temporary_password });
      setForm({ name: '', email: '', role: form.role, password: '' });
      reload();
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };

  const update = async (m: StaffMember, body: { is_active?: boolean; role?: string }) => {
    setError('');
    try { await adminApi.updateStaff(token, tenantId, m.id, body); reload(); } catch (err) { setError((err as Error).message); }
  };

  const resetPassword = async (m: StaffMember) => {
    if (!window.confirm(tr('Reset the password of {email}? Their current sessions end.', { email: m.email }))) return;
    setError('');
    try {
      const r = await adminApi.resetStaffPassword(token, tenantId, m.id);
      setNotice({ who: m.email, password: r.temporary_password });
    } catch (err) { setError((err as Error).message); }
  };

  const pageCount = (m: StaffMember) => m.role === 'admin' ? tr('All pages') : tr(m.permissions.length === 1 ? '{n} page' : '{n} pages', { n: m.permissions.length });

  return (
    <div className="space-y-6">
      {notice && <PasswordNotice who={notice.who} password={notice.password} onClose={() => setNotice(null)} />}
      {error && <div className="border border-red-500/30 bg-red-500/10 text-red-400 rounded-xl px-4 py-3 text-sm">{error}</div>}

      <form onSubmit={create} className="bg-card rounded-xl border border-border p-5 space-y-4">
        <div className="text-sm font-semibold">{tr('Add a team member')}</div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">{tr('Name')}</label>
            <input className={input} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Jane Doe" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">{tr('Email')}</label>
            <input className={input} required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="jane@broker.com" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">{tr('Role')}</label>
            <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffMember['role'] })}>
              <option value="seller">{tr('Seller')}</option>
              <option value="retention">{tr('Retention')}</option>
              <option value="admin">{tr('Admin (every page)')}</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">{tr('Password')} <span className="opacity-60">{tr('(empty = generated)')}</span></label>
            <input className={input} type="password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={tr('min. 8 characters')} />
          </div>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="text-xs text-muted-foreground">
            {form.role === 'admin' ? tr('An admin has every page, including billing and the team.')
              : tr('Starting pages: {pages}. Change them in Permissions.', { pages: (catalogue?.defaults[form.role] || []).map((k) => { const p = catalogue?.permissions.find((pp) => pp.key === k); return p ? tr(p.label).replace(/^.* · /, '').replace(/ \(.*\)$/, '') : k; }).join(', ') || '…' })}
          </div>
          <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50 whitespace-nowrap">
            {busy ? tr('Creating…') : tr('Create account')}
          </button>
        </div>
      </form>

      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground uppercase tracking-wider">
              <th className="text-left px-4 py-3">{tr('Name')}</th>
              <th className="text-left px-4 py-3">{tr('Role')}</th>
              <th className="text-left px-4 py-3">{tr('Access')}</th>
              <th className="text-left px-4 py-3">{tr('Status')}</th>
              <th className="text-right px-4 py-3">{tr('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {team.map((m) => (
              <tr key={m.id} className={`border-b border-border/50 last:border-0 ${m.is_active ? '' : 'opacity-50'}`}>
                <td className="px-4 py-3">
                  <div className="font-medium">{m.name}{m.id === myId && <span className="text-xs text-muted-foreground">{' '}{tr('(you)')}</span>}</div>
                  <div className="text-xs text-muted-foreground">{m.email}</div>
                </td>
                <td className="px-4 py-3">
                  <select value={m.role} disabled={m.id === myId} onChange={(e) => update(m, { role: e.target.value })}
                    className={`text-xs font-semibold rounded-full px-2.5 py-1 border-0 ${ROLE_STYLE[m.role]} disabled:opacity-100`}>
                    {(['seller', 'retention', 'admin'] as const).map((r) => <option key={r} value={r}>{tr(ROLE_LABEL[r])}</option>)}
                  </select>
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{pageCount(m)}</td>
                <td className="px-4 py-3">
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${m.is_active ? 'bg-green-500/10 text-green-500' : 'bg-secondary text-muted-foreground'}`}>
                    {m.is_active ? tr('Active') : tr('Disabled')}
                  </span>
                </td>
                <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                  <button type="button" className="text-xs px-2.5 py-1 rounded-lg bg-secondary hover:bg-secondary/70" onClick={() => resetPassword(m)}>{tr('Reset password')}</button>
                  {m.id !== myId && (
                    <button type="button" onClick={() => update(m, { is_active: !m.is_active })}
                      className={`text-xs px-2.5 py-1 rounded-lg ${m.is_active ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20' : 'bg-green-500/10 text-green-500 hover:bg-green-500/20'}`}>
                      {m.is_active ? tr('Disable') : tr('Enable')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {team.length === 0 && <tr><td colSpan={5} className="text-center py-8 text-muted-foreground">{tr('No team members yet')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * The permission catalogue comes from the server in English
 * (shared/permissions.ts) and goes through tr(), so both labels follow the
 * EN / FR toggle (French in lib/admin-fr.ts). permFull is the tooltip / aria
 * label ("Back-office · Billing (plan, Stripe)"); permShort drops the area
 * prefix and the parenthetical for the column header ("Facturation").
 */
const permFull = (label: string) => tr(label);
const permShort = (label: string) => tr(label).replace(/^.* · /, '').replace(/ \(.*\)$/, '');

export function PermissionsTab({ token, tenantId }: { token: string; tenantId: string }) {
  const { team, setTeam, catalogue, error, setError } = useTeam(token, tenantId);
  const [draft, setDraft] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const staff = useMemo(() => team.filter((m) => m.role !== 'admin'), [team]);
  const areas = useMemo(() => ([
    { key: 'crm', title: 'CRM', perms: catalogue?.permissions.filter((p) => p.area === 'crm') ?? [] },
    { key: 'admin', title: 'Back-office', perms: catalogue?.permissions.filter((p) => p.area === 'admin') ?? [] },
  ]), [catalogue]);

  const current = (m: StaffMember) => draft[m.id] ?? m.permissions;
  const dirty = (m: StaffMember) => draft[m.id] !== undefined && [...draft[m.id]].sort().join() !== [...m.permissions].sort().join();
  const toggle = (m: StaffMember, key: string) => {
    const list = current(m);
    setDraft({ ...draft, [m.id]: list.includes(key) ? list.filter((k) => k !== key) : [...list, key] });
    setSaved(null);
  };
  const save = async (m: StaffMember) => {
    setSaving(m.id); setError('');
    try {
      const updated: StaffMember = await adminApi.updateStaff(token, tenantId, m.id, { permissions: current(m) });
      setTeam((t) => t.map((x) => (x.id === m.id ? updated : x)));
      setDraft((d) => { const { [m.id]: _drop, ...rest } = d; return rest; });
      setSaved(m.id);
    } catch (err) { setError((err as Error).message); }
    setSaving(null);
  };

  return (
    <div className="space-y-4">
      {error && <div className="border border-red-500/30 bg-red-500/10 text-red-400 rounded-xl px-4 py-3 text-sm">{error}</div>}
      <div className="text-xs text-muted-foreground bg-secondary/40 rounded-lg px-3 py-2">
        {tr('Tick the pages each seller or retention account can open. Changes apply immediately, even to people already signed in. Admins have every page. Warning: granting "Team" or "Permissions" lets this member manage accounts and grant pages in turn.')}
      </div>
      <div className="bg-card rounded-xl border border-border overflow-x-auto">
        <table className="text-sm min-w-full">
          <thead>
            <tr className="border-b border-border">
              <th rowSpan={2} className="sticky left-0 z-10 bg-card text-left px-4 py-3 text-xs text-muted-foreground uppercase tracking-wider align-bottom">{tr('Team member')}</th>
              {areas.map((a) => (
                <th key={a.key} colSpan={a.perms.length} className="px-2 pt-3 text-xs text-muted-foreground uppercase tracking-wider border-l border-border">{a.title}</th>
              ))}
              <th rowSpan={2} />
            </tr>
            <tr className="border-b border-border">
              {areas.flatMap((a) => a.perms.map((p, i) => (
                <th key={p.key} className={`px-2 pb-3 pt-1 text-[11px] font-medium text-muted-foreground whitespace-nowrap ${i === 0 ? 'border-l border-border' : ''}`} title={permFull(p.label)}>
                  {permShort(p.label)}
                </th>
              )))}
            </tr>
          </thead>
          <tbody>
            {staff.map((m) => (
              <tr key={m.id} className={`border-b border-border/50 last:border-0 ${m.is_active ? '' : 'opacity-50'}`}>
                <td className="sticky left-0 z-10 bg-card px-4 py-3">
                  <div className="font-medium whitespace-nowrap">{m.name}</div>
                  <div className="text-xs text-muted-foreground whitespace-nowrap">{tr(ROLE_LABEL[m.role])} · {m.email}</div>
                </td>
                {areas.flatMap((a) => a.perms.map((p, i) => (
                  <td key={p.key} className={`text-center px-2 ${i === 0 ? 'border-l border-border' : ''}`}>
                    <input type="checkbox" aria-label={`${m.name} : ${permFull(p.label)}`} className="accent-primary w-4 h-4 cursor-pointer"
                      checked={current(m).includes(p.key)} onChange={() => toggle(m, p.key)} />
                  </td>
                )))}
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {dirty(m) ? (
                    <button type="button" disabled={saving === m.id} onClick={() => save(m)}
                      className="text-xs px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-50">
                      {saving === m.id ? tr('Saving...') : tr('Save')}
                    </button>
                  ) : saved === m.id ? <span className="text-xs text-green-500">{tr('Saved')}</span> : null}
                </td>
              </tr>
            ))}
            {staff.length === 0 && (
              <tr><td colSpan={2 + (catalogue?.permissions.length ?? 0)} className="text-center py-8 text-muted-foreground">{tr('No seller or retention account yet. Add them in Team.')}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
