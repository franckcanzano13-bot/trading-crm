import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import type { TradeProgram } from '@prisma/client';
import { z } from 'zod';
import { DealerInterventionSchema } from '@tradexlabel/shared';
import { tenantResolver } from '../../shared/middleware/tenant-resolver';
import { requirePermission } from '../../shared/permissions';
import { serializeBigInt, priceToInt, logger } from '../../shared/utils/index';
import { getCurrentPrice } from '../pricing/price-store';
import { TenantQuery } from '../../shared/database/tenant-queries';
import { prisma } from '../../shared/database/prisma';
import { audit } from '../../shared/audit';
import { recordTradePnl } from '../../shared/segregation';

/**
 * Middleware: enforce that dealer routes only work for tenants with
 * execution_mode = B_BOOK_DEALER. A_BOOK and B_BOOK tenants get 403.
 * Must run AFTER tenantResolver (needs request.tenantId).
 */
async function requireDealerMode(request: FastifyRequest, reply: FastifyReply) {
  const tenantId = request.tenantId;
  if (!tenantId) {
    return reply.status(400).send({ error: 'Tenant not resolved', code: 'TENANT_REQUIRED' });
  }
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { execution_mode: true },
  });
  if (!tenant || tenant.execution_mode !== 'B_BOOK_DEALER') {
    return reply.status(403).send({
      error: 'Dealer module not enabled for this tenant',
      code: 'DEALER_DISABLED',
    });
  }
}

/**
 * Close a dealer-scheduled trade by ID.
 * Used both by in-memory setTimeout and the periodic DB checker.
 */
async function closeDealerTrade(tenantId: string, tradeId: string) {
  const tq = new TenantQuery(tenantId);
  const trade = await tq.findTradeById(tradeId);
  if (!trade || trade.status !== 'OPEN') {
    logger.warn({ tradeId }, 'Scheduled close skipped — trade already closed or not found');
    return;
  }

  const targetPnlCents = trade.pnl_target ? BigInt(trade.pnl_target) : BigInt(0);
  const symbol = trade.symbol || '';
  const side = trade.side;

  // Get current price for realism
  const livePrice = getCurrentPrice(symbol);
  const closeDecimals = trade.pip_size < 0.001 ? 5 : 2;
  const closePriceFloat = livePrice && livePrice.bid > 0
    ? (side === 'BUY' ? livePrice.bid : livePrice.ask)
    : Number(trade.open_price) / Math.pow(10, closeDecimals);
  const closePriceCents = priceToInt(closePriceFloat, closeDecimals);
  const investCents = BigInt(trade.swap || 0);

  // EXEC-001: Atomic close + balance update + transaction + intervention.
  // Idempotent — only closes if still OPEN (prevents double-close races between
  // in-memory setTimeout and the periodic checker).
  const closed = await prisma.$transaction(async (tx) => {
    const closeResult = await tx.trade.updateMany({
      where: { id: tradeId, tenant_id: tenantId, status: 'OPEN' },
      data: { close_price: closePriceCents, pnl: targetPnlCents, status: 'CLOSED', close_time: new Date() },
    });
    if (closeResult.count === 0) {
      return false;
    }

    const account = await tx.account.findFirst({
      where: { id: trade.account_id, tenant_id: tenantId },
    });
    if (account) {
      const releasedMargin = BigInt(account.margin_used) - investCents;
      const newBalanceRaw = BigInt(account.balance) + targetPnlCents;
      const finalMargin = releasedMargin < 0n ? 0n : releasedMargin;
      const newEquityRaw = newBalanceRaw - finalMargin;

      // ESMA Negative Balance Protection: clamp to 0
      const safeBalance = newBalanceRaw < 0n ? 0n : newBalanceRaw;
      const safeEquity = newEquityRaw < 0n ? 0n : newEquityRaw;

      await tx.account.updateMany({
        where: { id: account.id, tenant_id: tenantId },
        data: { balance: safeBalance, margin_used: finalMargin, equity: safeEquity },
      });
    }

    await tx.transaction.create({
      data: {
        tenant_id: tenantId,
        account_id: trade.account_id,
        type: targetPnlCents >= 0n ? 'TRADE_PROFIT' : 'TRADE_LOSS',
        amount: targetPnlCents < 0n ? -targetPnlCents : targetPnlCents,
        description: `Dealer trade ${symbol} ${side} ${trade.volume} lot — P&L: $${(Number(targetPnlCents) / 100).toFixed(2)}`,
      },
    });

    // Sprint 7.6: segregation ledger — paired entries for the dealer-set P&L.
    await recordTradePnl(tx, {
      tenantId,
      accountId: trade.account_id,
      pnlCents: targetPnlCents,
      reference: `trade:${tradeId}`,
      description: `Dealer ${side} ${symbol} dealer-scheduled close`,
    });

    await tx.dealerIntervention.create({
      data: {
        tenant_id: tenantId,
        trade_id: tradeId,
        dealer_id: 'system',
        action: 'PNL_OVERRIDE',
        original_price: trade.open_price,
        modified_price: closePriceCents,
        reason: `Scheduled auto-close — target P&L: $${(Number(targetPnlCents) / 100).toFixed(2)}`,
      },
    });

    return true;
  });

  if (!closed) {
    logger.warn({ tradeId }, 'Scheduled close skipped — already closed by another worker');
    return;
  }

  logger.info({ tradeId, pnl: Number(targetPnlCents) }, 'Scheduled trade closed successfully');
}

