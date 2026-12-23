'use client';
import { useAuthStore } from '@/stores/auth-store';
import { LoginPage } from '@/components/auth/login-page';
import { ClientLayout } from '@/components/client/client-layout';
import { Presentation } from '@/components/presentation/presentation';
import { useResolvedTenant } from '@/hooks/use-resolved-tenant';

export default function Home() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { tenant, resolving } = useResolvedTenant();

  if (isAuthenticated) return <ClientLayout />;

  // While we resolve the host, render nothing to avoid flashing the wrong
  // page: on a broker domain we show the login, on tradexlabel.com (no
  // tenant) we show the TradeXLabel corporate presentation.
  if (resolving) return null;

  if (tenant) return <LoginPage />;
  return <Presentation />;
}
