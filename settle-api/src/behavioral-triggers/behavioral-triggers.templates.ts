import { BehavioralTriggerKind } from '../entities/behavioral-email-log.entity';

const FRONTEND = () =>
  (process.env.FRONTEND_URL || 'https://settleinpeace.com').replace(/\/+$/, '');

const MAILING_ADDRESS = () =>
  process.env.MAILING_ADDRESS || 'Settle In Peace, Inc., 172 W Verdugo Ave, Burbank, CA 91502';

/**
 * CAN-SPAM footer for account-holder behavioral email: physical mailing
 * address (same pattern as the referral milestone + payment-portal email
 * footers) plus the account-notification opt-out path. Registered users
 * control these emails via the emailNotifications account preference.
 */
function footer(): string {
  return `

--
You're receiving this because you have a Settle In Peace account. To turn off
account emails, open Settings in your dashboard: ${FRONTEND()}/dashboard
${MAILING_ADDRESS()}`;
}

export interface BehavioralEmail {
  subject: string;
  text: string;
}

const name = (firstName?: string | null) => firstName?.trim() || 'there';

function stallNudge(firstName?: string | null): BehavioralEmail {
  return {
    subject: 'Did you get stuck? — Settle In Peace',
    text: `Hi ${name(firstName)},

You created your Settle In Peace account a little while ago, but it doesn't
look like your credit report has been imported yet.

Did you get stuck somewhere?

If so, just reply to this email — a real person on the team reads every
response. And if it was simply a busy week, the import takes about two
minutes:

${FRONTEND()}/dashboard/import

That one step is what everything else builds on — the scan, the dispute
letters, all of it free.

The Settle In Peace Team${footer()}`,
  };
}

function reengagement(firstName?: string | null): BehavioralEmail {
  return {
    subject: 'Picking up where you left off — Settle In Peace',
    text: `Hi ${name(firstName)},

It's been a little while since you last checked in, so — a quick note from
the team.

Your credit report is still scanned and waiting. Since you were last here,
the next step most people take is dispute letters: generated free from the
items already in your report, ready to print and mail in minutes. Even one
inaccurate item removed can change what lenders see.

${FRONTEND()}/dashboard/disputes

And if a debt on your report is in collections, the settlement toolkit can
draft a negotiation letter for that instead — same place, same price (free).

Worth two minutes?

The Settle In Peace Team${footer()}`,
  };
}

function milestoneCongrats(firstName?: string | null): BehavioralEmail {
  return {
    subject: 'Your report scan is in — nice work',
    text: `Hi ${name(firstName)},

Your credit report finished scanning. That's the step most people never
take, so genuinely: nice work.

Here's your next step: dispute letters. Anything on your report that looks
wrong — a balance that's off, a date that's wrong, an account that isn't
yours — can be challenged, and we generate the letters free:

${FRONTEND()}/dashboard/disputes

Dealing with a collection account instead? The settlement toolkit drafts a
negotiation letter with your offer terms, also free — you'll see it in your
dashboard.

If anything in the scan looked off, reply and tell us — a real person reads
it.

The Settle In Peace Team${footer()}`,
  };
}

export function behavioralEmail(
  trigger: BehavioralTriggerKind,
  firstName?: string | null,
): BehavioralEmail {
  switch (trigger) {
    case 'stall_nudge':
      return stallNudge(firstName);
    case 'reengagement':
      return reengagement(firstName);
    case 'milestone_congrats':
      return milestoneCongrats(firstName);
  }
}