// ─── Trade Programs (auto-trader) — scheduled trades toward a target % ────────
// Moved out of the CRM into the dealer module: steering a client's account to a
// chosen final % over a period is a B-book dealing operation, so it belongs with
// (and is isolated like) the rest of the dealer plugin. The daily batch runs
// headless via the scheduler at the end of this file — trades are created
// directly and closed by the periodic checker, so no admin HTTP session is needed.

const PROGRAM_SYMBOLS_BY_TYPE: Record<string, string[]> = {
  CRYPTO: ['BTCUSD', 'ETHUSD', 'SOLUSD', 'ADAUSD', 'DOGEUSD', 'LINKUSD', 'AVAXUSD', 'DOTUSD'],
  FOREX: ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'NZDUSD', 'USDCAD', 'EURJPY', 'GBPJPY'],
  COMMODITIES: ['XAUUSD', 'XAGUSD', 'XPTUSD', 'USOIL', 'UKOIL', 'NGAS'],
  ALL: ['BTCUSD', 'ETHUSD', 'EURUSD', 'GBPUSD', 'XAUUSD', 'USOIL', 'SPX500', 'NAS100', 'AAPL', 'TSLA'],
};
const PROGRAM_PERIOD_DAYS: Record<string, number> = { '1W': 7, '2W': 14, '1M': 30, '2M': 60, '3M': 90 };

const CreateProgramSchema = z.object({
  name: z.string().optional().default(''),
  client_ids: z.array(z.string().uuid()).min(1),
  instrument_type: z.enum(['CRYPTO', 'FOREX', 'COMMODITIES', 'ALL']).optional().default('CRYPTO'),
  target_pct: z.number().min(-50).max(500),   // final target %: negative = net loss
  invest_pct: z.number().min(1).max(50),       // % of available balance per trade
  period: z.enum(['1W', '2W', '1M', '2M', '3M']),
  trades_per_day: z.number().int().min(1).max(10).optional().default(3),
  min_trade_pct: z.number().optional().default(-8),
  max_trade_pct: z.number().optional().default(20),
});

/**
 * Create one program trade directly (headless — no HTTP/auth hop). Mirrors the
 * POST /dealer/create-trade transaction: open the position, reserve margin, log
 * the intervention, and arm the close. The periodic checker closes it at
 * scheduled_close_at even if this process restarts.
 */
async function openProgramTrade(tenantId: string, args: {
  userId: string; symbol: string; side: 'BUY' | 'SELL'; volume: number;
  investCents: bigint; pnlTargetCents: bigint; closeAfterSeconds: number; reason: string;
}): Promise<void> {
  const tq = new TenantQuery(tenantId);
  const account = await tq.findAccountByUserId(args.userId);
  if (!account) return;
  const instrument = await tq.findInstrumentBySymbol(args.symbol);
  if (!instrument) return;

  const decimals = instrument.pip_size < 0.001 ? 5 : 2;
  let openPriceFloat = 1.0;
  const livePrice = getCurrentPrice(args.symbol);
  if (livePrice && livePrice.bid > 0) openPriceFloat = (livePrice.bid + livePrice.ask) / 2;
  const openPriceCents = priceToInt(openPriceFloat, decimals);
  const scheduledCloseAt = new Date(Date.now() + args.closeAfterSeconds * 1000);

  const tradeId = await prisma.$transaction(async (tx) => {
    const fresh = await tx.account.findFirst({ where: { id: account.id, tenant_id: tenantId } });
    if (!fresh) return null;
    if (args.investCents > 0n && args.investCents > BigInt(fresh.balance) - BigInt(fresh.margin_used)) return null;

    const newTrade = await tx.trade.create({
      data: {
        tenant_id: tenantId, user_id: args.userId, account_id: fresh.id, instrument_id: instrument.id,
        side: args.side, volume: args.volume, open_price: openPriceCents,
        commission: BigInt(Math.floor(args.volume * 700)), swap: args.investCents,
        pnl_target: args.pnlTargetCents, scheduled_close_at: scheduledCloseAt,
      },
    });

    if (args.investCents > 0n) {
      const newMargin = BigInt(fresh.margin_used) + args.investCents;
      const equity = BigInt(fresh.balance) - newMargin;
      await tx.account.updateMany({
        where: { id: fresh.id, tenant_id: tenantId },
        data: { margin_used: newMargin, equity: equity < 0n ? 0n : equity },
      });
    }

    await tx.dealerIntervention.create({
      data: {
        tenant_id: tenantId, trade_id: newTrade.id, dealer_id: 'system', action: 'TRADE_CREATE',
        original_price: openPriceCents, reason: args.reason,
      },
    });
    return newTrade.id;
  });

  if (tradeId) {
    // In-memory timer for responsiveness; the 5s checker is the durable backup.
    setTimeout(() => { closeDealerTrade(tenantId, tradeId).catch(() => { /* checker retries */ }); }, args.closeAfterSeconds * 1000);
  }
}

