'use client';
import { tr } from '@/lib/tr';
import { crmApi } from '@/lib/api';
import type { CrmTask } from './types';
import { fmtDate } from './helpers';

const PRIORITY_RING: Record<string, string> = {
  LOW: 'border-sky-600/30 text-sky-700 dark:text-sky-300 bg-sky-500/5',
  MEDIUM: 'border-amber-600/30 text-amber-700 dark:text-amber-300 bg-amber-500/5',
  HIGH: 'border-orange-600/30 text-orange-700 dark:text-orange-300 bg-orange-500/5',
  URGENT: 'border-rose-600/30 text-rose-700 dark:text-rose-300 bg-rose-500/5',
};

export function TasksTab({ tasks, token, tenantId, onLoadTasks }: {
  tasks: CrmTask[];
  token: string;
  tenantId: string;
  onLoadTasks: () => void;
}) {
  const pending = tasks.filter(t => t.status !== 'COMPLETED');
  const completed = tasks.filter(t => t.status === 'COMPLETED');
  return (
    <div className="space-y-4">
      <div className="border-t-[2px] border-orange-600 pt-5">
        <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1.5">CRM · {tr('Workspace')}</div>
        <h3 className="font-serif text-3xl tracking-tight flex items-baseline gap-3">
          {tr('My Tasks')}
          <span className="text-sm text-muted-foreground font-sans tracking-normal tabular-nums">{pending.length} {tr('pending')}</span>
        </h3>
      </div>
      <div className="space-y-2.5">
        {pending.map(t => (
          <div key={t.id} className="bg-card border border-border rounded-lg p-4 flex items-center gap-4 hover:border-foreground/20 transition-colors">
            <button onClick={async () => { await crmApi.updateTask(token, tenantId, t.id, { status: 'COMPLETED' }); onLoadTasks(); }}
              className="w-5 h-5 rounded-full border-2 border-border hover:border-orange-600 shrink-0 transition-colors" aria-label="Mark complete" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium">{t.title}</div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground mt-1 flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-border">{t.type}</span>
                <span>{tr('Due')} {fmtDate(t.due_at)}</span>
                {t.lead && <span>· {t.lead.first_name} {t.lead.last_name}</span>}
              </div>
            </div>
            <span className={`text-[9px] px-2 py-1 rounded border uppercase tracking-[0.12em] font-medium ${PRIORITY_RING[t.priority] || PRIORITY_RING.MEDIUM}`}>{t.priority}</span>
            {new Date(t.due_at) < new Date() && <span className="text-[9px] px-2 py-1 rounded border border-rose-600/30 text-rose-700 dark:text-rose-300 bg-rose-500/5 uppercase tracking-[0.12em] font-medium">{tr('Overdue')}</span>}
          </div>
        ))}
      </div>
      {completed.length > 0 && (
        <>
          <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground mt-8 mb-2">{tr('Completed')} <span className="tabular-nums">({completed.length})</span></div>
          <div className="space-y-2">
            {completed.map(t => (
              <div key={t.id} className="bg-card/50 border border-border/50 rounded-lg p-3.5 flex items-center gap-4 opacity-60">
                <div className="w-5 h-5 rounded-full border-2 border-emerald-600 bg-emerald-500/10 flex items-center justify-center">
                  <svg className="w-3 h-3 text-emerald-700 dark:text-emerald-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                </div>
                <div className="text-xs line-through">{t.title}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
