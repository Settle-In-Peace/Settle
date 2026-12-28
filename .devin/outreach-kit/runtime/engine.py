#!/usr/bin/env python3
"""Self-hosted outreach rotation engine.

Stdlib-only operational tooling. State lives in engine.db beside this file;
legacy compatibility is maintained by appending the existing send-log.jsonl
format. Credentials are read into memory from ~/.devin-vault at runtime only.
"""
import argparse
import csv
import datetime as dt
import email
import email.header
import email.utils
import hashlib
import hmac
import imaplib
import json
import re
import smtplib
import sqlite3
import string
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from email.mime.text import MIMEText
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "engine.db"
LOG_PATH = ROOT / "send-log.jsonl"
STATE_PATH = ROOT / "contact-state.json"
CONFIG_PATH = ROOT / "config.json"
TEMPLATE_DIR = ROOT / "templates"
DATA_DIR = ROOT.parent.parent / "data"
VAULT_SH = Path.home() / ".devin-vault" / "vault.sh"
SEGMENTS = ("fleet", "realtor", "dealer", "provider")
FINAL_STATUSES = {"replied", "qualified", "opt-out", "bounced"}
BOUNCE_RE = re.compile(
    r"(mailer-daemon|postmaster|delivery status notification|undeliverable|delivery failure|failure notice|returned mail)",
    re.I,
)
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
VAULT_KEY_RE = re.compile(r"^[A-Za-z0-9@._-]+$")
LEADOPS_BASE_URL = "https://leadops-capture.rideprimetransit.workers.dev"
LEADOPS_KEY_FILE = Path("/Volumes/Os_Sites/LeadOps/.unsubscribe-signing-key")


def leadops_secret():
    import os
    value = os.environ.get("LEADOPS_UNSUBSCRIBE_SECRET", "").strip()
    if value:
        return value
    try:
        value = LEADOPS_KEY_FILE.read_text(encoding="utf-8").strip()
        if value:
            return value
    except OSError:
        pass
    raise RuntimeError(f"LEADOPS_UNSUBSCRIBE_SECRET unavailable (env or {LEADOPS_KEY_FILE}) — outreach fails closed")


def leadops_unsubscribe_url(email_addr, lane):
    addr = clean_email(email_addr)
    sig = hmac.new(
        leadops_secret().encode(),
        f"unsubscribe-v1\n{addr}\n{lane}".encode(),
        hashlib.sha256,
    ).hexdigest()
    return LEADOPS_BASE_URL + "/unsubscribe?" + urllib.parse.urlencode({"email": addr, "lane": lane, "sig": sig})


