/**
 * Sprint 7.6 — Client funds segregation ledger writes.
 *
 * Every movement of client money also writes a `client_funds_ledger` row
 * (or pair of rows for movements that cross the CLIENT_TRUST /
 * BROKER_OPERATING boundary). The writes happen INSIDE the same
 * `prisma.$transaction` that already wraps the financial operation, so
 * the ledger and the account update either both succeed or both roll back.
 *
 * Use the helpers via the `tx` Prisma transactional client passed into
 * the `$transaction(async (tx) => ...)` callback.
 *
 *   recordDeposit(tx, ...)         — +client trust
 *   recordWithdrawal(tx, ...)      — -client trust
 *   recordTradePnl(tx, ...)        — paired entries between pools
 *
 * Reading: `getPoolBalances(tenantId)` returns the running sums per pool,
 * suitable for the GET /api/v1/admin/reports/segregation endpoint.
 */
import { Prisma } from '@prisma/client';
import { prisma } from '../database/prisma';

export const CLIENT_TRUST = 'CLIENT_TRUST' as const;
export const BROKER_OPERATING = 'BROKER_OPERATING' as const;
export type Pool = typeof CLIENT_TRUST | typeof BROKER_OPERATING;

type TxClient = Prisma.TransactionClient;

interface DepositArgs {
  tenantId: string;
  accountId: string;
  amountCents: bigint;     // positive
  reference: string;       // e.g. `transaction:${id}`
  description?: string;
}

/** Client deposits cash → +CLIENT_TRUST. No broker leg. */
export async function recordDeposit(tx: TxClient, args: DepositArgs): Promise<void> {
  if (args.amountCents <= 0n) {
    throw new Error('recordDeposit: amount_cents must be positive');
  }
  await tx.clientFundsLedger.create({
    data: {
      tenant_id: args.tenantId,
      account_id: args.accountId,
      pool: CLIENT_TRUST,
      amount_cents: args.amountCents,
      kind: 'DEPOSIT',
      reference: args.reference,
      description: args.description ?? '',
    },
  });
}

/** Client withdraws cash → -CLIENT_TRUST. No broker leg. */
export async function recordWithdrawal(tx: TxClient, args: DepositArgs): Promise<void> {
  if (args.amountCents <= 0n) {
    throw new Error('recordWithdrawal: amount_cents must be positive');
  }
  await tx.clientFundsLedger.create({
    data: {
      tenant_id: args.tenantId,
      account_id: args.accountId,
      pool: CLIENT_TRUST,
      amount_cents: -args.amountCents,
      kind: 'WITHDRAWAL',
      reference: args.reference,
      description: args.description ?? '',
    },
  });
}

interface TradePnlArgs {
  tenantId: string;
  accountId: string;
  /**
   * Trade P&L in cents from the CLIENT's perspective.
   * Positive = client won (broker paid the client).
   * Negative = client lost (broker kept the difference).
   * Zero = no movement; helper short-circuits.
   */
  pnlCents: bigint;
  /** e.g. `trade:${id}` */
  reference: string;
  description?: string;
}

/**
 * Trade close — movement crosses the segregation boundary.
 *
 * Client wins $100 (pnl=+100):  +100 CLIENT_TRUST,  -100 BROKER_OPERATING
 * Client loses $100 (pnl=-100): -100 CLIENT_TRUST,  +100 BROKER_OPERATING
 * Two ledger rows; sum across both pools is always zero (conservation).
 */
export async function recordTradePnl(tx: TxClient, args: TradePnlArgs): Promise<void> {
  if (args.pnlCents === 0n) return;
  const baseFields = {
    tenant_id: args.tenantId,
    account_id: args.accountId,
    kind: 'TRADE_PNL',
    reference: args.reference,
    description: args.description ?? '',
  };
  await tx.clientFundsLedger.createMany({
    data: [
      { ...baseFields, pool: CLIENT_TRUST,     amount_cents: args.pnlCents },
      { ...baseFields, pool: BROKER_OPERATING, amount_cents: -args.pnlCents },
    ],
  });
}

