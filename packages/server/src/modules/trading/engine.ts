import { FastifyInstance } from 'fastify';
import { Account, Instrument } from '@prisma/client';
import { TenantQuery } from '../../shared/database/tenant-queries';
import { prisma } from '../../shared/database/prisma';
import { priceToInt, calculateMarginCents, logger } from '../../shared/utils/index';
import { PriceUnavailableError } from '../pricing/price-store';
import { getBrokerPrice } from '../pricing/broker-quote';
import { clampLeverage } from '../../shared/compliance/leverage-caps';
import { getTradingSettings } from '../../shared/trading-settings';
import type { CreateOrderInput } from '@tradexlabel/shared';

export interface ExecuteOrderParams {
  tenantQuery: TenantQuery;
  tenantId: string;
  tenantSlug: string;
  userId: string;
  account: Account;
  instrument: Instrument;
  order: CreateOrderInput;
  executionMode?: string;
  fastify: FastifyInstance;
}

/**
 * Standard B-Book execution engine.
 * Executes market orders at current price + spread.
 * Creates pending orders for limit/stop types.
 */
/** A broker limit refused the order (volume or number of positions). */
export class TradingLimitError extends Error {
  constructor(readonly code: 'VOLUME_LIMIT' | 'POSITION_LIMIT', message: string) {
    super(message);
    this.name = 'TradingLimitError';
  }
}

export async function executeOrder(params: ExecuteOrderParams) {
  const { tenantQuery, tenantId, userId, account, instrument, order } = params;

  // Broker limits (tenant.config.trading), 16 Dec 2026: stored, never enforced before.
  const settings = await getTradingSettings(tenantId);
  if (order.volume > settings.max_volume_per_trade) {
    throw new TradingLimitError('VOLUME_LIMIT', `Maximum ${settings.max_volume_per_trade} lots per order`);
  }
  const [openTrades, pendingOrders] = await Promise.all([
    prisma.trade.count({ where: { tenant_id: tenantId, user_id: userId, status: 'OPEN' } }),
    prisma.order.count({ where: { tenant_id: tenantId, user_id: userId, status: 'PENDING' } }),
  ]);
  if (openTrades + pendingOrders >= settings.max_positions) {
    throw new TradingLimitError('POSITION_LIMIT', `Maximum ${settings.max_positions} open positions and pending orders`);
  }

  if (order.type === 'MARKET') {
    return executeMarketOrder(params);
  }

  // For LIMIT and STOP orders, create a pending order on the chosen account.
  const pendingOrder = await tenantQuery.createOrder({
    user_id: userId,
    account_id: account.id,
    instrument_id: instrument.id,
    type: order.type,
    side: order.side,
    volume: order.volume,
    price: order.price ? priceToInt(order.price, 5) : undefined,
    stop_loss: order.stop_loss,
    take_profit: order.take_profit,
  });

  return { order: pendingOrder, type: 'PENDING' };
}

async function executeMarketOrder(params: ExecuteOrderParams) {
  const { tenantId, userId, account, instrument, order, executionMode } = params;

  // Dealer-mode: invest_amount present + B_BOOK_DEALER tenant
  const isDealerMode = executionMode === 'B_BOOK_DEALER' && order.invest_amount && order.invest_amount > 0;

  // Broker quote: market price widened by the broker's spread markup (the
  // same quote the client sees in the live stream).
  const price = getBrokerPrice(instrument);

  if (isDealerMode) {
    return executeDealerMarketOrder(params, price);
  }

  const executionPrice = order.side === 'BUY' ? price.ask : price.bid;

  if (executionPrice <= 0) {
    throw new PriceUnavailableError(instrument.symbol);
  }

  // The spread markup is already in the broker quote.
  const finalPrice = executionPrice;

  // Sprint 2.5: ESMA / FCA / ASIC leverage cap by client jurisdiction × instrument
  const user = await prisma.user.findFirst({ where: { id: userId, tenant_id: tenantId }, select: { country: true } });
  // Account leverage, within the broker's maximum, then capped by the
  // client's country × instrument.
  const brokerMaxLeverage = (await getTradingSettings(tenantId)).max_leverage;
  const leverageCheck = clampLeverage(
    user?.country || '',
    instrument.symbol,
    instrument.type,
    Math.min(account.leverage, brokerMaxLeverage),
  );
  if (leverageCheck.capped) {
    logger.warn({
      userId, country: user?.country, symbol: instrument.symbol,
      requested: account.leverage, capped_to: leverageCheck.effective,
      jurisdiction: leverageCheck.jurisdiction,
    }, '[ESMA] leverage capped by jurisdiction');
  }
  const effectiveLeverage = leverageCheck.effective;

  // Calculate required margin (with capped leverage)
  const marginRequired = calculateMarginCents(finalPrice, order.volume, instrument.lot_size, effectiveLeverage);
  const finalPriceInt = priceToInt(finalPrice, 5);
  const commissionCents = BigInt(0);

  // EXEC-001: Atomic — all or nothing. Re-reads account inside tx to avoid TOCTOU.
  const { trade, filledOrder } = await prisma.$transaction(async (tx) => {
    const freshAccount = await tx.account.findFirst({
      where: { id: account.id, tenant_id: tenantId },
    });
    if (!freshAccount) {
      throw new Error('Account not found');
    }

    const availableMargin = BigInt(freshAccount.balance) - BigInt(freshAccount.margin_used);
    if (marginRequired > availableMargin) {
      throw new Error('Insufficient margin');
    }

    const newTrade = await tx.trade.create({
      data: {
        tenant_id: tenantId,
        user_id: userId,
        account_id: freshAccount.id,
        instrument_id: instrument.id,
        side: order.side,
        volume: order.volume,
        open_price: finalPriceInt,
        stop_loss: order.stop_loss ?? null,
        take_profit: order.take_profit ?? null,
        commission: commissionCents,
      },
    });

    const newBalanceRaw = BigInt(freshAccount.balance) - commissionCents;
    const newMarginUsedRaw = BigInt(freshAccount.margin_used) + marginRequired;
    const newEquityRaw = newBalanceRaw;

    // ESMA Negative Balance Protection: clamp to 0
    const safeBalance = newBalanceRaw < 0n ? 0n : newBalanceRaw;
    const safeMargin = newMarginUsedRaw < 0n ? 0n : newMarginUsedRaw;
    const safeEquity = newEquityRaw < 0n ? 0n : newEquityRaw;

    await tx.account.updateMany({
      where: { id: freshAccount.id, tenant_id: tenantId },
      data: { balance: safeBalance, margin_used: safeMargin, equity: safeEquity },
    });

    const newOrder = await tx.order.create({
      data: {
        tenant_id: tenantId,
        user_id: userId,
        account_id: account.id,
        instrument_id: instrument.id,
        type: 'MARKET',
        side: order.side,
        volume: order.volume,
        price: finalPriceInt,
        stop_loss: order.stop_loss ?? null,
        take_profit: order.take_profit ?? null,
        status: 'FILLED',
        filled_at: new Date(),
      },
    });

    return { trade: newTrade, filledOrder: newOrder };
  });

  logger.info({
    tradeId: trade.id,
    symbol: instrument.symbol,
    side: order.side,
    volume: order.volume,
    price: finalPrice,
    margin: marginRequired.toString(),
  }, 'Market order executed');

  return { trade, order: filledOrder, type: 'FILLED' };
}

