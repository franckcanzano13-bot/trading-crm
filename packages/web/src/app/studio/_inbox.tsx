'use client';
import React from 'react';
import { Panel, Icon, Avatar, Pill, cn } from './_components';
import { INBOX, CLIENTS, DESKS, STATUS } from './_data';

const CH: Record<string, { icon: string; color: string; label: string }> = {
  chat: { icon: 'chat', color: '#8b5cf6', label: 'Live chat' },
  whatsapp: { icon: 'whatsapp', color: '#22c55e', label: 'WhatsApp' },
  email: { icon: 'mail', color: '#3b82f6', label: 'Email' },
  telegram: { icon: 'telegram', color: '#06b6d4', label: 'Telegram' },
};

const THREAD = [
  { me: false, t: 'Hello, I need to deposit 1k', at: '16:33' },
  { me: true, t: 'Bonjour Valentina ! Je peux vous guider. Souhaitez-vous payer par carte ou en crypto ?', at: '16:34' },
  { me: false, t: 'lookk at gooold 📈', at: '16:34' },
  { me: false, t: 'crypto please', at: '11:16' },
  { me: true, t: 'Parfait — je vous envoie le lien de dépôt sécurisé. Votre KYC est presque validé.', at: '11:17' },
];

export function Inbox() {
  const [sel, setSel] = React.useState(1);
  const conv = INBOX.find((i) => i.id === sel)!;
  const client = CLIENTS.find((c) => c.name === conv.name);
  return (
    <div className="flex h-[calc(100vh-150px)] gap-4">
      {/* list */}
      <Panel pad={false} className="flex w-80 shrink-0 flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-border p-4"><h2 className="text-sm font-semibold">Boîte unifiée</h2><span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-500">6 non lus</span></div>
        <div className="flex-1 overflow-y-auto">
          {INBOX.map((i) => {
            const ch = CH[i.channel];
            return (
              <button key={i.id} onClick={() => setSel(i.id)} className={cn('flex w-full items-center gap-3 border-b border-border/50 p-3 text-left transition-colors hover:bg-muted/40', sel === i.id && 'bg-primary/5')}>
                <div className="relative"><Avatar initials={i.initials} color="#6366f1" flag={i.flag} size={40} online={i.online} />
                  <span className="absolute -bottom-1 -left-1 inline-flex h-4 w-4 items-center justify-center rounded-full ring-2 ring-card" style={{ background: ch.color }}><Icon name={ch.icon} size={9} className="text-white" /></span>
                </div>
                <div className="min-w-0 flex-1"><div className="flex items-center justify-between"><p className="truncate text-sm font-medium">{i.name}</p><span className="text-[10px] text-muted-foreground">{i.time}</span></div><p className="truncate text-xs text-muted-foreground">{i.last}</p></div>
                {i.unread > 0 && <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{i.unread}</span>}
              </button>
            );
          })}
        </div>
      </Panel>

      {/* thread */}
      <Panel pad={false} className="flex flex-1 flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-border p-4">
          <div className="flex items-center gap-3"><Avatar initials={conv.initials} color="#6366f1" flag={conv.flag} size={40} online={conv.online} />
            <div><p className="text-sm font-semibold">{conv.name}</p><p className="inline-flex items-center gap-1.5 text-xs" style={{ color: CH[conv.channel].color }}><Icon name={CH[conv.channel].icon} size={12} />{CH[conv.channel].label}</p></div>
          </div>
          <div className="flex items-center gap-1">{['phone', 'login', 'dots'].map((ic) => <button key={ic} className="rounded-lg p-2 text-muted-foreground hover:bg-muted"><Icon name={ic} size={16} /></button>)}</div>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {THREAD.map((m, i) => (
            <div key={i} className={cn('flex', m.me ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[70%] rounded-2xl px-3.5 py-2 text-sm', m.me ? 'rounded-br-md bg-primary text-primary-foreground' : 'rounded-bl-md bg-muted')}>
                {m.t}<span className={cn('mt-0.5 block text-[10px]', m.me ? 'text-primary-foreground/70' : 'text-muted-foreground')}>{m.at}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-2 border-t border-border p-3">
          <button className="rounded-lg p-2 text-muted-foreground hover:bg-muted"><Icon name="paperclip" size={18} /></button>
          <button className="rounded-lg p-2 text-primary hover:bg-muted"><Icon name="sparkles" size={18} /></button>
          <input placeholder="Écrire un message… (l'IA peut suggérer une réponse)" className="h-10 flex-1 rounded-xl bg-muted/60 px-3 text-sm outline-none ring-primary/30 focus:ring-2" />
          <button className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"><Icon name="send" size={15} />Envoyer</button>
        </div>
      </Panel>

      {/* context */}
      <Panel className="hidden w-72 shrink-0 xl:block">
        {client && <>
          <div className="flex flex-col items-center text-center">
            <Avatar initials={client.initials} color={DESKS[client.desk].color} flag={client.flag} size={56} online={client.online} />
            <p className="mt-2 text-sm font-semibold">{client.name}</p>
            <Pill className="mt-1" label={STATUS[client.status].label} color={STATUS[client.status].color} soft={STATUS[client.status].soft} dot />
          </div>
          <div className="mt-4 space-y-2 text-sm">
            {[['Desk', DESKS[client.desk].name], ['Agent', client.agent], ['Solde', '$' + client.balance.toLocaleString('fr-FR')], ['Positions', String(client.openPos)], ['KYC', client.kyc]].map(([k, v]) => (
              <div key={k} className="flex justify-between"><span className="text-muted-foreground">{k}</span><span className="font-medium">{v}</span></div>
            ))}
          </div>
          <button className="mt-4 w-full rounded-xl border border-border py-2 text-sm font-medium transition-colors hover:bg-muted">Ouvrir la fiche 360°</button>
        </>}
      </Panel>
    </div>
  );
}