interface BonusArgs {
  tenantId: string;
  accountId: string;
  amountCents: bigint;     // positive
  reference: string;       // e.g. `transaction:${id}`
  description?: string;
}

/**
 * Promotional bonus / credit — the broker funds money INTO the client's
 * account, so it crosses the segregation boundary the same way a client win
 * does: the client's trust pool rises, the broker operating pool falls by the
 * same amount. Two rows, sum zero (conservation), so the drift check stays 0
 * because account.balance and CLIENT_TRUST move together.
 *
 *   +amount CLIENT_TRUST,  -amount BROKER_OPERATING
 */
export async function recordBonus(tx: TxClient, args: BonusArgs): Promise<void> {
  if (args.amountCents <= 0n) {
    throw new Error('recordBonus: amount_cents must be positive');
  }
  const baseFields = {
    tenant_id: args.tenantId,
    account_id: args.accountId,
    kind: 'BONUS',
    reference: args.reference,
    description: args.description ?? '',
  };
  await tx.clientFundsLedger.createMany({
    data: [
      { ...baseFields, pool: CLIENT_TRUST,     amount_cents: args.amountCents },
      { ...baseFields, pool: BROKER_OPERATING, amount_cents: -args.amountCents },
    ],
  });
}

interface AdjustmentArgs {
  tenantId: string;
  accountId: string;
  /**
   * Signed amount in cents. Positive = credit the client (money moves from
   * the broker operating pool into the client's trust pool). Negative =
   * debit (chargeback, correction of an over-credited bonus, write-off).
   * Zero is rejected — use a fresh row for a real movement or skip entirely.
   */
  amountCents: bigint;
  reference: string;
  description?: string;
}

/**
 * Manual admin adjustment — correction of a prior entry, chargeback, or
 * one-off operational write-off. Crosses the segregation boundary like a
 * bonus does, but signed so both directions are supported.
 *
 *   +amount CLIENT_TRUST,  -amount BROKER_OPERATING   (credit)
 *   -amount CLIENT_TRUST,  +amount BROKER_OPERATING   (debit)
 *
 * Two rows, sum zero (conservation), and `account.balance` moves in step
 * with CLIENT_TRUST so the drift check stays at 0.
 */
export async function recordAdjustment(tx: TxClient, args: AdjustmentArgs): Promise<void> {
  if (args.amountCents === 0n) {
    throw new Error('recordAdjustment: amount_cents must be non-zero');
  }
  const baseFields = {
    tenant_id: args.tenantId,
    account_id: args.accountId,
    kind: 'ADJUSTMENT',
    reference: args.reference,
    description: args.description ?? '',
  };
  await tx.clientFundsLedger.createMany({
    data: [
      { ...baseFields, pool: CLIENT_TRUST,     amount_cents: args.amountCents },
      { ...baseFields, pool: BROKER_OPERATING, amount_cents: -args.amountCents },
    ],
  });
}

interface TransferArgs {
  tenantId: string;
  fromAccountId: string;
  toAccountId: string;
  /** Positive amount in cents — amount to move from source to destination. */
  amountCents: bigint;
  reference: string;
  description?: string;
}

/**
 * Transfer between two REAL/ISOLATED accounts of the same user.
 *
 *   -amount CLIENT_TRUST on source
 *   +amount CLIENT_TRUST on destination
 *
 * Both rows live in the CLIENT_TRUST pool, so the pool total stays constant
 * and the drift check still passes: this is a redistribution inside the
 * client-money pool, not a crossing of the segregation boundary.
 *
 * DEMO accounts never hit the ledger (Q5=B); callers must not pass DEMO
 * account ids here — the sub-accounts route validates kind before calling.
 */
