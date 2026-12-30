'use client';
import { tr } from '@/lib/tr';
import { useEffect, useMemo, useState } from 'react';
import { crmApi } from '@/lib/api';
import type { Lead, Agent } from './types';
import {
  STATUS_CONFIG, PRIORITY_CONFIG, COUNTRY_FLAGS,
  fmt, fmtDate, fmtTime, ago, initials, avatarColor,
  CloseIcon, PhoneIcon, MailIcon,
} from './helpers';

/** Lead detail tabs, translated with tr() (lib/crm-fr.ts). */
const LEAD_TAB_LABELS: Record<string, string> = {
  activity: 'Activity', notes: 'Notes', calls: 'Calls', tasks: 'Tasks', kyc: 'KYC', trades: 'Trades',
};

export function LeadDetail({ lead, agents, token, tenantId, onClose, onRefresh, sipDomain }: {
  lead: Lead; agents: Agent[]; token: string; tenantId: string; onClose: () => void; onRefresh: () => void; sipDomain?: string;
}) {
  const [detail, setDetail] = useState<Lead | null>(null);
  const [noteText, setNoteText] = useState('');
  const [showCallLog, setShowCallLog] = useState(false);
  const [callStatus, setCallStatus] = useState('COMPLETED');
  const [callDuration, setCallDuration] = useState(0);
  const [callNotes, setCallNotes] = useState('');
  const [callRecordingUrl, setCallRecordingUrl] = useState('');
  const [tab, setTab] = useState<'activity' | 'notes' | 'calls' | 'tasks' | 'kyc' | 'trades'>('activity');
  const [kycData, setKycData] = useState<any>(null);
  const [kycLoading, setKycLoading] = useState(false);
  const [showSendEmail, setShowSendEmail] = useState(false);
  const [emailTemplatesList, setEmailTemplatesList] = useState<any[]>([]);
  const [userTrades, setUserTrades] = useState<any[]>([]);
  const [tradesLoading, setTradesLoading] = useState(false);
  const [geoData, setGeoData] = useState<any>(null);
  const [weatherData, setWeatherData] = useState<any>(null);
  // 17 Dec 2026: "Create client account" (lead -> client), password shown once.
  const [converting, setConverting] = useState(false);
  const [convertError, setConvertError] = useState('');
  const [newClient, setNewClient] = useState<{ email: string; password?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const reload = async () => {
    try { const res = await crmApi.getLead(token, tenantId, lead.id); setDetail(res); } catch {}
  };
  useEffect(() => { reload(); }, [lead.id]); // eslint-disable-line
  useEffect(() => {
    const ip = (detail || lead).ip_address;
    if (ip && ip.trim()) {
      crmApi.getGeo(token, tenantId, ip).then(r => {
        setGeoData(r);
        // Fetch weather if we have coordinates
        if (r?.lat && r?.lon) {
          fetch(`https://api.open-meteo.com/v1/forecast?latitude=${r.lat}&longitude=${r.lon}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`)
            .then(res => res.json())
            .then(w => setWeatherData(w?.current || null))
            .catch(() => {});
        }
      }).catch(() => {});
    }
  }, [detail?.ip_address, lead.ip_address]); // eslint-disable-line

  const d = detail || lead;
  const statusConf = STATUS_CONFIG[d.status] || STATUS_CONFIG.NEW;
  const priorityConf = PRIORITY_CONFIG[d.priority] || PRIORITY_CONFIG.MEDIUM;

  const handleConvert = async () => {
    const target = detail ?? lead;
    if (!window.confirm(tr('Create a client account for {name} ({email})?', { name: `${target.first_name} ${target.last_name}`, email: target.email }) + '\n\n' + tr('A temporary password will be shown once for you to give to the client.'))) return;
    setConverting(true); setConvertError('');
    try {
      const res = await crmApi.convertLead(token, tenantId, lead.id, {});
      setNewClient({ email: target.email, password: res?.temporary_password });
      setCopied(false);
      reload(); onRefresh();
    } catch (e) { setConvertError((e as Error).message); }
    setConverting(false);
  };
  const handleStatusChange = async (status: string) => { await crmApi.updateLead(token, tenantId, lead.id, { status }); reload(); onRefresh(); };
  const handleAssign = async (assigned_to: string | null) => { await crmApi.updateLead(token, tenantId, lead.id, { assigned_to }); reload(); onRefresh(); };
  const handlePriority = async (priority: string) => { await crmApi.updateLead(token, tenantId, lead.id, { priority }); reload(); onRefresh(); };
  const handleAddNote = async () => { if (!noteText.trim()) return; await crmApi.createNote(token, tenantId, { lead_id: lead.id, content: noteText }); setNoteText(''); reload(); };
  const handleLogCall = async () => { await crmApi.logCall(token, tenantId, { lead_id: lead.id, direction: 'OUTBOUND', status: callStatus, duration: callDuration, notes: callNotes, recording_url: callRecordingUrl }); setCallNotes(''); setCallDuration(0); setCallRecordingUrl(''); setShowCallLog(false); reload(); onRefresh(); };
  const handleCall = () => { if (d.phone) { const sipUri = sipDomain ? `sip:${d.phone}@${sipDomain}` : `sip:${d.phone}`; window.open(sipUri, '_self'); } setShowCallLog(true); };

  // Build activity timeline from notes + calls
  const activities = useMemo(() => {
    if (!detail) return [];
    const items: { type: string; data: any; time: string }[] = [];
    (detail.notes || []).forEach(n => items.push({ type: 'note', data: n, time: n.created_at }));
    (detail.calls || []).forEach(c => items.push({ type: 'call', data: c, time: c.created_at }));
    return items.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
  }, [detail]);

  return (
    <div className="fixed inset-0 z-50 flex" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div className="relative ml-auto w-full sm:w-[600px] bg-card h-full overflow-hidden flex flex-col border-l border-border shadow-2xl" onClick={e => e.stopPropagation()}>
        {/* Design refresh (30/12/2026) — editorial header with orange
            masthead rule, serif name, uppercase tracked meta row, ghost
            action pills. Matches the public presentation's hero card
            treatment. */}
        <div className="shrink-0 bg-card border-b border-border">
          <div className="h-[2px] w-full bg-orange-600" />
          <div className="px-6 py-5">
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-4 min-w-0">
                <div className={`w-14 h-14 rounded-full ${avatarColor(d.id)} flex items-center justify-center text-white font-serif text-base shrink-0`}>
                  {initials(d.first_name, d.last_name)}
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600">
                    {tr('Lead')} · #{d.lead_number || '—'}
                  </div>
                  <h2 className="font-serif italic text-[28px] tracking-tight text-foreground leading-[1.05] mt-0.5 truncate flex items-center gap-2">
                    {d.first_name} {d.last_name}
                    {d.country && COUNTRY_FLAGS[d.country] && <span className="text-base not-italic">{COUNTRY_FLAGS[d.country]}</span>}
                  </h2>
                  <p className="text-xs text-muted-foreground truncate">{d.email}</p>
                  {d.phone && <p className="text-xs text-muted-foreground font-mono truncate">{d.phone}</p>}
                </div>
              </div>
              <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-secondary/50 text-muted-foreground shrink-0"><CloseIcon /></button>
            </div>

            {/* Action bar — outlined restrained buttons, dark-stone primary
                for the one high-intent CTA (Create client account). */}
            <div className="flex items-center gap-2 mt-5 flex-wrap">
              <button onClick={handleCall}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-border text-foreground/80 hover:text-foreground hover:border-foreground/30 text-[11px] font-medium transition-colors">
                <PhoneIcon /> {tr('Call')}
              </button>
              <button onClick={async () => {
                  const tpls = await crmApi.getEmailTemplates(token, tenantId).catch(() => []);
                  setEmailTemplatesList(tpls || []);
                  setShowSendEmail(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-border text-foreground/80 hover:text-foreground hover:border-foreground/30 text-[11px] font-medium transition-colors">
                <MailIcon /> {tr('Send Email')}
              </button>
              {d.status === 'CONVERTED' || d.converted_user_id ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">{tr('Client account')}</span>
              ) : (
                <button onClick={handleConvert} disabled={converting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 hover:bg-stone-800 dark:hover:bg-stone-100 text-[11px] font-medium transition-colors disabled:opacity-50">
                  {converting ? tr('Creating…') : tr('Create client account')}
                  {!converting && <span aria-hidden className="text-orange-500">→</span>}
                </button>
              )}
              <div className="ml-auto flex items-center gap-1.5">
                <span className={`text-[9px] uppercase tracking-[0.14em] px-2 py-1 rounded-md font-semibold border ${statusConf.bg} ${statusConf.color}`}>{statusConf.label}</span>
                <span className={`text-[9px] uppercase tracking-[0.14em] px-2 py-1 rounded-md font-semibold ${priorityConf.bg} ${priorityConf.color}`}>{priorityConf.label}</span>
              </div>
            </div>
          </div>
        </div>

        {(newClient || convertError) && (
          <div className="shrink-0 border-b border-border px-6 py-3">
            {convertError && <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{convertError}</div>}
            {newClient && (
              <div className="text-xs bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2.5">
                <div className="font-semibold text-foreground">{tr('Client account created for {email}', { email: newClient.email })}</div>
                {newClient.password ? (
                  <>
                    <div className="text-muted-foreground mt-0.5">{tr('Temporary password, shown only once. Give it to the client privately; they can change it with "Forgot password".')}</div>
                    <div className="flex items-center gap-2 mt-2">
                      <code className="font-mono text-sm bg-background border border-border rounded-lg px-2.5 py-1 select-all">{newClient.password}</code>
                      <button type="button" className="px-2.5 py-1 rounded-lg bg-secondary hover:bg-secondary/70"
                        onClick={() => { navigator.clipboard.writeText(newClient.password!).then(() => setCopied(true)).catch(() => {}); }}>
                        {copied ? tr('Copied') : tr('Copy')}
                      </button>
                      <button type="button" className="ml-auto text-muted-foreground hover:text-foreground" onClick={() => setNewClient(null)}>{tr('Done')}</button>
                    </div>
                  </>
                ) : null}
              </div>
            )}
          </div>
        )}

        {/* Quick edits */}
        <div className="shrink-0 border-b border-border px-6 py-3 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="text-[10px] text-muted-foreground font-medium block mb-1">{tr('Status')}</label>
            <select value={d.status} onChange={e => handleStatusChange(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-2.5 py-1.5 text-[11px] font-medium focus:outline-none focus:ring-1 focus:ring-primary/30">
              {Object.entries(STATUS_CONFIG).filter(([k]) => k !== 'CONVERTED' || d.status === 'CONVERTED').map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground font-medium block mb-1">{tr('Department')}</label>
            <select value={d.department} onChange={async e => { await crmApi.updateLead(token, tenantId, lead.id, { department: e.target.value, assigned_to: null }); reload(); onRefresh(); }}
              className={`w-full border rounded-lg px-2.5 py-1.5 text-[11px] font-bold focus:outline-none focus:ring-1 focus:ring-primary/30 ${d.department === 'SELLER' ? 'bg-orange-500/10 border-orange-500/20 text-orange-400' : 'bg-orange-500/10 border-orange-500/20 text-orange-400'}`}>
              <option value="SELLER">SELLER</option>
              <option value="RETENTION">RETENTION</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground font-medium block mb-1">{tr('Assigned To')}</label>
            <select value={d.assigned_to || ''} onChange={e => handleAssign(e.target.value || null)}
              className="w-full bg-background border border-border rounded-lg px-2.5 py-1.5 text-[11px] font-medium focus:outline-none focus:ring-1 focus:ring-primary/30">
              <option value="">{tr('Unassigned')}</option>
              {agents.map(a => <option key={a.id} value={a.id}>{a.name} ({a.role})</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground font-medium block mb-1">{tr('Priority')}</label>
            <select value={d.priority} onChange={e => handlePriority(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-2.5 py-1.5 text-[11px] font-medium focus:outline-none focus:ring-1 focus:ring-primary/30">
              {Object.entries(PRIORITY_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
        </div>

        {/* Info cards */}
        <div className="shrink-0 border-b border-border px-6 py-3">
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              { label: tr('Source'), value: d.source, sub: d.affiliate?.name },
              { label: tr('Created'), value: ago(d.created_at) },
              { label: tr('Last Contact'), value: d.last_contact ? ago(d.last_contact) : tr('Never') },
              { label: 'FTD', value: Number(d.ftd_amount) > 0 ? fmt(d.ftd_amount) : '—' },
            ].map((item, i) => (
              <div key={i} className="bg-secondary/5 rounded-lg px-2 py-2">
                <div className="text-[9px] text-muted-foreground font-medium uppercase tracking-wider">{item.label}</div>
                <div className="text-[11px] font-semibold mt-0.5">{item.value}</div>
                {item.sub && <div className="text-[9px] text-muted-foreground">{item.sub}</div>}
              </div>
            ))}
          </div>
          {/* IP Geolocation card */}
          {d.ip_address && geoData && (geoData.city || geoData.country) && (
            <div className="mt-2 bg-secondary/5 rounded-lg px-3 py-2 flex items-center gap-3">
              <span className="text-base">{geoData.countryCode && COUNTRY_FLAGS[geoData.countryCode] ? COUNTRY_FLAGS[geoData.countryCode] : '🌍'}</span>
              <div className="flex-1 text-[10px]">
                <div className="font-semibold">{[geoData.city, geoData.country].filter(Boolean).join(', ')}</div>
                <div className="text-muted-foreground">{geoData.timezone}{geoData.isp ? ` · ${geoData.isp}` : ''}</div>
              </div>
              {weatherData && (
                <div className="text-right">
                  <div className="text-sm font-bold">{weatherData.temperature_2m ? `${Math.round(weatherData.temperature_2m)}°C` : ''}</div>
                  <div className="text-[9px] text-muted-foreground">{weatherData.wind_speed_10m ? `${Math.round(weatherData.wind_speed_10m)} km/h` : ''}</div>
                  <div className="text-base">{(() => {
                    const wc = weatherData.weather_code;
                    if (wc === 0) return '☀️';
                    if (wc <= 3) return '⛅';
                    if (wc <= 49) return '🌫️';
                    if (wc <= 59) return '🌧️';
                    if (wc <= 69) return '🌨️';
                    if (wc <= 79) return '🌨️';
                    if (wc <= 84) return '🌧️';
                    if (wc <= 99) return '⛈️';
                    return '🌤️';
                  })()}</div>
                </div>
              )}
              <div className="text-[9px] text-muted-foreground font-mono">{d.ip_address}</div>
            </div>
          )}
        </div>

        {/* Call log mini-form */}
        {showCallLog && (
          <div className="shrink-0 border-b border-border px-6 py-3 bg-green-500/5">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-semibold text-green-400">{tr('Log Call')}</span>
              <select value={callStatus} onChange={e => setCallStatus(e.target.value)} className="text-[10px] bg-background border border-border rounded-lg px-2 py-1">
                {['COMPLETED', 'NO_ANSWER', 'VOICEMAIL', 'BUSY'].map(s => <option key={s}>{s.replace(/_/g, ' ')}</option>)}
              </select>
              <input type="number" value={callDuration} onChange={e => setCallDuration(Number(e.target.value))} placeholder="0s" className="w-16 text-[10px] bg-background border border-border rounded-lg px-2 py-1" />
            </div>
            <div className="flex gap-2 mb-2">
              <input value={callNotes} onChange={e => setCallNotes(e.target.value)} placeholder={tr('Call notes...')} onKeyDown={e => e.key === 'Enter' && handleLogCall()}
                className="flex-1 text-xs bg-background border border-border rounded-lg px-3 py-2 focus:outline-none" />
            </div>
            <div className="flex gap-2">
              <input value={callRecordingUrl} onChange={e => setCallRecordingUrl(e.target.value)} placeholder={tr('Recording URL (optional)')}
                className="flex-1 text-xs bg-background border border-border rounded-lg px-3 py-2 focus:outline-none" />
              <button onClick={handleLogCall} className="px-3 py-2 rounded-lg bg-green-500 text-white text-xs font-semibold">{tr('Save')}</button>
              <button onClick={() => setShowCallLog(false)} className="px-3 py-2 rounded-lg bg-secondary/30 text-xs">{tr('Cancel')}</button>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="shrink-0 flex border-b border-border px-6 overflow-x-auto">
          {((['activity', 'notes', 'calls', 'tasks', 'kyc'] as const) as readonly string[]).concat(d.converted_user_id ? ['trades'] : []).map(t => (
            <button key={t} onClick={() => { setTab(t as any); if (t === 'trades' && d.converted_user_id && userTrades.length === 0 && !tradesLoading) { setTradesLoading(true); crmApi.getUserTrades(token, tenantId, d.converted_user_id).then(r => setUserTrades(r || [])).catch(() => {}).finally(() => setTradesLoading(false)); } }}
              className={`px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] border-b-2 transition-colors whitespace-nowrap ${tab === t ? 'border-orange-600 text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
              {tr(LEAD_TAB_LABELS[t] ?? t)}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {/* Add note input — always visible */}
          {(tab === 'activity' || tab === 'notes') && (
            <div className="flex gap-2">
              <input value={noteText} onChange={e => setNoteText(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddNote()}
                placeholder={tr('Write a note...')} className="flex-1 bg-background border border-border rounded-lg px-4 py-2.5 text-xs focus:outline-none focus:border-foreground/30 transition-colors" />
              <button onClick={handleAddNote} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 text-xs font-medium hover:bg-stone-800 dark:hover:bg-stone-100 transition-colors">
                {tr('Add')} <span aria-hidden className="text-orange-500">→</span>
              </button>
            </div>
          )}

          {/* Activity timeline */}
          {tab === 'activity' && activities.map((item, i) => (
            <div key={i} className="flex gap-3">
              <div className="flex flex-col items-center">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] shrink-0 ${item.type === 'call' ? 'bg-green-500/20 text-green-400' : 'bg-orange-500/20 text-orange-400'}`}>
                  {item.type === 'call' ? '📞' : '📝'}
                </div>
                {i < activities.length - 1 && <div className="w-px flex-1 bg-border/50 mt-1" />}
              </div>
              <div className="flex-1 pb-4">
                <div className="text-xs">
                  {item.type === 'call'
                    ? <><span className="font-semibold">{item.data.agent_name || 'Agent'}</span> · {item.data.direction} call · {item.data.status.replace(/_/g, ' ')}{item.data.duration > 0 ? ` · ${Math.floor(item.data.duration / 60)}:${String(item.data.duration % 60).padStart(2, '0')}` : ''}</>
                    : <><span className="font-semibold">{item.data.author_name || 'Agent'}</span> · {item.data.content}</>
                  }
                </div>
                {item.type === 'call' && item.data.notes && <div className="text-[11px] text-muted-foreground mt-0.5">{item.data.notes}</div>}
                <div className="text-[10px] text-muted-foreground mt-1">{ago(item.time)}</div>
              </div>
            </div>
          ))}

          {tab === 'notes' && detail?.notes?.map(n => (
            <div key={n.id} className="bg-secondary/5 rounded-xl px-4 py-3 border border-border/30">
              <p className="text-xs">{n.content}</p>
              <p className="text-[10px] text-muted-foreground mt-2"><span className="font-semibold">{n.author_name || 'Agent'}</span> · {fmtTime(n.created_at)} · {n.type}</p>
            </div>
          ))}

          {tab === 'calls' && detail?.calls?.map(c => (
            <div key={c.id} className="bg-secondary/5 rounded-xl px-4 py-3 border border-border/30">
              <div className="flex items-center gap-3">
                <div className={`w-2.5 h-2.5 rounded-full ${c.status === 'COMPLETED' ? 'bg-green-400' : c.status === 'NO_ANSWER' ? 'bg-red-400' : 'bg-yellow-400'}`} />
                <div className="flex-1">
                  <div className="text-xs font-medium"><span className="font-semibold">{c.agent_name || 'Agent'}</span> · {c.direction} · {c.status.replace(/_/g, ' ')}</div>
                  {c.notes && <p className="text-[10px] text-muted-foreground mt-0.5">{c.notes}</p>}
                </div>
                <div className="text-[10px] text-muted-foreground text-right">
                  {c.duration > 0 && <div>{Math.floor(c.duration / 60)}:{String(c.duration % 60).padStart(2, '0')}</div>}
                  <div>{ago(c.created_at)}</div>
                </div>
              </div>
              {c.recording_url && (
                <div className="mt-2 flex items-center gap-2">
                  <audio controls preload="none" className="h-8 w-full max-w-xs" style={{ minWidth: 200 }}>
                    <source src={c.recording_url} />
                  </audio>
                </div>
              )}
            </div>
          ))}

          {tab === 'tasks' && detail?.tasks?.map(t => (
            <div key={t.id} className="flex items-center gap-3 bg-secondary/5 rounded-xl px-4 py-3 border border-border/30">
              <div className={`w-2.5 h-2.5 rounded-full ${t.status === 'COMPLETED' ? 'bg-green-400' : t.status === 'PENDING' ? 'bg-yellow-400' : 'bg-orange-400'}`} />
              <div className="flex-1">
                <div className="text-xs font-semibold">{t.title}</div>
                <div className="text-[10px] text-muted-foreground">{t.type} · Due {fmtDate(t.due_at)}</div>
              </div>
            </div>
          ))}

          {/* KYC Tab */}
          {tab === 'kyc' && (() => {
            const loadKyc = async () => {
              setKycLoading(true);
              try { const res = await crmApi.getKycStatus(token, tenantId, lead.id); setKycData(res); } catch {}
              setKycLoading(false);
            };
            if (!kycData && !kycLoading) loadKyc();

            const ks = d.kyc_status || kycData?.kyc_status || 'NONE';
            const KYC_STATUS_COLORS: Record<string, string> = {
              NONE: 'bg-gray-500/10 text-gray-400', SENT: 'bg-orange-500/10 text-orange-400',
              IN_PROGRESS: 'bg-amber-500/10 text-amber-400', COMPLETED: 'bg-cyan-500/10 text-cyan-400',
              APPROVED: 'bg-green-500/10 text-green-400', REJECTED: 'bg-red-500/10 text-red-400',
              EXPIRED: 'bg-gray-500/10 text-gray-400',
            };

            return (
              <div className="space-y-3">
                {/* Status + Actions */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold">{tr('KYC Status:')}</span>
                    <span className={`text-[10px] px-2.5 py-1 rounded-lg font-bold ${KYC_STATUS_COLORS[ks] || KYC_STATUS_COLORS.NONE}`}>{ks}</span>
                  </div>
                  <div className="flex gap-1.5">
                    {(ks === 'NONE' || ks === 'EXPIRED' || ks === 'REJECTED') && (
                      <button onClick={async () => { await crmApi.sendKyc(token, tenantId, lead.id); setKycData(null); reload(); }}
                        className="text-[10px] px-3 py-1.5 rounded-lg bg-orange-500/15 text-orange-400 hover:bg-orange-500/25 font-semibold border border-orange-500/20">
                        {ks === 'NONE' ? tr('Send KYC') : tr('Resend KYC')}
                      </button>
                    )}
                    {ks === 'COMPLETED' && (
                      <>
                        <button onClick={async () => { await crmApi.approveKyc(token, tenantId, lead.id); setKycData(null); reload(); }}
                          className="text-[10px] px-3 py-1.5 rounded-lg bg-green-500/15 text-green-400 hover:bg-green-500/25 font-semibold border border-green-500/20">
                          {tr('Approve')}
                        </button>
                        <button onClick={async () => { const r = prompt(tr('Reason for rejection:')); if (r) { await crmApi.rejectKyc(token, tenantId, lead.id, r); setKycData(null); reload(); } }}
                          className="text-[10px] px-3 py-1.5 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 font-semibold border border-red-500/20">
                          {tr('Reject')}
                        </button>
                      </>
                    )}
                    {ks !== 'NONE' && (
                      <button onClick={() => { setKycData(null); }}
                        className="text-[10px] px-3 py-1.5 rounded-lg bg-secondary/20 text-muted-foreground hover:text-foreground font-semibold">
                        {tr('Refresh')}
                      </button>
                    )}
                  </div>
                </div>

                {/* KYC URL */}
                {(kycData?.kyc_url || d.kyc_url) && (
                  <div className="bg-secondary/5 rounded-xl px-4 py-3 border border-border/30">
                    <div className="text-[10px] text-muted-foreground mb-1">{tr('Verification Link')}</div>
                    <div className="flex items-center gap-2">
                      <code className="text-[10px] font-mono text-primary flex-1 truncate">{kycData?.kyc_url || d.kyc_url}</code>
                      <button onClick={() => navigator.clipboard.writeText(kycData?.kyc_url || d.kyc_url || '')}
                        className="text-[9px] px-2 py-1 rounded bg-primary/10 text-primary hover:bg-primary/20 font-semibold shrink-0">
                        {tr('Copy')}
                      </button>
                    </div>
                    {d.kyc_sent_at && <div className="text-[9px] text-muted-foreground mt-1">Sent {fmtTime(d.kyc_sent_at)}</div>}
                  </div>
                )}

                {/* Documents */}
                {kycData?.documents && kycData.documents.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold">Documents ({kycData.documents.length})</div>
                    {kycData.documents.map((doc: any) => (
                      <div key={doc.id} className="bg-secondary/5 rounded-xl overflow-hidden border border-border/30">
                        <div className="flex items-center justify-between px-4 py-2">
                          <div className="flex items-center gap-2">
                            <span className="text-base">{doc.type === 'selfie' ? '🤳' : doc.type === 'proof_of_address' ? '🏠' : '🪪'}</span>
                            <div>
                              <div className="text-[11px] font-semibold capitalize">{doc.type.replace(/_/g, ' ')}</div>
                              <div className="text-[9px] text-muted-foreground">{fmtTime(doc.createdAt)}</div>
                            </div>
                          </div>
                          {doc.url && (
                            <a href={doc.url} target="_blank" rel="noopener noreferrer"
                              className="text-[10px] px-3 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 font-semibold">
                              {tr('View')}
                            </a>
                          )}
                        </div>
                        {doc.url && (
                          <div className="border-t border-border/30">
                            <img src={doc.url} alt={doc.type} className="w-full max-h-[200px] object-contain bg-black/5" loading="lazy" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {kycData?.documents?.length === 0 && ks !== 'NONE' && (
                  <div className="text-center py-6 text-xs text-muted-foreground">{tr('No documents uploaded yet')}</div>
                )}
                {ks === 'NONE' && (
                  <div className="text-center py-6 text-xs text-muted-foreground">{tr('KYC not started. Click "Send KYC" to send verification link.')}</div>
                )}
              </div>
            );
          })()}

          {/* Trades Tab */}
          {tab === 'trades' && (() => {
            if (tradesLoading) return <div className="text-center py-8 text-xs text-muted-foreground">{tr('Loading trades...')}</div>;
            if (!d.converted_user_id) return <div className="text-center py-8 text-xs text-muted-foreground">{tr('Lead not yet converted to a client.')}</div>;
            if (userTrades.length === 0) return <div className="text-center py-8 text-xs text-muted-foreground">{tr('No closed trades found.')}</div>;
            return (
              <div className="space-y-2">
                <div className="text-xs font-semibold mb-2">{userTrades.length} Closed Trades</div>
                <div className="bg-card border border-border rounded-xl overflow-hidden">
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="border-b border-border bg-secondary/5">
                        <th className="text-left px-3 py-2 font-semibold text-muted-foreground">{tr('Symbol')}</th>
                        <th className="text-left px-3 py-2 font-semibold text-muted-foreground">{tr('Side')}</th>
                        <th className="text-right px-3 py-2 font-semibold text-muted-foreground">{tr('Volume')}</th>
                        <th className="text-right px-3 py-2 font-semibold text-muted-foreground">{tr('Open Price')}</th>
                        <th className="text-right px-3 py-2 font-semibold text-muted-foreground">{tr('Close Price')}</th>
                        <th className="text-right px-3 py-2 font-semibold text-muted-foreground">P&L</th>
                        <th className="text-right px-3 py-2 font-semibold text-muted-foreground">{tr('Date')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {userTrades.map((t: any) => (
                        <tr key={t.id} className="border-b border-border/30 hover:bg-secondary/5">
                          <td className="px-3 py-2 font-medium">{t.symbol}</td>
                          <td className="px-3 py-2"><span className={t.side === 'BUY' ? 'text-green-400' : 'text-red-400'}>{t.side}</span></td>
                          <td className="px-3 py-2 text-right font-mono">{t.volume}</td>
                          <td className="px-3 py-2 text-right font-mono">{fmt(t.open_price)}</td>
                          <td className="px-3 py-2 text-right font-mono">{fmt(t.close_price)}</td>
                          <td className={`px-3 py-2 text-right font-mono font-semibold ${t.pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>{t.pnl >= 0 ? '+' : ''}{fmt(t.pnl)}</td>
                          <td className="px-3 py-2 text-right text-muted-foreground">{fmtDate(t.close_time)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="bg-secondary/5 rounded-xl px-4 py-3 flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">{tr('Total P&L:')}</span>
                  <span className={`font-bold font-mono ${userTrades.reduce((s: number, t: any) => s + t.pnl, 0) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {fmt(userTrades.reduce((s: number, t: any) => s + t.pnl, 0))}
                  </span>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Send Email Modal */}
        {showSendEmail && (() => {
          const SendEmailModal = () => {
            const [selectedTpl, setSelectedTpl] = useState<any>(null);
            const [subject, setSubject] = useState('');
            const [bodyHtml, setBodyHtml] = useState('');
            const [sending, setSending] = useState(false);
            const [sent, setSent] = useState(false);
            const [err, setErr] = useState('');
            const [showPreview, setShowPreview] = useState(false);

            const selectTemplate = (tpl: any) => {
              setSelectedTpl(tpl);
              setSubject(tpl.subject);
              setBodyHtml(tpl.body_html);
            };

            const handleSend = async () => {
              if (!subject || !bodyHtml) { setErr(tr('Subject and body required')); return; }
              setSending(true); setErr('');
              try {
                await crmApi.sendEmail(token, tenantId, {
                  lead_id: d.id, to_email: d.email, to_name: `${d.first_name} ${d.last_name}`,
                  template_id: selectedTpl?.id, subject, body_html: bodyHtml,
                });
                setSent(true);
                setTimeout(() => { setShowSendEmail(false); reload(); }, 1500);
              } catch (e: any) { setErr(e.message); }
              setSending(false);
            };

            // Preview with variables replaced
            const previewHtml = bodyHtml
              .replace(/\{\{first_name\}\}/g, d.first_name)
              .replace(/\{\{last_name\}\}/g, d.last_name)
              .replace(/\{\{full_name\}\}/g, `${d.first_name} ${d.last_name}`)
              .replace(/\{\{email\}\}/g, d.email)
              .replace(/\{\{phone\}\}/g, d.phone || '')
              .replace(/\{\{company_name\}\}/g, 'Broker')
              .replace(/\{\{website\}\}/g, '#');

            return (
              <div className="absolute inset-0 z-20 bg-card flex flex-col">
                <div className="shrink-0 px-6 py-4 border-b border-border flex items-center justify-between">
                  <h3 className="text-sm font-bold">Send Email to {d.first_name} {d.last_name}</h3>
                  <button onClick={() => setShowSendEmail(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary/50 text-muted-foreground"><CloseIcon /></button>
                </div>

                {sent ? (
                  <div className="flex-1 flex items-center justify-center">
                    <div className="text-center">
                      <div className="text-4xl mb-3">✅</div>
                      <div className="text-sm font-bold text-green-400">Email sent to {d.email}</div>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
                    {/* Template picker */}
                    {!selectedTpl && (
                      <div>
                        <label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-2 block">{tr('Choose a template')}</label>
                        <div className="grid grid-cols-2 gap-2">
                          {emailTemplatesList.map(t => (
                            <button key={t.id} onClick={() => selectTemplate(t)}
                              className="text-left bg-secondary/5 border border-border rounded-xl p-3 hover:border-primary/30 transition-colors">
                              <div className="text-[11px] font-bold">{t.name}</div>
                              <div className="text-[9px] text-muted-foreground mt-0.5">{t.category}</div>
                            </button>
                          ))}
                          <button onClick={() => { setSelectedTpl({ id: null, name: 'Custom' }); setSubject(''); setBodyHtml(''); }}
                            className="text-left bg-secondary/5 border border-dashed border-border rounded-xl p-3 hover:border-primary/30 transition-colors">
                            <div className="text-[11px] font-bold text-muted-foreground">{tr('+ Custom Email')}</div>
                            <div className="text-[9px] text-muted-foreground mt-0.5">{tr('Write from scratch')}</div>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Editor */}
                    {selectedTpl && (
                      <>
                        <div className="flex items-center gap-2">
                          <button onClick={() => setSelectedTpl(null)} className="text-[10px] px-2.5 py-1 rounded-lg bg-secondary/20 text-muted-foreground hover:text-foreground">{tr('← Back')}</button>
                          <span className="text-xs font-semibold">{selectedTpl.name}</span>
                          <div className="flex-1" />
                          <button onClick={() => setShowPreview(!showPreview)} className="text-[10px] px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-semibold">{showPreview ? tr('Edit') : tr('Preview')}</button>
                        </div>

                        <div>
                          <label className="text-[10px] text-muted-foreground font-semibold mb-1 block">{tr('To')}</label>
                          <div className="bg-secondary/5 rounded-lg px-3 py-2 text-xs">{d.first_name} {d.last_name} &lt;{d.email}&gt;</div>
                        </div>

                        <div>
                          <label className="text-[10px] text-muted-foreground font-semibold mb-1 block">{tr('Subject')}</label>
                          <input value={subject} onChange={e => setSubject(e.target.value)}
                            className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20" />
                        </div>

                        {!showPreview ? (
                          <div>
                            <label className="text-[10px] text-muted-foreground font-semibold mb-1 block">{tr('Body')}</label>
                            <textarea value={bodyHtml} onChange={e => setBodyHtml(e.target.value)} rows={10}
                              className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs font-mono resize-y focus:outline-none focus:ring-2 focus:ring-primary/20" />
                            <div className="flex flex-wrap gap-1 mt-1">
                              {['{{first_name}}', '{{last_name}}', '{{company_name}}', '{{website}}'].map(v =>
                                <button key={v} onClick={() => setBodyHtml(bodyHtml + v)} className="text-[9px] px-1.5 py-0.5 rounded bg-secondary/20 text-muted-foreground hover:text-primary font-mono">{v}</button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div>
                            <label className="text-[10px] text-muted-foreground font-semibold mb-1 block">{tr('Preview')}</label>
                            <div className="bg-white rounded-xl border border-border p-4 text-sm text-black" dangerouslySetInnerHTML={{ __html: previewHtml }} />
                          </div>
                        )}

                        {err && <div className="text-xs text-red-400 bg-red-500/10 rounded-xl px-3 py-2">{err}</div>}

                        <button onClick={handleSend} disabled={sending || !subject || !bodyHtml}
                          className="w-full py-3 rounded-xl bg-orange-600 text-white font-bold text-xs disabled:opacity-40 shadow-lg shadow-orange-500/25">
                          {sending ? tr('Sending...') : tr('Send Email to {name}', { name: d.first_name })}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          };
          return <SendEmailModal />;
        })()}
      </div>
    </div>
  );
}
