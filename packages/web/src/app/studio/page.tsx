'use client';
import React from 'react';
import { Icon, Avatar, cn } from './_components';
import { Overview } from './_overview';
import { Clients } from './_clients';
import { Client360 } from './_client360';
import { Inbox } from './_inbox';

type View = 'overview' | 'inbox' | 'clients' | 'client360' | 'soon';

const NAV: { group: string; items: { key: string; label: string; icon: string; view: View; badge?: number }[] }[] = [
  { group: 'Espace de travail', items: [
    { key: 'overview', label: 'Command Center', icon: 'grid', view: 'overview' },
    { key: 'inbox', label: 'Boîte unifiée', icon: 'chat', view: 'inbox', badge: 6 },
    { key: 'tasks', label: 'Tâches', icon: 'check', view: 'soon' },
    { key: 'calendar', label: 'Calendrier', icon: 'calendar', view: 'soon' },
    { key: 'tickets', label: 'Tickets', icon: 'ticket', view: 'soon', badge: 3 },
  ] },
  { group: 'Clients', items: [
    { key: 'clients', label: 'Clients', icon: 'users', view: 'clients' },
    { key: 'ib', label: 'IB / Affiliés', icon: 'link', view: 'soon' },
    { key: 'agents', label: 'Agents', icon: 'star', view: 'soon' },
    { key: 'desks', label: 'Desks', icon: 'building', view: 'soon' },
  ] },
  { group: 'Ventes & risque', items: [
    { key: 'leads', label: 'Leads', icon: 'zap', view: 'soon' },
    { key: 'pipeline', label: 'Pipeline', icon: 'kanban', view: 'soon' },
    { key: 'risk', label: 'Risque & marge', icon: 'flame', view: 'soon' },
    { key: 'compliance', label: 'Conformité', icon: 'shieldcheck', view: 'soon' },
  ] },
  { group: 'Outils', items: [
    { key: 'reports', label: 'Rapports', icon: 'bars', view: 'soon' },
    { key: 'ann', label: 'Annonces', icon: 'megaphone', view: 'soon' },
    { key: 'integrations', label: 'Intégrations', icon: 'layers', view: 'soon' },
    { key: 'settings', label: 'Paramètres', icon: 'gear', view: 'soon' },
  ] },
];

export default function StudioPage() {
  const [active, setActive] = React.useState('overview');
  const [view, setView] = React.useState<View>('overview');
  const [clientId, setClientId] = React.useState(27);
  const [dark, setDark] = React.useState(true);

  React.useEffect(() => { setDark(document.documentElement.classList.contains('dark')); }, []);
  const toggleTheme = () => { const d = !dark; setDark(d); document.documentElement.classList.toggle('dark', d); };

  const go = (key: string, v: View) => { setActive(key); setView(v); };
  const activeLabel = NAV.flatMap((g) => g.items).find((i) => i.key === active)?.label ?? '';

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* sidebar */}
      <aside className="surface-sidebar hidden min-h-screen w-[244px] shrink-0 flex-col md:flex">
        <div className="relative flex h-20 items-center gap-2.5 px-5">
          <span className="absolute inset-x-0 top-0 h-[2px] bg-orange-600" />
          <span className="relative inline-flex h-9 w-9 items-center justify-center rounded-md bg-stone-950 text-stone-50">
            <span className="font-serif text-[15px] font-medium leading-none tracking-tight">
              T<span className="text-orange-500">X</span>
            </span>
            <span className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-orange-500" />
          </span>
          <div>
            <p className="font-serif text-[17px] leading-none tracking-tight">TradeXLabel</p>
            <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-orange-600">Broker OS · v4.0</p>
          </div>
        </div>
        <nav className="flex-1 px-3 pb-6 scrollbar-none">
          {NAV.map((g) => (
            <div key={g.group} className="mb-4">
              <p className="px-2.5 pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-wider sidebar-muted">{g.group}</p>
              {g.items.map((it) => (
                <button key={it.key} onClick={() => go(it.key, it.view)}
                  className={cn('sidebar-hover group mb-0.5 flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors', active === it.key ? 'sidebar-active' : 'sidebar-muted hover:text-[hsl(var(--surface-sidebar-fg))]')}>
                  <Icon name={it.icon} size={18} />
                  <span className="flex-1 text-left">{it.label}</span>
                  {it.badge && <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{it.badge}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t sidebar-border p-3">
          <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
            <Avatar initials="JD" color="#6366f1" size={34} />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">Julien D.</p><p className="truncate text-[11px] sidebar-muted">Super-admin</p></div>
            <Icon name="dots" size={16} className="sidebar-muted" />
          </div>
        </div>
      </aside>

      {/* main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* topbar */}
        <header className="surface-topbar sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border px-5 backdrop-blur">
          <button className="rounded-lg p-2 text-muted-foreground hover:bg-muted md:hidden"><Icon name="menu" size={20} /></button>
          <div className="relative hidden max-w-md flex-1 sm:block">
            <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input placeholder="Rechercher ou demander à l'IA…" className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-16 text-sm outline-none ring-primary/30 placeholder:text-muted-foreground/60 focus:ring-2" />
            <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">⌘K</kbd>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <button className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-primary transition-colors hover:bg-primary/15"><Icon name="sparkles" size={15} />Copilote IA</button>
            <button onClick={toggleTheme} className="rounded-xl p-2.5 text-muted-foreground transition-colors hover:bg-muted" title="Thème"><Icon name={dark ? 'sun' : 'moon'} size={18} /></button>
            <button className="relative rounded-xl p-2.5 text-muted-foreground transition-colors hover:bg-muted"><Icon name="bell" size={18} /><span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-[hsl(var(--surface-topbar))]" /></button>
            <span className="mx-1 inline-flex items-center gap-1.5 rounded-xl border border-border px-2.5 py-1.5 text-xs text-muted-foreground"><Icon name="globe" size={14} />FR</span>
            <Avatar initials="JD" color="#6366f1" size={34} />
          </div>
        </header>

        {/* content */}
        <main className="flex-1 overflow-x-hidden p-5 lg:p-6">
          {view === 'overview' && <Overview />}
          {view === 'inbox' && <Inbox />}
          {view === 'clients' && <Clients onOpen={(id) => { setClientId(id); setView('client360'); }} />}
          {view === 'client360' && <Client360 id={clientId} onBack={() => { setView('clients'); setActive('clients'); }} />}
          {view === 'soon' && (
            <div className="flex h-[60vh] flex-col items-center justify-center text-center">
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon name="layers" size={30} /></span>
              <h2 className="mt-4 text-xl font-bold">{activeLabel}</h2>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">Ce module s’appuie sur votre moteur back-office existant (leads, risque, dealer, RBAC). Maquette interactive disponible dans cette refonte.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
