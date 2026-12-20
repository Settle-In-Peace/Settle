#!/usr/bin/env python3
"""Outreach batch sender — plain-text cold email via Gmail SMTP app passwords.
Usage: python3 send-batch.py --batch batch-001.json [--dry-run]
Every send logged to send-log.jsonl. Never sends to opt-out/bounced contacts (checked against tracker state file).
"""
import json, smtplib, sys, time, argparse, os, re
from email.mime.text import MIMEText
from pathlib import Path

from engine import central_suppressed, leadops_unsubscribe_url

RUNTIME = Path(__file__).parent
LOG = RUNTIME / "send-log.jsonl"
STATE = RUNTIME / "contact-state.json"

def load_state():
    return json.loads(STATE.read_text()) if STATE.exists() else {}

def save_state(s):
    STATE.write_text(json.dumps(s, indent=1))

def compliant_body(msg):
    body = msg["body"]
    if "leadops-capture.rideprimetransit.workers.dev/unsubscribe?" in body:
        return body
    lane = f"engine-{msg.get('segment') or 'legacy'}"
    line = "Unsubscribe (one click, removal is immediate): " + leadops_unsubscribe_url(msg["to"], lane)
    updated = re.sub(r'(?m)^Not (?:interested|relevant)\?[^\n]*$', line, body)
    if updated == body:
        updated = body.rstrip() + "\n" + line
    return updated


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
    try:
        centrally_suppressed = central_suppressed([m.get("to") for m in batch["messages"]])
    except Exception as e:
        raise SystemExit(f"central suppression check failed — refusing even dry-run: {e}")
    if centrally_suppressed:
        print("central suppression blocked: " + ", ".join(sorted(centrally_suppressed)))
    sent, skipped, failed = 0, 0, 0
    for msg in batch["messages"]:
        to = msg["to"]
        st = state.get(to, {})
        if st.get("opt_out") or st.get("bounced") or to.lower() in centrally_suppressed:
            why = 'central-suppressed' if to.lower() in centrally_suppressed else ('opt-out' if st.get('opt_out') else 'bounced')
            print(f"SKIP {to} ({why})")
            skipped += 1
            continue
        msg = dict(msg)
        msg["body"] = compliant_body(msg)
        entry = {"ts": time.time(), "to": to, "touch": msg.get("touch", 1), "segment": msg.get("segment"), "batch": args.batch}
        if args.dry_run:
            print(f"DRY {to} subj={msg['subject']!r}")
            entry["status"] = "dry"
            sent += 1
        else:
            try:
                fresh = central_suppressed([to])
                if fresh:
                    print(f"SKIP {to} (central-suppressed)")
                    entry["status"] = "skipped-central-suppressed"
                    skipped += 1
                    with LOG.open("a") as f:
                        f.write(json.dumps(entry) + "\n")
                    continue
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
