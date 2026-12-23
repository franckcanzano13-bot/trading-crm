'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { tr } from '@/lib/tr';
import { COUNTRIES_SORTED, COUNTRY_BY_CODE, type Country } from './countries';

const FIELD = 'w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs';

// Parse a stored "+<dial><national>" value back into (dial, national).
// Falls back to defaultDial if no leading "+" is found.
function splitPhone(value: string, defaultDial: string): { dial: string; national: string } {
  const v = (value || '').trim();
  if (!v.startsWith('+')) return { dial: defaultDial, national: v.replace(/[^0-9]/g, '') };
  const digits = v.slice(1).replace(/[^0-9]/g, '');
  // Prefer longest dial prefix match (max 4 digits, e.g. 1876, 1284).
  const dials = Array.from(new Set(COUNTRIES_SORTED.map(c => c.dial))).sort((a, b) => b.length - a.length);
  for (const d of dials) {
    if (digits.startsWith(d)) return { dial: d, national: digits.slice(d.length) };
  }
  return { dial: defaultDial, national: digits };
}

export function PhoneInput({
  value,
  country,
  onChange,
}: {
  value: string;
  country: string;
  onChange: (phone: string) => void;
}) {
  const defaultDial = (country && COUNTRY_BY_CODE[country]?.dial) || '33';
  const initial = useMemo(() => splitPhone(value, defaultDial), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [dial, setDial] = useState(initial.dial);
  const [national, setNational] = useState(initial.national);
  const didMount = useRef(false);

  // When the selected country changes externally and the user has not typed yet,
  // keep the dial code in sync with the chosen country.
  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    const cDial = country && COUNTRY_BY_CODE[country]?.dial;
    if (cDial && !national) setDial(cDial);
  }, [country]); // eslint-disable-line react-hooks/exhaustive-deps

  const emit = (d: string, n: string) => {
    const digits = n.replace(/[^0-9]/g, '');
    onChange(digits ? `+${d}${digits}` : '');
  };

  return (
    <div className="flex gap-2">
      <select
        value={dial}
        onChange={e => { setDial(e.target.value); emit(e.target.value, national); }}
        className="bg-background border border-border rounded-xl px-2 py-2.5 text-xs w-[110px]"
        aria-label={tr('Dial code')}
      >
        {COUNTRIES_SORTED.filter(c => c.code !== 'UK').map(c => (
          <option key={c.code} value={c.dial}>{c.code} +{c.dial}</option>
        ))}
      </select>
      <input
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={national}
        placeholder={tr('Phone number')}
        onChange={e => {
          const n = e.target.value.replace(/[^0-9]/g, '');
          setNational(n);
          emit(dial, n);
        }}
        className={`flex-1 ${FIELD}`}
      />
    </div>
  );
}

export function CountrySelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (code: string) => void;
}) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-xs"
    >
      <option value="">{tr('Select a country')}</option>
      {COUNTRIES_SORTED.filter(c => c.code !== 'UK').map((c: Country) => (
        <option key={c.code} value={c.code}>{c.name} ({c.code})</option>
      ))}
    </select>
  );
}
