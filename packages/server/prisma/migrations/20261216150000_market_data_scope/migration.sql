-- Market data scope (16 Dec 2026): forex + gold/silver (Live-Rates) and crypto
-- (Binance / Coinbase) only. Stock indices and oil have no licensed price feed
-- any more, so they are deactivated for every existing broker. Rows are kept
-- (history, open positions); a broker admin cannot trade them without a price.
UPDATE "instruments"
SET "is_active" = false
WHERE "symbol" IN ('US500', 'US100', 'US30', 'UK100', 'DE40', 'USOIL', 'UKOIL');
