'use client';
import { tr } from '@/lib/tr';
import { useMemo, useState } from 'react';
import { crmApi } from '@/lib/api';
import type { Lead, Agent } from './types';
import {
  STATUS_CONFIG, PRIORITY_CONFIG, COUNTRY_FLAGS, avatarColor, initials, ago,
  SearchIcon, PhoneIcon, MailIcon, CloseIcon,
} from './helpers';

export function LeadsTab({
  leads, totalLeads, search, setSearch, statusFilter, setStatusFilter,
  countryFilter, setCountryFilter, kycFilter, setKycFilter,
  ownerFilter, setOwnerFilter,
  department, agents, brokerConfig, token, tenantId,
  onSelectLead, onShowNewLead, onLoadLeads, onLoadDashboard, userRole, T,
}: {
  leads: Lead[];
  totalLeads: number;
  search: string;
  setSearch: (s: string) => void;
  statusFilter: string;
  setStatusFilter: (s: string) => void;
  countryFilter: string;
  setCountryFilter: (s: string) => void;
  kycFilter: string;
  setKycFilter: (s: string) => void;
  /** '' = any, 'NONE' = unassigned, else broker_admin id. */
  ownerFilter: string;
  setOwnerFilter: (s: string) => void;
  department: 'ALL' | 'SELLER' | 'RETENTION';
  agents: Agent[];
  brokerConfig: any;
  token: string;
  tenantId: string;
  onSelectLead: (lead: Lead) => void;
  onShowNewLead: () => void;
  onLoadLeads: () => void;
  onLoadDashboard: () => void;
  /** Hides destructive bulk actions (delete) for non-admin roles. */
  userRole: string;
  T: (key: string) => string;
}) {
  const agentName = (id: string | null) => agents.find(a => a.id === id)?.name || '—';

  // CSV Import modal state (local to this tab)
  const [showImportModal, setShowImportModal] = useState(false);
  const [importCsvHeaders, setImportCsvHeaders] = useState<string[]>([]);
  const [importCsvRows, setImportCsvRows] = useState<string[][]>([]);
  const [importMapping, setImportMapping] = useState<Record<string, string>>({});
  const [importLoading, setImportLoading] = useState(false);

  // 30 Dec 2026 — bulk selection + inline actions.
  // `selected` keys are lead ids; only ids still present in `leads` stay
  // counted (a refresh can drop one), so the bulk bar's count matches the
  // highlighted rows.
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const selectedIds = useMemo(() => leads.filter((l) => selected[l.id]).map((l) => l.id), [selected, leads]);
  const selectedCount = selectedIds.length;
  const allSelected = leads.length > 0 && leads.every((l) => selected[l.id]);
  const toggleOne = (id: string) => setSelected((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleAll = () => {
    if (allSelected) setSelected({});
    else setSelected(Object.fromEntries(leads.map((l) => [l.id, true])));
  };
  const clearSelection = () => setSelected({});

  const changeOwner = async (leadId: string, assignedTo: string) => {
    try {
      await crmApi.bulkAssign(token, tenantId, { lead_ids: [leadId], assigned_to: assignedTo || null });
      onLoadLeads();
    } catch { /* let the next refresh correct any drift */ }
  };

  const bulkReassign = async (assignedTo: string) => {
    if (selectedCount === 0) return;
    try {
      await crmApi.bulkAssign(token, tenantId, { lead_ids: selectedIds, assigned_to: assignedTo === 'NONE' ? null : assignedTo });
      clearSelection(); onLoadLeads(); onLoadDashboard();
    } catch (e: any) { alert(e.message || 'Bulk reassign failed'); }
  };
  const bulkStatus = async (status: string) => {
    if (selectedCount === 0 || !status) return;
    try {
      await crmApi.bulkAssign(token, tenantId, { lead_ids: selectedIds, status });
      clearSelection(); onLoadLeads(); onLoadDashboard();
    } catch (e: any) { alert(e.message || 'Bulk status failed'); }
  };
  const bulkPriority = async (priority: string) => {
    if (selectedCount === 0 || !priority) return;
    try {
      await crmApi.bulkAssign(token, tenantId, { lead_ids: selectedIds, priority });
      clearSelection(); onLoadLeads();
    } catch (e: any) { alert(e.message || 'Bulk priority failed'); }
  };
  const bulkDelete = async () => {
    if (selectedCount === 0) return;
    if (!confirm(tr('Delete {n} selected leads? This cannot be undone.', { n: selectedCount }))) return;
    try {
      await crmApi.bulkDeleteLeads(token, tenantId, selectedIds);
      clearSelection(); onLoadLeads(); onLoadDashboard();
    } catch (e: any) { alert(e.message || 'Delete failed'); }
  };

  // Countries actually present in the current result set — keeps the filter
  // list honest: no dead "France (0)" after the user changes status filter.
  const presentCountries = useMemo(() => {
    const set = new Set<string>();
    leads.forEach((l) => { if (l.country) set.add(l.country); });
    return Array.from(set).sort();
  }, [leads]);

  return (
    <div className="space-y-4">
      {/* Design refresh (30/12/2026) — editorial filter bar: lighter radii,
          no primary ring, no neon CTA. The "Total" counter becomes an
          editorial figure in serif with uppercase tracked label. */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-xs">
          <div className="absolute inset-y-0 left-3 flex items-center text-muted-foreground"><SearchIcon /></div>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder={T('btn.search')}
            className="w-full bg-background border border-border rounded-lg pl-10 pr-4 py-2.5 text-xs focus:outline-none focus:border-foreground/30 transition-colors" />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="bg-background border border-border rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:border-foreground/30 transition-colors">
          <option value="">{T('btn.allStatuses')}</option>
          {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        {/* 30 Dec 2026 — filter bar: country / KYC / owner. Country list
            comes from the leads currently on screen so no empty options. */}
        <select value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)}
          className="bg-background border border-border rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:border-foreground/30 transition-colors">
          <option value="">{tr('All countries')}</option>
          {presentCountries.map((c) => (
            <option key={c} value={c}>{COUNTRY_FLAGS[c] ? `${COUNTRY_FLAGS[c]} ` : ''}{c}</option>
          ))}
        </select>
        <select value={kycFilter} onChange={(e) => setKycFilter(e.target.value)}
          className="bg-background border border-border rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:border-foreground/30 transition-colors">
          <option value="">{tr('All KYC')}</option>
          {['NONE', 'SENT', 'IN_PROGRESS', 'COMPLETED', 'APPROVED', 'REJECTED'].map((k) => (
            <option key={k} value={k}>{k}</option>
          ))}
        </select>
        <select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)}
          className="bg-background border border-border rounded-lg px-3 py-2.5 text-xs focus:outline-none focus:border-foreground/30 transition-colors">
          <option value="">{tr('All owners')}</option>
          <option value="NONE">{tr('Unassigned')}</option>
          {agents.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
        </select>
        {(countryFilter || kycFilter || ownerFilter || statusFilter || search) && (
          <button onClick={() => { setCountryFilter(''); setKycFilter(''); setOwnerFilter(''); setStatusFilter(''); setSearch(''); }}
            className="text-[10px] font-semibold uppercase tracking-[0.14em] text-orange-600 hover:text-orange-700">{tr('Clear filters')}</button>
        )}
        <div className="flex items-center gap-3 ml-auto">
          <div className="flex items-baseline gap-1.5 pr-2 border-r border-border">
            <span className="font-serif text-lg tracking-tight tabular-nums">{totalLeads}</span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{tr('Leads')}</span>
          </div>
          <button onClick={async () => {
            try {
              const exportParams: Record<string, string> = {};
              if (search) exportParams.search = search;
              if (statusFilter) exportParams.status = statusFilter;
              if (department !== 'ALL') exportParams.department = department;
              const csv = await crmApi.exportLeadsCsv(token, tenantId, exportParams);
              const blob = new Blob([csv], { type: 'text/csv' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a'); a.href = url; a.download = 'leads_export.csv'; a.click();
              URL.revokeObjectURL(url);
            } catch {}
          }} className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium text-foreground/80 hover:text-foreground hover:border-foreground/30 transition-colors border border-border bg-transparent">
            {T('btn.exportCsv')}
          </button>
          <label className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium text-foreground/80 hover:text-foreground hover:border-foreground/30 transition-colors border border-border bg-transparent cursor-pointer">
            {T('btn.importCsv')}
            <input type="file" accept=".csv" className="hidden" onChange={async (e) => {
              const file = e.target.files?.[0]; if (!file) return;
              const text = await file.text();
              const lines = text.split('\n').filter(l => l.trim());
              if (lines.length < 2) { alert('CSV must have header + at least one row'); e.target.value = ''; return; }
              const hdrs = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
              const rows: string[][] = [];
              for (let i = 1; i < Math.min(lines.length, 50); i++) {
                const vals: string[] = []; let cur = ''; let inQ = false;
                for (const ch of lines[i]) { if (ch === '"') { inQ = !inQ; continue; } if (ch === ',' && !inQ) { vals.push(cur.trim()); cur = ''; continue; } cur += ch; }
                vals.push(cur.trim());
                rows.push(vals);
              }
              setImportCsvHeaders(hdrs);
              setImportCsvRows(rows);
              // Auto-map matching columns
              const leadFields = ['email', 'first_name', 'last_name', 'phone', 'country', 'source', 'department', 'priority'];
              const autoMap: Record<string, string> = {};
              hdrs.forEach((h, i) => { const lower = h.toLowerCase().replace(/\s+/g, '_'); const match = leadFields.find(f => f === lower); if (match) autoMap[String(i)] = match; });
              setImportMapping(autoMap);
              setShowImportModal(true);
              e.target.value = '';
            }} />
          </label>
          <button onClick={onShowNewLead} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 text-sm font-medium hover:bg-stone-800 dark:hover:bg-stone-100 transition-colors">
            {T('btn.newLead')}
            <span aria-hidden className="text-orange-500">→</span>
          </button>
        </div>
      </div>

      {/* Bulk action bar — shows only with a selection. "Change owner",
          "Set status", "Set priority" are inline selects; Delete is admin
          only. Resets after a successful bulk call. */}
      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-card border border-border rounded-lg pl-0 pr-3 py-2 relative overflow-hidden">
          {/* Left orange accent bar — editorial callout, not a tint */}
          <span aria-hidden className="absolute left-0 top-0 bottom-0 w-[3px] bg-orange-600" />
          <div className="pl-4 flex items-baseline gap-1.5">
            <span className="font-serif text-lg tracking-tight tabular-nums">{selectedCount}</span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{tr('selected')}</span>
          </div>
          <div className="h-4 w-px bg-border mx-2" />
          <select defaultValue="" onChange={(e) => { const v = e.target.value; e.target.value = ''; if (v) bulkReassign(v); }}
            className="bg-background border border-border rounded-md px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-foreground/30 transition-colors">
            <option value="">{tr('Change owner...')}</option>
            <option value="NONE">— {tr('Unassigned')} —</option>
            {agents.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
          </select>
          <select defaultValue="" onChange={(e) => { const v = e.target.value; e.target.value = ''; if (v) bulkStatus(v); }}
            className="bg-background border border-border rounded-md px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-foreground/30 transition-colors">
            <option value="">{tr('Set status...')}</option>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <select defaultValue="" onChange={(e) => { const v = e.target.value; e.target.value = ''; if (v) bulkPriority(v); }}
            className="bg-background border border-border rounded-md px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-foreground/30 transition-colors">
            <option value="">{tr('Set priority...')}</option>
            {Object.entries(PRIORITY_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          {userRole === 'admin' && (
            <button onClick={bulkDelete} className="px-3 py-1.5 rounded-md text-[11px] font-semibold uppercase tracking-[0.14em] border border-rose-600/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/5 transition-colors">
              {tr('Delete')}
            </button>
          )}
          <button onClick={clearSelection} className="ml-auto text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground">{tr('Clear selection')}</button>
        </div>
      )}

      <div className="bg-card border border-border rounded-2xl overflow-x-auto">
        <table className="w-full text-xs min-w-[900px]">
          <thead>
            <tr className="border-b border-border bg-secondary/5">
              <th className="px-3 py-3 w-8">
                <input type="checkbox" checked={allSelected} onChange={toggleAll}
                  className="w-3.5 h-3.5 rounded accent-primary cursor-pointer" aria-label="Select all" />
              </th>
              {[tr('Lead'), tr('Contact'), tr('Status'), 'KYC', tr('Priority'), tr('Source'), tr('Owner'), tr('Last Contact'), ''].map(h => (
                <th key={h} className={`text-left px-4 py-3 font-semibold text-muted-foreground text-[10px] uppercase tracking-wider ${h === '' ? 'w-20' : ''}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {leads.map(lead => {
              const sc = STATUS_CONFIG[lead.status] || STATUS_CONFIG.NEW;
              const pc = PRIORITY_CONFIG[lead.priority] || PRIORITY_CONFIG.MEDIUM;
              const isSel = !!selected[lead.id];
              return (
                <tr key={lead.id}
                  className={`border-b border-border/30 cursor-pointer transition-colors group ${isSel ? 'bg-primary/5' : 'hover:bg-primary/3'}`}
                  onClick={() => onSelectLead(lead)}>
                  <td className="px-3 py-3 w-8" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={isSel} onChange={() => toggleOne(lead.id)}
                      className="w-3.5 h-3.5 rounded accent-primary cursor-pointer" aria-label={`Select ${lead.email}`} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-lg ${avatarColor(lead.id)} flex items-center justify-center text-white text-[10px] font-bold shrink-0`}>{initials(lead.first_name, lead.last_name)}</div>
                      <div>
                        <div className="font-semibold flex items-center gap-1">
                          <span className="text-[9px] text-muted-foreground font-mono">#{lead.lead_number || '—'}</span>
                          {lead.first_name} {lead.last_name}
                          {lead.country && COUNTRY_FLAGS[lead.country] && <span className="text-xs">{COUNTRY_FLAGS[lead.country]}</span>}
                        </div>
                        <div className="text-muted-foreground text-[10px]">{lead.department}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-[11px]">{lead.email}</div>
                    {lead.phone && <div className="text-muted-foreground font-mono text-[10px]">{lead.phone}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-lg font-semibold border ${sc.bg} ${sc.color}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />{sc.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {(() => { const ks = (lead as any).kyc_status || 'NONE'; const kc: Record<string,string> = { NONE:'bg-gray-500/10 text-gray-400', SENT:'bg-orange-500/10 text-orange-400', IN_PROGRESS:'bg-amber-500/10 text-amber-400', COMPLETED:'bg-cyan-500/10 text-cyan-400', APPROVED:'bg-green-500/10 text-green-400', REJECTED:'bg-red-500/10 text-red-400' }; return <span className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${kc[ks]||kc.NONE}`}>{ks === 'NONE' ? '—' : ks}</span>; })()}
                  </td>
                  <td className="px-4 py-3"><span className={`text-[10px] px-2 py-0.5 rounded-lg font-semibold ${pc.bg} ${pc.color}`}>{pc.label}</span></td>
                  <td className="px-4 py-3 text-muted-foreground">{lead.source}{lead.affiliate ? <span className="text-primary/70"> ({lead.affiliate.name})</span> : ''}</td>
                  {/* Inline owner change. Click doesn't bubble to the row's
                      open-detail handler. Shows the current name when no
                      change, writes via POST /leads/bulk-assign for one id. */}
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={lead.assigned_to || ''}
                      onChange={(e) => changeOwner(lead.id, e.target.value)}
                      title={agentName(lead.assigned_to)}
                      className="bg-transparent border border-transparent hover:border-border rounded-md px-1.5 py-1 text-[11px] text-muted-foreground hover:text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30 cursor-pointer min-w-[100px]">
                      <option value="">— {tr('Unassigned')} —</option>
                      {agents.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{lead.last_contact ? ago(lead.last_contact) : <span className="text-red-400/60">{tr('Never')}</span>}</td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {lead.phone && <button onClick={() => { const sipUri = brokerConfig?.sip_domain ? `sip:${lead.phone}@${brokerConfig.sip_domain}` : `sip:${lead.phone}`; window.open(sipUri, '_self'); }} className="w-7 h-7 flex items-center justify-center rounded-lg bg-green-500/10 text-green-400 hover:bg-green-500/20"><PhoneIcon /></button>}
                      <button onClick={() => window.open(`mailto:${lead.email}`)} className="w-7 h-7 flex items-center justify-center rounded-lg bg-orange-500/10 text-orange-400 hover:bg-orange-500/20"><MailIcon /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {leads.length === 0 && <div className="text-center py-12 text-muted-foreground text-sm">{tr('No leads found')}</div>}
      </div>

      {/* CSV Import Mapping Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={() => setShowImportModal(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div className="relative bg-card border border-border rounded-2xl p-6 w-full max-w-2xl max-h-[80vh] overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold">{tr('CSV Import - Column Mapping')}</h3>
              <button onClick={() => setShowImportModal(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary/50 text-muted-foreground"><CloseIcon /></button>
            </div>

            {/* Preview table */}
            <div className="mb-4 overflow-x-auto">
              <div className="text-[10px] text-muted-foreground font-semibold mb-2 uppercase tracking-wider">{tr('Preview (first 3 rows)')}</div>
              <table className="w-full text-[10px] border border-border rounded-lg">
                <thead><tr className="bg-secondary/10">{importCsvHeaders.map((h, i) => <th key={i} className="px-2 py-1.5 text-left border-b border-border font-semibold">{h}</th>)}</tr></thead>
                <tbody>
                  {importCsvRows.slice(0, 3).map((row, ri) => (
                    <tr key={ri} className="border-b border-border/30">{importCsvHeaders.map((_, ci) => <td key={ci} className="px-2 py-1 text-muted-foreground">{row[ci] || ''}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mapping dropdowns */}
            <div className="mb-4">
              <div className="text-[10px] text-muted-foreground font-semibold mb-2 uppercase tracking-wider">{tr('Map CSV columns to Lead fields')}</div>
              <div className="grid grid-cols-2 gap-2">
                {importCsvHeaders.map((h, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-[11px] font-medium w-28 truncate" title={h}>{h}</span>
                    <span className="text-muted-foreground text-[10px]">→</span>
                    <select value={importMapping[String(i)] || ''} onChange={e => setImportMapping({ ...importMapping, [String(i)]: e.target.value })}
                      className="flex-1 bg-background border border-border rounded-lg px-2 py-1.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-primary/30">
                      <option value="">(skip)</option>
                      <option value="email">{tr('Email')}</option>
                      <option value="first_name">{tr('First Name')}</option>
                      <option value="last_name">{tr('Last Name')}</option>
                      <option value="phone">{tr('Phone')}</option>
                      <option value="country">{tr('Country')}</option>
                      <option value="source">{tr('Source')}</option>
                      <option value="department">{tr('Department')}</option>
                      <option value="priority">{tr('Priority')}</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Validation info */}
            {!Object.values(importMapping).includes('email') && <div className="text-[10px] text-red-400 mb-3">{tr('Email mapping is required')}</div>}
            {!Object.values(importMapping).includes('first_name') && <div className="text-[10px] text-red-400 mb-3">{tr('First Name mapping is required')}</div>}
            {!Object.values(importMapping).includes('last_name') && <div className="text-[10px] text-red-400 mb-3">{tr('Last Name mapping is required')}</div>}

            <div className="flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground">{importCsvRows.length} rows to import</span>
              <div className="flex gap-2">
                <button onClick={() => setShowImportModal(false)} className="px-4 py-2 rounded-xl bg-secondary/20 text-xs font-semibold text-muted-foreground">{tr('Cancel')}</button>
                <button
                  disabled={importLoading || !Object.values(importMapping).includes('email') || !Object.values(importMapping).includes('first_name') || !Object.values(importMapping).includes('last_name')}
                  onClick={async () => {
                    setImportLoading(true);
                    try {
                      const mapped = importCsvRows.map(row => {
                        const obj: Record<string, string> = {};
                        Object.entries(importMapping).forEach(([colIdx, field]) => {
                          if (field && row[Number(colIdx)] !== undefined) obj[field] = row[Number(colIdx)];
                        });
                        return obj;
                      });
                      const res = await crmApi.importLeadsMapped(token, tenantId, mapped);
                      alert(tr('Imported: {created} created, {skipped} skipped', { created: res.created, skipped: res.skipped }));
                      setShowImportModal(false);
                      onLoadLeads(); onLoadDashboard();
                    } catch (err: any) { alert(tr('Import failed: ') + err.message); }
                    setImportLoading(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold shadow-lg disabled:opacity-50"
                >{importLoading ? tr('Importing...') : tr('Import {n} Leads', { n: importCsvRows.length })}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
