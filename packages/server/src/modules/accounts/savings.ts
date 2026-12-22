/**
 * Studio redesign (22 Dec 2026) — savings products offered to clients.
 *
 * v1 is a record only (name, principal, annual interest rate, term): it does
 * NOT move money out of the trading account or touch the segregation ledger,
 * so it can never affect the drift check. Funding and interest accrual are a
 * later sprint. Broker admin only.
 *
 *   POST /api/v1/admin/clients/:userId/savings   { name, principal, interest_rate, term_days?, note? }
 *   GET  /api/v1/admin/clients/:userId/savings                      → client's savings
 *   GET  /api/v1/admin/savings?status=ACTIVE                        → all savings
 *   POST /api/v1/admin/savings/:id/close                            → close one
 */
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../shared/database/prisma';
import { tenantResolver } from '../../shared/middleware/tenant-resolver';
import { requireBrokerAdmin } from '../../shared/middleware/auth';
import { audit } from '../../shared/audit';
import { serializeBigInt, logger } from '../../shared/utils/index';

const CreateSchema = z.object({
  name: z.string().min(1).max(80),
  principal: z.number().positive().max(10_000_000),
  interest_rate: z.number().min(0).max(100),
  term_days: z.number().int().positive().max(3650).optional(),
  note: z.string().max(500).optional().default(''),
});

export async function savingsRoutes(fastify: FastifyInstance) {
  fastify.post<{ Params: { userId: string } }>(
    '/api/v1/admin/clients/:userId/savings',
    { preHandler: [tenantResolver, requireBrokerAdmin] },
    async (request, reply) => {
      const parsed = CreateSchema.safeParse(request.body ?? {});
      if (!parsed.success) return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      const tenantId = request.tenantId!;
      const adminId = request.userData!.sub;
      const userId = request.params.userId;

      const user = await prisma.user.findFirst({ where: { id: userId, tenant_id: tenantId }, select: { id: true } });
      if (!user) return reply.status(404).send({ error: 'Client not found', code: 'USER_NOT_FOUND' });
      const account = await prisma.account.findFirst({ where: { user_id: userId, tenant_id: tenantId }, select: { id: true } });

      const principalCents = BigInt(Math.round(parsed.data.principal * 100));
      const now = new Date();
      const endAt = parsed.data.term_days ? new Date(now.getTime() + parsed.data.term_days * 86_400_000) : null;

      const row = await prisma.savingsAccount.create({
        data: {
          tenant_id: tenantId, user_id: userId, account_id: account?.id ?? null,
          name: parsed.data.name, principal_cents: principalCents, interest_rate: parsed.data.interest_rate,
          term_days: parsed.data.term_days ?? null, note: parsed.data.note, start_at: now, end_at: endAt, created_by: adminId,
        },
      });
      await audit.log({ tenantId, actorId: adminId, actorType: request.userData!.role as 'admin', action: 'SAVINGS_CREATED', target: `savings:${row.id}`, details: { user_id: userId, principal_cents: principalCents, interest_rate: parsed.data.interest_rate, term_days: parsed.data.term_days }, ip: request.ip });
      logger.info({ tenantId, userId, savingsId: row.id }, '[savings] created');
      return reply.status(201).send({ data: serializeBigInt(row) });
    },
  );

  fastify.get<{ Params: { userId: string } }>(
    '/api/v1/admin/clients/:userId/savings',
    { preHandler: [tenantResolver, requireBrokerAdmin] },
    async (request, reply) => {
      const rows = await prisma.savingsAccount.findMany({ where: { tenant_id: request.tenantId!, user_id: request.params.userId }, orderBy: { created_at: 'desc' }, take: 200 });
      return reply.send({ data: serializeBigInt(rows) });
    },
  );

  fastify.get<{ Querystring: { status?: string } }>(
    '/api/v1/admin/savings',
    { preHandler: [tenantResolver, requireBrokerAdmin] },
    async (request, reply) => {
      const rows = await prisma.savingsAccount.findMany({ where: { tenant_id: request.tenantId!, ...(request.query.status ? { status: request.query.status } : {}) }, orderBy: { created_at: 'desc' }, take: 500 });
      return reply.send({ data: serializeBigInt(rows) });
    },
  );

  fastify.post<{ Params: { id: string } }>(
    '/api/v1/admin/savings/:id/close',
    { preHandler: [tenantResolver, requireBrokerAdmin] },
    async (request, reply) => {
      const tenantId = request.tenantId!;
      const adminId = request.userData!.sub;
      const id = request.params.id;
      const res = await prisma.savingsAccount.updateMany({ where: { id, tenant_id: tenantId, status: 'ACTIVE' }, data: { status: 'CLOSED', closed_at: new Date() } });
      if (res.count === 0) return reply.status(404).send({ error: 'No active savings account with this id', code: 'NOT_FOUND' });
      await audit.log({ tenantId, actorId: adminId, actorType: request.userData!.role as 'admin', action: 'SAVINGS_CLOSED', target: `savings:${id}`, ip: request.ip });
      return reply.send({ data: { id, status: 'CLOSED' } });
    },
  );
}
