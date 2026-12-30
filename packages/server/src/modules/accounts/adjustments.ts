/**
 * PR C (30 Dec 2026) — manual admin adjustments on a client's trading account.
 *
 * A broker admin credits OR debits a client's trading account to correct a
 * prior entry, apply a chargeback, write off a small balance, or settle a
 * dispute that was agreed off-platform. Every call writes a transaction row
 * (type ADJUSTMENT, signed amount), a ledger pair through the segregation
 * helper and an audit row that names the admin, the client and a non-empty
 * reason. Debits that would take the balance negative are refused.
 *
 *   POST /api/v1/admin/clients/:userId/adjust
 *     body: { amount: number (signed, dollars), reason: string (>= 10 chars) }
 *     → 201 { account, transaction, new_balance_cents }
 *
 * Why not reuse `/bonus`?
 *   - `/bonus` only credits and caps at $10k. Debits don't fit its audit
 *     action (BONUS_GRANTED) or its ledger kind (BONUS).
 *   - A separate audit action (BALANCE_ADJUSTED) makes it trivial to filter
 *     corrective ops in the audit trail.
 */
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../shared/database/prisma';
import { tenantResolver } from '../../shared/middleware/tenant-resolver';
import { requireBrokerAdmin } from '../../shared/middleware/auth';
import { recordAdjustment } from '../../shared/segregation';
import { audit } from '../../shared/audit';
import { serializeBigInt, logger } from '../../shared/utils/index';
import { notify } from '../notifications/service';

const AdjustSchema = z.object({
  // Signed amount in DOLLARS (not cents). Positive credits, negative debits.
  // Cap per-call at $50k so a single slip of the finger cannot drain a
  // real account; larger moves must be split or come from a proper deposit /
  // withdrawal workflow.
  amount: z
    .number()
    .refine((n) => n !== 0, 'amount must be non-zero')
    .refine((n) => Math.abs(n) <= 50_000, 'absolute amount must be <= 50000'),
  // A non-trivial reason is required so the audit row is actually useful.
  reason: z.string().min(10).max(500),
});

export async function adjustmentRoutes(fastify: FastifyInstance) {
  fastify.post<{ Params: { userId: string } }>(
    '/api/v1/admin/clients/:userId/adjust',
    { preHandler: [tenantResolver, requireBrokerAdmin], config: { rateLimit: { max: 60, timeWindow: '1 hour' } } },
    async (request, reply) => {
      const parsed = AdjustSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const tenantId = request.tenantId!;
      const adminId = request.userData!.sub;
      const userId = request.params.userId;
      const amountCents = BigInt(Math.round(parsed.data.amount * 100));

      try {
        const result = await prisma.$transaction(async (tx) => {
          const user = await tx.user.findFirst({
            where: { id: userId, tenant_id: tenantId },
            select: { id: true, email: true, status: true },
          });
          if (!user) throw new Error('USER_NOT_FOUND');
          if (user.status === 'BLOCKED') throw new Error('ACCOUNT_BLOCKED');

          const account = await tx.account.findFirst({
            where: { user_id: userId, tenant_id: tenantId },
          });
          if (!account) throw new Error('NO_ACCOUNT');

          const newBalance = BigInt(account.balance) + amountCents;
          const newEquity = BigInt(account.equity) + amountCents;
          if (newBalance < 0n) throw new Error('INSUFFICIENT_FUNDS');

          await tx.account.updateMany({
            where: { id: account.id, tenant_id: tenantId },
            data: { balance: newBalance, equity: newEquity },
          });

          const transaction = await tx.transaction.create({
            data: {
              tenant_id: tenantId,
              account_id: account.id,
              type: 'ADJUSTMENT',
              amount: amountCents,
              description: `Adjustment — ${parsed.data.reason}`,
            },
          });

          await recordAdjustment(tx, {
            tenantId,
            accountId: account.id,
            amountCents,
            reference: `transaction:${transaction.id}`,
            description: parsed.data.reason,
          });

          return { account, transaction, newBalance, userEmail: user.email };
        });

        await audit.log({
          tenantId,
          actorId: adminId,
          actorType: request.userData!.role as 'admin',
          action: 'BALANCE_ADJUSTED',
          target: `user:${userId}`,
          details: {
            amount_cents: amountCents,
            direction: amountCents > 0n ? 'CREDIT' : 'DEBIT',
            account_id: result.account.id,
            transaction_id: result.transaction.id,
            reason: parsed.data.reason,
          },
          ip: request.ip,
        });

        notify({
          userId,
          type: amountCents > 0n ? 'DEPOSIT' : 'WITHDRAWAL',
          message:
            amountCents > 0n
              ? `Account credited $${(Number(amountCents) / 100).toFixed(2)} (adjustment)`
              : `Account debited $${(Number(-amountCents) / 100).toFixed(2)} (adjustment)`,
          details: { transaction_id: result.transaction.id, kind: 'ADJUSTMENT' },
        });

        logger.warn(
          {
            tenantId,
            userId,
            adminId,
            amountCents: amountCents.toString(),
            reason: parsed.data.reason,
          },
          '[adjustment] admin changed client balance',
        );

        return reply.status(201).send({
          data: {
            user_id: userId,
            amount_cents: amountCents.toString(),
            direction: amountCents > 0n ? 'CREDIT' : 'DEBIT',
            transaction_id: result.transaction.id,
            new_balance_cents: result.newBalance.toString(),
            transaction: serializeBigInt(result.transaction),
          },
        });
      } catch (err) {
        const code = err instanceof Error ? err.message : 'ERROR';
        const map: Record<string, [number, string]> = {
          USER_NOT_FOUND: [404, 'Client not found'],
          ACCOUNT_BLOCKED: [403, 'Client account is blocked'],
          NO_ACCOUNT: [400, 'Client has no trading account'],
          INSUFFICIENT_FUNDS: [400, 'Debit would take the balance below zero'],
        };
        if (map[code]) return reply.status(map[code][0]).send({ error: map[code][1], code });
        throw err;
      }
    },
  );
}
