/**
 * Studio redesign (22 Dec 2026) — promotional bonus / credit packages.
 *
 * A broker admin credits money straight into a client's trading account as a
 * promotion. The credit is broker money, so it is booked through the
 * segregation ledger as a paired entry (+CLIENT_TRUST / -BROKER_OPERATING,
 * kind BONUS): the client's balance and the trust pool move together, so the
 * drift check stays 0, and the broker operating pool reflects the cost.
 *
 *   Admin (broker admin only — money out)
 *     POST /api/v1/admin/clients/:userId/bonus   { amount, note? }  → credits
 */
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../shared/database/prisma';
import { tenantResolver } from '../../shared/middleware/tenant-resolver';
import { requireBrokerAdmin } from '../../shared/middleware/auth';
import { recordBonus } from '../../shared/segregation';
import { audit } from '../../shared/audit';
import { serializeBigInt, logger } from '../../shared/utils/index';
import { notify } from '../notifications/service';

const BonusSchema = z.object({
  amount: z.number().positive().max(10_000_000),
  note: z.string().max(500).optional().default(''),
});

export async function bonusRoutes(fastify: FastifyInstance) {
  fastify.post<{ Params: { userId: string } }>(
    '/api/v1/admin/clients/:userId/bonus',
    { preHandler: [tenantResolver, requireBrokerAdmin], config: { rateLimit: { max: 60, timeWindow: '1 hour' } } },
    async (request, reply) => {
      const parsed = BonusSchema.safeParse(request.body ?? {});
      if (!parsed.success) return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      const tenantId = request.tenantId!;
      const adminId = request.userData!.sub;
      const userId = request.params.userId;
      const amountCents = BigInt(Math.round(parsed.data.amount * 100));
      if (amountCents <= 0n) return reply.status(400).send({ error: 'Amount must be positive', code: 'INVALID_AMOUNT' });

      try {
        const result = await prisma.$transaction(async (tx) => {
          const user = await tx.user.findFirst({ where: { id: userId, tenant_id: tenantId }, select: { id: true, status: true } });
          if (!user) throw new Error('USER_NOT_FOUND');
          if (user.status === 'BLOCKED') throw new Error('ACCOUNT_BLOCKED');
          const account = await tx.account.findFirst({ where: { user_id: userId, tenant_id: tenantId } });
          if (!account) throw new Error('NO_ACCOUNT');
          const newBalance = BigInt(account.balance) + amountCents;
          const newEquity = BigInt(account.equity) + amountCents;
          await tx.account.updateMany({ where: { id: account.id, tenant_id: tenantId }, data: { balance: newBalance, equity: newEquity } });
          const transaction = await tx.transaction.create({
            data: { tenant_id: tenantId, account_id: account.id, type: 'BONUS', amount: amountCents, description: parsed.data.note ? `Bonus — ${parsed.data.note}` : 'Promotional bonus' },
          });
          await recordBonus(tx, { tenantId, accountId: account.id, amountCents, reference: `transaction:${transaction.id}`, description: parsed.data.note || 'Promotional bonus' });
          return { account, transaction, newBalance };
        });
        await audit.log({ tenantId, actorId: adminId, actorType: request.userData!.role as 'admin', action: 'BONUS_GRANTED', target: `user:${userId}`, details: { amount_cents: amountCents, account_id: result.account.id, transaction_id: result.transaction.id, note: parsed.data.note }, ip: request.ip });
        notify({ userId, type: 'DEPOSIT', message: `Bonus of $${(Number(amountCents) / 100).toFixed(2)} credited to your account`, details: { transaction_id: result.transaction.id, kind: 'BONUS' } });
        logger.info({ tenantId, userId, adminId, amountCents: amountCents.toString() }, '[bonus] granted');
        return reply.status(201).send({ data: { user_id: userId, amount_cents: amountCents.toString(), transaction_id: result.transaction.id, new_balance_cents: result.newBalance.toString(), transaction: serializeBigInt(result.transaction) } });
      } catch (err) {
        const code = err instanceof Error ? err.message : 'ERROR';
        const map: Record<string, [number, string]> = {
          USER_NOT_FOUND: [404, 'Client not found'],
          ACCOUNT_BLOCKED: [403, 'Client account is blocked'],
          NO_ACCOUNT: [400, 'Client has no trading account'],
        };
        if (map[code]) return reply.status(map[code][0]).send({ error: map[code][1], code });
        throw err;
      }
    },
  );
}
