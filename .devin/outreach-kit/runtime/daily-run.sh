#!/bin/bash
# Outreach engine daily runner — executes the rotation: triage replies, then send due touches.
# Invoked via ~/bin/deploy-runner (external-volume TCC workaround). Logs to /tmp/outreach-engine.log
cd /Volumes/Os_Sites/Settle/.devin/outreach-kit/runtime || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin"
echo "=== $(date -u +%Y-%m-%dT%H:%M:%SZ) daily run ==="
python3 engine.py check-replies 2>&1 | tail -5
python3 engine.py send --yes 2>&1 | tail -15
python3 engine.py status 2>&1 | tail -10
