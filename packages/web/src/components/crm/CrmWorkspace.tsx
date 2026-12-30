'use client';
// Broker admin console (30 Dec 2026) — CRM workspace renderable in ANY shell.
// The /crm standalone page wraps it with its own Sidebar; the /admin unified
// console drops it straight into its content area next to the Back Office tabs
// and the Dealing Desk, so switching between Back Office and CRM never swaps
// pages or menus. Everything the CRM needs lives here as internal state;
// `tab` and `setTab` are the only controlled props, which lets the admin
// sidebar drive which CRM screen is visible.
import { tr } from '@/lib/tr';
import { useEffect, useState, useRef } from 'react';
import { crmApi, adminApi } from '@/lib/api';
import type { Lang } from '@/lib/i18n';
import type { Lead, Agent, Affiliate, CrmTask } from '@/components/crm/types';
import { LeadDetail } from '@/components/crm/LeadDetail';
import { crmPagesFor } from '@/components/crm/Sidebar';
import { TopBar } from '@/components/crm/TopBar';
import { DashboardTab } from '@/components/crm/DashboardTab';
import { PipelineTab } from '@/components/crm/PipelineTab';
import { LeadsTab } from '@/components/crm/LeadsTab';
import { TasksTab } from '@/components/crm/TasksTab';
import { RetentionTab, type RetentionSubTab } from '@/components/crm/RetentionTab';
import { EmailsTab } from '@/components/crm/EmailsTab';
import { AffiliatesTab } from '@/components/crm/AffiliatesTab';
import { ReportsTab } from '@/components/crm/ReportsTab';
import { NewLeadModal } from '@/components/crm/NewLeadModal';
import { NewAffiliateModal } from '@/components/crm/NewAffiliateModal';
import { TemplateEditorModal } from '@/components/crm/TemplateEditorModal';

export type CrmTabKey = 'dashboard' | 'pipeline' | 'leads' | 'tasks' | 'affiliates' | 'retention' | 'emails' | 'reports';

export interface CrmWorkspaceProps {
  token: string;
  tenantId: string;
  /** Account identity for the TopBar avatar. Optional: null shows an "A" fallback. */
  admin: { name?: string; email?: string } | null;
  /** Controlled tab. The parent sidebar drives this. */
  tab: CrmTabKey;
  setTab: (t: CrmTabKey) => void;
  lang: Lang;
  /** i18n lookup for top-bar strings. Parent owns the language state. */
  T: (key: string) => string;
  /** Parent toggles the mobile sidebar; we only consume it in TopBar. */
  setMobileMenu: (b: boolean) => void;
  /** Called when the TopBar's brand switcher picks a new brand id. */
  onBrandSwitch?: (brandId: string) => void;
}

/**
 * Content-only CRM workspace. No sidebar, no login panel, no theme/language
 * state — the parent shell owns those. Renders TopBar + the current tab's
 * body + the CRM modals (new lead, new affiliate, template editor, lead
 * detail slide-over).
 */
