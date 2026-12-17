import { FastifyInstance } from 'fastify';
import { tenantResolver } from '../../shared/middleware/tenant-resolver';
import { requireAuth } from '../../shared/middleware/auth';
import { prisma } from '../../shared/database/prisma';
import { clampLeverage } from '../../shared/compliance/leverage-caps';
import { getTradingSettings } from '../../shared/trading-settings';

export async function instrumentRoutes(fastify: FastifyInstance) {
  // List all active instruments
  fastify.get('/api/v1/instruments', {
    preHandler: [tenantResolver, requireAuth],
  }, async (request, reply) => {
    const instruments = await request.tenantQuery!.listInstruments(true);
    // The leverage the order engine will actually apply for this client
    // (account leverage, capped by country × instrument). The order panel used
    // to show a hard-coded "1:100" and estimate margin with it.
    const tenantId = request.tenantId!;
    const userId = request.userData!.sub;
    const [user, account] = await Promise.all([
      prisma.user.findFirst({ where: { id: userId, tenant_id: tenantId }, select: { country: true } }),
      prisma.account.findFirst({ where: { user_id: userId, tenant_id: tenantId }, select: { leverage: true }, orderBy: { created_at: 'asc' } }),
    ]);
    const brokerMax = (await getTradingSettings(tenantId)).max_leverage;
    const accountLeverage = Math.min(account?.leverage ?? 100, brokerMax);
    const data = instruments.map((i) => ({
      ...i,
      leverage: clampLeverage(user?.country || '', i.symbol, i.type, accountLeverage).effective,
    }));
    return reply.send({ data });
  });

  // Get candles for an instrument
  fastify.get<{
    Params: { symbol: string };
    Querystring: { timeframe?: string; limit?: string };
  }>('/api/v1/instruments/:symbol/candles', {
    preHandler: [tenantResolver, requireAuth],
  }, async (request, reply) => {
    const { symbol } = request.params;
    const timeframe = request.query.timeframe || '1h';
    const limit = Math.min(parseInt(request.query.limit || '500', 10), 1000);

    const instrument = await request.tenantQuery!.findInstrumentBySymbol(symbol);
    if (!instrument) {
      return reply.status(404).send({ error: 'Instrument not found', code: 'INSTRUMENT_NOT_FOUND' });
    }

    const candles = await request.tenantQuery!.getCandles(instrument.id, timeframe, limit);
    return reply.send({ data: candles });
  });
}
