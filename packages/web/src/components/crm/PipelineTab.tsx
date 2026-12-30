'use client';
import type { Lead } from './types';
import { avatarColor, initials, ago, PhoneIcon } from './helpers';

const STAGE_META: Record<string, { label: string; accent: string }> = {
  NEW: { label: 'New', accent: 'border-sky-600/40' },
  CONTACTED: { label: 'Contacted', accent: 'border-amber-600/40' },
  INTERESTED: { label: 'Interested', accent: 'border-violet-600/40' },
  DEMO: { label: 'Demo', accent: 'border-fuchsia-600/40' },
  FTD: { label: 'FTD', accent: 'border-emerald-600/40' },
  CONVERTED: { label: 'Converted', accent: 'border-teal-600/40' },
};

const PRIORITY_RING: Record<string, string> = {
  LOW: 'border-sky-600/30 text-sky-700 dark:text-sky-300',
  MEDIUM: 'border-amber-600/30 text-amber-700 dark:text-amber-300',
  HIGH: 'border-orange-600/30 text-orange-700 dark:text-orange-300',
  VIP: 'border-fuchsia-600/30 text-fuchsia-700 dark:text-fuchsia-300',
};

export function PipelineTab({ leads, brokerConfig, onSelectLead }: {
  leads: Lead[];
  brokerConfig: any;
  onSelectLead: (lead: Lead) => void;
}) {
  const stages = ['NEW', 'CONTACTED', 'INTERESTED', 'DEMO', 'FTD', 'CONVERTED'];
  return (
    <div className="flex gap-3 overflow-x-auto pb-4" style={{ minHeight: 'calc(100vh - 180px)' }}>
      {stages.map(stage => {
        const meta = STAGE_META[stage];
        const stageLeads = leads.filter(l => l.status === stage);
        return (
          <div key={stage} className="w-[280px] shrink-0 flex flex-col">
            <div className={`flex items-center gap-2 mb-3 px-3 py-2.5 rounded-lg border-t-[2px] ${meta.accent} border-x border-b border-border bg-card`}>
              <span className="text-[10px] uppercase tracking-[0.18em] text-foreground">{meta.label}</span>
              <span className="ml-auto font-serif text-base tabular-nums">{stageLeads.length}</span>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto">
              {stageLeads.map(lead => (
                <div key={lead.id} onClick={() => onSelectLead(lead)}
                  className="bg-card border border-border rounded-lg p-3.5 cursor-pointer hover:border-foreground/30 transition-all group">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-9 h-9 rounded-lg ${avatarColor(lead.id)} flex items-center justify-center text-white text-[11px] font-serif`}>{initials(lead.first_name, lead.last_name)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">{lead.first_name} {lead.last_name}</div>
                      <div className="text-[10px] text-muted-foreground truncate">{lead.email}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 mt-2.5">
                    <span className={`text-[9px] px-1.5 py-0.5 rounded border uppercase tracking-[0.12em] font-medium ${PRIORITY_RING[lead.priority] || PRIORITY_RING.MEDIUM}`}>{lead.priority}</span>
                    <span className="text-[9px] uppercase tracking-[0.12em] text-muted-foreground">{lead.source}</span>
                    <div className="flex-1" />
                    {lead.phone && (
                      <button onClick={e => { e.stopPropagation(); const sipUri = brokerConfig?.sip_domain ? `sip:${lead.phone}@${brokerConfig.sip_domain}` : `sip:${lead.phone}`; window.open(sipUri, '_self'); }}
                        className="opacity-0 group-hover:opacity-100 w-6 h-6 flex items-center justify-center rounded-full border border-emerald-600/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/5 transition-all">
                        <PhoneIcon />
                      </button>
                    )}
                  </div>
                  {lead.last_contact && <div className="text-[9px] uppercase tracking-[0.12em] text-muted-foreground mt-2">{ago(lead.last_contact)}</div>}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
