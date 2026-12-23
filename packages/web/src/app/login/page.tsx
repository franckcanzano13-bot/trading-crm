'use client';
import { useAuthStore } from '@/stores/auth-store';
import { LoginPage } from '@/components/auth/login-page';
import { ClientLayout } from '@/components/client/client-layout';

export default function Login() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (isAuthenticated) return <ClientLayout />;
  return <LoginPage />;
}