export function CrmWorkspace({ token, tenantId, admin, tab, setTab, lang, T, setMobileMenu, onBrandSwitch }: CrmWorkspaceProps) {
  const [me, setMe] = useState<{ role: string; permissions: string[]; execution_mode?: string } | null>(null);
  const [department, setDepartment] = useState<'ALL' | 'SELLER' | 'RETENTION'>('ALL');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [affiliates, setAffiliates] = useState<Affiliate[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  // 30 Dec 2026 — filter bar: country, kyc_status, assigned_to (owner or
  // "NONE" for unassigned). Empty strings mean "all", kept on the workspace
  // so paging and refreshes carry them.
  const [countryFilter, setCountryFilter] = useState('');
  const [kycFilter, setKycFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [totalLeads, setTotalLeads] = useState(0);
  const [showNewLead, setShowNewLead] = useState(false);
  const [showNewAffiliate, setShowNewAffiliate] = useState(false);

  // Retention Desk
  const [dealerClients, setDealerClients] = useState<any[]>([]);
  const [dealerPositions, setDealerPositions] = useState<any[]>([]);
  const [dealerInstruments, setDealerInstruments] = useState<any[]>([]);
  const [dealerSelectedClient, setDealerSelectedClient] = useState('');
  const [dealerSymbol, setDealerSymbol] = useState('');
  const [dealerSide, setDealerSide] = useState<'BUY' | 'SELL'>('BUY');
  const [dealerInvestAmount, setDealerInvestAmount] = useState('100');
  const [dealerOutcome, setDealerOutcome] = useState<'open' | 'win' | 'lose'>('win');
  const [dealerPnl, setDealerPnl] = useState('');
  const [dealerDuration, setDealerDuration] = useState('1');
  const [dealerDurationUnit, setDealerDurationUnit] = useState<'s' | 'm' | 'h'>('m');
  const [dealerReason, setDealerReason] = useState('Retention bonus');
  const [dealerLoading, setDealerLoading] = useState(false);
  const [dealerResult, setDealerResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [bulkSelectedMap, setBulkSelectedMap] = useState<Record<string, boolean>>({});
  const bulkSelectedCount = Object.values(bulkSelectedMap).filter(Boolean).length;
  const getBulkSelectedIds = () => Object.keys(bulkSelectedMap).filter((k) => bulkSelectedMap[k]);
  const [bulkSymbol, setBulkSymbol] = useState('BTCUSD');
  const [bulkSide, setBulkSide] = useState<'BUY' | 'SELL'>('BUY');
  const [bulkInvestPct, setBulkInvestPct] = useState('10');
  const [bulkOutcome, setBulkOutcome] = useState<'open' | 'win' | 'lose'>('win');
  const [bulkPnlPct, setBulkPnlPct] = useState('15');
  const [bulkDuration, setBulkDuration] = useState('5');
  const [bulkDurationUnit, setBulkDurationUnit] = useState<'s' | 'm' | 'h'>('m');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkResult, setBulkResult] = useState<any>(null);
  const [retentionTab, setRetentionTab] = useState<RetentionSubTab>('bulk');

  // Email
  const [emailTemplates, setEmailTemplates] = useState<any[]>([]);
  const [brokerConfig, setBrokerConfig] = useState<any>(null);
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<any>(null);
  const [reports, setReports] = useState<any>(null);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [filterClientId, setFilterClientId] = useState<string | null>(null);

  // MetaMask SES lockdown breaks React hook deps comparison, so loaders read
  // the current token/tenant from refs rather than through the deps array.
  const tokenRef = useRef(token); tokenRef.current = token;
  const tenantIdRef = useRef(tenantId); tenantIdRef.current = tenantId;

  const dealerFetch = async (path: string, opts: RequestInit = {}) => {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}${path}`, {
      ...opts, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenRef.current}`, 'X-Tenant-ID': tenantIdRef.current, ...(opts.headers as Record<string, string>) },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    return data.data;
  };

  const loadDashboard = async () => { if (!tokenRef.current) return; try { const dep = department === 'ALL' ? undefined : department; const res = await crmApi.getDashboard(tokenRef.current, tenantIdRef.current, dep); setDashboard(res); } catch {} };
  const loadLeads = async () => {
    if (!tokenRef.current) return;
    const params: Record<string, string> = { limit: '100' };
    if (search) params.search = search;
    if (statusFilter) params.status = statusFilter;
    if (department !== 'ALL') params.department = department;
    if (countryFilter) params.country = countryFilter;
    if (kycFilter) params.kyc_status = kycFilter;
    if (ownerFilter) params.assigned_to = ownerFilter;
    try {
      const res = await crmApi.getLeads(tokenRef.current, tenantIdRef.current, params);
      setLeads(res?.leads || res || []);
      setTotalLeads(res?.total || 0);
    } catch { setLeads([]); }
  };
  const loadAgents = async () => { if (!tokenRef.current) return; try { const res = await crmApi.getAgents(tokenRef.current, tenantIdRef.current); setAgents(res || []); } catch {} };
  const loadDealerData = async () => { if (!tokenRef.current) return; try { const c = await dealerFetch('/api/v1/dealer/clients'); setDealerClients(c || []); } catch {} try { const p = await dealerFetch('/api/v1/dealer/positions'); setDealerPositions(p || []); } catch {} try { const i = await dealerFetch('/api/v1/admin/instruments'); setDealerInstruments(i || []); } catch {} };
  const loadAffiliates = async () => { if (!tokenRef.current) return; try { const res = await crmApi.getAffiliates(tokenRef.current, tenantIdRef.current); setAffiliates(res || []); } catch {} };
  const loadTasks = async () => { if (!tokenRef.current) return; try { const res = await crmApi.getTasks(tokenRef.current, tenantIdRef.current, { my: 'true' }); setTasks(res || []); } catch {} };

  useEffect(() => { if (token) adminApi.getMe(token, tenantIdRef.current).then(setMe).catch(() => setMe({ role: 'none', permissions: [] })); }, [token]); // eslint-disable-line
  useEffect(() => { if (token) { loadDashboard(); loadLeads(); loadAgents(); loadTasks(); loadAffiliates(); crmApi.getBrokerConfig(tokenRef.current, tenantIdRef.current).then((r) => setBrokerConfig(r)).catch(() => {}); } }, [token, department]); // eslint-disable-line
  useEffect(() => { if (token && tab === 'retention') loadDealerData(); }, [token, tab]); // eslint-disable-line
  useEffect(() => {
    if (token && tab === 'emails') {
      crmApi.getEmailTemplates(tokenRef.current, tenantIdRef.current).then((r) => setEmailTemplates(r || [])).catch(() => {});
      crmApi.getBrokerConfig(tokenRef.current, tenantIdRef.current).then((r) => setBrokerConfig(r)).catch(() => {});
    }
  }, [token, tab]); // eslint-disable-line
  useEffect(() => { if (token) loadLeads(); }, [search, statusFilter, countryFilter, kycFilter, ownerFilter]); // eslint-disable-line
  useEffect(() => {
    if (token && tab === 'reports' && !reports && !reportsLoading) {
      setReportsLoading(true);
      crmApi.getReports(tokenRef.current, tenantIdRef.current).then((r) => setReports(r)).catch(() => {}).finally(() => setReportsLoading(false));
    }
  }, [token, tab]); // eslint-disable-line
  useEffect(() => {
    if (!token) return;
    const loadNotif = async () => {
      try { const res = await crmApi.getNotifications(tokenRef.current, tenantIdRef.current); setNotifications(res?.data || res || []); setUnreadCount(res?.unread || 0); } catch {}
    };
    loadNotif();
    const interval = setInterval(loadNotif, 15000);
    return () => clearInterval(interval);
  }, [token]); // eslint-disable-line

  // If the parent navigates to a CRM tab this account may not open, slide to
  // the first allowed one so the content area doesn't render a blank body.
  const userRole = me?.role || 'admin';
  const allowedTabs = me ? crmPagesFor(me.role, me.permissions, me.execution_mode).map((n) => n.key) : [];
  if (me && allowedTabs.length > 0 && !allowedTabs.includes(tab)) {
    queueMicrotask(() => setTab(allowedTabs[0] as CrmTabKey));
  }

  const handleDealerTrade = async () => {
    if (!dealerSelectedClient || !dealerSymbol) return;
    setDealerLoading(true); setDealerResult(null);
    try {
      const pnlCents = dealerOutcome === 'win' ? Math.abs(parseFloat(dealerPnl || '0')) * 100
        : dealerOutcome === 'lose' ? -Math.abs(parseFloat(dealerPnl || '0')) * 100 : undefined;
      let closeAfterSeconds: number | undefined;
      if (pnlCents !== undefined && dealerDuration) {
        const dur = parseFloat(dealerDuration);
        if (dur > 0) closeAfterSeconds = dealerDurationUnit === 'h' ? dur * 3600 : dealerDurationUnit === 'm' ? dur * 60 : dur;
      }
      await dealerFetch('/api/v1/dealer/create-trade', {
        method: 'POST',
        body: JSON.stringify({
          user_id: dealerSelectedClient,
          symbol: dealerSymbol,
          side: dealerSide,
          volume: 0.1,
          invest_amount: parseFloat(dealerInvestAmount) * 100,
          pnl_target: pnlCents,
          close_after_seconds: closeAfterSeconds,
          reason: dealerReason || 'CRM Retention',
        }),
      });
      const client = dealerClients.find((c) => c.id === dealerSelectedClient);
      const outStr = dealerOutcome === 'win' ? `WIN +$${dealerPnl}` : dealerOutcome === 'lose' ? `LOSE -$${dealerPnl}` : 'OPEN';
      setDealerResult({ ok: true, msg: `${dealerSide} $${dealerInvestAmount} ${dealerSymbol} for ${client?.name || 'Client'} — ${outStr}` });
      setDealerPnl(''); setDealerReason('Retention bonus');
      loadDealerData();
    } catch (e: any) { setDealerResult({ ok: false, msg: e.message }); }
    setDealerLoading(false);
  };

  const handleCloseDealerTrade = async (tradeId: string, pnlOverride?: number) => {
    try {
      await dealerFetch(`/api/v1/dealer/close-trade/${tradeId}`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Closed from CRM Retention', pnl_override: pnlOverride }),
      });
      loadDealerData();
    } catch {}
  };

  const handleBulkTrade = async () => {
    if (bulkSelectedCount === 0) return;
    setBulkLoading(true); setBulkResult(null);
    try {
      let closeAfterSeconds: number | undefined;
      if (bulkOutcome !== 'open' && bulkDuration) {
        const dur = parseFloat(bulkDuration);
        closeAfterSeconds = bulkDurationUnit === 'h' ? dur * 3600 : bulkDurationUnit === 'm' ? dur * 60 : dur;
      }
      const res = await crmApi.bulkTrade(token, tenantId, {
        client_ids: getBulkSelectedIds(),
        symbol: bulkSymbol,
        side: bulkSide,
        invest_pct: parseFloat(bulkInvestPct),
        outcome: bulkOutcome,
        pnl_pct: bulkOutcome !== 'open' ? parseFloat(bulkPnlPct) : undefined,
        close_after_seconds: closeAfterSeconds,
        reason: 'Bulk trade from CRM',
      });
      setBulkResult(res);
      loadDealerData();
    } catch (e: any) { setBulkResult({ error: e.message }); }
    setBulkLoading(false);
  };

  // Admins can edit CRM config (email templates header, etc.); other roles need crm.config.
  const canEditConfig = userRole === 'admin' || !!me?.permissions?.includes('crm.config');

  return (
    <div className="flex-1 overflow-auto">
      <TopBar
        tab={tab}
        department={department}
        setMobileMenu={setMobileMenu}
        token={tokenRef.current}
        tenantId={tenantIdRef.current}
        notifications={notifications}
        unreadCount={unreadCount}
        setUnreadCount={setUnreadCount}
        showNotifications={showNotifications}
        setShowNotifications={setShowNotifications}
        setSelectedLead={setSelectedLead}
        T={T}
        onBrandSwitch={onBrandSwitch || (() => {})}
      />
      <div className="p-3 lg:p-6">
        {tab === 'dashboard' && <DashboardTab dashboard={dashboard} T={T} />}
        {tab === 'pipeline' && <PipelineTab leads={leads} brokerConfig={brokerConfig} onSelectLead={setSelectedLead} />}
        {tab === 'leads' && (
          <LeadsTab
            leads={leads} totalLeads={totalLeads}
            search={search} setSearch={setSearch}
            statusFilter={statusFilter} setStatusFilter={setStatusFilter}
            countryFilter={countryFilter} setCountryFilter={setCountryFilter}
            kycFilter={kycFilter} setKycFilter={setKycFilter}
            ownerFilter={ownerFilter} setOwnerFilter={setOwnerFilter}
            department={department} agents={agents} brokerConfig={brokerConfig}
            token={token} tenantId={tenantId}
            onSelectLead={setSelectedLead} onShowNewLead={() => setShowNewLead(true)}
            onLoadLeads={loadLeads} onLoadDashboard={loadDashboard}
            userRole={me?.role || 'admin'} T={T}
          />
        )}
        {tab === 'tasks' && (
          <TasksTab tasks={tasks} token={token} tenantId={tenantId} onLoadTasks={loadTasks} />
        )}
        {tab === 'affiliates' && (
          <AffiliatesTab affiliates={affiliates} onShowNewAffiliate={() => setShowNewAffiliate(true)} />
        )}
        {tab === 'reports' && (
          <ReportsTab reports={reports} reportsLoading={reportsLoading} token={tokenRef.current} tenantId={tenantIdRef.current} setReports={setReports} setReportsLoading={setReportsLoading} T={T} />
        )}
        {tab === 'retention' && allowedTabs.includes('retention') && (
          <RetentionTab
            token={token} tenantId={tenantId}
            dealerClients={dealerClients} dealerPositions={dealerPositions} dealerInstruments={dealerInstruments}
            dealerSelectedClient={dealerSelectedClient} setDealerSelectedClient={setDealerSelectedClient}
            dealerSymbol={dealerSymbol} setDealerSymbol={setDealerSymbol}
            dealerSide={dealerSide} setDealerSide={setDealerSide}
            dealerInvestAmount={dealerInvestAmount} setDealerInvestAmount={setDealerInvestAmount}
            dealerOutcome={dealerOutcome} setDealerOutcome={setDealerOutcome}
            dealerPnl={dealerPnl} setDealerPnl={setDealerPnl}
            dealerDuration={dealerDuration} setDealerDuration={setDealerDuration}
            dealerDurationUnit={dealerDurationUnit} setDealerDurationUnit={setDealerDurationUnit}
            dealerReason={dealerReason} setDealerReason={setDealerReason}
            dealerLoading={dealerLoading} dealerResult={dealerResult}
            bulkSelectedMap={bulkSelectedMap} setBulkSelectedMap={setBulkSelectedMap}
            bulkSymbol={bulkSymbol} setBulkSymbol={setBulkSymbol}
            bulkSide={bulkSide} setBulkSide={setBulkSide}
            bulkInvestPct={bulkInvestPct} setBulkInvestPct={setBulkInvestPct}
            bulkOutcome={bulkOutcome} setBulkOutcome={setBulkOutcome}
            bulkPnlPct={bulkPnlPct} setBulkPnlPct={setBulkPnlPct}
            bulkDuration={bulkDuration} setBulkDuration={setBulkDuration}
            bulkDurationUnit={bulkDurationUnit} setBulkDurationUnit={setBulkDurationUnit}
            bulkLoading={bulkLoading} bulkResult={bulkResult}
            retentionTab={retentionTab} setRetentionTab={setRetentionTab}
            filterClientId={filterClientId} setFilterClientId={setFilterClientId}
            onDealerTrade={handleDealerTrade} onCloseDealerTrade={handleCloseDealerTrade} onBulkTrade={handleBulkTrade}
            onLoadDealerData={loadDealerData}
          />
        )}
        {tab === 'emails' && (
          <EmailsTab emailTemplates={emailTemplates} setEmailTemplates={setEmailTemplates} brokerConfig={brokerConfig} setBrokerConfig={setBrokerConfig} canEditConfig={canEditConfig} token={tokenRef.current} tenantId={tenantIdRef.current} onShowTemplateEditor={(tpl) => { setEditingTemplate(tpl); setShowTemplateEditor(true); }} />
        )}
      </div>

      {selectedLead && (
        <LeadDetail lead={selectedLead} agents={agents} token={token} tenantId={tenantId} onClose={() => setSelectedLead(null)} onRefresh={() => { loadLeads(); loadDashboard(); }} sipDomain={brokerConfig?.sip_domain || ''} />
      )}
      {showNewLead && (
        <NewLeadModal token={token} tenantId={tenantId} department={department} onClose={() => setShowNewLead(false)} onLoadLeads={loadLeads} onLoadDashboard={loadDashboard} />
      )}
      {showNewAffiliate && (
        <NewAffiliateModal token={token} tenantId={tenantId} onClose={() => setShowNewAffiliate(false)} onLoadAffiliates={loadAffiliates} />
      )}
      {showTemplateEditor && (
        <TemplateEditorModal editingTemplate={editingTemplate} token={tokenRef.current} tenantId={tenantIdRef.current} onClose={() => setShowTemplateEditor(false)} setEmailTemplates={setEmailTemplates} />
      )}
    </div>
  );
}
