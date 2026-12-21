'use client';
/**
 * Security hardening (16 Dec 2026): superadmin TOTP 2FA enrolment.
 * Setup → scan QR → confirm a 6-digit code → backup codes shown once.
 */
import { useEffect, useState } from 'react';
import { superAdminApi } from '@/lib/api';
import { tr } from '@/lib/tr';

type Step = 'loading' | 'off' | 'scan' | 'codes' | 'on';

const input = 'w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition tracking-widest';
const primary = 'bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm px-4 py-2.5 rounded-lg transition disabled:opacity-50';
const ghost = 'border border-border hover:bg-muted text-foreground font-medium text-sm px-4 py-2.5 rounded-lg transition disabled:opacity-50';

export function SuperAdminTwoFactor({ token }: { token: string }) {
  const [step, setStep] = useState<Step>('loading');
  const [qr, setQr] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [disabling, setDisabling] = useState(false);

  useEffect(() => {
    superAdminApi.twoFactorStatus(token)
      .then((d) => setStep(d.enabled ? 'on' : 'off'))
      .catch((e: Error) => { setError(e.message); setStep('off'); });
  }, [token]);

  const run = async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const start = () => run(async () => {
    const d = await superAdminApi.twoFactorSetup(token);
    setQr(d.qr_code_url);
    setSecret(d.secret);
    setCode('');
    setStep('scan');
  });

  const confirm = () => run(async () => {
    const d = await superAdminApi.twoFactorVerify(token, code);
    setBackupCodes(d.backup_codes ?? []);
    setCode('');
    setStep('codes');
  });

  const disable = () => run(async () => {
    await superAdminApi.twoFactorDisable(token, code);
    setCode('');
    setDisabling(false);
    setStep('off');
  });

  const codeField = (
    <div>
      <label htmlFor="sa-2fa-code" className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('6-digit code from your authenticator app')}</label>
      <input id="sa-2fa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={input} />
    </div>
  );

  return (
    <div className="bg-card rounded-xl border border-border p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-sm font-semibold text-foreground">{tr('Two-factor authentication')}</h3>
        {(step === 'on' || step === 'codes') && <span className="text-xs font-semibold text-buy bg-buy/10 rounded-full px-2.5 py-1">{tr('Enabled')}</span>}
        {step === 'off' && <span className="text-xs font-semibold text-sell bg-sell/10 rounded-full px-2.5 py-1">{tr('Not enabled')}</span>}
      </div>

      {step === 'loading' && <p className="text-sm text-muted-foreground">{tr('Checking…')}</p>}

      {step === 'off' && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{tr('This account controls every broker on the platform. Protect it with a second factor: a 6-digit code from an authenticator app (Google Authenticator, 1Password, Authy) at each sign-in.')}</p>
          <button type="button" onClick={start} disabled={busy} className={primary}>{tr('Set up 2FA')}</button>
        </div>
      )}

      {step === 'scan' && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{tr('Scan this QR code with your authenticator app, then enter the code it shows.')}</p>
          {qr && <img src={qr} alt={tr('2FA QR code')} width={180} height={180} className="rounded-lg bg-white p-2" />}
          <p className="text-xs text-muted-foreground break-all">{tr('Or enter this key manually:')} <code className="text-foreground">{secret}</code></p>
          {codeField}
          <div className="flex gap-2">
            <button type="button" onClick={confirm} disabled={busy || code.length !== 6} className={primary}>{tr('Confirm and enable')}</button>
            <button type="button" onClick={() => setStep('off')} disabled={busy} className={ghost}>{tr('Cancel')}</button>
          </div>
        </div>
      )}

      {step === 'codes' && (
        <div className="space-y-4">
          <p className="text-sm text-foreground font-medium">{tr('2FA is on. Save these backup codes now: each works once if you lose your phone, and they will not be shown again.')}</p>
          <ul className="grid grid-cols-2 gap-2 font-mono text-sm">
            {backupCodes.map((c) => <li key={c} className="bg-muted rounded-md px-3 py-2 text-foreground">{c}</li>)}
          </ul>
          <button type="button" onClick={() => setStep('on')} className={primary}>{tr('I have saved them')}</button>
        </div>
      )}

      {step === 'on' && !disabling && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{tr('Each sign-in asks for a code from your authenticator app, or one of your backup codes.')}</p>
          <button type="button" onClick={() => { setDisabling(true); setCode(''); }} className={ghost}>{tr('Turn off 2FA')}</button>
        </div>
      )}

      {step === 'on' && disabling && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{tr('Enter a current code to turn 2FA off.')}</p>
          {codeField}
          <div className="flex gap-2">
            <button type="button" onClick={disable} disabled={busy || code.length !== 6} className={ghost}>{tr('Turn off')}</button>
            <button type="button" onClick={() => setDisabling(false)} disabled={busy} className={ghost}>{tr('Keep it on')}</button>
          </div>
        </div>
      )}

      {error && <div role="alert" className="mt-4 text-xs text-sell bg-sell/10 border border-sell/20 rounded-lg px-3.5 py-2.5">{error}</div>}
    </div>
  );
}