export async function recordTransfer(tx: TxClient, args: TransferArgs): Promise<void> {
  if (args.amountCents <= 0n) {
    throw new Error('recordTransfer: amount_cents must be positive');
  }
  if (args.fromAccountId === args.toAccountId) {
    throw new Error('recordTransfer: source and destination must differ');
  }
  const baseFields = {
    tenant_id: args.tenantId,
    pool: CLIENT_TRUST,
    kind: 'TRANSFER',
    reference: args.reference,
    description: args.description ?? '',
  };
  await tx.clientFundsLedger.createMany({
    data: [
      { ...baseFields, account_id: args.fromAccountId, amount_cents: -args.amountCents },
      { ...baseFields, account_id: args.toAccountId,   amount_cents:  args.amountCents },
    ],
  });
}

export interface PoolBalances {
  client_trust_cents: bigint;
  broker_operating_cents: bigint;
  /** sum of user account balances for the tenant — should match client_trust_cents */
  account_balance_total_cents: bigint;
  /** drift = client_trust_cents - account_balance_total_cents; non-zero is a red flag */
  drift_cents: bigint;
}

export interface AccountSegregationRow {
  account_id: string;
  user_id: string;
  name: string;
  kind: string;
  is_archived: boolean;
  /** running sum of CLIENT_TRUST entries referencing this account */
  ledger_balance_cents: bigint;
  /** current balance on the account row */
  account_balance_cents: bigint;
  /** drift = ledger_balance_cents - account_balance_cents */
  drift_cents: bigint;
}

/**
 * Per-account breakdown of segregation state for a tenant.
 * Join ledger (CLIENT_TRUST) with accounts by account_id. DEMO accounts
 * are never written to the ledger (Phase D decision), so their
 * ledger_balance_cents is 0 and their drift equals -account_balance_cents
 * (expected, surfaced in the row so ops can spot DEMO rows explicitly).
 */
export async function getAccountSegregationBreakdown(
  tenantId: string,
): Promise<AccountSegregationRow[]> {
  const [accounts, ledgerRows] = await Promise.all([
    prisma.account.findMany({
      where: { tenant_id: tenantId },
      select: {
        id: true,
        user_id: true,
        name: true,
        kind: true,
        is_archived: true,
        balance: true,
      },
      orderBy: [{ user_id: 'asc' }, { is_default: 'desc' }, { created_at: 'asc' }],
    }),
    prisma.clientFundsLedger.groupBy({
      by: ['account_id'],
      where: { tenant_id: tenantId, pool: CLIENT_TRUST },
      _sum: { amount_cents: true },
    }),
  ]);
  const byAccount = new Map<string, bigint>();
  for (const row of ledgerRows) {
    if (row.account_id) byAccount.set(row.account_id, row._sum.amount_cents ?? 0n);
  }
  return accounts.map((a) => {
    const ledger = byAccount.get(a.id) ?? 0n;
    return {
      account_id: a.id,
      user_id: a.user_id,
      name: a.name,
      kind: a.kind,
      is_archived: a.is_archived,
      ledger_balance_cents: ledger,
      account_balance_cents: a.balance,
      drift_cents: ledger - a.balance,
    };
  });
}

/** Aggregate balances per pool for a tenant + drift check vs sum(account.balance). */
export async function getPoolBalances(tenantId: string): Promise<PoolBalances> {
  const [trustAgg, brokerAgg, accountAgg] = await Promise.all([
    prisma.clientFundsLedger.aggregate({
      where: { tenant_id: tenantId, pool: CLIENT_TRUST },
      _sum: { amount_cents: true },
    }),
    prisma.clientFundsLedger.aggregate({
      where: { tenant_id: tenantId, pool: BROKER_OPERATING },
      _sum: { amount_cents: true },
    }),
    prisma.account.aggregate({
      where: { tenant_id: tenantId },
      _sum: { balance: true },
    }),
  ]);
  const trust = trustAgg._sum.amount_cents ?? 0n;
  const broker = brokerAgg._sum.amount_cents ?? 0n;
  const accounts = accountAgg._sum.balance ?? 0n;
  return {
    client_trust_cents: trust,
    broker_operating_cents: broker,
    account_balance_total_cents: accounts,
    drift_cents: trust - accounts,
  };
}