/** Run one program's batch of trades for the day and advance its progress. */
async function executeProgramDay(program: TradeProgram): Promise<void> {
  const clientIds: string[] = JSON.parse(program.client_ids);
  const daysTotal = Math.ceil((new Date(program.end_date).getTime() - new Date(program.start_date).getTime()) / 86400000);
  const daysElapsed = Math.ceil((Date.now() - new Date(program.start_date).getTime()) / 86400000);
  const daysRemaining = Math.max(1, daysTotal - daysElapsed);
  // Spread the remaining % over the days left — but with day-to-day variance so
  // the equity curve is organic, not a flat +X%/day line. Convergence is kept:
  // `base` is recomputed from the *actual* progress every day, so any over- or
  // under-shoot self-corrects over the following days.
  const base = (program.target_pct - program.progress_pct) / daysRemaining;
  // Factor centred on 1 (mean ~1), range ~[-0.3, +2.3]: roughly 1 day in 9 runs
  // against the trend (a down day on a gaining program, an up day on a losing one).
  const factor = 1 + (Math.random() * 2 - 1) * 1.3;
  // Keep a day within what trades_per_day × per-trade bounds can actually produce,
  // then land exactly on target on the final day so the program completes on its number.
  const dayMax = program.trades_per_day * program.max_trade_pct;
  const dayMin = program.trades_per_day * program.min_trade_pct;
  const dailyTargetPct = daysRemaining <= 1 ? base : Math.max(dayMin, Math.min(dayMax, base * factor));
  const symbols = PROGRAM_SYMBOLS_BY_TYPE[program.instrument_type] || PROGRAM_SYMBOLS_BY_TYPE.ALL;

  let dailyAchieved = 0;
  for (let t = 0; t < program.trades_per_day; t++) {
    const remainingForDay = dailyTargetPct - dailyAchieved;
    const isLast = t === program.trades_per_day - 1;
    // Budget each trade around the average of what's left, so a single lucky draw can't
    // overshoot the whole day's target. Noise is proportional to that average with a small
    // floor so flat days still feel organic.
    const tradesLeft = program.trades_per_day - t;
    const avgPerTrade = remainingForDay / tradesLeft;
    const noise = Math.max(0.5, Math.abs(avgPerTrade));
    const lo = Math.max(program.min_trade_pct, avgPerTrade - noise);
    const hi = Math.min(program.max_trade_pct, avgPerTrade + noise);
    let pct = isLast ? remainingForDay : lo + Math.random() * (hi - lo);
    pct = Math.max(program.min_trade_pct, Math.min(program.max_trade_pct, pct));

    const symbol = symbols[Math.floor(Math.random() * symbols.length)];
    const side: 'BUY' | 'SELL' = Math.random() > 0.5 ? 'BUY' : 'SELL';
    const closeAfterSeconds = Math.floor(30 + Math.random() * 600); // 30s–10min

    for (const clientId of clientIds) {
      // tenant-scope: program.tenant_id scopes the account lookup
      const account = await prisma.account.findFirst({ where: { user_id: clientId, tenant_id: program.tenant_id } });
      if (!account) continue;
      const available = Number(account.balance) - Number(account.margin_used);
      if (available <= 0) continue;
      const investCents = Math.round(available * (program.invest_pct / 100));
      if (investCents < 100) continue;
      const pnlCents = Math.round(investCents * (pct / 100));
      await openProgramTrade(program.tenant_id, {
        userId: clientId, symbol, side, volume: 0.1,
        investCents: BigInt(investCents), pnlTargetCents: BigInt(pnlCents),
        closeAfterSeconds, reason: `Auto-trader: ${program.name} (trade ${t + 1}/${program.trades_per_day})`,
      }).catch(() => { /* one client failing must not abort the batch */ });
    }
    dailyAchieved += pct;
  }

  const newProgress = program.progress_pct + dailyAchieved;
  // Target can be negative (net-loss program), so direction matters for completion.
  const targetReached = program.target_pct >= 0
    ? newProgress >= program.target_pct
    : newProgress <= program.target_pct;
  await prisma.tradeProgram.update({
    where: { id: program.id },
    data: {
      progress_pct: newProgress,
      total_trades: program.total_trades + program.trades_per_day,
      status: (daysRemaining <= 1 || targetReached) ? 'COMPLETED' : 'ACTIVE',
    },
  });
  logger.info({ programId: program.id, dailyAchieved: dailyAchieved.toFixed(2), progress: (program.progress_pct + dailyAchieved).toFixed(2), target: program.target_pct }, '[AutoTrader] program day executed');
}

