/**
 * PR D.1 (31 Dec 2026) — sub-accounts: a user can hold more than one
 * trading account per brand. Only broker admins create, update, archive or
 * transfer between them.
 *
 *   POST  /api/v1/admin/clients/:userId/accounts   create
 *   GET   /api/v1/admin/clients/:userId/accounts   list (including archived)
 *   PATCH /api/v1/admin/accounts/:accountId        rename / set-default / archive
 *   POST  /api/v1/admin/accounts/transfer          move funds between a user's accounts
 *
 * Product decisions (cadrage 31 Dec 2026):
 *   Q1=B  admin-only create
 *   Q2=B  currency is frozen on the user's first account and reused for all
 *         subsequent accounts
 *   Q3=C  transfers go through admin only
 *   Q4    CHALLENGE kind postponed — only REAL / DEMO / ISOLATED here
 *   Q5=B  DEMO never touches client_funds_ledger; balance is updated directly
 *
 * Trader-side read / set-default and order-path propagation ship in PR D.2.
 */
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../shared/database/prisma';
import { tenantResolver } from '../../shared/middleware/tenant-resolver';
import { requireBrokerAdmin } from '../../shared/middleware/auth';
import { recordTransfer } from '../../shared/segregation';
import { audit } from '../../shared/audit';
import { serializeBigInt, logger } from '../../shared/utils/index';

const KINDS = ['REAL', 'DEMO', 'ISOLATED'] as const;

const CreateSchema = z.object({
  name: z.string().min(1).max(60).trim(),
  kind: z.enum(KINDS),
  // Opening balance in dollars, DEMO only. REAL/ISOLATED start at 0 and are
  // funded via a real deposit so the segregation ledger stays balanced.
  opening_balance: z.number().nonnegative().max(1_000_000).optional(),
  leverage: z.number().int().min(1).max(500).optional(),
});

const UpdateSchema = z
  .object({
    name: z.string().min(1).max(60).trim().optional(),
    set_default: z.literal(true).optional(),
    archive: z.literal(true).optional(),
  })
  .refine(
    (v) => v.name !== undefined || v.set_default === true || v.archive === true,
    'at least one of name, set_default, archive is required',
  );

const TransferSchema = z.object({
  from_account_id: z.string().uuid(),
  to_account_id: z.string().uuid(),
  amount: z.number().positive().max(1_000_000),
  reason: z.string().min(5).max(500),
});

function serializeAccount(a: {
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
    tenant_id: a.tenant_id,
    user_id: a.user_id,
    name: a.name,
    kind: a.kind,
    currency: a.currency,
    leverage: a.leverage,
    is_default: a.is_default,
    is_archived: a.is_archived,
    balance_cents: a.balance.toString(),
    equity_cents: a.equity.toString(),
    margin_used_cents: a.margin_used.toString(),
    created_at: a.created_at.toISOString(),
  };
}

