/**
 * PR D.2 (31 Dec 2026) — trader-side sub-account routes.
 *
 *   GET  /api/v1/accounts            list the trader's own non-archived accounts
 *   POST /api/v1/accounts/:id/select promote one of them as the user's default
 *
 * Creation and archival stay admin-only (Q1=B). The trader can only pick
 * which existing REAL/ISOLATED account the default should point at; that
 * choice is what the order placement path reads when `account_id` is
 * omitted from the request body.
 */
import { FastifyInstance } from 'fastify';
import { prisma } from '../../shared/database/prisma';
import { tenantResolver } from '../../shared/middleware/tenant-resolver';
import { requireAuth } from '../../shared/middleware/auth';
import { audit } from '../../shared/audit';

function serialize(a: {
  id: string;
  tenant_id: string;
  user_id: string;
  currency: string;
  balance: bigint;
  equity: bigint;
  margin_used: bigint;
  leverage: number;
  name: string;
  kind: string;
  is_default: boolean;
  is_archived: boolean;
  created_at: Date;
}) {
  return {
    id: a.id,
    name: a.name,
    kind: a.kind,
    currency: a.currency,
    leverage: a.leverage,
    is_default: a.is_default,
    balance_cents: a.balance.toString(),
    equity_cents: a.equity.toString(),
    margin_used_cents: a.margin_used.toString(),
    created_at: a.created_at.toISOString(),
  };
}

export async function traderAccountsRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/api/v1/accounts',
    { preHandler: [tenantResolver, requireAuth] },
    async (request, reply) => {
      const tq = request.tenantQuery!;
      const userId = request.userData!.sub;
      const accounts = await tq.listAccountsForUser(userId);
      return reply.send({ data: accounts.map(serialize) });
    },
  );

  fastify.post<{ Params: { id: string } }>(
    '/api/v1/accounts/:id/select',
    {
      preHandler: [tenantResolver, requireAuth],
      config: { rateLimit: { max: 60, timeWindow: '1 hour' } },
    },
    async (request, reply) => {
      const tenantId = request.tenantId!;
      const userId = request.userData!.sub;
      const accountId = request.params.id;

      try {
        const result = await prisma.$transaction(async (tx) => {
          const target = await tx.account.findFirst({
            where: { id: accountId, tenant_id: tenantId, user_id: userId },
          });
          if (!target) throw new Error('ACCOUNT_NOT_FOUND');
          if (target.is_archived) throw new Error('ACCOUNT_ARCHIVED');
          if (target.kind !== 'REAL' && target.kind !== 'ISOLATED') {
            throw new Error('CANNOT_DEFAULT_NON_REAL');
          }
          if (target.is_default) return { account: target, changed: false };

          const prev = await tx.account.findFirst({
            where: { tenant_id: tenantId, user_id: userId, is_default: true, is_archived: false },
            select: { id: true },
          });
          if (prev && prev.id !== target.id) {
            // Drop the old default FIRST so the DB partial-unique index
            // (one default per user) is never violated mid-transaction.
            await tx.account.update({ where: { id: prev.id }, data: { is_default: false } });
          }
          const updated = await tx.account.update({
            where: { id: target.id },
            data: { is_default: true },
          });
          return { account: updated, changed: true, prevId: prev?.id ?? null };
        });

        if (result.changed) {
          await audit.log({
            tenantId,
            actorId: userId,
            actorType: 'trader',
            action: 'SUBACCOUNT_SELECTED',
            target: `account:${accountId}`,
            details: { prev_default_id: result.prevId },
            ip: request.ip,
          });
        }

        return reply.send({ data: serialize(result.account) });
      } catch (err) {
        const code = err instanceof Error ? err.message : 'ERROR';
        const map: Record<string, [number, string]> = {
          ACCOUNT_NOT_FOUND: [404, 'Account not found'],
          ACCOUNT_ARCHIVED: [400, 'This account is archived'],
          CANNOT_DEFAULT_NON_REAL: [400, 'Only REAL or ISOLATED accounts can be selected'],
        };
        if (map[code]) return reply.status(map[code][0]).send({ error: map[code][1], code });
        throw err;
      }
    },
  );
}