/**
 * Dealer Routes — registered globally, but each route runs requireDealerMode
 * middleware which checks tenant.execution_mode === 'B_BOOK_DEALER'.
 */
export async function dealerRoutes(fastify: FastifyInstance) {
  // Get all open positions (dealer view)
  fastify.get('/api/v1/dealer/positions', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const trades = await request.tenantQuery!.findOpenTrades();
    return reply.send({ data: serializeBigInt(trades) });
  });

  // Intervene on a trade
  fastify.post<{ Params: { tradeId: string } }>('/api/v1/dealer/intervene/:tradeId', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const parsed = DealerInterventionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const tq = request.tenantQuery!;
    const trade = await tq.findTradeById(request.params.tradeId);
    if (!trade) {
      return reply.status(404).send({ error: 'Trade not found', code: 'TRADE_NOT_FOUND' });
    }

    const intervention = parsed.data;
    let modifiedPrice: bigint | undefined;

    switch (intervention.action) {
      case 'SLIPPAGE':
        if (intervention.modified_price) {
          modifiedPrice = priceToInt(intervention.modified_price, 5);
        }
        break;
      case 'REQUOTE':
        // Mark trade for requote — in a real system this would notify the client
        break;
      case 'SPREAD_OVERRIDE':
        // Apply spread multiplier to the instrument for this tenant
        break;
      case 'PNL_OVERRIDE':
        if (intervention.pnl_override !== undefined) {
          const pnlCents = BigInt(Math.round(intervention.pnl_override * 100));
          await tq.closeTrade(trade.id, trade.open_price, pnlCents, 'CLOSED');
        }
        break;
      case 'DELAY':
        // Log the delay — actual delay is applied by the execution engine
        break;
    }

    const record = await tq.createDealerIntervention({
      trade_id: trade.id,
      dealer_id: request.userData!.sub,
      action: intervention.action,
      original_price: trade.open_price,
      modified_price: modifiedPrice,
      reason: intervention.reason,
    });

    logger.info({ tradeId: trade.id, action: intervention.action, dealerId: request.userData!.sub }, 'Dealer intervention');

    // Sprint 2.3: cross-cutting audit log (in addition to dealer_interventions)
    await audit.log({
      tenantId: request.tenantId!, actorId: request.userData!.sub, actorType: 'dealer',
      action: `DEALER_${intervention.action}`, target: `trade:${trade.id}`,
      details: { reason: intervention.reason, original_price: trade.open_price?.toString(), modified_price: modifiedPrice?.toString(), pnl_override: intervention.pnl_override },
      ip: request.ip,
    });

    return reply.status(201).send({ data: serializeBigInt(record) });
  });

  // ─── Create trade for a client (dealer opens position) ───
  fastify.post('/api/v1/dealer/create-trade', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const body = request.body as {
      user_id: string;
      symbol: string;
      side: 'BUY' | 'SELL';
      volume: number;
      open_price?: number;
      invest_amount?: number; // cents to deduct from available balance as margin
      pnl_target?: number;
      close_after_seconds?: number; // delay before auto-closing (trade stays open, P&L fluctuates, then closes at target)
      reason: string;
    };

    if (!body.user_id || !body.symbol || !body.side || !body.volume || !body.reason) {
      return reply.status(400).send({ error: 'Missing required fields', code: 'VALIDATION_ERROR' });
    }

    const tq = request.tenantQuery!;
    const account = await tq.findAccountByUserId(body.user_id);
    if (!account) {
      return reply.status(404).send({ error: 'Account not found', code: 'ACCOUNT_NOT_FOUND' });
    }

    const instrument = await tq.findInstrumentBySymbol(body.symbol);
    if (!instrument) {
      return reply.status(404).send({ error: 'Instrument not found', code: 'INSTRUMENT_NOT_FOUND' });
    }

    // Check invest amount doesn't exceed available balance
    const availableBalance = BigInt(account.balance) - BigInt(account.margin_used);
    const investCents = body.invest_amount ? BigInt(Math.round(body.invest_amount)) : BigInt(0);

    if (investCents > 0 && investCents > availableBalance) {
      return reply.status(400).send({ error: 'Insufficient available balance', code: 'INSUFFICIENT_BALANCE' });
    }

    const decimals = instrument.pip_size < 0.001 ? 5 : 2;
    // Use current market price if none specified
    let openPriceFloat = body.open_price || 1.0;
    if (!body.open_price) {
      const livePrice = getCurrentPrice(body.symbol);
      if (livePrice && livePrice.bid > 0) {
        // Use mid price so client-side simulation starts near $0 P&L (no spread bias)
        openPriceFloat = (livePrice.bid + livePrice.ask) / 2;
      }
    }
    const openPriceCents = priceToInt(openPriceFloat, decimals);

    // Compute scheduled close time if delay is specified
    const hasScheduledClose = body.pnl_target !== undefined && body.pnl_target !== null
      && body.close_after_seconds && body.close_after_seconds > 0;
    const scheduledCloseAt = hasScheduledClose
      ? new Date(Date.now() + body.close_after_seconds! * 1000)
      : undefined;
    const targetPnlCents = (body.pnl_target !== undefined && body.pnl_target !== null)
      ? BigInt(Math.round(body.pnl_target))
      : undefined;

    // EXEC-001: Atomic — createTrade + reserve margin + record intervention.
    // Re-reads account inside tx to avoid TOCTOU on the balance check.
    const tenantId = request.tenantId!;
    let trade;
    try {
      trade = await prisma.$transaction(async (tx) => {
        const freshAccount = await tx.account.findFirst({
          where: { id: account.id, tenant_id: tenantId },
        });
        if (!freshAccount) {
          throw new Error('ACCOUNT_NOT_FOUND');
        }

        if (investCents > 0n) {
          const freshAvailable = BigInt(freshAccount.balance) - BigInt(freshAccount.margin_used);
          if (investCents > freshAvailable) {
            throw new Error('INSUFFICIENT_BALANCE');
          }
        }

        const newTrade = await tx.trade.create({
          data: {
            tenant_id: tenantId,
            user_id: body.user_id,
            account_id: freshAccount.id,
            instrument_id: instrument.id,
            side: body.side,
            volume: body.volume,
            open_price: openPriceCents,
            commission: BigInt(Math.floor(body.volume * 700)),
            swap: investCents,
            pnl_target: targetPnlCents ?? null,
            scheduled_close_at: scheduledCloseAt ?? null,
          },
        });

        if (investCents > 0n) {
          const newMarginRaw = BigInt(freshAccount.margin_used) + investCents;
          const newBalanceRaw = BigInt(freshAccount.balance);
          const newEquityRaw = newBalanceRaw - newMarginRaw;

          // ESMA Negative Balance Protection: clamp to 0
          const safeBalance = newBalanceRaw < 0n ? 0n : newBalanceRaw;
          const safeMargin = newMarginRaw < 0n ? 0n : newMarginRaw;
          const safeEquity = newEquityRaw < 0n ? 0n : newEquityRaw;

          await tx.account.updateMany({
            where: { id: freshAccount.id, tenant_id: tenantId },
            data: { balance: safeBalance, margin_used: safeMargin, equity: safeEquity },
          });
        }

        await tx.dealerIntervention.create({
          data: {
            tenant_id: tenantId,
            trade_id: newTrade.id,
            dealer_id: request.userData!.sub,
            action: 'TRADE_CREATE',
            original_price: openPriceCents,
            reason: `${body.reason}${investCents > 0n ? ` | Invest: $${(Number(investCents) / 100).toFixed(2)}` : ''}`,
          },
        });

        return newTrade;
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_NOT_FOUND') {
        return reply.status(404).send({ error: 'Account not found', code: 'ACCOUNT_NOT_FOUND' });
      }
      if (err instanceof Error && err.message === 'INSUFFICIENT_BALANCE') {
        return reply.status(400).send({ error: 'Insufficient available balance', code: 'INSUFFICIENT_BALANCE' });
      }
      throw err;
    }

    // If pnl_target is set with a delay, schedule in-memory timer (+ persistent DB check as backup)
    if (hasScheduledClose) {
      const delayMs = body.close_after_seconds! * 1000;
      const tradeId = trade.id;

      logger.info({
        tradeId, delayMs, targetPnl: body.pnl_target, invest: Number(investCents),
        scheduledCloseAt: scheduledCloseAt?.toISOString(),
        dealerId: request.userData!.sub,
      }, 'Dealer created trade — scheduled close');

      // In-memory timer for responsiveness (backup: periodic DB checker)
      setTimeout(() => {
        closeDealerTrade(tenantId, tradeId).catch((err) => {
          logger.error({ tradeId, err }, 'Failed to execute scheduled trade close');
        });
      }, delayMs);

      return reply.status(201).send({ data: serializeBigInt(trade) });
    }

    // If pnl_target is set WITHOUT delay, close immediately
    if (body.pnl_target !== undefined && body.pnl_target !== null) {
      const pnlCents = BigInt(Math.round(body.pnl_target));

      // EXEC-001: Atomic — close trade + release margin + record transaction.
      const closedTrade = await prisma.$transaction(async (tx) => {
        const closeResult = await tx.trade.updateMany({
          where: { id: trade.id, tenant_id: tenantId, status: 'OPEN' },
          data: { close_price: openPriceCents, pnl: pnlCents, status: 'CLOSED', close_time: new Date() },
        });
        if (closeResult.count === 0) {
          throw new Error('TRADE_ALREADY_CLOSED');
        }

        // Re-read account inside tx — margin reservation just happened, but we want
        // a fresh view in case anything else modified balance concurrently.
        const freshAccount = await tx.account.findFirst({
          where: { id: account.id, tenant_id: tenantId },
        });
        if (freshAccount) {
          // Release the invest_amount margin we just reserved (if any), and apply pnl
          const newMarginRaw = BigInt(freshAccount.margin_used) - investCents;
          const newBalanceRaw = BigInt(freshAccount.balance) + pnlCents;
          const finalMargin = newMarginRaw < 0n ? 0n : newMarginRaw;
          const newEquityRaw = newBalanceRaw - finalMargin;

          // ESMA Negative Balance Protection: clamp to 0
          const safeBalance = newBalanceRaw < 0n ? 0n : newBalanceRaw;
          const safeEquity = newEquityRaw < 0n ? 0n : newEquityRaw;

          await tx.account.updateMany({
            where: { id: freshAccount.id, tenant_id: tenantId },
            data: { balance: safeBalance, margin_used: finalMargin, equity: safeEquity },
          });
        }

        await tx.transaction.create({
          data: {
            tenant_id: tenantId,
            account_id: account.id,
            type: pnlCents >= 0n ? 'TRADE_PROFIT' : 'TRADE_LOSS',
            amount: pnlCents < 0n ? -pnlCents : pnlCents,
            description: `Dealer trade ${body.symbol} ${body.side} ${body.volume} lot — P&L: $${(Number(pnlCents) / 100).toFixed(2)}${investCents > 0n ? ` | Invest: $${(Number(investCents) / 100).toFixed(2)}` : ''}`,
          },
        });

        // Sprint 7.6: segregation ledger — paired entries.
        await recordTradePnl(tx, {
          tenantId,
          accountId: account.id,
          pnlCents,
          reference: `trade:${trade.id}`,
          description: `Dealer ${body.side} ${body.symbol} instant close`,
        });

        return tx.trade.findUnique({ where: { id: trade.id } });
      });

      logger.info({ tradeId: trade.id, pnl: body.pnl_target, invest: Number(investCents), dealerId: request.userData!.sub }, 'Dealer created & closed trade (instant)');

      // Sprint 2.3: audit dealer instant-close trade (regulatory, MiFID II)
      await audit.log({
        tenantId: request.tenantId!, actorId: request.userData!.sub, actorType: 'dealer',
        action: 'DEALER_TRADE_INSTANT_CLOSE', target: `trade:${trade.id}`,
        details: { symbol: body.symbol, side: body.side, volume: body.volume, invest_cents: investCents.toString(), pnl_cents: pnlCents.toString(), reason: body.reason },
        ip: request.ip,
      });

      return reply.status(201).send({ data: serializeBigInt(closedTrade || trade) });
    }

    logger.info({ tradeId: trade.id, invest: Number(investCents), dealerId: request.userData!.sub }, 'Dealer created open trade');

    // Sprint 2.3: audit dealer open trade
    await audit.log({
      tenantId: request.tenantId!, actorId: request.userData!.sub, actorType: 'dealer',
      action: 'DEALER_TRADE_OPEN', target: `trade:${trade.id}`,
      details: { symbol: body.symbol, side: body.side, volume: body.volume, invest_cents: investCents.toString(), pnl_target: body.pnl_target, close_after_seconds: body.close_after_seconds, reason: body.reason },
      ip: request.ip,
    });

    return reply.status(201).send({ data: serializeBigInt(trade) });
  });

  // ─── Close trade with custom P&L (dealer decides win/loss) ───
  fastify.post<{ Params: { tradeId: string } }>('/api/v1/dealer/close-trade/:tradeId', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const body = request.body as { pnl: number; close_price?: number; reason: string };

    if (body.pnl === undefined || !body.reason) {
      return reply.status(400).send({ error: 'Missing pnl or reason', code: 'VALIDATION_ERROR' });
    }

    const tq = request.tenantQuery!;
    const trade = await tq.findTradeById(request.params.tradeId);
    if (!trade || trade.status !== 'OPEN') {
      return reply.status(404).send({ error: 'Open trade not found', code: 'TRADE_NOT_FOUND' });
    }

    const pnlCents = BigInt(Math.round(body.pnl));
    const closePriceCents = body.close_price
      ? priceToInt(body.close_price, trade.pip_size < 0.001 ? 5 : 2)
      : trade.open_price;
    const tenantId = request.tenantId!;

    // EXEC-001: Atomic close + balance update + intervention.
    // Idempotent — only closes if still OPEN (prevents double-close races).
    try {
      await prisma.$transaction(async (tx) => {
        const closeResult = await tx.trade.updateMany({
          where: { id: trade.id, tenant_id: tenantId, status: 'OPEN' },
          data: { close_price: closePriceCents, pnl: pnlCents, status: 'CLOSED', close_time: new Date() },
        });
        if (closeResult.count === 0) {
          throw new Error('TRADE_ALREADY_CLOSED');
        }

        const account = await tx.account.findFirst({
          where: { id: trade.account_id, tenant_id: tenantId },
        });
        if (account) {
          const newBalanceRaw = BigInt(account.balance) + pnlCents;
          const newEquityRaw = newBalanceRaw - BigInt(account.margin_used);

          // ESMA Negative Balance Protection: clamp to 0
          const safeBalance = newBalanceRaw < 0n ? 0n : newBalanceRaw;
          const safeMargin = BigInt(account.margin_used) < 0n ? 0n : BigInt(account.margin_used);
          const safeEquity = newEquityRaw < 0n ? 0n : newEquityRaw;

          await tx.account.updateMany({
            where: { id: account.id, tenant_id: tenantId },
            data: { balance: safeBalance, margin_used: safeMargin, equity: safeEquity },
          });

          // Sprint 7.6: segregation ledger — paired entries for dealer override P&L.
          await recordTradePnl(tx, {
            tenantId,
            accountId: account.id,
            pnlCents,
            reference: `trade:${trade.id}`,
            description: `Dealer PNL_OVERRIDE: ${body.reason}`,
          });
        }

        await tx.dealerIntervention.create({
          data: {
            tenant_id: tenantId,
            trade_id: trade.id,
            dealer_id: request.userData!.sub,
            action: 'PNL_OVERRIDE',
            original_price: trade.open_price,
            modified_price: closePriceCents,
            reason: body.reason,
          },
        });
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'TRADE_ALREADY_CLOSED') {
        return reply.status(409).send({ error: 'Trade already closed', code: 'ALREADY_CLOSED' });
      }
      throw err;
    }

    logger.info({ tradeId: trade.id, pnl: body.pnl, dealerId: request.userData!.sub }, 'Dealer closed trade');

    // Sprint 2.3: audit dealer close-trade (regulatory)
    await audit.log({
      tenantId: request.tenantId!, actorId: request.userData!.sub, actorType: 'dealer',
      action: 'DEALER_TRADE_CLOSE', target: `trade:${trade.id}`,
      details: { pnl_cents: pnlCents.toString(), close_price: body.close_price, reason: body.reason },
      ip: request.ip,
    });

    return reply.send({ data: { success: true, pnl: pnlCents.toString() } });
  });

  // ─── List clients for dealer ───
  fastify.get('/api/v1/dealer/clients', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const users = await request.tenantQuery!.listUsers(200, 0);
    return reply.send({ data: serializeBigInt(users) });
  });

  // Get intervention history
  fastify.get<{ Querystring: { limit?: string; offset?: string } }>('/api/v1/dealer/interventions', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const limit = Math.min(parseInt(request.query.limit || '50', 10), 200);
    const offset = parseInt(request.query.offset || '0', 10);
    const interventions = await request.tenantQuery!.findDealerInterventions(limit, offset);
    return reply.send({ data: serializeBigInt(interventions) });
  });

  // Get/update dealer settings
  fastify.get('/api/v1/dealer/settings', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const settings = await request.tenantQuery!.getDealerSettings(request.tenantId!);
    return reply.send({ data: settings });
  });

  fastify.patch('/api/v1/dealer/settings', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const body = (request.body ?? {}) as {
      max_slippage?: number;
      requote_enabled?: boolean;
      spread_multiplier?: number;
      auto_delay_ms?: number;
    };
    const settings = await request.tenantQuery!.upsertDealerSettings(request.tenantId!, {
      max_slippage: body.max_slippage,
      requote_enabled: body.requote_enabled,
      spread_multiplier: body.spread_multiplier,
      auto_delay_ms: body.auto_delay_ms,
    });
    return reply.send({ data: settings });
  });

  // ─── Trade Programs (auto-trader) ───────────────────────────────────────────
  fastify.post('/api/v1/dealer/programs', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const tenantId = request.tenantId!;
    const parsed = CreateProgramSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    const body = parsed.data;
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + (PROGRAM_PERIOD_DAYS[body.period] || 30));
    const program = await prisma.tradeProgram.create({
      data: {
        tenant_id: tenantId,
        name: body.name || `${body.instrument_type} ${body.target_pct >= 0 ? '+' : ''}${body.target_pct}% / ${body.period}`,
        client_ids: JSON.stringify(body.client_ids),
        instrument_type: body.instrument_type,
        target_pct: body.target_pct, invest_pct: body.invest_pct, period: body.period, end_date: endDate,
        trades_per_day: body.trades_per_day, min_trade_pct: body.min_trade_pct, max_trade_pct: body.max_trade_pct,
        created_by: request.userData!.sub,
      },
    });
    logger.info({ programId: program.id, clients: body.client_ids.length, target: body.target_pct }, '[AutoTrader] program created');
    return reply.status(201).send({ data: program });
  });

  fastify.get('/api/v1/dealer/programs', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const programs = await prisma.tradeProgram.findMany({ where: { tenant_id: request.tenantId! }, orderBy: { created_at: 'desc' } });
    const enriched = programs.map((p) => ({
      ...p,
      client_ids_parsed: JSON.parse(p.client_ids) as string[],
      days_remaining: Math.max(0, Math.ceil((new Date(p.end_date).getTime() - Date.now()) / 86400000)),
      remaining_pct: p.target_pct - p.progress_pct,
    }));
    return reply.send({ data: enriched });
  });

  fastify.patch<{ Params: { id: string } }>('/api/v1/dealer/programs/:id', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const tenantId = request.tenantId!;
    const { status } = (request.body ?? {}) as { status?: string };
    const allowed = ['ACTIVE', 'PAUSED', 'CANCELLED', 'COMPLETED'];
    if (!status || !allowed.includes(status)) return reply.status(400).send({ error: 'Invalid status', code: 'VALIDATION_ERROR' });
    const res = await prisma.tradeProgram.updateMany({ where: { id: request.params.id, tenant_id: tenantId }, data: { status } });
    if (res.count === 0) return reply.status(404).send({ error: 'Program not found', code: 'NOT_FOUND' });
    const program = await prisma.tradeProgram.findFirst({ where: { id: request.params.id, tenant_id: tenantId } });
    return reply.send({ data: program });
  });

  // Manually run today's batch now (also runs automatically via the scheduler below).
  fastify.post('/api/v1/dealer/programs/execute', {
    preHandler: [tenantResolver, requireDealerMode, requirePermission('crm.retention')],
  }, async (request, reply) => {
    const tenantId = request.tenantId!;
    const programs = await prisma.tradeProgram.findMany({ where: { tenant_id: tenantId, status: 'ACTIVE', end_date: { gt: new Date() } } });
    for (const program of programs) {
      await prisma.tradeProgram.updateMany({ where: { id: program.id, tenant_id: tenantId }, data: { last_run_at: new Date() } });
      await executeProgramDay(program).catch((err) => logger.error({ programId: program.id, err }, '[AutoTrader] manual execute failed'));
    }
    return reply.send({ data: { ok: true, executed: programs.length } });
  });

  // ─── Periodic checker for scheduled trade closes (survives server restart) ───
  const checkInterval = setInterval(async () => {
    try {
      // Check all B_BOOK_DEALER tenants for trades due for close
      const { prisma } = await import('../../shared/database/prisma');
      const tenants = await prisma.tenant.findMany({
        where: { execution_mode: 'B_BOOK_DEALER', is_active: true },
        select: { id: true },
      });

      for (const tenant of tenants) {
        const tq = new TenantQuery(tenant.id);
        const dueTradesRaw = await tq.findTradesDueForClose();
        for (const trade of dueTradesRaw) {
          logger.info({ tradeId: trade.id, tenantId: tenant.id }, 'Periodic checker: closing overdue trade');
          await closeDealerTrade(tenant.id, trade.id).catch((err) => {
            logger.error({ tradeId: trade.id, err }, 'Periodic checker: failed to close trade');
          });
        }
      }
    } catch (err) {
      logger.error({ err }, 'Periodic scheduled-close checker error');
    }
  }, 5000); // Check every 5 seconds

  // ─── Auto-trader scheduler: run each ACTIVE program's daily batch once per UTC day ───
  const programInterval = setInterval(async () => {
    try {
      const startOfToday = new Date();
      startOfToday.setUTCHours(0, 0, 0, 0);
      // tenant-scope: background auto-trader sweeps every tenant's due programs
      const due = await prisma.tradeProgram.findMany({
        where: { status: 'ACTIVE', end_date: { gt: new Date() }, OR: [{ last_run_at: null }, { last_run_at: { lt: startOfToday } }] },
      });
      for (const program of due) {
        // Atomically claim today's run so it fires once per day even across ticks/replicas.
        // tenant-scope: id is globally unique; the background scheduler is cross-tenant by design
        const claim = await prisma.tradeProgram.updateMany({
          where: { id: program.id, OR: [{ last_run_at: null }, { last_run_at: { lt: startOfToday } }] },
          data: { last_run_at: new Date() },
        });
        if (claim.count === 0) continue; // another tick/replica already claimed it today
        await executeProgramDay(program).catch((err) => logger.error({ programId: program.id, err }, '[AutoTrader] scheduled program day failed'));
      }
    } catch (err) {
      logger.error({ err }, '[AutoTrader] scheduler error');
    }
  }, 60000); // every minute; each program is claimed at most once per UTC day

  // Clean up on server shutdown
  fastify.addHook('onClose', () => {
    clearInterval(checkInterval);
    clearInterval(programInterval);
  });

}
