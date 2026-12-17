import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { BCRYPT_SALT_ROUNDS } from '@tradexlabel/shared';
import { prisma } from '../../shared/database/prisma';
import { audit } from '../../shared/audit';
import { tenantResolver } from '../../shared/middleware/tenant-resolver';
import { requireBrokerAdmin } from '../../shared/middleware/auth';
import {
  PERMISSIONS, DEFAULT_PERMISSIONS, cleanPermissions, isPermission,
  requireActiveStaff, staffPermissions,
} from '../../shared/permissions';

/**
 * Broker team (17 Dec 2026): the broker admin creates seller, retention and
 * admin accounts, chooses each account's pages, deactivates accounts and
 * resets passwords. Every change is audited. Staff can read their own pages
 * (GET /api/v1/admin/me) so the consoles show only those.
 */

/** 16 characters from an unambiguous alphabet, ~94 bits of entropy. */
function temporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return Array.from({ length: 16 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
}

const Role = z.enum(['admin', 'seller', 'retention']);
const PermissionList = z.array(z.string()).max(50).refine((l) => l.every(isPermission), 'Unknown permission');

const CreateStaffSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().toLowerCase().email('Email is not a valid email address'),
  role: Role,
  // Optional: a temporary password is generated (and shown once) when absent.
  password: z.string().min(8, 'Password must be at least 8 characters').max(200).optional(),
  permissions: PermissionList.optional(),
}).strict();

const UpdateStaffSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  role: Role.optional(),
  is_active: z.boolean().optional(),
  permissions: PermissionList.optional(),
}).strict();

const staffSelect = {
  id: true, name: true, email: true, role: true, is_active: true,
  permissions: true, totp_enabled: true, created_at: true,
} as const;

function validationError(error: z.ZodError) {
  return { error: `Validation failed: ${error.issues.map((i) => i.message).join(' · ')}`, code: 'VALIDATION_ERROR' };
}

/**
 * Team changes need an admin that is still active and still admin in the
 * database, not only an admin token: a demoted or deactivated admin cannot
 * use a token issued before.
 */
async function requireCurrentAdmin(request: FastifyRequest, reply: FastifyReply) {
  const current = await prisma.tenantAdmin.findFirst({
    where: { id: request.userData!.sub, tenant_id: request.tenantId!, role: 'admin', is_active: true },
    select: { id: true },
  });
  if (!current) return reply.status(403).send({ error: 'Forbidden', code: 'BROKER_ADMIN_REQUIRED' });
}

