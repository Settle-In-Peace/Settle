#!/usr/bin/env python3
"""Outreach batch sender — plain-text cold email via Gmail SMTP app passwords.
Usage: python3 send-batch.py --batch batch-001.json [--dry-run]
Every send logged to send-log.jsonl. Never sends to opt-out/bounced contacts (checked against tracker state file).
"""
import json, smtplib, sys, time, argparse, os
from email.mime.text import MIMEText
from pathlib import Path

RUNTIME = Path(__file__).parent
LOG = RUNTIME / "send-log.jsonl"
STATE = RUNTIME / "contact-state.json"

def load_state():
    return json.loads(STATE.read_text()) if STATE.exists() else {}

def save_state(s):
    STATE.write_text(json.dumps(s, indent=1))

def send_one(smtp_host, smtp_user, smtp_pass, msg):
    m = MIMEText(msg["body"], "plain", "utf-8")
    m["Subject"] = msg["subject"]
    m["From"] = msg["from_addr"]
    m["To"] = msg["to"]
    m["Reply-To"] = msg.get("reply_to", msg["from_addr"])
    with smtplib.SMTP_SSL(smtp_host, 465, timeout=30) as s:
        s.login(smtp_user, smtp_pass)
        s.sendmail(msg["from_addr"], [msg["to"]], m.as_string())

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--batch", required=True)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    batch = json.loads((RUNTIME / args.batch).read_text())
    state = load_state()
    sent, skipped, failed = 0, 0, 0
    for msg in batch["messages"]:
        to = msg["to"]
        st = state.get(to, {})
        if st.get("opt_out") or st.get("bounced"):
            print(f"SKIP {to} ({'opt-out' if st.get('opt_out') else 'bounced'})")
            skipped += 1
            continue
        entry = {"ts": time.time(), "to": to, "touch": msg.get("touch", 1), "segment": msg.get("segment"), "batch": args.batch}
        if args.dry_run:
            print(f"DRY {to} subj={msg['subject']!r}")
            entry["status"] = "dry"
            sent += 1
        else:
            try:
                send_one("smtp.gmail.com", batch["smtp_user"], batch["smtp_pass"], msg)
                print(f"SENT {to}")
                entry["status"] = "sent"
                state.setdefault(to, {}).update({"last_touch": msg.get("touch", 1), "last_sent": time.time(), "segment": msg.get("segment")})
                sent += 1
                time.sleep(45)  # pacing — ~1.3/min, human-ish
            except Exception as e:
                print(f"FAIL {to}: {e}")
                entry["status"] = "failed"
                entry["error"] = str(e)[:200]
                failed += 1
        with LOG.open("a") as f:
            f.write(json.dumps(entry) + "\n")
    if not args.dry_run:
        save_state(state)
    print(f"\ndone: {sent} {'would-be-' if args.dry_run else ''}sent, {skipped} skipped, {failed} failed")

if __name__ == "__main__":
    main()