export async function subAccountsRoutes(fastify: FastifyInstance) {
  // -------------------------------------------------------------- CREATE
  fastify.post<{ Params: { userId: string } }>(
    '/api/v1/admin/clients/:userId/accounts',
    { preHandler: [tenantResolver, requireBrokerAdmin], config: { rateLimit: { max: 60, timeWindow: '1 hour' } } },
    async (request, reply) => {
      const parsed = CreateSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const tenantId = request.tenantId!;
      const adminId = request.userData!.sub;
      const userId = request.params.userId;
      const { name, kind } = parsed.data;
      const openingCents = parsed.data.opening_balance
        ? BigInt(Math.round(parsed.data.opening_balance * 100))
        : 0n;

      // Opening balance is DEMO-only. On REAL/ISOLATED an initial credit must
      // come through a real deposit or the ledger goes out of sync.
      if (openingCents > 0n && kind !== 'DEMO') {
        return reply.status(400).send({
          error: 'Opening balance is only allowed on DEMO accounts; fund REAL/ISOLATED via a deposit.',
          code: 'OPENING_BALANCE_FORBIDDEN',
        });
      }

      try {
        const result = await prisma.$transaction(async (tx) => {
          const user = await tx.user.findFirst({
            where: { id: userId, tenant_id: tenantId },
            select: { id: true, email: true, status: true },
          });
          if (!user) throw new Error('USER_NOT_FOUND');

          // Freeze currency on the user's first account (Q2=B).
          const existing = await tx.account.findFirst({
            where: { user_id: userId, tenant_id: tenantId, is_archived: false },
            orderBy: { created_at: 'asc' },
            select: { currency: true, leverage: true },
          });
          const currency = existing?.currency ?? 'USD';
          const leverage = parsed.data.leverage ?? existing?.leverage ?? 100;

          const created = await tx.account.create({
            data: {
              tenant_id: tenantId,
              user_id: userId,
              name,
              kind,
              currency,
              leverage,
              is_default: false,
              is_archived: false,
              balance: openingCents,
              equity: openingCents,
              margin_used: 0n,
            },
          });

          return { account: created, userEmail: user.email };
        });

        await audit.log({
          tenantId,
          actorId: adminId,
          actorType: request.userData!.role as 'admin',
          action: 'SUBACCOUNT_CREATED',
          target: `user:${userId}`,
          details: {
            account_id: result.account.id,
            name,
            kind,
            currency: result.account.currency,
            opening_cents: openingCents.toString(),
          },
          ip: request.ip,
        });

        logger.info(
          { tenantId, userId, adminId, accountId: result.account.id, kind, name },
          '[sub-accounts] admin created sub-account',
        );

        return reply.status(201).send({ data: serializeAccount(result.account) });
      } catch (err) {
        const code = err instanceof Error ? err.message : 'ERROR';
        if (code === 'USER_NOT_FOUND') return reply.status(404).send({ error: 'Client not found', code });
        throw err;
      }
    },
  );

  // ---------------------------------------------------------------- LIST
  fastify.get<{ Params: { userId: string }; Querystring: { include_archived?: string } }>(
    '/api/v1/admin/clients/:userId/accounts',
    { preHandler: [tenantResolver, requireBrokerAdmin] },
    async (request, reply) => {
      const tenantId = request.tenantId!;
      const userId = request.params.userId;
      const includeArchived = request.query.include_archived === 'true';

      const accounts = await prisma.account.findMany({
        where: {
          tenant_id: tenantId,
          user_id: userId,
          ...(includeArchived ? {} : { is_archived: false }),
        },
        orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
      });

      return reply.send({ data: accounts.map(serializeAccount) });
    },
  );

  // ----------------------------------------------------- REPORTS PER ACCOUNT
  // PR D.4 — Aggregated P&L, volume and trade count per sub-account over
  // 7d and 30d, for the Finances tab of Client-360. Admin only.
  fastify.get<{ Params: { userId: string } }>(
    '/api/v1/admin/clients/:userId/account-reports',
    { preHandler: [tenantResolver, requireBrokerAdmin] },
    async (request, reply) => {
      const tenantId = request.tenantId!;
      const userId = request.params.userId;
      const now = new Date();
      const d7 = new Date(now.getTime() - 7 * 86_400_000);
      const d30 = new Date(now.getTime() - 30 * 86_400_000);

      const accounts = await prisma.account.findMany({
        where: { tenant_id: tenantId, user_id: userId },
        orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
      });
      if (accounts.length === 0) return reply.send({ data: [] });
      const accountIds = accounts.map((a) => a.id);

      // One grouped aggregation per window. Only closed trades count:
      // open trades have no final P&L yet. close_time is nullable on open
      // trades, so the window filter naturally excludes them.
      const aggregate = async (gte: Date) =>
        prisma.trade.groupBy({
          by: ['account_id'],
          where: {
            tenant_id: tenantId,
            account_id: { in: accountIds },
            NOT: { status: 'OPEN' },
            close_time: { gte, lte: now },
          },
          _sum: { pnl: true, volume: true, commission: true },
          _count: { _all: true },
        });

      const [g7, g30] = await Promise.all([aggregate(d7), aggregate(d30)]);
      const by7 = new Map(g7.map((r) => [r.account_id, r]));
      const by30 = new Map(g30.map((r) => [r.account_id, r]));

      const data = accounts.map((a) => {
        const r7 = by7.get(a.id);
        const r30 = by30.get(a.id);
        return {
          account_id: a.id,
          name: a.name,
          kind: a.kind,
          currency: a.currency,
          is_default: a.is_default,
          is_archived: a.is_archived,
          balance_cents: a.balance.toString(),
          equity_cents: a.equity.toString(),
          report_7d: {
            trades: r7?._count._all ?? 0,
            volume: r7?._sum.volume ?? 0,
            pnl_cents: (r7?._sum.pnl ?? 0n).toString(),
            commission_cents: (r7?._sum.commission ?? 0n).toString(),
          },
          report_30d: {
            trades: r30?._count._all ?? 0,
            volume: r30?._sum.volume ?? 0,
            pnl_cents: (r30?._sum.pnl ?? 0n).toString(),
            commission_cents: (r30?._sum.commission ?? 0n).toString(),
          },
        };
      });
      return reply.send({ data });
    },
  );

  // -------------------------------------------------------------- UPDATE
  fastify.patch<{ Params: { accountId: string } }>(
    '/api/v1/admin/accounts/:accountId',
    { preHandler: [tenantResolver, requireBrokerAdmin], config: { rateLimit: { max: 120, timeWindow: '1 hour' } } },
    async (request, reply) => {
      const parsed = UpdateSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const tenantId = request.tenantId!;
      const adminId = request.userData!.sub;
      const accountId = request.params.accountId;

      try {
        const result = await prisma.$transaction(async (tx) => {
          const account = await tx.account.findFirst({
            where: { id: accountId, tenant_id: tenantId },
          });
          if (!account) throw new Error('ACCOUNT_NOT_FOUND');

          const changes: { name?: string; is_default?: boolean; is_archived?: boolean } = {};
          let unsetPrevDefault: string | null = null;

          if (parsed.data.name !== undefined) {
            changes.name = parsed.data.name;
          }

          if (parsed.data.set_default === true) {
            if (account.is_archived) throw new Error('CANNOT_DEFAULT_ARCHIVED');
            if (account.kind !== 'REAL' && account.kind !== 'ISOLATED') {
              throw new Error('CANNOT_DEFAULT_NON_REAL');
            }
            if (!account.is_default) {
              const prev = await tx.account.findFirst({
                where: { tenant_id: tenantId, user_id: account.user_id, is_default: true, is_archived: false },
                select: { id: true },
              });
              if (prev && prev.id !== account.id) {
                // Drop the old default first so the partial unique index
                // never sees two defaults at once, even inside the same
                // transaction.
                await tx.account.update({ where: { id: prev.id }, data: { is_default: false } });
                unsetPrevDefault = prev.id;
              }
              changes.is_default = true;
            }
          }

          if (parsed.data.archive === true) {
            if (account.is_default) throw new Error('CANNOT_ARCHIVE_DEFAULT');
            if (account.balance !== 0n || account.margin_used !== 0n) {
              throw new Error('CANNOT_ARCHIVE_WITH_FUNDS');
            }
            changes.is_archived = true;
          }

          const updated = Object.keys(changes).length
            ? await tx.account.update({ where: { id: account.id }, data: changes })
            : account;

          return { account: updated, unsetPrevDefault };
        });

        await audit.log({
          tenantId,
          actorId: adminId,
          actorType: request.userData!.role as 'admin',
          action: 'SUBACCOUNT_UPDATED',
          target: `account:${accountId}`,
          details: {
            name: parsed.data.name,
            set_default: parsed.data.set_default ?? false,
            archive: parsed.data.archive ?? false,
            unset_prev_default: result.unsetPrevDefault,
          },
          ip: request.ip,
        });

        return reply.send({ data: serializeAccount(result.account) });
      } catch (err) {
        const code = err instanceof Error ? err.message : 'ERROR';
        const map: Record<string, [number, string]> = {
          ACCOUNT_NOT_FOUND: [404, 'Account not found'],
          CANNOT_DEFAULT_ARCHIVED: [400, 'Cannot set an archived account as default'],
          CANNOT_DEFAULT_NON_REAL: [400, 'Only REAL or ISOLATED accounts can be the user default'],
          CANNOT_ARCHIVE_DEFAULT: [400, 'Cannot archive the default account; promote another account first'],
          CANNOT_ARCHIVE_WITH_FUNDS: [400, 'Account still holds funds or open margin; drain it first'],
        };
        if (map[code]) return reply.status(map[code][0]).send({ error: map[code][1], code });
        throw err;
      }
    },
  );

  // ------------------------------------------------------------ TRANSFER
  fastify.post(
    '/api/v1/admin/accounts/transfer',
    { preHandler: [tenantResolver, requireBrokerAdmin], config: { rateLimit: { max: 60, timeWindow: '1 hour' } } },
    async (request, reply) => {
      const parsed = TransferSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const tenantId = request.tenantId!;
      const adminId = request.userData!.sub;
      const { from_account_id, to_account_id, amount, reason } = parsed.data;
      if (from_account_id === to_account_id) {
        return reply.status(400).send({ error: 'Source and destination must differ', code: 'SAME_ACCOUNT' });
      }
      const amountCents = BigInt(Math.round(amount * 100));

      try {
        const result = await prisma.$transaction(async (tx) => {
          const from = await tx.account.findFirst({ where: { id: from_account_id, tenant_id: tenantId } });
          const to = await tx.account.findFirst({ where: { id: to_account_id, tenant_id: tenantId } });
          if (!from || !to) throw new Error('ACCOUNT_NOT_FOUND');
          if (from.user_id !== to.user_id) throw new Error('DIFFERENT_USER');
          if (from.currency !== to.currency) throw new Error('CURRENCY_MISMATCH');
          if (from.is_archived || to.is_archived) throw new Error('ARCHIVED_ACCOUNT');

          // DEMO is isolated per Q5=B. Allow DEMO↔DEMO only; REAL/ISOLATED
          // together only. Cross-world transfers are refused.
          const demoFrom = from.kind === 'DEMO';
          const demoTo = to.kind === 'DEMO';
          if (demoFrom !== demoTo) throw new Error('CROSS_WORLD_TRANSFER');

          const newFromBalance = BigInt(from.balance) - amountCents;
          const newFromEquity = BigInt(from.equity) - amountCents;
          if (newFromBalance < 0n) throw new Error('INSUFFICIENT_FUNDS');
          const newToBalance = BigInt(to.balance) + amountCents;
          const newToEquity = BigInt(to.equity) + amountCents;

          await tx.account.update({
            where: { id: from.id },
            data: { balance: newFromBalance, equity: newFromEquity },
          });
          await tx.account.update({
            where: { id: to.id },
            data: { balance: newToBalance, equity: newToEquity },
          });

          const outTx = await tx.transaction.create({
            data: {
              tenant_id: tenantId,
              account_id: from.id,
              type: 'TRANSFER_OUT',
              amount: -amountCents,
              description: `Transfer to ${to.name}: ${reason}`,
            },
          });
          const inTx = await tx.transaction.create({
            data: {
              tenant_id: tenantId,
              account_id: to.id,
              type: 'TRANSFER_IN',
              amount: amountCents,
              description: `Transfer from ${from.name}: ${reason}`,
            },
          });

          // DEMO never hits the ledger.
          if (!demoFrom) {
            await recordTransfer(tx, {
              tenantId,
              fromAccountId: from.id,
              toAccountId: to.id,
              amountCents,
              reference: `transfer:${outTx.id}:${inTx.id}`,
              description: reason,
            });
          }

          return { from, to, outTx, inTx, demo: demoFrom };
        });

        await audit.log({
          tenantId,
          actorId: adminId,
          actorType: request.userData!.role as 'admin',
          action: 'SUBACCOUNT_TRANSFER',
          target: `user:${result.from.user_id}`,
          details: {
            from_account_id,
            to_account_id,
            amount_cents: amountCents.toString(),
            demo: result.demo,
            reason,
            out_tx: result.outTx.id,
            in_tx: result.inTx.id,
          },
          ip: request.ip,
        });

        logger.info(
          {
            tenantId,
            adminId,
            from: from_account_id,
            to: to_account_id,
            amountCents: amountCents.toString(),
            demo: result.demo,
          },
          '[sub-accounts] admin transferred between user accounts',
        );

        return reply.status(201).send({
          data: {
            from_account_id,
            to_account_id,
            amount_cents: amountCents.toString(),
            out_transaction: serializeBigInt(result.outTx),
            in_transaction: serializeBigInt(result.inTx),
          },
        });
      } catch (err) {
        const code = err instanceof Error ? err.message : 'ERROR';
        const map: Record<string, [number, string]> = {
          ACCOUNT_NOT_FOUND: [404, 'Account not found'],
          DIFFERENT_USER: [400, 'Accounts belong to different users'],
          CURRENCY_MISMATCH: [400, 'Account currencies differ'],
          ARCHIVED_ACCOUNT: [400, 'One of the accounts is archived'],
          CROSS_WORLD_TRANSFER: [400, 'Cannot transfer between DEMO and REAL/ISOLATED accounts'],
          INSUFFICIENT_FUNDS: [400, 'Source account has insufficient funds'],
        };
        if (map[code]) return reply.status(map[code][0]).send({ error: map[code][1], code });
        throw err;
      }
    },
  );
}
