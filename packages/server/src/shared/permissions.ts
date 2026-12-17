import type { FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from './database/prisma';
import { requireStaffRole } from './middleware/auth';

/**
 * Staff page permissions (17 Dec 2026).
 *
 * The broker admin chooses, per seller or retention account, which pages it
 * may open. Each permission covers one page of the CRM or the back-office and
 * every API route that page uses; the routes check it server-side.
 *
 * Role "admin" has every page. Some actions are never grantable and stay
 * admin-only: billing, team and permissions, broker configuration, and the
 * trades whose outcome is chosen by staff (retention desk, bulk trades,
 * trade programs, dealer desk).
 */
export const PERMISSIONS = [
  { key: 'crm.dashboard', area: 'crm', label: 'CRM · Dashboard' },
  { key: 'crm.pipeline', area: 'crm', label: 'CRM · Pipeline' },
  { key: 'crm.leads', area: 'crm', label: 'CRM · Leads' },
  { key: 'crm.tasks', area: 'crm', label: 'CRM · Tasks' },
  { key: 'crm.emails', area: 'crm', label: 'CRM · Emails' },
  { key: 'crm.affiliates', area: 'crm', label: 'CRM · Affiliates' },
  { key: 'crm.reports', area: 'crm', label: 'CRM · Reports' },
  { key: 'admin.dashboard', area: 'admin', label: 'Back-office · Dashboard' },
  { key: 'admin.clients', area: 'admin', label: 'Back-office · Clients (KYC, block)' },
  { key: 'admin.instruments', area: 'admin', label: 'Back-office · Instruments (spreads)' },
  { key: 'admin.positions', area: 'admin', label: 'Back-office · Positions' },
  { key: 'admin.deposits', area: 'admin', label: 'Back-office · Deposits (confirm, manual credit)' },
  { key: 'admin.withdrawals', area: 'admin', label: 'Back-office · Withdrawals (approve)' },
  { key: 'admin.transactions', area: 'admin', label: 'Back-office · Transactions' },
] as const;

export type Permission = (typeof PERMISSIONS)[number]['key'];
export const PERMISSION_KEYS: readonly Permission[] = PERMISSIONS.map((p) => p.key);

export function isPermission(value: string): value is Permission {
  return (PERMISSION_KEYS as readonly string[]).includes(value);
}

/** Starting pages for a new account; the admin can change them. */
export const DEFAULT_PERMISSIONS: Record<'seller' | 'retention', Permission[]> = {
  seller: ['crm.dashboard', 'crm.pipeline', 'crm.leads', 'crm.tasks'],
  retention: ['crm.dashboard', 'crm.leads', 'crm.tasks', 'crm.emails'],
};

/** Keep only known keys, without duplicates, in catalogue order. */
export function cleanPermissions(values: readonly string[]): Permission[] {
  const set = new Set(values);
  return PERMISSION_KEYS.filter((k) => set.has(k));
}

/** The pages this staff member may open (every page for an admin). */
export async function staffPermissions(adminId: string, tenantId: string): Promise<{ role: string; permissions: Permission[] } | null> {
  const staff = await prisma.tenantAdmin.findFirst({
    where: { id: adminId, tenant_id: tenantId, is_active: true },
    select: { role: true, permissions: true },
  });
  if (!staff) return null;
  return { role: staff.role, permissions: staff.role === 'admin' ? [...PERMISSION_KEYS] : cleanPermissions(staff.permissions) };
}

const staffGuard = requireStaffRole('admin', 'seller', 'retention');

/**
 * Staff guard for a page's routes: admin always; seller and retention only
 * when active and granted one of `perms`. Read from the database on each
 * request, so a change or a deactivation applies at once.
 */
export function requirePermission(...perms: Permission[]) {
  return async function permissionGuard(request: FastifyRequest, reply: FastifyReply) {
    await staffGuard(request, reply);
    if (reply.sent) return;
    const user = request.userData!;
    if (user.role === 'admin') return;
    const staff = await staffPermissions(user.sub, user.tenantId!);
    if (!staff) {
      return reply.status(401).send({ error: 'Account disabled', code: 'ACCOUNT_DISABLED' });
    }
    if (!perms.some((p) => staff.permissions.includes(p))) {
      return reply.status(403).send({ error: 'You do not have access to this page', code: 'PERMISSION_REQUIRED', details: { required: perms } });
    }
  };
}

/** Any active staff member, whatever its pages (agents list, notifications, branding). */
export async function requireActiveStaff(request: FastifyRequest, reply: FastifyReply) {
  await staffGuard(request, reply);
  if (reply.sent) return;
  const user = request.userData!;
  if (user.role === 'admin') return;
  if (!(await staffPermissions(user.sub, user.tenantId!))) {
    return reply.status(401).send({ error: 'Account disabled', code: 'ACCOUNT_DISABLED' });
  }
}
