# Outreach Rotation Engine

Stdlib-only Python 3 operations tooling. State is `engine.db` (sqlite); credentials are never written here — `send`/`check-replies` call `~/.devin-vault/vault.sh get <vault-key>` at runtime and keep secrets in memory only.

## Daily use

```bash
python3 engine.py check-replies     # triage replies/bounces first
python3 engine.py plan              # inspect today's rotation
python3 engine.py send              # safe preview only; prints recipients, sends nothing
python3 engine.py send --yes        # actual send after the printed recipient list
python3 engine.py status            # funnel + per-touch counts
```

Follow-up cadence is literal rotation intervals after the previous successful touch: touch 2 at +3 days, touch 3 at +7 days, touch 4 at +14 days. Replied, qualified, bounced, and opted-out contacts are permanently excluded. Follow-ups are prioritized before new touch-1s; total successful sends per armed mailbox are capped at 25/day.

## Setup / imports

```bash
python3 engine.py add-mailbox rideprimetransit@gmail.com \
  --vault-key gmail-rideprimetransit@gmail.com --daily-cap 25
python3 engine.py migrate-legacy
python3 engine.py import-leads ../data/carrier-wave2-final.csv --segment fleet --sender rideprimetransit@gmail.com
python3 engine.py import-leads ../data/realtor-wave1-final.csv --segment realtor --sender myfavestate@gmail.com
```

`import-leads` accepts CRM-style columns including `email`, `company`/`dba_name`/`legal_name`, `name`/`officer_1`, `city`, `fleet_size`/`power_units`/`units`, and `brokerage`; the full source row is retained under `meta` in the contact merge JSON. Dedupe checks existing contacts, permanent suppressions, and `send-log.jsonl` history.

## Files

Legacy `send-batch.py`/`build-batch-001.py` are retained only as migration/reference artifacts; `engine.py` is the canonical sender going forward.

- `config.json` — required per-segment mailing addresses, brand defaults, cadence, pace.
- `templates/<segment>-touch<N>.txt` — canonical plain-text copy. Python `{merge_fields}`.
- `engine.db` — inspect with `sqlite3 engine.db`; tables: mailboxes, contacts, sends, templates, suppressions, replies.
- `send-log.jsonl` — legacy-compatible append-only send history.
- `template-render-check.txt` — generated verification samples, one per segment/touch.
- `verification-2026-12-18.txt` — initial import/plan/integrity evidence.

Useful checks:

```bash
python3 engine.py integrity
python3 engine.py render-samples --out template-render-check.txt
sqlite3 engine.db 'select segment,status,count(*) from contacts group by 1,2;'
```

## Safety behavior

- `send` without `--yes` is a dry preview and does not send or log.
- `--dry-run` forces preview even if `--yes` is accidentally present.
- Every recipient is printed before any SMTP session is opened.
- 45 seconds between sends.
- A contact can never receive the same numbered touch twice (`sends` partial unique index).
- `opt-out <email>` writes the contact flag, the local permanent suppression row, and the central LeadOps suppression store, so future imports/lanes cannot reintroduce the address.
- Every rendered body must carry the segment postal address and a recipient-specific HMAC-signed LeadOps one-click unsubscribe URL. `engine.py` materializes both even if a template is edited badly and refuses to run when the signing key is unavailable.
- Central `leadops_suppressions` is authoritative: the selected batch is checked before presentation/sending and each recipient is re-checked immediately before SMTP delivery. API/network failure is fail-closed, never permission to send.