def leadops_post(path, payload):
    req = urllib.request.Request(
        LEADOPS_BASE_URL + path,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "x-unsubscribe-key": leadops_secret(), "User-Agent": "LeadOpsOutreach/1.0"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            body = json.loads(res.read().decode() or "{}")
    except Exception as e:
        raise RuntimeError(f"leadops {path} failed: {e}") from e
    if not body.get("ok"):
        raise RuntimeError(f"leadops {path} rejected: {body.get('error') or body}")
    return body


def central_suppressed(emails):
    clean = sorted({clean_email(e) for e in emails if e and EMAIL_RE.match(clean_email(e))})
    if not clean:
        return set()
    body = leadops_post("/suppression/check", {"emails": clean})
    return {clean_email(e) for e in body.get("suppressed", [])}


def central_add_suppression(email_addr, lane, reason="manual opt-out"):
    return leadops_post("/suppression/add", {"email": clean_email(email_addr), "lane": lane, "reason": reason})


def sync_local_suppressions(conn, emails, reason="central suppression"):
    changed = []
    ts = now()
    for addr in sorted(emails):
        conn.execute(
            "INSERT INTO suppressions(email,ts,reason) VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET ts=excluded.ts,reason=excluded.reason",
            (addr, ts, reason),
        )
        conn.execute(
            "UPDATE contacts SET opt_out=1,status='opt-out',updated_at=? WHERE email=?",
            (ts, addr),
        )
        changed.append(addr)
    if changed:
        conn.commit()
    return changed


def now():
    return time.time()


def local_date(ts=None):
    return dt.date.fromtimestamp(ts if ts is not None else now())


def iso_date(d=None):
    return (d or local_date()).isoformat()


def day_start_ts(day=None):
    day = day or local_date()
    return dt.datetime.combine(day, dt.time.min).timestamp()


def connect(db_path=DB_PATH):
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def load_config():
    if not CONFIG_PATH.exists():
        raise SystemExit(f"missing required config: {CONFIG_PATH}")
    cfg = json.loads(CONFIG_PATH.read_text())
    missing = []
    for seg in SEGMENTS:
        addr = cfg.get("mailing_addresses", {}).get(seg, "").strip()
        if not addr or "172 W Verdugo Ave" not in addr:
            missing.append(seg)
    if missing:
        raise SystemExit("config.json missing required mailing_addresses for: " + ", ".join(missing))
    return cfg


def read_template_file(path):
    raw = path.read_text(encoding="utf-8")
    lines = raw.splitlines()
    if not lines or not lines[0].startswith("subject:"):
        raise ValueError(f"template missing subject header: {path}")
    subject = lines[0][len("subject:"):].strip()
    if not subject:
        raise ValueError(f"template has empty subject: {path}")
    body = "\n".join(lines[1:]).lstrip("\n").rstrip() + "\n"
    return subject, body


def init_db(conn):
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS mailboxes (
          address TEXT PRIMARY KEY,
          vault_key TEXT NOT NULL,
          daily_cap INTEGER NOT NULL DEFAULT 25,
          sender_first_name TEXT,
          smtp_host TEXT NOT NULL DEFAULT 'smtp.gmail.com',
          imap_host TEXT NOT NULL DEFAULT 'imap.gmail.com',
          enabled INTEGER NOT NULL DEFAULT 1,
          created_at REAL NOT NULL
        );
        CREATE TABLE IF NOT EXISTS contacts (
          email TEXT PRIMARY KEY,
          segment TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'new',
          merge_fields TEXT NOT NULL DEFAULT '{}',
          current_touch INTEGER NOT NULL DEFAULT 0,
          last_sent_at REAL,
          replied_at REAL,
          opt_out INTEGER NOT NULL DEFAULT 0,
          bounced INTEGER NOT NULL DEFAULT 0,
          sender TEXT,
          created_at REAL NOT NULL,
          updated_at REAL NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sends (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          contact_email TEXT NOT NULL,
          touch INTEGER NOT NULL,
          ts REAL NOT NULL,
          status TEXT NOT NULL,
          mailbox TEXT,
          subject TEXT,
          error TEXT,
          batch TEXT,
          message_id TEXT,
          FOREIGN KEY(contact_email) REFERENCES contacts(email)
        );
        CREATE INDEX IF NOT EXISTS ix_sends_contact ON sends(contact_email, touch, ts);
        CREATE INDEX IF NOT EXISTS ix_sends_mailbox_ts ON sends(mailbox, ts, status);
        CREATE UNIQUE INDEX IF NOT EXISTS ux_successful_touch
          ON sends(contact_email, touch) WHERE status='sent';
        CREATE TABLE IF NOT EXISTS templates (
          segment TEXT NOT NULL,
          touch INTEGER NOT NULL,
          subject TEXT NOT NULL,
          body TEXT NOT NULL,
          source_path TEXT NOT NULL,
          updated_at REAL NOT NULL,
          PRIMARY KEY(segment, touch)
        );
        CREATE TABLE IF NOT EXISTS suppressions (
          email TEXT PRIMARY KEY,
          ts REAL NOT NULL,
          reason TEXT
        );
        CREATE TABLE IF NOT EXISTS replies (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          mailbox TEXT NOT NULL,
          imap_uid TEXT NOT NULL,
          message_id TEXT,
          contact_email TEXT,
          from_email TEXT,
          subject TEXT,
          snippet TEXT,
          ts REAL NOT NULL,
          kind TEXT NOT NULL,
          UNIQUE(mailbox, imap_uid)
        );
        CREATE TABLE IF NOT EXISTS meta (
          key TEXT PRIMARY KEY,
          value TEXT
        );
        """
    )
    sync_templates(conn)
    conn.commit()


def sync_templates(conn):
    for seg in SEGMENTS:
        for touch in range(1, 5):
            path = TEMPLATE_DIR / f"{seg}-touch{touch}.txt"
            if not path.exists():
                raise SystemExit(f"missing template file: {path}")
            subject, body = read_template_file(path)
            conn.execute(
                """INSERT INTO templates(segment,touch,subject,body,source_path,updated_at)
                   VALUES(?,?,?,?,?,?)
                   ON CONFLICT(segment,touch) DO UPDATE SET
                     subject=excluded.subject, body=excluded.body,
                     source_path=excluded.source_path, updated_at=excluded.updated_at""",
                (seg, touch, subject, body, str(path), now()),
            )


def row_fields(row):
    return json.loads(row["merge_fields"] or "{}")


def write_fields(conn, email_addr, fields):
    conn.execute(
        "UPDATE contacts SET merge_fields=?, updated_at=? WHERE email=?",
        (json.dumps(fields, ensure_ascii=False, sort_keys=True), now(), email_addr),
    )


def merge_contact_fields(conn, email_addr, new_fields):
    row = conn.execute("SELECT merge_fields FROM contacts WHERE email=?", (email_addr,)).fetchone()
    if not row:
        return False
    fields = row_fields(row)
    fields.update({k: v for k, v in new_fields.items() if v not in (None, "")})
    write_fields(conn, email_addr, fields)
    return True


def clean_email(value):
    return (value or "").strip().lower()


def first_value(row, *names):
    lower = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
    for name in names:
        if lower.get(name.lower()):
            return lower[name.lower()]
    return ""


def title_place(value):
    return " ".join((value or "").split()).title()


def normalize_lead(row, segment):
    email_addr = clean_email(first_value(row, "email"))
    company = first_value(row, "company", "company_name", "dba_name", "legal_name", "dealership")
    raw_name = first_value(row, "contact_name", "name", "officer_1", "officer")
    if segment in ("fleet", "dealer"):
        # In the fleet/dealer source files `name` is normally the company. Prefer a human officer
        # for first_name only, never as the company field.
        if not company:
            company = first_value(row, "name")
        human_name = first_value(row, "contact_name", "officer_1", "officer")
    else:
        human_name = raw_name
    if not human_name and segment == "realtor":
        human_name = raw_name
    fleet_size = first_value(row, "fleet_size", "power_units", "units", "truck_units")
    city = title_place(first_value(row, "city"))
    company = title_place(company)
    human_name = " ".join((human_name or "").split())
    first_name = human_name.split()[0].title() if human_name else ""
    fields = {
        "email": email_addr,
        "company": company,
        "name": human_name,
        "first_name": first_name,
        "city": city,
        "state": first_value(row, "state"),
        "fleet_size": fleet_size,
        "units": fleet_size,
        "brokerage": first_value(row, "brokerage"),
        "phone": first_value(row, "phone"),
        "mc_number": first_value(row, "mc_number"),
        "email_type": first_value(row, "email_type"),
        "office_signal": first_value(row, "office_signal"),
        "power_units": first_value(row, "power_units"),
        "meta": dict(row),
    }
    return email_addr, {k: v for k, v in fields.items() if v not in (None, "")}


def logged_emails():
    out = set()
    if LOG_PATH.exists():
        for line in LOG_PATH.read_text().splitlines():
            try:
                rec = json.loads(line)
            except json.JSONDecodeError:
                continue
            addr = clean_email(rec.get("to"))
            if addr:
                out.add(addr)
    return out


def upsert_contact(conn, email_addr, segment, fields, sender=None, status="new"):
    ts = now()
    existing = conn.execute("SELECT email,status FROM contacts WHERE email=?", (email_addr,)).fetchone()
    payload = json.dumps(fields, ensure_ascii=False, sort_keys=True)
    if existing:
        merge_contact_fields(conn, email_addr, fields)
        if sender:
            conn.execute(
                "UPDATE contacts SET sender=COALESCE(sender,?), updated_at=? WHERE email=?",
                (sender, ts, email_addr),
            )
        return False
    conn.execute(
        """INSERT INTO contacts(email,segment,status,merge_fields,current_touch,sender,created_at,updated_at)
           VALUES(?,?,?,?,0,?,?,?)""",
        (email_addr, segment, status, payload, sender, ts, ts),
    )
    return True


def cmd_import_leads(args):
    cfg = load_config()  # validates required mailing-address config even when only importing
    del cfg
    conn = connect()
    init_db(conn)
    sender = clean_email(args.sender)
    if not EMAIL_RE.match(sender):
        raise SystemExit(f"--sender does not look like an email address: {sender}")
    seen_log = logged_emails()
    inserted = updated = suppressed = dupes = invalid = 0
    with open(args.csv, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for idx, row in enumerate(reader, 1):
            email_addr, fields = normalize_lead(row, args.segment)
            if not email_addr or not EMAIL_RE.match(email_addr):
                invalid += 1
                continue
            fields["import_row"] = idx
            fields["import_source"] = str(Path(args.csv).name)
            exists = conn.execute("SELECT email FROM contacts WHERE email=?", (email_addr,)).fetchone()
            is_suppressed = conn.execute("SELECT email FROM suppressions WHERE email=?", (email_addr,)).fetchone()
            if is_suppressed:
                suppressed += 1
                continue
            if exists:
                merge_contact_fields(conn, email_addr, fields)
                conn.execute(
                    "UPDATE contacts SET sender=COALESCE(sender,?), updated_at=? WHERE email=?",
                    (sender, now(), email_addr),
                )
                updated += 1
                continue
            if email_addr in seen_log:
                dupes += 1
                continue
            upsert_contact(conn, email_addr, args.segment, fields, sender=sender)
            inserted += 1
    conn.commit()
    mailbox = conn.execute("SELECT address,enabled FROM mailboxes WHERE address=?", (sender,)).fetchone()
    armed = "armed" if mailbox and mailbox["enabled"] else "unarmed/queued"
    print(
        f"import-leads: {inserted} inserted, {updated} existing merged, {dupes} skipped by send-log history, "
        f"{suppressed} suppressed, {invalid} invalid/no-email; sender {sender} is {armed}"
    )
    conn.close()


def template_row(conn, segment, touch):
    row = conn.execute(
        "SELECT * FROM templates WHERE segment=? AND touch=?", (segment, touch)
    ).fetchone()
    if not row:
        raise ValueError(f"no template for {segment}/touch{touch}")
    return row


def required_merge_keys(text):
    keys = []
    for _, field_name, _, _ in string.Formatter().parse(text):
        if field_name and field_name not in keys:
            keys.append(field_name)
    return keys


def render_template(conn, cfg, contact_row, touch):
    segment = contact_row["segment"] if isinstance(contact_row, sqlite3.Row) else contact_row["segment"]
    tpl = template_row(conn, segment, touch)
    fields = row_fields(contact_row) if isinstance(contact_row, sqlite3.Row) else dict(contact_row.get("merge_fields") or {})
    if isinstance(fields, str):
        fields = json.loads(fields)
    context = dict(fields)
    context.setdefault("mailing_address", cfg["mailing_addresses"][segment])
    sender_name = None
    sender_addr = contact_row["sender"] if isinstance(contact_row, sqlite3.Row) and "sender" in contact_row.keys() else None
    if sender_addr:
        mb = conn.execute("SELECT sender_first_name FROM mailboxes WHERE address=?", (sender_addr,)).fetchone()
        sender_name = mb["sender_first_name"] if mb else None
    context.setdefault(
        "sender_first_name",
        sender_name
        or cfg.get("sender_first_names", {}).get(segment)
        or cfg.get("brands", {}).get(segment)
        or "The Team",
    )
    contact_email = contact_row["email"] if isinstance(contact_row, sqlite3.Row) else contact_row.get("email")
    context.setdefault("unsubscribe_url", leadops_unsubscribe_url(contact_email, f"engine-{segment}"))
    subject_tpl = tpl["subject"]
    if touch > 1:
        base_tpl = template_row(conn, segment, 1)
        base_subject = base_tpl["subject"].format(**context)
        subject = "Re: " + base_subject
    else:
        subject = subject_tpl.format(**context)
    body = tpl["body"].format(**context)
    # Materialize compliance even if a template is edited badly later: the
    # recipient-specific signed link and postal address are mandatory, not
    # mere template conventions.
    expected_unsub = context["unsubscribe_url"]
    if expected_unsub not in body:
        body = body.rstrip() + "\nUnsubscribe (one click, removal is immediate): " + expected_unsub
    if context["mailing_address"] not in body:
        body = body.rstrip() + "\n" + context["mailing_address"]
    missing = []
    for key in required_merge_keys(subject_tpl + "\n" + tpl["body"]):
        if key in {"mailing_address", "sender_first_name"}:
            continue
        if not str(context.get(key, "")).strip():
            missing.append(key)
    if missing:
        raise ValueError(f"missing merge field(s) for {contact_row['email'] if isinstance(contact_row, sqlite3.Row) else contact_row.get('email')}: {', '.join(missing)}")
    return subject, body


def contact_due_date(contact, intervals):
    if not contact["last_sent_at"] or contact["current_touch"] < 1:
        return None
    nxt = contact["current_touch"] + 1
    if nxt > 4:
        return None
    return local_date(contact["last_sent_at"]) + dt.timedelta(days=intervals.get(str(nxt), intervals.get(nxt, 0)))


def sent_today_count(conn, mailbox, day=None):
    start = day_start_ts(day)
    end = start + 86400
    row = conn.execute(
        "SELECT COUNT(*) c FROM sends WHERE mailbox=? AND status='sent' AND ts>=? AND ts<?",
        (mailbox, start, end),
    ).fetchone()
    return int(row["c"])


def fleet_priority(contact):
    fields = row_fields(contact)
    addr = contact["email"]
    role = 1 if fields.get("email_type") == "role-mailbox" or re.match(r"^(dispatch|info|office|admin|management)@", addr) else 0
    try:
        power = int(fields.get("power_units") or fields.get("fleet_size") or 0)
    except (TypeError, ValueError):
        power = 0
    return (-role, -power, contact["created_at"], addr)


def compute_plan(conn, cfg, day=None):
    day = day or local_date()
    intervals = cfg.get("touch_interval_days", {"2": 3, "3": 7, "4": 14})
    rows = conn.execute(
        """SELECT * FROM contacts
           WHERE opt_out=0 AND bounced=0 AND replied_at IS NULL
             AND status NOT IN ('replied','qualified','opt-out','bounced','in-flight')
             AND current_touch < 4
           ORDER BY created_at ASC, email ASC"""
    ).fetchall()
    mailboxes = {
        r["address"]: r
        for r in conn.execute("SELECT * FROM mailboxes WHERE enabled=1").fetchall()
    }
    grouped = {}
    for c in rows:
        grouped.setdefault(c["sender"] or "(unassigned)", {"new": [], "due": [], "future": []})
        if c["current_touch"] == 0:
            grouped[c["sender"] or "(unassigned)"]["new"].append(c)
        else:
            due = contact_due_date(c, intervals)
            if due and due <= day:
                grouped[c["sender"] or "(unassigned)"]["due"].append(c)
            elif due:
                grouped[c["sender"] or "(unassigned)"]["future"].append(c)
    plans = []
    for sender, bucket in sorted(grouped.items()):
        # Preserve the wave-1/2 batch-builder behavior rather than plain CSV order.
        if bucket["new"] and bucket["new"][0]["segment"] == "fleet":
            bucket["new"].sort(key=fleet_priority)
        bucket["due"].sort(key=lambda c: (contact_due_date(c, intervals) or day, c["last_sent_at"] or 0, c["email"]))
        mailbox = mailboxes.get(sender)
        sent_today = sent_today_count(conn, sender, day) if mailbox else 0
        cap = int(mailbox["daily_cap"]) if mailbox else 0
        remaining = max(0, cap - sent_today) if mailbox else 0
        selected = []
        brokerage_counts = {}
        # Existing realtor batch-builder used a max-2-per-brokerage concentration guard.
        for c in bucket["due"]:
            if len(selected) >= remaining:
                break
            selected.append((c, c["current_touch"] + 1, contact_due_date(c, intervals)))
        for c in bucket["new"]:
            if len(selected) >= remaining:
                break
            if c["segment"] == "realtor":
                brokerage = row_fields(c).get("brokerage", "").lower()
                if brokerage_counts.get(brokerage, 0) >= 2:
                    continue
                brokerage_counts[brokerage] = brokerage_counts.get(brokerage, 0) + 1
            selected.append((c, 1, day))
        upcoming = {}
        for c in bucket["future"]:
            due = contact_due_date(c, intervals)
            if due:
                upcoming[due.isoformat()] = upcoming.get(due.isoformat(), 0) + 1
        plans.append(
            {
                "sender": sender,
                "mailbox": mailbox,
                "sent_today": sent_today,
                "cap": cap,
                "remaining": remaining,
                "new_count": len(bucket["new"]),
                "due_count": len(bucket["due"]),
                "future_count": len(bucket["future"]),
                "upcoming": upcoming,
                "selected": selected,
                "unarmed": mailbox is None,
            }
        )
    return plans


def print_plan(plans, day=None, verbose_limit=200):
    day = day or local_date()
    print(f"Outreach plan for {day.isoformat()} (intervals after previous touch: +3d/+7d/+14d)")
    total_selected = 0
    if not plans:
        print("  no eligible contacts")
    for p in plans:
        sender = p["sender"]
        if p["unarmed"]:
            print(f"\nSender {sender}: UNARMED — contacts queue until add-mailbox registers this sender")
        else:
            print(
                f"\nSender {sender}: cap {p['cap']}/day, sent today {p['sent_today']}, remaining {p['remaining']}"
            )
        print(
            f"  queue: {p['due_count']} due follow-up, {p['new_count']} new touch-1, "
            f"{p['future_count']} future follow-up"
        )
        if p.get("upcoming"):
            upcoming = ", ".join(f"{d}: {n}" for d, n in sorted(p["upcoming"].items())[:6])
            print(f"  upcoming follow-up dates: {upcoming}")
        if not p["selected"]:
            print("  selected today: none")
            continue
        print("  selected today:")
        for c, touch, due in p["selected"][:verbose_limit]:
            fields = row_fields(c)
            label = fields.get("company") or fields.get("name") or fields.get("brokerage") or ""
            print(f"    touch{touch} {c['email']} — {label} ({c['segment']}, due {due})")
            total_selected += 1
        if len(p["selected"]) > verbose_limit:
            print(f"    ... {len(p['selected']) - verbose_limit} more")
    print(f"\nTotal selected: {sum(len(p['selected']) for p in plans)}")
    return plans


def cmd_plan(args):
    cfg = load_config()
    conn = connect()
    init_db(conn)
    print_plan(compute_plan(conn, cfg), verbose_limit=args.limit)
    conn.close()


def vault_secret(vault_key):
    if not VAULT_KEY_RE.match(vault_key):
        raise ValueError(f"unsafe vault key name: {vault_key!r}")
    if not VAULT_SH.exists():
        raise ValueError(f"vault helper missing: {VAULT_SH}")
    proc = subprocess.run(
        [str(VAULT_SH), "get", vault_key], text=True, capture_output=True, timeout=15
    )
    if proc.returncode != 0:
        raise ValueError(f"vault lookup failed for key {vault_key}")
    try:
        data = json.loads(proc.stdout or "{}")
    except json.JSONDecodeError as e:
        raise ValueError(f"vault returned invalid JSON for key {vault_key}") from e
    password = data.get("app_password") or data.get("smtp_password") or data.get("password")
    if not password:
        raise ValueError(f"vault key {vault_key} has no app_password/password field")
    return password


def append_legacy_log(entry):
    # Keep the existing JSONL schema exactly: ts/to/touch/segment/batch/status[/error].
    legacy = {
        "ts": entry["ts"],
        "to": entry["to"],
        "touch": entry["touch"],
        "segment": entry.get("segment"),
        "batch": entry.get("batch"),
        "status": entry.get("status"),
    }
    if entry.get("error"):
        legacy["error"] = entry["error"][:200]
    with LOG_PATH.open("a", encoding="utf-8") as f:
        f.write(json.dumps(legacy, ensure_ascii=False) + "\n")


def prior_message_id(conn, contact_email, touch):
    row = conn.execute(
        """SELECT message_id FROM sends
           WHERE contact_email=? AND touch<? AND status='sent' AND message_id IS NOT NULL
           ORDER BY touch DESC, ts DESC LIMIT 1""",
        (contact_email, touch),
    ).fetchone()
    return row["message_id"] if row else None


def record_send(conn, contact, touch, ts, status, mailbox, subject, error=None, batch=None, message_id=None):
    existing = conn.execute(
        "SELECT id FROM sends WHERE contact_email=? AND touch=? AND ts=? AND status=?",
        (contact["email"], touch, ts, status),
    ).fetchone()
    if existing:
        return existing["id"]
    cur = conn.execute(
        """INSERT INTO sends(contact_email,touch,ts,status,mailbox,subject,error,batch,message_id)
           VALUES(?,?,?,?,?,?,?,?,?)""",
        (contact["email"], touch, ts, status, mailbox, subject, error, batch, message_id),
    )
    if status == "sent":
        conn.execute(
            """UPDATE contacts SET current_touch=MAX(current_touch,?), last_sent_at=?,
                 status=CASE WHEN status IN ('new','in-flight') THEN 'contacted' ELSE status END, updated_at=?
               WHERE email=?""",
            (touch, ts, now(), contact["email"]),
        )
    conn.commit()
    return cur.lastrowid


def cmd_send(args):
    cfg = load_config()
    conn = connect()
    init_db(conn)
    plans = compute_plan(conn, cfg)
    selected = [(p, c, touch) for p in plans for c, touch, _ in p["selected"]]
    # Central suppression is authoritative. Sync hits into the local permanent
    # suppression table, then recompute before anything is presented or sent.
    try:
        central_hits = central_suppressed([c["email"] for _, c, _ in selected])
    except Exception as e:
        raise SystemExit(f"send aborted fail-closed: {e}")
    if central_hits:
        sync_local_suppressions(conn, central_hits)
        print("central suppression synced/blocked: " + ", ".join(sorted(central_hits)))
        plans = compute_plan(conn, cfg)
        selected = [(p, c, touch) for p in plans for c, touch, _ in p["selected"]]
    print_plan(plans)
    if not selected:
        print("send: nothing selected; exiting")
        return
    print("\nRecipients to send:")
    for _, c, touch in selected:
        print(f"  {c['email']} touch{touch} via {c['sender']}")
    if args.dry_run or not args.yes:
        print("\nDRY/SAFE MODE — no email sent. Re-run with --yes (and without --dry-run) to execute.")
        return
    pace = int(cfg.get("pace_seconds", 45))
    batch = "engine-" + iso_date()
    smtp_sessions = {}
    broken_mailboxes = set()
    sent = failed = skipped = 0
    try:
        for idx, (p, contact, touch) in enumerate(selected):
            # Re-read immediately before sending so replies/opt-outs observed during the run win.
            current = conn.execute("SELECT * FROM contacts WHERE email=?", (contact["email"],)).fetchone()
            if not current or current["opt_out"] or current["bounced"] or current["replied_at"] or current["status"] in FINAL_STATUSES:
                print(f"SKIP {contact['email']} — suppressed/replied/final")
                skipped += 1
                continue
            try:
                fresh_central = central_suppressed([current["email"]])
            except Exception as e:
                print(f"SKIP {current['email']} — central suppression check failed closed: {e}")
                skipped += 1
                continue
            if fresh_central:
                sync_local_suppressions(conn, fresh_central)
                print(f"SKIP {current['email']} — centrally suppressed")
                skipped += 1
                continue
            already = conn.execute(
                "SELECT id FROM sends WHERE contact_email=? AND touch=? AND status='sent'",
                (contact["email"], touch),
            ).fetchone()
            if already:
                print(f"SKIP {contact['email']} touch{touch} — already sent")
                skipped += 1
                continue
            mailbox = p["mailbox"]
            if not mailbox:
                skipped += 1
                continue
            try:
                subject, body = render_template(conn, cfg, current, touch)
            except Exception as e:
                print(f"FAIL {contact['email']} render: {e}")
                record_send(conn, current, touch, now(), "failed", contact["sender"], "", str(e)[:200], batch)
                failed += 1
                continue
            address = mailbox["address"]
            if address in broken_mailboxes:
                print(f"SKIP {current['email']} — mailbox {address} unavailable")
                skipped += 1
                continue
            if address not in smtp_sessions:
                try:
                    password = vault_secret(mailbox["vault_key"])
                    smtp = smtplib.SMTP_SSL(mailbox["smtp_host"], 465, timeout=30)
                    smtp.login(address, password)
                    smtp_sessions[address] = smtp
                    # Do not retain the password object longer than the login loop needs it.
                    del password
                except Exception as e:
                    broken_mailboxes.add(address)
                    print(f"FAIL {current['email']} mailbox-login {address}: {e}")
                    record_send(conn, current, touch, now(), "failed", address, subject, str(e)[:200], batch)
                    failed += 1
                    continue
            msg = MIMEText(body, "plain", "utf-8")
            msg["Subject"] = str(email.header.Header(subject, "utf-8"))
            msg["From"] = address
            msg["To"] = current["email"]
            msg["Reply-To"] = address
            msg_id = email.utils.make_msgid("outreach-engine")
            msg["Message-ID"] = msg_id
            prior = prior_message_id(conn, current["email"], touch)
            if touch > 1 and prior:
                msg["In-Reply-To"] = prior
                msg["References"] = prior
            ts = now()
            try:
                smtp_sessions[address].sendmail(address, [current["email"]], msg.as_bytes())
                record_send(conn, current, touch, ts, "sent", address, subject, batch=batch, message_id=msg_id)
                append_legacy_log(
                    {"ts": ts, "to": current["email"], "touch": touch, "segment": current["segment"], "batch": batch, "status": "sent"}
                )
                print(f"SENT {current['email']} touch{touch}")
                sent += 1
                if idx < len(selected) - 1:
                    time.sleep(pace)
            except Exception as e:
                record_send(conn, current, touch, ts, "failed", address, subject, str(e)[:200], batch)
                append_legacy_log(
                    {"ts": ts, "to": current["email"], "touch": touch, "segment": current["segment"], "batch": batch, "status": "failed", "error": str(e)}
                )
                print(f"FAIL {current['email']}: {e}")
                failed += 1
    finally:
        for smtp in smtp_sessions.values():
            try:
                smtp.quit()
            except Exception:
                pass
    print(f"\nsend complete: {sent} sent, {failed} failed, {skipped} skipped")
    conn.close()


def decode_mime(value):
    if not value:
        return ""
    try:
        return str(email.header.make_header(email.header.decode_header(value)))
    except Exception:
        return value


def message_bytes(fetch_data):
    for part in fetch_data or []:
        if isinstance(part, tuple):
            for item in reversed(part):
                if isinstance(item, bytes):
                    return item
    return b""


def plain_text(msg):
    """Extract human-readable text plus delivery-status/original-header parts.

    Gmail bounces often put Final-Recipient inside message/delivery-status and the
    original recipient inside an attached message/rfc822 rather than visible text/plain.
    """
    chunks = []

    def walk_part(part):
        ctype = part.get_content_type().lower()
        if ctype == "message/rfc822":
            payload = part.get_payload()
            nested = payload if isinstance(payload, list) else [payload]
            for item in nested:
                if hasattr(item, "walk"):
                    walk_part(item)
            return
        if part.is_multipart():
            for sub in part.get_payload() or []:
                walk_part(sub)
            return
        if ctype in {"text/plain", "message/delivery-status", "text/rfc822-headers"}:
            payload = part.get_payload(decode=True)
            if payload is None:
                payload = str(part.get_payload() or "").encode("utf-8", errors="replace")
            charset = part.get_content_charset() or "utf-8"
            chunks.append(payload.decode(charset, errors="replace"))

    walk_part(msg)
    return "\n".join(chunks)


def snippet(text, size=220):
    squashed = " ".join((text or "").split())
    return squashed[:size]


def cmd_check_replies(args):
    load_config()
    conn = connect()
    init_db(conn)
    mailboxes = conn.execute("SELECT * FROM mailboxes WHERE enabled=1").fetchall()
    if not mailboxes:
        print("check-replies: no enabled mailboxes registered")
        return
    contacts = {
        r["email"]: r
        for r in conn.execute("SELECT * FROM contacts").fetchall()
    }
    since = (local_date() - dt.timedelta(days=args.since_days)).strftime("%d-%b-%Y")
    total_replies = total_bounces = total_seen = 0
    for mb in mailboxes:
        try:
            password = vault_secret(mb["vault_key"])
            imap = imaplib.IMAP4_SSL(mb["imap_host"], 993)
            imap.login(mb["address"], password)
            del password
            imap.select("INBOX", readonly=True)
            criteria = ["SINCE", since]
            if args.unseen:
                criteria = ["UNSEEN"]
            typ, data = imap.uid("search", None, *criteria)
            if typ != "OK":
                print(f"{mb['address']}: IMAP search failed")
                imap.close()
                imap.logout()
                continue
            uids = data[0].split()
            print(f"{mb['address']}: scanning {len(uids)} message(s)")
            for uid in uids:
                uid_s = uid.decode() if isinstance(uid, bytes) else str(uid)
                typ, fetched = imap.uid("fetch", uid, "(BODY.PEEK[])")
                if typ != "OK":
                    continue
                raw = message_bytes(fetched)
                if not raw:
                    continue
                msg = email.message_from_bytes(raw)
                subject = decode_mime(msg.get("Subject"))
                from_addr = clean_email(email.utils.parseaddr(msg.get("From", ""))[1])
                text = plain_text(msg)
                body_plus_subject = subject + "\n" + text
                kind = None
                contact = None
                if BOUNCE_RE.search(from_addr) or BOUNCE_RE.search(subject):
                    # Bounces come from the daemon, so find the original lead address in the body.
                    for candidate in contacts:
                        if candidate in body_plus_subject.lower():
                            contact = contacts[candidate]
                            break
                    kind = "bounce" if contact else None
                elif from_addr in contacts:
                    contact = contacts[from_addr]
                    kind = "reply"
                if not kind or not contact:
                    continue
                ts = now()
                try:
                    conn.execute(
                        """INSERT INTO replies(mailbox,imap_uid,message_id,contact_email,from_email,subject,snippet,ts,kind)
                           VALUES(?,?,?,?,?,?,?,?,?)""",
                        (mb["address"], uid_s, msg.get("Message-ID", ""), contact["email"], from_addr, subject, snippet(text), ts, kind),
                    )
                except sqlite3.IntegrityError:
                    continue
                total_seen += 1
                if kind == "reply":
                    if not contact["replied_at"]:
                        conn.execute(
                            """UPDATE contacts SET replied_at=?, status=CASE WHEN status NOT IN ('qualified','opt-out','bounced') THEN 'replied' ELSE status END, updated_at=? WHERE email=?""",
                            (ts, ts, contact["email"]),
                        )
                    total_replies += 1
                    print(f"REPLY {contact['email']} — {subject}: {snippet(text, 160)}")
                else:
                    conn.execute(
                        "UPDATE contacts SET bounced=1,status='bounced',updated_at=? WHERE email=?",
                        (ts, contact["email"]),
                    )
                    total_bounces += 1
                    print(f"BOUNCE {contact['email']} — {subject}: {snippet(text, 160)}")
                conn.commit()
            imap.close()
            imap.logout()
        except Exception as e:
            print(f"{mb['address']}: ERROR {e}")
    print(f"check-replies complete: {total_replies} new reply digest(s), {total_bounces} bounce(s), {total_seen} matched message(s)")


def cmd_status(args):
    load_config()
    conn = connect()
    init_db(conn)
    print("Outreach funnel by segment")
    for seg in SEGMENTS:
        print(f"\n{seg}:")
        statuses = ["new", "contacted", "replied", "qualified", "opt-out", "bounced"]
        for st in statuses:
            row = conn.execute("SELECT COUNT(*) c FROM contacts WHERE segment=? AND status=?", (seg, st)).fetchone()
            print(f"  {st:10s} {row['c']}")
        other = conn.execute(
            "SELECT status,COUNT(*) c FROM contacts WHERE segment=? AND status NOT IN (%s) GROUP BY status" % ",".join("?" for _ in statuses),
            (seg, *statuses),
        ).fetchall()
        for r in other:
            print(f"  {r['status']:10s} {r['c']}")
        complete = conn.execute(
            "SELECT COUNT(*) c FROM contacts WHERE segment=? AND current_touch=4", (seg,)
        ).fetchone()["c"]
        print(f"  sequence-complete (touch4 sent): {complete}")
        print("  sends by touch:")
        for touch in range(1, 5):
            row = conn.execute(
                """SELECT COUNT(*) c,COUNT(DISTINCT contact_email) d FROM sends s JOIN contacts ct ON ct.email=s.contact_email
                   WHERE ct.segment=? AND s.touch=? AND s.status='sent'""",
                (seg, touch),
            ).fetchone()
            print(f"    touch{touch}: {row['c']} send(s), {row['d']} contact(s)")
    print("\nMailboxes:")
    for mb in conn.execute("SELECT * FROM mailboxes ORDER BY address").fetchall():
        print(
            f"  {mb['address']} cap={mb['daily_cap']} enabled={bool(mb['enabled'])} sent_today={sent_today_count(conn, mb['address'])} vault_key={mb['vault_key']}"
        )
    conn.close()


def cmd_opt_out(args):
    conn = connect()
    init_db(conn)
    addr = clean_email(args.email)
    ts = now()
    conn.execute(
        "INSERT INTO suppressions(email,ts,reason) VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET ts=excluded.ts,reason=excluded.reason",
        (addr, ts, "manual opt-out"),
    )
    exists = conn.execute("SELECT email FROM contacts WHERE email=?", (addr,)).fetchone()
    if exists:
        conn.execute(
            "UPDATE contacts SET opt_out=1,status='opt-out',updated_at=? WHERE email=?",
            (ts, addr),
        )
    conn.commit()
    try:
        central_add_suppression(addr, "outreach-engine", "manual opt-out")
    except Exception as e:
        conn.close()
        raise SystemExit(f"local opt-out recorded but CENTRAL sync failed — retry before any send: {e}")
    print(f"opt-out permanent suppression recorded locally + centrally: {addr}" + (" (existing contact updated)" if exists else " (pre-suppressed for future imports)"))
    conn.close()


def cmd_add_mailbox(args):
    conn = connect()
    init_db(conn)
    addr = clean_email(args.address)
    if not EMAIL_RE.match(addr):
        raise SystemExit(f"not a valid email address: {addr}")
    if not VAULT_KEY_RE.match(args.vault_key):
        raise SystemExit("vault key may contain only letters, numbers, @, dot, underscore, dash")
    conn.execute(
        """INSERT INTO mailboxes(address,vault_key,daily_cap,sender_first_name,smtp_host,imap_host,enabled,created_at)
           VALUES(?,?,?,?,?,?,1,?)
           ON CONFLICT(address) DO UPDATE SET vault_key=excluded.vault_key,daily_cap=excluded.daily_cap,
             sender_first_name=excluded.sender_first_name,smtp_host=excluded.smtp_host,imap_host=excluded.imap_host,enabled=1""",
        (addr, args.vault_key, args.daily_cap, args.sender_first_name, args.smtp_host, args.imap_host, now()),
    )
    conn.commit()
    print(f"mailbox registered: {addr} cap={args.daily_cap} vault_key={args.vault_key} (secret remains only in vault)")
    conn.close()


def find_in_csvs(email_addr):
    sources = [
        ("fleet", DATA_DIR / "carrier-wave2-final.csv"),
        ("realtor", DATA_DIR / "realtor-wave1-final.csv"),
    ]
    for seg, path in sources:
        if not path.exists():
            continue
        with path.open(newline="", encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                e, fields = normalize_lead(row, seg)
                if e == email_addr:
                    return seg, fields
    return None, {}


def load_batch_messages():
    out = {}
    for path in sorted(ROOT.glob("batch-*.json")):
        try:
            batch = json.loads(path.read_text())
            batch.pop("smtp_pass", None)  # legacy artifact only; never used by this engine
        except Exception:
            continue
        for msg in batch.get("messages", []):
            addr = clean_email(msg.get("to"))
            if addr:
                out[addr] = (path.name, msg)
    return out


def insert_legacy_send(conn, contact, rec, mailbox):
    ts = float(rec.get("ts") or now())
    touch = int(rec.get("touch") or 1)
    status = rec.get("status") or "sent"
    existing = conn.execute(
        "SELECT id FROM sends WHERE contact_email=? AND touch=? AND abs(ts-?)<0.001 AND status=?",
        (contact["email"], touch, ts, status),
    ).fetchone()
    if existing:
        return False
    if status == "sent":
        already_successful = conn.execute(
            "SELECT id FROM sends WHERE contact_email=? AND touch=? AND status='sent'",
            (contact["email"], touch),
        ).fetchone()
        if already_successful:
            return False
    conn.execute(
        """INSERT INTO sends(contact_email,touch,ts,status,mailbox,subject,error,batch,message_id)
           VALUES(?,?,?,?,?,?,?,?,?)""",
        (contact["email"], touch, ts, status, mailbox, rec.get("subject"), rec.get("error"), rec.get("batch"), rec.get("message_id")),
    )
    if status == "sent":
        conn.execute(
            """UPDATE contacts SET current_touch=MAX(current_touch,?), last_sent_at=MAX(COALESCE(last_sent_at,0),?),
                 status=CASE WHEN status IN ('new','in-flight') THEN 'contacted' ELSE status END, sender=COALESCE(sender,?), updated_at=?
               WHERE email=?""",
            (touch, ts, mailbox, now(), contact["email"]),
        )
    return True


def cmd_migrate_legacy(args):
    load_config()
    conn = connect()
    init_db(conn)
    batch_messages = load_batch_messages()
    contacts_seen = set()
    send_rows = failed_rows = state_rows = batch_contacts = 0
    default_mailbox = "rideprimetransit@gmail.com"
    if LOG_PATH.exists():
        for line in LOG_PATH.read_text().splitlines():
            if not line.strip():
                continue
            try:
                rec = json.loads(line)
            except json.JSONDecodeError:
                continue
            addr = clean_email(rec.get("to"))
            if not addr:
                continue
            batch_name, msg = batch_messages.get(addr, (rec.get("batch") or "legacy", {}))
            segment = rec.get("segment") or msg.get("segment") or "fleet"
            _, fields = find_in_csvs(addr)
            if not fields:
                fields = {
                    "email": addr,
                    "company": msg.get("lead_company", ""),
                    "name": msg.get("lead_name", ""),
                    "first_name": (msg.get("lead_name", "").split() or [""])[0],
                    "legacy_only": True,
                }
            mailbox = msg.get("from_addr") or default_mailbox
            upsert_contact(conn, addr, segment, fields, sender=mailbox)
            contact = conn.execute("SELECT * FROM contacts WHERE email=?", (addr,)).fetchone()
            contacts_seen.add(addr)
            if insert_legacy_send(conn, contact, rec, mailbox):
                if rec.get("status") == "sent":
                    send_rows += 1
                else:
                    failed_rows += 1
    if STATE_PATH.exists():
        state = json.loads(STATE_PATH.read_text())
        for addr, st in state.items():
            addr = clean_email(addr)
            if not addr:
                continue
            batch_name, msg = batch_messages.get(addr, ("contact-state-migration", {}))
            segment = st.get("segment") or msg.get("segment") or "fleet"
            _, fields = find_in_csvs(addr)
            if not fields:
                fields = {"email": addr, "company": msg.get("lead_company", ""), "legacy_only": True}
            mailbox = msg.get("from_addr") or default_mailbox
            upsert_contact(conn, addr, segment, fields, sender=mailbox)
            contact = conn.execute("SELECT * FROM contacts WHERE email=?", (addr,)).fetchone()
            contacts_seen.add(addr)
            pseudo = {
                "ts": st.get("last_sent"), "touch": st.get("last_touch", 1), "status": "sent",
                "batch": "contact-state-migration", "segment": segment,
            }
            if insert_legacy_send(conn, contact, pseudo, mailbox):
                state_rows += 1
    # Do not fabricate sends for armed-but-unlogged batch rows. Importing them as in-flight
    # prevents the rotation engine from double-emailing a batch that is being sent by the
    # legacy script; once send-log records exist, re-running migration advances them.
    for addr, (batch_name, msg) in batch_messages.items():
        if addr in contacts_seen or not batch_name.endswith(".armed.json"):
            continue
        segment = msg.get("segment") or "fleet"
        _, fields = find_in_csvs(addr)
        if not fields:
            fields = {"email": addr, "company": msg.get("lead_company", ""), "name": msg.get("lead_name", ""), "legacy_only": True}
        mailbox = msg.get("from_addr") or default_mailbox
        if upsert_contact(conn, addr, segment, fields, sender=mailbox, status="in-flight"):
            batch_contacts += 1
    conn.commit()
    print(
        f"migrate-legacy: {send_rows} legacy sent rows, {failed_rows} failed rows, {state_rows} contact-state rows imported; "
        f"{len(contacts_seen)} historically emailed contacts; {batch_contacts} armed/unlogged contacts held in-flight"
    )
    conn.close()


def synthetic_contact(segment):
    samples = {
        "fleet": {"email": "sample-fleet@example.com", "company": "Example Carriers LLC", "city": "Houston", "fleet_size": "22", "first_name": "Sam"},
        "realtor": {"email": "sample-realtor@example.com", "first_name": "Alex", "city": "Orlando", "brokerage": "Example Realty"},
        "dealer": {"email": "sample-dealer@example.com", "company": "Example Auto Sales", "city": "Atlanta"},
        "provider": {"email": "sample-provider@example.com", "company": "Example Debt Relief LLC", "first_name": "Pat", "city": "Phoenix"},
    }
    return {"email": samples[segment]["email"], "segment": segment, "merge_fields": samples[segment]}


def sample_contact(conn, segment):
    row = conn.execute(
        "SELECT * FROM contacts WHERE segment=? ORDER BY created_at LIMIT 1", (segment,)
    ).fetchone()
    return row or synthetic_contact(segment)


def cmd_render_samples(args):
    cfg = load_config()
    conn = connect()
    init_db(conn)
    chunks = []
    for seg in SEGMENTS:
        contact = sample_contact(conn, seg)
        for touch in range(1, 5):
            try:
                subject, body = render_template(conn, cfg, contact, touch)
                chunks.append(f"===== {seg} touch{touch} sample for {contact['email']} =====\nSubject: {subject}\n\n{body}")
            except Exception as e:
                chunks.append(f"===== {seg} touch{touch} sample for {contact['email']} =====\nRENDER ERROR: {e}")
    output = "\n".join(chunks)
    if args.out:
        Path(args.out).write_text(output, encoding="utf-8")
        print(f"wrote {args.out}")
    else:
        print(output)
    conn.close()


def cmd_integrity(args):
    conn = connect()
    init_db(conn)
    print("integrity_check: " + conn.execute("PRAGMA integrity_check").fetchone()[0])
    for table in ["mailboxes", "contacts", "sends", "templates", "suppressions", "replies"]:
        print(f"{table}: " + str(conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]))
    conn.close()


def build_parser():
    p = argparse.ArgumentParser(description="Outreach rotation engine (sqlite/stdlib)")
    sub = p.add_subparsers(dest="cmd", required=True)

    x = sub.add_parser("import-leads", help="import a CSV of leads")
    x.add_argument("csv")
    x.add_argument("--segment", required=True, choices=SEGMENTS)
    x.add_argument("--sender", required=True)
    x.set_defaults(fn=cmd_import_leads)

    x = sub.add_parser("plan", help="print today's rotation plan")
    x.add_argument("--limit", type=int, default=200)
    x.set_defaults(fn=cmd_plan)

    x = sub.add_parser("send", help="execute today's plan; safe preview unless --yes")
    x.add_argument("--yes", action="store_true", help="actually send after printing recipients")
    x.add_argument("--dry-run", action="store_true", help="force safe preview even if --yes is present")
    x.set_defaults(fn=cmd_send)

    x = sub.add_parser("check-replies", help="IMAP scan sender inboxes for replies/bounces")
    x.add_argument("--since-days", type=int, default=14)
    x.add_argument("--unseen", action="store_true", help="scan only unseen messages instead of SINCE window")
    x.set_defaults(fn=cmd_check_replies)

    x = sub.add_parser("status", help="print funnel and per-touch counts")
    x.set_defaults(fn=cmd_status)

    x = sub.add_parser("opt-out", help="permanently suppress an email")
    x.add_argument("email")
    x.set_defaults(fn=cmd_opt_out)

    x = sub.add_parser("add-mailbox", help="register a sender mailbox; secret stays in vault")
    x.add_argument("address")
    x.add_argument("--vault-key", required=True)
    x.add_argument("--daily-cap", type=int, default=25)
    x.add_argument("--sender-first-name", default=None)
    x.add_argument("--smtp-host", default="smtp.gmail.com")
    x.add_argument("--imap-host", default="imap.gmail.com")
    x.set_defaults(fn=cmd_add_mailbox)

    x = sub.add_parser("migrate-legacy", help="import send-log/contact-state/batch JSON history")
    x.set_defaults(fn=cmd_migrate_legacy)

    x = sub.add_parser("render-samples", help="render one sample per segment/touch")
    x.add_argument("--out")
    x.set_defaults(fn=cmd_render_samples)

    x = sub.add_parser("integrity", help="sqlite integrity check and table counts")
    x.set_defaults(fn=cmd_integrity)
    return p


def main(argv=None):
    args = build_parser().parse_args(argv)
    try:
        args.fn(args)
    except KeyboardInterrupt:
        raise SystemExit("interrupted")
    except sqlite3.Error as e:
        raise SystemExit(f"sqlite error: {e}")


if __name__ == "__main__":
    main()
