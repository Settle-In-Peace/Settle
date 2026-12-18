#!/usr/bin/env python3
"""Build batch-001: 15 fleet (top office-signal/largest) + 10 realtors (brokerage-spread)."""
import csv, json, re
from pathlib import Path

DATA = Path("/Volumes/Os_Sites/Settle/.devin/data")
OUT = Path(__file__).parent
ADDR = "[MAILING ADDRESS]"  # substituted at send time

# ---- FLEET ----
fleet_rows = list(csv.DictReader((DATA/"carrier-wave2-final.csv").open()))
def fleet_key(r):
    role = 1 if r.get("email_type") == "role-mailbox" or re.match(r"^(dispatch|info|office|admin|management)@", r.get("email","")) else 0
    return (role, int(r.get("power_units") or 0))
fleet_rows = [r for r in fleet_rows if r.get("email")]
fleet_rows.sort(key=fleet_key, reverse=True)
fleet_pick = fleet_rows[:15]

def fleet_msg(r):
    company = (r.get("dba_name") or r.get("legal_name") or r["name"]).title()
    city = r.get("city","").title()
    units = r.get("power_units","")
    body = f"""Hi,

Quick question — who handles fleet operations at {company}? Dispatch and scheduling side.

We built software for fleets your size ({units} trucks out of {city}, if I have the right record) that takes the dispatch chaos and IFTA quarterly paperwork off someone's desk, and I want to make sure it lands in front of the right person.

If that's you — is it worth 10 minutes to see it? If it's someone else, a name is all I need.

The Prime Transit Team
{ADDR}
Not interested? Reply "no thanks" and you won't hear from us again."""
    return {"to": r["email"], "subject": f"fleet ops at {company}", "body": body,
            "segment": "fleet", "touch": 1, "lead_company": company}

fleet_batch = {"smtp_user": "rideprimetransit@gmail.com", "smtp_pass": "APP_PASSWORD_HERE",
               "messages": [], "note": "batch-001 fleet touch-1"}
for r in fleet_pick:
    m = fleet_msg(r)
    m["from_addr"] = "rideprimetransit@gmail.com"
    m["reply_to"] = "rideprimetransit@gmail.com"
    fleet_batch["messages"].append(m)
(OUT/"batch-001-fleet.json").write_text(json.dumps(fleet_batch, indent=1))

# ---- REALTORS ----
real_rows = list(csv.DictReader((DATA/"realtor-wave1-final.csv").open()))
seen_brokerages = {}
real_pick = []
for r in real_rows:
    if not r.get("email"):
        continue
    b = r.get("brokerage","")
    # max 2 per brokerage in one batch — concentration guard
    if seen_brokerages.get(b, 0) >= 2:
        continue
    seen_brokerages[b] = seen_brokerages.get(b, 0) + 1
    real_pick.append(r)
    if len(real_pick) >= 10:
        break

def real_msg(r):
    first = r["name"].split()[0]
    city = r.get("city","").title()
    body = f"""Hi {first},

Quick question — how often do you lose a buyer because their credit can't clear?

We built a free platform buyers use to fix their credit profile themselves, and agents in {city} use it to keep those buyers in the pipeline instead of losing them — plus tools on the agent side built for exactly this workflow.

Worth 10 minutes to see if it fits how you work?

The Favestate Team
{ADDR}
Not relevant? Reply "no thanks" and I'll close the file."""
    return {"to": r["email"], "subject": f"your buyers in {city}", "body": body,
            "segment": "realtor", "touch": 1, "lead_name": r["name"]}

real_batch = {"smtp_user": "FAVESTATE_GMAIL_HERE", "smtp_pass": "APP_PASSWORD_HERE",
              "messages": [], "note": "batch-001 realtor touch-1"}
for r in real_pick:
    m = real_msg(r)
    m["from_addr"] = "FAVESTATE_GMAIL_HERE"
    real_batch["messages"].append(m)
(OUT/"batch-001-realtor.json").write_text(json.dumps(real_batch, indent=1))

print(f"fleet: {len(fleet_batch['messages'])} staged")
for m in fleet_batch["messages"][:3]:
    print(f"  {m['to']} — {m['subject']}")
print(f"realtors: {len(real_batch['messages'])} staged, brokerages: {len(seen_brokerages)} distinct")
for m in real_batch["messages"][:3]:
    print(f"  {m['to']} — {m['subject']}")
