import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SPECIALTY_BUREAUS, bureauByKey } from './specialty-bureaus.catalog';
import { UserSpecialtyBureau } from './entities/user-specialty-bureau.entity';

export interface DisputeItemInput {
  description: string;
  reason: string;
}

export interface SenderInfo {
  fullName: string;
  street: string;
  cityStateZip: string;
  ssnLast4?: string;
  dob?: string;
}

@Injectable()
export class SpecialtyBureausService {
  constructor(
    @InjectRepository(UserSpecialtyBureau)
    private readonly repo: Repository<UserSpecialtyBureau>,
  ) {}

  async catalog(userId: string) {
    const rows = await this.repo.find({ where: { userId } });
    const byBureau = new Map(rows.map((r) => [r.bureau, r]));
    return SPECIALTY_BUREAUS.map((def) => {
      const state = byBureau.get(def.key);
      return {
        ...def,
        status: {
          frozen: state?.frozen ?? false,
          disclosureRequestedAt: state?.disclosureRequestedAt ?? null,
          disclosureReceivedAt: state?.disclosureReceivedAt ?? null,
          disputeSentAt: state?.disputeSentAt ?? null,
          notes: state?.notes ?? null,
        },
      };
    });
  }

  async updateStatus(
    userId: string,
    bureau: string,
    patch: Partial<Pick<UserSpecialtyBureau, 'frozen' | 'notes'>> & {
      disclosureRequested?: boolean;
      disclosureReceived?: boolean;
      disputeSent?: boolean;
    },
  ) {
    const def = bureauByKey(bureau);
    if (!def) throw new NotFoundException('Unknown specialty bureau');
    let row = await this.repo.findOne({ where: { userId, bureau } });
    if (!row) {
      row = this.repo.create({ userId, bureau });
    }
    if (typeof patch.frozen === 'boolean') row.frozen = patch.frozen;
    if (typeof patch.notes === 'string') row.notes = patch.notes.slice(0, 500);
    if (patch.disclosureRequested) row.disclosureRequestedAt = new Date();
    if (patch.disclosureReceived) row.disclosureReceivedAt = new Date();
    if (patch.disputeSent) row.disputeSentAt = new Date();
    return this.repo.save(row);
  }

  /** FCRA §611 dispute letter body — plain text, user reviews before sending. */
  buildDisputeLetter(bureau: string, sender: SenderInfo, items: DisputeItemInput[]): { recipientLines: string[]; body: string } {
    const def = bureauByKey(bureau);
    if (!def) throw new NotFoundException('Unknown specialty bureau');
    const recipientLines = [def.dispute.mailName, def.dispute.mailStreet, def.dispute.mailCityStateZip];
    const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const itemBlocks = items
      .map((it, i) => `Item ${i + 1}: ${it.description}\nReason this item is inaccurate: ${it.reason}`)
      .join('\n\n');
    const idLines = [
      sender.ssnLast4 ? `SSN (last 4): ${sender.ssnLast4}` : null,
      sender.dob ? `Date of birth: ${sender.dob}` : null,
    ].filter(Boolean).join('\n');
    const body = `${sender.fullName}
${sender.street}
${sender.cityStateZip}

${today}

${recipientLines.join('\n')}

Re: Dispute of inaccurate information under FCRA Section 611

To whom it may concern:

I am writing to dispute inaccurate information in my consumer file maintained by your agency. Under the Fair Credit Reporting Act, 15 U.S.C. § 1681i, you are required to conduct a reasonable reinvestigation of the items listed below and delete or correct any information that cannot be verified as accurate.

The following items are inaccurate:

${itemBlocks}

${idLines ? `For identification purposes:\n${idLines}\n\n` : ''}Please reinvestigate these matters and delete or correct the inaccurate information. Under the FCRA, your reinvestigation must be completed within 30 days of receiving this dispute. Please also send me an updated copy of my consumer file showing the results of your reinvestigation.

Enclosed: copy of government-issued identification, copy of proof of current address.

Sincerely,

${sender.fullName}`;
    return { recipientLines, body };
  }

  /** FCRA §612 file-disclosure request letter. */
  buildDisclosureLetter(bureau: string, sender: SenderInfo): { recipientLines: string[]; body: string } {
    const def = bureauByKey(bureau);
    if (!def) throw new NotFoundException('Unknown specialty bureau');
    const recipientLines = [def.dispute.mailName, def.dispute.mailStreet, def.dispute.mailCityStateZip];
    const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const idLines = [
      sender.ssnLast4 ? `SSN (last 4): ${sender.ssnLast4}` : null,
      sender.dob ? `Date of birth: ${sender.dob}` : null,
    ].filter(Boolean).join('\n');
    const body = `${sender.fullName}
${sender.street}
${sender.cityStateZip}

${today}

${recipientLines.join('\n')}

Re: Request for consumer file disclosure under FCRA Section 612

To whom it may concern:

I am requesting a copy of my consumer file maintained by your agency. Under the Fair Credit Reporting Act, I am entitled to one free copy of my consumer report from your agency every 12 months.

${idLines ? `For identification purposes:\n${idLines}\n\n` : ''}Please mail my consumer disclosure report to the address above.

Enclosed: copy of government-issued identification, copy of proof of current address.

Sincerely,

${sender.fullName}`;
    return { recipientLines, body };
  }
}
