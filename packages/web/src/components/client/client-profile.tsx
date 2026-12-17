'use client';
import { LanguageSwitch } from '@/stores/language-store';
import { useNavigationStore } from '@/stores/navigation-store';
import { tr } from '@/lib/tr';
import { useEffect, useState } from 'react';
import { authApi } from '@/lib/api';
import { useBrandStore } from '@/stores/brand-store';
import { useAuthStore } from '@/stores/auth-store';
import { useThemeStore } from '@/stores/theme-store';

function SectionHeader({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex items-center gap-3 mb-5">
      <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function InfoField({ label, value, placeholder }: { label: string; value: string; placeholder?: string }) {
  return (
    <div className="space-y-1.5">
      <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">{label}</label>
      <div className="w-full bg-secondary/40 border border-border/50 rounded-xl text-sm px-3.5 py-2.5 text-foreground min-h-[40px] flex items-center">
        {value || <span className="text-muted-foreground/40">{placeholder || 'Not set'}</span>}
      </div>
    </div>
  );
}

const KYC_LABELS: Record<string, string> = { NONE: 'KYC: not started', PENDING: 'KYC: under review', APPROVED: 'KYC: approved', REJECTED: 'KYC: rejected' };

interface MeResponse {
  email_verified: boolean;
  user: { kyc_status?: string; phone?: string; country?: string; created_at?: string };
}

export function ClientProfile() {
  const setPage = useNavigationStore((st) => st.setPage);
  const { user, token, tenantId, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const brand = useBrandStore();
  // Real account data (16 Dec 2026): the badges, phone and country used to be
  // hard-coded ("Verified", "Standard Account", "Not set").
  const [me, setMe] = useState<MeResponse | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!token || !tenantId) return;
    authApi.me(token, tenantId).then((d: MeResponse) => setMe(d)).catch(() => {});
  }, [token, tenantId]);

  const signOutEverywhere = async () => {
    if (!token) return;
    setSigningOut(true);
    try { await authApi.logoutEverywhere(token); } catch { /* sign out locally anyway */ }
    logout();
  };

  const initial = user?.name?.charAt(0)?.toUpperCase() || 'U';

  return (
    <div className="p-4 md:p-8 max-w-3xl mx-auto space-y-6 pb-16">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{tr('Account Settings')}</h1>
        <p className="text-sm text-muted-foreground mt-1">{tr('Manage your profile, preferences, and security settings')}</p>
      </div>

      {/* Profile Card */}
      <div className="bg-card border border-border rounded-2xl card-modern p-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full -translate-y-1/2 translate-x-1/4" />
        <div className="relative flex items-center gap-5">
          <div className="w-[72px] h-[72px] rounded-2xl gradient-primary dark:bg-none dark:bg-primary/15 dark:shadow-none flex items-center justify-center shadow-lg shadow-primary/20 shrink-0">
            <span className="text-2xl font-bold text-white no-select">{initial}</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-lg font-bold text-foreground truncate">{user?.name || tr('Trader')}</h2>
              {me?.email_verified && (
                <span className="inline-flex items-center gap-1 text-[10px] px-2.5 py-0.5 rounded-full bg-buy/10 text-buy font-semibold">
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                  {tr('Email verified')}
                </span>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-0.5 truncate">{user?.email || 'trader@example.com'}</p>
            <div className="flex items-center gap-2 mt-2.5">
              {me?.user?.kyc_status && (
                <span className="text-[10px] px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-semibold">
                  {tr(KYC_LABELS[me.user.kyc_status] || me.user.kyc_status)}
                </span>
              )}
              {me?.user?.created_at && (
                <span className="text-[10px] px-2.5 py-1 rounded-lg bg-secondary text-muted-foreground font-medium">
                  {tr('Member since {year}', { year: new Date(me.user.created_at).getFullYear() })}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Personal Information */}
      <div className="bg-card border border-border rounded-2xl card-modern p-6">
        <SectionHeader
          icon={
            <svg className="w-4.5 h-4.5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
            </svg>
          }
          title={tr('Personal Information')}
          description={tr('Your account details and contact information')}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <InfoField label={tr('Full Name')} value={user?.name || ''} placeholder={tr('Not provided')} />
          <InfoField label={tr('Email Address')} value={user?.email || ''} placeholder={tr('Not provided')} />
          <InfoField label={tr('Phone Number')} value={me?.user?.phone || ''} placeholder={tr('Not set')} />
          <InfoField label={tr('Country')} value={me?.user?.country || ''} placeholder={tr('Not set')} />
        </div>
        <div className="mt-4 pt-4 border-t border-border/50">
          <p className="text-xs text-muted-foreground">
            {tr('To change these details, contact {broker}', { broker: brand.name })}{brand.supportEmail ? <> {tr('at')} <a className="text-primary hover:underline" href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a></> : ` ${tr('support')}`}.
          </p>
        </div>
      </div>

      {/* Appearance */}
      <div className="bg-card border border-border rounded-2xl card-modern p-6">
        <SectionHeader
          icon={
            <svg className="w-4.5 h-4.5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
            </svg>
          }
          title={tr('Appearance')}
          description={tr('Customize the look and feel of your trading platform')}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-sm text-foreground font-medium">{tr('Theme')}</span>
            <span className="text-xs text-muted-foreground">{tr('Switch between light and dark mode')}</span>
          </div>
          <div className="flex bg-secondary/60 rounded-xl p-1 gap-1">
            <button
              onClick={() => { if (theme !== 'light') toggleTheme(); }}
              className={`flex items-center gap-1.5 px-4 py-2 text-xs rounded-lg font-medium transition-all duration-200 ${
                theme === 'light'
                  ? 'bg-card text-foreground shadow-sm ring-1 ring-border/50'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
              </svg>
              {tr('Light')}
            </button>
            <button
              onClick={() => { if (theme !== 'dark') toggleTheme(); }}
              className={`flex items-center gap-1.5 px-4 py-2 text-xs rounded-lg font-medium transition-all duration-200 ${
                theme === 'dark'
                  ? 'bg-card text-foreground shadow-sm ring-1 ring-border/50'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
              </svg>
              {tr('Dark')}
            </button>
          </div>
        </div>
        {/* Language (also the only switch on phones, where the sidebar is hidden) */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-4 border-t border-border">
          <span className="text-sm text-foreground font-medium">{tr('Language')}</span>
          <LanguageSwitch />
        </div>
        {/* Phones: the help centre is reached from here */}
        <button onClick={() => setPage('help')}
          className="md:hidden w-full flex items-center justify-between mt-4 pt-4 border-t border-border text-sm font-medium">
          {tr('Help Center')}
          <span className="text-muted-foreground" aria-hidden="true">›</span>
        </button>
      </div>

      {/* Security */}
      <div className="bg-card border border-border rounded-2xl card-modern p-6">
        <SectionHeader
          icon={
            <svg className="w-4.5 h-4.5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
            </svg>
          }
          title={tr('Security')}
          description={tr('Protect your account with enhanced security measures')}
        />
        <div className="space-y-1">
          {/* Change Password */}
          <div className="flex items-center justify-between py-3 px-3 -mx-3 rounded-xl hover:bg-secondary/30 transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-secondary/60 flex items-center justify-center shrink-0">
                <svg className="w-4 h-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z" />
                </svg>
              </div>
              <div>
                <div className="text-sm font-medium text-foreground">{tr('Change Password')}</div>
                <div className="text-[11px] text-muted-foreground leading-tight mt-0.5">{tr('We email you a link to set a new password')}</div>
              </div>
            </div>
            <a href={`/forgot-password?type=user${tenantId ? `&tenant=${encodeURIComponent(tenantId)}` : ''}`}
              className="text-xs font-semibold px-4 py-2 rounded-xl bg-secondary hover:bg-accent text-foreground transition-colors btn-soft">
              {tr('Change')}
            </a>
          </div>

          {/* Active Sessions */}
          <div className="flex items-center justify-between py-3 px-3 -mx-3 rounded-xl hover:bg-secondary/30 transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-secondary/60 flex items-center justify-center shrink-0">
                <svg className="w-4 h-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25m18 0A2.25 2.25 0 0018.75 3H5.25A2.25 2.25 0 003 5.25m18 0V12a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 12V5.25" />
                </svg>
              </div>
              <div>
                <div className="text-sm font-medium text-foreground">{tr('Sign out everywhere')}</div>
                <div className="text-[11px] text-muted-foreground leading-tight mt-0.5">{tr('Ends your sessions on every device, this one included')}</div>
              </div>
            </div>
            <button type="button" onClick={signOutEverywhere} disabled={signingOut}
              className="text-xs font-semibold px-4 py-2 rounded-xl bg-secondary hover:bg-accent text-foreground transition-colors btn-soft disabled:opacity-50">
              {tr('Sign out')}
            </button>
          </div>
        </div>
      </div>

      {/* Danger Zone */}
      <div className="bg-card border border-sell/20 rounded-2xl card-modern p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-xl bg-sell/10 flex items-center justify-center shrink-0">
            <svg className="w-4.5 h-4.5 text-sell" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-sell">{tr('Danger Zone')}</h3>
            <p className="text-xs text-muted-foreground">{tr('Irreversible actions on your account')}</p>
          </div>
        </div>
        <div className="flex items-center justify-between py-3 px-3 -mx-3 rounded-xl">
          <div>
            <div className="text-sm font-medium text-foreground">{tr('Close Account')}</div>
            <div className="text-[11px] text-muted-foreground leading-tight mt-0.5">
              {tr('Your account is held by {broker}. To close it, withdraw your funds and contact {contact}.', { broker: brand.name, contact: brand.supportEmail || tr('their support') })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
