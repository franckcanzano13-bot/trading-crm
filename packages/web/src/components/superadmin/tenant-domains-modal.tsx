'use client';
/**
 * Phase 2a white-label (28/12/2026) — manage a broker's custom domains.
 *
 * Shown from the Brokers tab. Lists every domain attached to the broker
 * (primary first, then extras), lets the operator add one, and lets them
 * remove a non-primary one. The DNS instructions appear next to each
 * pending row so the operator knows what the broker still has to do before
 * the domain goes active in Phase 2b.
 */
import { useEffect, useState } from 'react';
import { tr } from '@/lib/tr';
import { superAdminApi } from '@/lib/api';

// Target IP shown in the DNS instructions. Hard-coded to the staging droplet
// for now; Phase 2b will source this from a config endpoint so swapping
// infrastructure doesn't require a code change.
const DNS_TARGET_IP = '142.93.228.173';

type Domain = {
  id: string;
  domain: string;
  is_primary: boolean;
  status: string;
  created_at: string;
};

export function TenantDomainsModal({
  token, tenant, onClose,
}: {
  token: string;
  tenant: { id: string; name: string; slug: string } | null;
  onClose: () => void;
}) {
  const [domains, setDomains] = useState<Domain[]>([]);
  const [loading, setLoading] = useState(false);
  const [newDomain, setNewDomain] = useState('');
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!tenant) { setDomains([]); return; }
    let cancelled = false;
    setLoading(true);
    superAdminApi.listTenantDomains(token, tenant.id)
      .then((d) => { if (!cancelled) setDomains(d); })
      .catch((e: any) => { if (!cancelled) setError(e?.message || tr('Failed to load domains')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token, tenant]);

  if (!tenant) return null;

  const refresh = () =>
    superAdminApi.listTenantDomains(token, tenant.id).then(setDomains).catch(() => {});

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDomain.trim()) return;
    setAdding(true);
    setError('');
    try {
      await superAdminApi.addTenantDomain(token, tenant.id, newDomain.trim());
      await refresh();
      setNewDomain('');
    } catch (err: any) {
      setError(err?.message || tr('Failed to add domain'));
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (d: Domain) => {
    if (d.is_primary) return;
    setRemovingId(d.id);
    setError('');
    try {
      await superAdminApi.removeTenantDomain(token, tenant.id, d.id);
      await refresh();
    } catch (err: any) {
      setError(err?.message || tr('Failed to remove domain'));
    } finally {
      setRemovingId('');
    }
  };

  const busy = adding || !!removingId;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={() => !busy && onClose()}
    >
      <div
        className="bg-card border border-border rounded-xl shadow-2xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-5">
          <div>
            <h3 className="text-lg font-semibold text-foreground">
              {tr('Domains for')} <span className="text-primary">{tenant.name}</span>
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              {tr('The broker can serve its platform on any of these domains. Traders see only this list in their address bar.')}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={busy}
            className="text-muted-foreground hover:text-foreground disabled:opacity-50"
            aria-label={tr('Close')}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-muted-foreground">{tr('Loading…')}</div>
        ) : (
          <div className="space-y-2 mb-5">
            {domains.length === 0 && (
              <div className="py-6 text-center text-sm text-muted-foreground border border-dashed border-border rounded-lg">
                {tr('No domain yet.')}
              </div>
            )}
            {domains.map((d) => (
              <div key={d.id} className="border border-border rounded-lg p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <code className="text-sm font-mono text-foreground truncate">{d.domain}</code>
                      {d.is_primary && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-primary/15 text-primary">
                          {tr('Primary')}
                        </span>
                      )}
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                        d.status === 'active' ? 'bg-green-500/15 text-green-500' :
                        d.status === 'pending' ? 'bg-amber-500/15 text-amber-500' :
                        d.status === 'verifying' ? 'bg-blue-500/15 text-blue-500' :
                        'bg-muted text-muted-foreground'
                      }`}>
                        {d.status}
                      </span>
                    </div>
                    {d.status === 'pending' && (
                      <div className="mt-2 text-xs text-muted-foreground border-l-2 border-amber-500/40 pl-3 space-y-1">
                        <div>{tr('DNS not yet verified. The broker must add this record:')}</div>
                        <code className="block bg-secondary/40 rounded px-2 py-1 font-mono text-[11px] text-foreground">
                          A {d.domain} → {DNS_TARGET_IP}
                        </code>
                        <div className="text-[11px]">
                          {tr('Once DNS points here, Phase 2b will auto-issue the TLS certificate and switch the domain to')}{' '}
                          <span className="font-semibold text-foreground">active</span>.
                        </div>
                      </div>
                    )}
                  </div>
                  {!d.is_primary && (
                    <button
                      onClick={() => handleRemove(d)}
                      disabled={busy}
                      className="shrink-0 text-xs text-red-500 hover:text-red-400 disabled:opacity-50"
                    >
                      {removingId === d.id ? tr('Removing…') : tr('Remove')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAdd} className="border-t border-border pt-5">
          <label className="block text-sm text-foreground mb-2">
            {tr('Add a domain')}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              disabled={busy}
              placeholder="brokerxyz.com"
              className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={busy || !newDomain.trim()}
              className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {adding ? tr('Adding…') : tr('Add')}
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            {tr('Lowercase host name, no https:// and no path (e.g. brokerxyz.com or www.brokerxyz.com).')}
          </p>
        </form>

        {error && (
          <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
