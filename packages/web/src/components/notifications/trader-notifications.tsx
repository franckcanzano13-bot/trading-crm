'use client';
/**
 * Trader notifications (16 Dec 2026): pending order filled, SL / TP /
 * trailing stop closes, margin call, stop-out, deposit and withdrawal
 * decisions. Listens on /ws/notifications (JWT auth, reconnects with the
 * latest token) and shows them as toasts. Rendered once by ClientLayout, so it
 * covers the dashboard and the trading terminal.
 */
import { tr, trServer } from '@/lib/tr';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';

interface Toast { id: number; type: string; message: string }

const STYLE: Record<string, string> = {
  MARGIN_CALL: 'border-amber-500/40 bg-amber-500/10',
  STOP_OUT: 'border-sell/40 bg-sell/10',
  TRADE_CLOSED: 'border-border bg-card',
  ORDER_FILLED: 'border-buy/40 bg-buy/10',
  DEPOSIT: 'border-buy/40 bg-buy/10',
  WITHDRAWAL: 'border-border bg-card',
};
const TITLE: Record<string, string> = {
  get MARGIN_CALL() { return tr('Margin call'); }, get STOP_OUT() { return tr('Stop-out'); }, get TRADE_CLOSED() { return tr('Position closed'); },
  get ORDER_FILLED() { return tr('Order filled'); }, get DEPOSIT() { return tr('Deposit'); }, get WITHDRAWAL() { return tr('Withdrawal'); },
};
// Warnings stay until dismissed; the rest fade after 8 s.
const STICKY = new Set(['MARGIN_CALL', 'STOP_OUT']);

function wsUrl(): string {
  const apiBase = process.env.NEXT_PUBLIC_API_URL || '';
  if (apiBase) return apiBase.replace(/^http/, 'ws') + '/ws/notifications';
  return `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/notifications`;
}

export function TraderNotifications() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const hasToken = useAuthStore((s) => !!s.token);

  useEffect(() => {
    if (!hasToken) return;
    let ws: WebSocket | null = null;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let seq = 0;

    const dismissLater = (id: number) => setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 8000);

    const connect = () => {
      ws = new WebSocket(wsUrl());
      ws.onopen = () => {
        const token = useAuthStore.getState().token;
        if (token) ws?.send(JSON.stringify({ type: 'auth', token }));
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as { type: string; data?: { type?: string; message?: string } };
          if (msg.type !== 'notification' || !msg.data?.message) return;
          const toast: Toast = { id: ++seq, type: msg.data.type || 'INFO', message: trServer(msg.data.message) };
          setToasts((t) => [...t.slice(-4), toast]);
          if (!STICKY.has(toast.type)) dismissLater(toast.id);
          // HFT-lite: let whoever displays positions (positions panel,
          // mobile bottom-bar, dashboard) refresh now instead of waiting
          // the next 1.5–3 s poll tick.
          if (['ORDER_FILLED', 'TRADE_CLOSED', 'MARGIN_CALL', 'STOP_OUT'].includes(toast.type)) {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('txl:positions-dirty', { detail: { type: toast.type } }));
            }
          }
        } catch { /* ignore */ }
      };
      ws.onclose = () => { if (!stopped) retry = setTimeout(connect, 3000); };
      ws.onerror = () => ws?.close();
    };
    connect();
    return () => { stopped = true; if (retry) clearTimeout(retry); ws?.close(); };
  }, [hasToken]);

  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[min(360px,calc(100vw-2rem))]" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`border rounded-xl px-4 py-3 shadow-lg text-sm ${STYLE[t.type] || 'border-border bg-card'}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-semibold text-foreground">{TITLE[t.type] || 'Notification'}</div>
              <div className="text-muted-foreground mt-0.5 break-words">{t.message}</div>
            </div>
            <button type="button" aria-label={tr('Dismiss')} onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}
              className="text-muted-foreground hover:text-foreground text-lg leading-none">×</button>
          </div>
        </div>
      ))}
    </div>
  );
}