/**
 * Dealer-mode market order execution.
 * - Uses mid price (no spread bias for client P&L simulation)
 * - Stores invest_amount in swap field
 * - Uses invest_amount as margin hold
 * - Correct decimal precision per instrument type
 */
async function executeDealerMarketOrder(params: ExecuteOrderParams, price: { bid: number; ask: number }) {
  const { tenantId, userId, account, instrument, order } = params;

  const investCents = BigInt(Math.round(order.invest_amount!));

  // Mid price: no spread bias for simulation
  const midPrice = (price.bid + price.ask) / 2;
  if (midPrice <= 0) {
    throw new PriceUnavailableError(instrument.symbol);
  }

  // Always store prices with precision 5 for consistency
  const midPriceInt = priceToInt(midPrice, 5);

  // EXEC-001: Atomic — all or nothing. Re-reads account inside tx to avoid TOCTOU.
  const { trade, filledOrder } = await prisma.$transaction(async (tx) => {
    const freshAccount = await tx.account.findFirst({
      where: { id: account.id, tenant_id: tenantId },
    });
    if (!freshAccount) {
      throw new Error('Account not found');
    }

    const availableBalance = BigInt(freshAccount.balance) - BigInt(freshAccount.margin_used);
    if (investCents > availableBalance) {
      throw new Error('Insufficient balance for this investment');
    }

    const newTrade = await tx.trade.create({
      data: {
        tenant_id: tenantId,
        user_id: userId,
        account_id: freshAccount.id,
        instrument_id: instrument.id,
        side: order.side,
        volume: order.volume,
        open_price: midPriceInt,
        commission: BigInt(0),
        swap: investCents, // store invest_amount for client display + simulation
      },
    });

    // Hold invest_amount as margin
    const newMarginUsedRaw = BigInt(freshAccount.margin_used) + investCents;
    const newBalanceRaw = BigInt(freshAccount.balance);
    const newEquityRaw = newBalanceRaw - newMarginUsedRaw;

    // ESMA Negative Balance Protection: clamp to 0
    const safeBalance = newBalanceRaw < 0n ? 0n : newBalanceRaw;
    const safeMargin = newMarginUsedRaw < 0n ? 0n : newMarginUsedRaw;
    const safeEquity = newEquityRaw < 0n ? 0n : newEquityRaw;

    await tx.account.updateMany({
      where: { id: freshAccount.id, tenant_id: tenantId },
      data: { balance: safeBalance, margin_used: safeMargin, equity: safeEquity },
    });

    const newOrder = await tx.order.create({
      data: {
        tenant_id: tenantId,
        user_id: userId,
        account_id: account.id,
        instrument_id: instrument.id,
        type: 'MARKET',
        side: order.side,
        volume: order.volume,
        price: midPriceInt,
        status: 'FILLED',
        filled_at: new Date(),
      },
    });

    return { trade: newTrade, filledOrder: newOrder };
  });

  logger.info({
    tradeId: trade.id,
    symbol: instrument.symbol,
    side: order.side,
    investCents: investCents.toString(),
    midPrice,
    precision: 5,
  }, 'Dealer-mode market order executed');

  return { trade, order: filledOrder, type: 'FILLED' };
}