export async function teamRoutes(fastify: FastifyInstance) {
  const adminOnly = [tenantResolver, requireBrokerAdmin, requireCurrentAdmin];

  // Own role and pages, for the admin and CRM consoles.
  fastify.get('/api/v1/admin/me', { preHandler: [tenantResolver, requireActiveStaff] }, async (request, reply) => {
    const user = request.userData!;
    const me = await prisma.tenantAdmin.findFirst({
      where: { id: user.sub, tenant_id: request.tenantId! },
      select: { id: true, name: true, email: true, role: true },
    });
    const access = await staffPermissions(user.sub, request.tenantId!);
    if (!me || !access) return reply.status(401).send({ error: 'Account disabled', code: 'ACCOUNT_DISABLED' });
    return reply.send({ data: { ...me, permissions: access.permissions } });
  });

  fastify.get('/api/v1/admin/team/permissions', { preHandler: adminOnly }, async (_request, reply) => {
    return reply.send({ data: { permissions: PERMISSIONS, defaults: DEFAULT_PERMISSIONS } });
  });

  fastify.get('/api/v1/admin/team', { preHandler: adminOnly }, async (request, reply) => {
    const staff = await prisma.tenantAdmin.findMany({
      where: { tenant_id: request.tenantId! },
      select: staffSelect,
      orderBy: [{ is_active: 'desc' }, { created_at: 'asc' }],
    });
    return reply.send({ data: staff });
  });

  fastify.post('/api/v1/admin/team', { preHandler: adminOnly }, async (request, reply) => {
    const parsed = CreateStaffSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(validationError(parsed.error));
    const { name, email, role, password, permissions } = parsed.data;
    const tenantId = request.tenantId!;

    const exists = await prisma.tenantAdmin.findFirst({ where: { tenant_id: tenantId, email } });
    if (exists) return reply.status(409).send({ error: 'A team member already uses this email', code: 'STAFF_EXISTS' });

    const plain = password ?? temporaryPassword();
    const granted = role === 'admin' ? [] : cleanPermissions(permissions ?? DEFAULT_PERMISSIONS[role]);
    const staff = await prisma.tenantAdmin.create({
      data: {
        tenant_id: tenantId, name, email, role,
        password_hash: await bcrypt.hash(plain, BCRYPT_SALT_ROUNDS),
        permissions: granted,
      },
      select: staffSelect,
    });
    await audit.log({
      tenantId, actorId: request.userData!.sub, actorType: 'admin', action: 'STAFF_CREATED',
      target: `tenant_admin:${staff.id}`, details: { email, role, permissions: granted }, ip: request.ip,
    });
    // The generated password is returned once, for the admin to hand over.
    return reply.status(201).send({ data: { ...staff, ...(password ? {} : { temporary_password: plain }) } });
  });

  fastify.patch<{ Params: { id: string } }>('/api/v1/admin/team/:id', { preHandler: adminOnly }, async (request, reply) => {
    const parsed = UpdateStaffSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(validationError(parsed.error));
    const body = parsed.data;
    const tenantId = request.tenantId!;
    const actorId = request.userData!.sub;

    const staff = await prisma.tenantAdmin.findFirst({ where: { id: request.params.id, tenant_id: tenantId } });
    if (!staff) return reply.status(404).send({ error: 'Team member not found', code: 'STAFF_NOT_FOUND' });

    const losesAdmin = staff.role === 'admin' && staff.is_active
      && ((body.role !== undefined && body.role !== 'admin') || body.is_active === false);
    if (losesAdmin) {
      if (staff.id === actorId) {
        return reply.status(400).send({ error: 'You cannot remove your own admin access', code: 'SELF_LOCKOUT' });
      }
      const otherAdmins = await prisma.tenantAdmin.count({
        where: { tenant_id: tenantId, role: 'admin', is_active: true, id: { not: staff.id } },
      });
      if (otherAdmins === 0) {
        return reply.status(400).send({ error: 'The broker must keep at least one active admin', code: 'LAST_ADMIN' });
      }
    }

    const role = body.role ?? staff.role;
    const data: { name?: string; role?: string; is_active?: boolean; permissions?: string[]; token_version?: { increment: number } } = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.role !== undefined) data.role = body.role;
    if (body.is_active !== undefined) data.is_active = body.is_active;
    if (body.permissions !== undefined) data.permissions = role === 'admin' ? [] : cleanPermissions(body.permissions);
    else if (body.role !== undefined && body.role !== staff.role && body.role !== 'admin' && staff.role === 'admin') {
      data.permissions = DEFAULT_PERMISSIONS[body.role];
    }
    // A role change or a deactivation ends the member's sessions.
    if ((body.role !== undefined && body.role !== staff.role) || body.is_active === false) {
      data.token_version = { increment: 1 };
    }

    const updated = await prisma.tenantAdmin.update({ where: { id: staff.id }, data, select: staffSelect });
    await audit.log({
      tenantId, actorId, actorType: 'admin', action: 'STAFF_UPDATED', target: `tenant_admin:${staff.id}`,
      details: {
        before: { role: staff.role, is_active: staff.is_active, permissions: staff.permissions },
        after: { role: updated.role, is_active: updated.is_active, permissions: updated.permissions },
      },
      ip: request.ip,
    });
    return reply.send({ data: updated });
  });

  fastify.post<{ Params: { id: string } }>('/api/v1/admin/team/:id/reset-password', { preHandler: adminOnly }, async (request, reply) => {
    const tenantId = request.tenantId!;
    const staff = await prisma.tenantAdmin.findFirst({ where: { id: request.params.id, tenant_id: tenantId } });
    if (!staff) return reply.status(404).send({ error: 'Team member not found', code: 'STAFF_NOT_FOUND' });
    const plain = temporaryPassword();
    await prisma.tenantAdmin.update({
      where: { id: staff.id },
      data: { password_hash: await bcrypt.hash(plain, BCRYPT_SALT_ROUNDS), token_version: { increment: 1 } },
    });
    await audit.log({
      tenantId, actorId: request.userData!.sub, actorType: 'admin', action: 'STAFF_PASSWORD_RESET',
      target: `tenant_admin:${staff.id}`, details: { email: staff.email }, ip: request.ip,
    });
    return reply.send({ data: { temporary_password: plain } });
  });
}
