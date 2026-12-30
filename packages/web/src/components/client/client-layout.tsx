'use client';
import { useClientLanguage } from '@/stores/language-store';
import { useEffect } from 'react';
import { useNavigationStore } from '@/stores/navigation-store';
import { useAuthStore } from '@/stores/auth-store';
import { useThemeStore } from '@/stores/theme-store';
import { ClientSidebar } from '@/components/client/client-sidebar';
import { ClientDashboard } from '@/components/client/client-dashboard';
import { ClientDeposit } from '@/components/client/client-deposit';
import { ClientHistory } from '@/components/client/client-history';
import { ClientProfile } from '@/components/client/client-profile';
import { ClientHelp } from '@/components/client/client-help';
import { TradingTerminal } from '@/components/trading/trading-terminal';
import { TraderNotifications } from '@/components/notifications/trader-notifications';
import { ImpersonationBanner } from '@/components/client/impersonation-banner';

export function ClientLayout() {
  useClientLanguage(); // 17 Dec 2026: English / French (stores/language-store)
  const currentPage = useNavigationStore((s) => s.currentPage);
  const setPage = useNavigationStore((s) => s.setPage);
  const isDealerManaged = useAuthStore((s) => s.isDealerManaged);

  // Dealer-managed clients go straight to trading terminal
  useEffect(() => {
    if (isDealerManaged && currentPage === 'dashboard') {
      setPage('trade');
    }
  }, [isDealerManaged, currentPage, setPage]);

  // Trading terminal has its own full layout — also catch dealer-managed during render
  const content = currentPage === 'trade' || (isDealerManaged && currentPage === 'dashboard')
    ? <TradingTerminal />
    : (
      <div className="h-screen flex overflow-hidden">
        <ClientSidebar />
        <main className="flex-1 overflow-y-auto bg-background pt-14 md:pt-0 pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0">
          {currentPage === 'dashboard' && <ClientDashboard />}
          {currentPage === 'deposit' && <ClientDeposit />}
          {currentPage === 'history' && <ClientHistory />}
          {currentPage === 'profile' && <ClientProfile />}
          {currentPage === 'help' && <ClientHelp />}
        </main>
      </div>
    );

  // Same tree position on every page: the notifications socket and the
  // visible toasts survive switching between the terminal and other pages.
  return (
    <>
      <ImpersonationBanner />
      {content}
      <TraderNotifications />
    </>
  );
}
