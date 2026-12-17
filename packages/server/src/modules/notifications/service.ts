import { logger } from '../../shared/utils/index';
import { publishNotification } from './bus';

export interface NotificationPayload {
  userId: string;
  type: 'MARGIN_CALL' | 'STOP_OUT' | 'ORDER_FILLED' | 'TRADE_CLOSED' | 'DEPOSIT' | 'WITHDRAWAL';
  message: string;
  details?: unknown;
}

/**
 * Notification service — logs the alert and delivers it over the
 * notifications WebSocket of every API process (Redis bus, see bus.ts).
 */
export function notify(payload: NotificationPayload) {
  logger.info({ type: payload.type, userId: payload.userId }, payload.message);

  publishNotification(payload.userId, {
    type: payload.type,
    message: payload.message,
    details: payload.details,
  });
}

/**
 * Send margin call notification.
 */
export function notifyMarginCall(userId: string, marginLevel: number) {
  notify({
    userId,
    type: 'MARGIN_CALL',
    message: `Margin call: your margin level is ${marginLevel.toFixed(1)}%`,
    details: { marginLevel },
  });
}

/**
 * Send stop-out notification.
 */
export function notifyStopOut(userId: string, liquidatedTradeIds: string[]) {
  notify({
    userId,
    type: 'STOP_OUT',
    message: `Stop-out: ${liquidatedTradeIds.length} position(s) liquidated`,
    details: { liquidatedTradeIds },
  });
}

/**
 * Send order filled notification.
 */
export function notifyOrderFilled(userId: string, symbol: string, side: string, volume: number) {
  notify({
    userId,
    type: 'ORDER_FILLED',
    message: `Order filled: ${side} ${volume} ${symbol}`,
    details: { symbol, side, volume },
  });
}

/**
 * Send position closed notification (SL, TP, trailing stop, dealer close).
 */
export function notifyTradeClosed(userId: string, p: { symbol: string; side: string; volume: number; reason: string; pnlCents: bigint }) {
  const pnl = Number(p.pnlCents) / 100;
  const label: Record<string, string> = { SL: 'Stop loss', TP: 'Take profit', TRAILING_STOP: 'Trailing stop' };
  notify({
    userId,
    type: 'TRADE_CLOSED',
    message: `${label[p.reason] || 'Position closed'}: ${p.side} ${p.volume} ${p.symbol}, P&L ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} USD`,
    details: { ...p, pnlCents: p.pnlCents.toString() },
  });
}
