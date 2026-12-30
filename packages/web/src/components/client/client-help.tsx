'use client';
import { tr } from '@/lib/tr';
import { useBrandStore } from '@/stores/brand-store';

const FAQ_ITEMS = [
  {
    get question() { return tr('How do I place a trade?'); },
    get answer() { return tr('Navigate to the Trading Terminal, select an instrument from the watchlist, set your volume and click Buy or Sell.'); },
  },
  {
    get question() { return tr('How do I deposit funds?'); },
    get answer() { return tr('Pay your broker using the payment details they gave you, then declare the payment on the Funds page with its reference. Your balance is credited once the broker confirms it received the funds.'); },
  },
  {
    get question() { return tr('What leverage is available?'); },
    get answer() { return tr('Leverage varies by instrument type and by your country of residence, and is set by your broker. Crypto is capped lower than forex and metals.'); },
  },
  {
    get question() { return tr('How do I close a position?'); },
    get answer() { return tr('In the Trading Terminal, find your open position in the bottom bar and click the X button to close it at the current market price.'); },
  },
  {
    get question() { return tr('How long do withdrawals take?'); },
    get answer() { return tr('Request a withdrawal on the Funds page. Your broker reviews the request and sends the payment; the time depends on the broker and the payment method.'); },
  },
  {
    get question() { return tr('How do I change my password?'); },
    get answer() { return tr('Go to Settings > Security and click "Change": we email you a link to set a new password.'); },
  },
];

export function ClientHelp() {
  const brand = useBrandStore();
  const contacts = [
    brand.supportEmail && { get label() { return tr('Email Support'); }, description: brand.supportEmail, icon: 'email', href: `mailto:${brand.supportEmail}`, external: false },
    brand.supportPhone && { get label() { return tr('Phone'); }, description: brand.supportPhone, icon: 'phone', href: `tel:${brand.supportPhone.replace(/[^+0-9]/g, '')}`, external: false },
    brand.website && { get label() { return tr('Website'); }, description: brand.website.replace(/^https:\/\//, ''), icon: 'book', href: brand.website, external: true },
  ].filter(Boolean) as Array<{ label: string; description: string; icon: string; href: string; external: boolean }>;

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-8">
      {/* Editorial header */}
      <header className="border-t-[2px] border-orange-600 pt-5">
        <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
          <span>{tr('Help')}</span>
          <span className="text-orange-600">·</span>
          <span>{tr('Support')}</span>
        </div>
        <h1 className="mt-3 font-serif italic text-5xl leading-[1] tracking-tight text-foreground">{tr('Help Center')}</h1>
        <p className="mt-2 text-sm text-muted-foreground max-w-xl">{tr('Find answers to common questions or contact our support team')}</p>
      </header>

      {/* Search */}
      <div className="relative">
        <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          type="text"
          placeholder={tr('Search for help...')}
          className="w-full pl-12 pr-4 py-3.5 bg-card border border-border rounded-2xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>

      {/* Contact Options — White-label (16 Dec 2026): the broker's own support
          contacts from its configuration. The old hard-coded TradeXLabel email,
          fake phone number, dead "Live Chat" and "Knowledge Base" are gone. */}
      <div>
        <div className="flex items-baseline justify-between mb-4">
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{tr('Contact')}</div>
          <h2 className="font-serif text-2xl tracking-tight text-foreground">{tr('Contact Support')}</h2>
        </div>
        {contacts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Contact {brand.name} support through the channel they gave you when you opened your account.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {contacts.map((option) => (
              <a
                key={option.label}
                href={option.href}
                {...(option.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className="bg-card border border-border rounded-2xl p-5 text-left hover:border-primary/40 hover:shadow-md transition-all group"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                    <ContactIcon name={option.icon} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-foreground">{option.label}</div>
                    <div className="text-xs text-muted-foreground mt-0.5 break-all">{option.description}</div>
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}
      </div>

      {/* FAQ */}
      <div>
        <div className="flex items-baseline justify-between mb-4">
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{tr('Knowledge')}</div>
          <h2 className="font-serif text-2xl tracking-tight text-foreground">{tr('Frequently Asked Questions')}</h2>
        </div>
        <div className="space-y-3">
          {FAQ_ITEMS.map((item, i) => (
            <details
              key={i}
              className="bg-card border border-border rounded-2xl overflow-hidden group"
            >
              <summary className="px-5 py-4 cursor-pointer text-sm font-medium text-foreground hover:text-primary transition-colors list-none flex items-center justify-between">
                {item.question}
                <svg className="w-4 h-4 text-muted-foreground shrink-0 group-open:rotate-180 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </summary>
              <div className="px-5 pb-4 text-sm text-muted-foreground leading-relaxed border-t border-border/50 pt-3">
                {item.answer}
              </div>
            </details>
          ))}
        </div>
      </div>

    </div>
  );
}

function ContactIcon({ name }: { name: string }) {
  const cls = "w-5 h-5 text-primary";
  switch (name) {
    case 'chat':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>;
    case 'email':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>;
    case 'phone':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>;
    case 'book':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>;
    default:
      return <div className={cls} />;
  }
}
