# Prod smoke scripts

One-shot Playwright + API smokes that exercise the superadmin flows against
the real `tradexlabel.com` after a merge. Each script logs in, does one
write, reads it back, restores or deletes, and prints the audit rows. If
anything fails the script rolls back before exiting non-zero.

## Scripts

| Script | What it does |
|--------|--------------|
| `prod-verify-brand-edit.mjs`  | PATCH a brand name, read back, restore. |
| `prod-verify-brand-add.mjs`   | POST a brand under an existing broker, read back, hard-delete. |
| `prod-verify-broker-edit.mjs` | PATCH a broker's name + `admin_ip_allowlist`, read back, restore. Does NOT touch `admin_domain` (would re-route every admin login). |

## Running one

Each run needs the superadmin credentials and a live TOTP (codes expire in
30 seconds, so paste it just before running):

```bash
# Windows PowerShell
$env:SUPER_EMAIL='admin@tradexlabel.com'
$env:SUPER_PASSWORD='<the real password>'
$env:TOTP='123456'
node scripts/prod-verify-brand-edit.mjs
```

```bash
# bash
SUPER_EMAIL=admin@tradexlabel.com SUPER_PASSWORD='...' TOTP=123456 \
  node scripts/prod-verify-brand-edit.mjs
```

The scripts refuse to run without those three env vars. They are deliberately
not read from a file: the password lives only in the operator's head and
never ends up in shell history or a dotfile.

## Rate limit note

`/api/v1/super/login` is rate-limited to 5 attempts per 15 min per
`{email + IP}`. Running all three smokes back-to-back consumes 6 attempts
(each login is a 2-step flow) and the 4th will 429. Either space the runs
~15 min apart, or ask an operator with shell access on the droplet to
drop the Redis bucket key — look for a key matching
`txl-rl:POST/api/v1/super/login-login:super:anon:<ip>`.

## Rollback guarantees

Each script keeps the original value in memory and attempts a restore in
its `catch` block. If the restore itself fails, the error is printed and
the script exits non-zero so the operator notices immediately. For the
"add brand" smoke the cleanup is a hard delete (`DELETE /super/tenants/:id?confirm=<slug>`),
so a failure there leaves a visible test row in the brokers list until an
operator hard-deletes it from the UI.
