/**
 * Studio redesign (22 Dec 2026) — audited "Login as client".
 *
 * A broker admin mints a short-lived trader access token for one of their own
 * clients, to see the trading room exactly as the client does (support,
 * retention). Every use writes an audit row naming the admin and the client.
 *
 * Safeguards:
 *  - Broker admin only (requireBrokerAdmin) and tenant-scoped: an admin can
 *    only impersonate a client of their own tenant.
 *  - Access token ONLY (4 h), no refresh token: the session cannot be silently
 *    extended, it simply expires.
 *  - Blocked clients cannot be impersonated.
 *
 *   POST /api/v1/admin/clients/:userId/impersonate
 *     → { token, user, expires_in, tenant_id, tenant_domain, execution_mode, impersonator_email }
 *
 * The CRM uses `tenant_domain` to open the trader host directly (the admin
 * host's tenant resolver does not match trader routes), and `impersonator_email`
 * so the trader UI can show a visible "support session by <email>" banner.
 */
import { FastifyInstance } from 'fastify';
import { prisma } from '../../shared/database/prisma';
import { tenantResolver } from '../../shared/middleware/tenant-resolver';
import { requireBrokerAdmin } from '../../shared/middleware/auth';
import { ACCESS_TOKEN_TTL } from '../../shared/auth/tokens';
import { audit } from '../../shared/audit';
import { logger } from '../../shared/utils/index';

export async function impersonationRoutes(fastify: FastifyInstance) {
  fastify.post<{ Params: { userId: string } }>(
    '/api/v1/admin/clients/:userId/impersonate',
    { preHandler: [tenantResolver, requireBrokerAdmin], config: { rateLimit: { max: 60, timeWindow: '1 hour' } } },
    async (request, reply) => {
      const tenantId = request.tenantId!;
      const adminId = request.userData!.sub;
      const userId = request.params.userId;

      const user = await prisma.user.findFirst({
        where: { id: userId, tenant_id: tenantId },
        select: { id: true, email: true, name: true, status: true },
      });
      if (!user) return reply.status(404).send({ error: 'Client not found', code: 'USER_NOT_FOUND' });
      if (user.status === 'BLOCKED') return reply.status(403).send({ error: 'Client account is blocked', code: 'ACCOUNT_BLOCKED' });

      const [tenant, admin] = await Promise.all([
        prisma.tenant.findUnique({
          where: { id: tenantId },
          select: { domain: true, execution_mode: true },
        }),
        prisma.brokerAdmin.findUnique({
          where: { id: adminId },
          select: { email: true },
        }),
      ]);

      // Access token only — carries the standard trader claims plus `imp` so a
      // later audit of trader actions can see they ran under impersonation.
      const token = fastify.jwt.sign(
        { sub: user.id, email: user.email, role: 'trader', tenantId, imp: adminId },
        { expiresIn: ACCESS_TOKEN_TTL },
      );

      await audit.log({
        tenantId, actorId: adminId, actorType: request.userData!.role as 'admin',
        action: 'CLIENT_IMPERSONATED', target: `user:${user.id}`,
        details: { client_email: user.email }, ip: request.ip,
      });
      logger.warn({ tenantId, adminId, userId }, '[impersonation] admin logged in as client');

      return reply.send({
        data: {
          token,
          expires_in: ACCESS_TOKEN_TTL,
          user: { id: user.id, email: user.email, name: user.name },
          tenant_id: tenantId,
          tenant_domain: tenant?.domain ?? null,
          execution_mode: tenant?.execution_mode ?? null,
          impersonator_email: admin?.email ?? null,
        },
      });
    },
  );
}
