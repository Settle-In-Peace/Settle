/**
 * Specialty consumer reporting agencies — reference data.
 *
 * These are FCRA-regulated consumer reporting agencies separate from the
 * big-3 credit bureaus. Contact/freeze/dispute details are compiled from
 * each agency's published consumer documentation and the CFPB consumer
 * reporting companies list. Addresses must be re-verified periodically —
 * agencies occasionally move their consumer relations mailboxes.
 */

export interface SpecialtyBureauDef {
  key: string;
  name: string;
  whatTheyTrack: string;
  whyItMatters: string;
  freeze: {
    phone?: string;
    online?: string;
    mailName: string;
    mailStreet: string;
    mailCityStateZip: string;
    note: string;
  };
  disclosure: {
    phone?: string;
    online?: string;
    note: string;
  };
  dispute: {
    mailName: string;
    mailStreet: string;
    mailCityStateZip: string;
    online?: string;
    note: string;
  };
}

export const SPECIALTY_BUREAUS: SpecialtyBureauDef[] = [
  {
    key: 'lexisnexis',
    name: 'LexisNexis Risk Solutions',
    whatTheyTrack:
      'Public records, identity attributes, insurance claims history (C.L.U.E.), alternative credit data, and the data formerly held by SageStream. Lenders, insurers, landlords, and debt collectors use it for identity verification and underwriting.',
    whyItMatters:
      'Errors here can surface in background checks, insurance quotes, and identity verification — and collectors use LexisNexis data when responding to disputes. Many consumers freeze it so inaccurate third-party data cannot be cross-matched against them.',
    freeze: {
      phone: '800-456-1244',
      mailName: 'LexisNexis Risk Solutions Consumer Center',
      mailStreet: 'P.O. Box 105108',
      mailCityStateZip: 'Atlanta, GA 30348-5108',
      note: 'Freeze requests can be made by phone or mail. Online freeze requires creating an account on the LexisNexis consumer portal.',
    },
    disclosure: {
      phone: '866-897-8126',
      online: 'https://consumer.risk.lexisnexis.com',
      note: 'You can request a free copy of your LexisNexis consumer disclosure report once every 12 months under the FCRA.',
    },
    dispute: {
      mailName: 'LexisNexis Risk Solutions Consumer Center',
      mailStreet: 'P.O. Box 105108',
      mailCityStateZip: 'Atlanta, GA 30348-5108',
      online: 'https://consumer.risk.lexisnexis.com',
      note: 'Disputes can be filed online or by mail. Mail disputes create a paper trail — include copies (never originals) of supporting documents.',
    },
  },
  {
    key: 'chexsystems',
    name: 'ChexSystems',
    whatTheyTrack:
      'Deposit account history — bounced checks, unpaid overdrafts, involuntary account closures, and account-opening inquiries. Roughly 80% of banks and credit unions use it when screening new checking or savings accounts.',
    whyItMatters:
      'A negative ChexSystems record is the most common reason consumers are denied a basic bank account. Errors or stale entries (older than 5 years) can be disputed.',
    freeze: {
      phone: '800-428-9623',
      online: 'https://www.chexsystems.com/web/chexsystems/consumerdebit/page/securityfreeze/placefreeze/',
      mailName: 'Chex Systems, Inc.',
      mailStreet: 'Attn: Consumer Relations, 7805 Hudson Road, Suite 100',
      mailCityStateZip: 'Woodbury, MN 55125',
      note: 'Freeze available online, by phone, or by mail.',
    },
    disclosure: {
      phone: '800-428-9623',
      online: 'https://www.chexsystems.com/web/chexsystems/consumerdebit/page/home/',
      note: 'Free consumer disclosure report once every 12 months under the FCRA — request it before disputing so you know exactly what is on file.',
    },
    dispute: {
      mailName: 'Chex Systems, Inc.',
      mailStreet: 'Attn: Consumer Relations, 7805 Hudson Road, Suite 100',
      mailCityStateZip: 'Woodbury, MN 55125',
      online: 'https://www.chexsystems.com/web/chexsystems/consumerdebit/page/disputeinformation/',
      note: 'Disputes can be filed online, by phone, or by mail. Mailed disputes with documentation create the strongest paper trail.',
    },
  },
  {
    key: 'innovis',
    name: 'Innovis',
    whatTheyTrack:
      'Credit-header style identity data and account information used for pre-screened offers, identity verification, and skip-tracing. Some furnishers report account data to Innovis that never appears on the big-3 files.',
    whyItMatters:
      'Innovis data feeds identity verification and pre-screening. Freezing it is a common companion step when freezing LexisNexis — it limits the cross-referencing available during furnisher verification.',
    freeze: {
      phone: '800-540-2505',
      online: 'https://www.innovis.com/securityFreeze/index',
      mailName: 'Innovis Consumer Services',
      mailStreet: 'P.O. Box 1689',
      mailCityStateZip: 'Pittsburgh, PA 15230-1689',
      note: 'Freeze available online, by phone, or by mail.',
    },
    disclosure: {
      phone: '800-540-2505',
      online: 'https://www.innovis.com/personal/creditReport',
      note: 'Free report once every 12 months under the FCRA.',
    },
    dispute: {
      mailName: 'Innovis Consumer Services',
      mailStreet: 'P.O. Box 1689',
      mailCityStateZip: 'Pittsburgh, PA 15230-1689',
      online: 'https://www.innovis.com/personal/dispute',
      note: 'Disputes can be filed online or by mail.',
    },
  },
  {
    key: 'sagestream',
    name: 'SageStream (LexisNexis)',
    whatTheyTrack:
      'Alternative credit data — now operated as part of LexisNexis Risk Solutions. Historically used by lenders for thin-file and subprime underwriting.',
    whyItMatters:
      'SageStream files still exist within LexisNexis. When freezing or disputing, address both — the LexisNexis freeze does not automatically cover legacy SageStream data in all cases.',
    freeze: {
      phone: '800-456-1244',
      mailName: 'SageStream, LLC Consumer Office',
      mailStreet: 'P.O. Box 105793',
      mailCityStateZip: 'Atlanta, GA 30348',
      note: 'Freeze requests go through the LexisNexis consumer center.',
    },
    disclosure: {
      phone: '866-897-8126',
      note: 'Request through the LexisNexis consumer disclosure process — SageStream data is included.',
    },
    dispute: {
      mailName: 'SageStream, LLC Consumer Office',
      mailStreet: 'P.O. Box 105793',
      mailCityStateZip: 'Atlanta, GA 30348',
      note: 'Dispute by mail for a paper trail.',
    },
  },
  {
    key: 'corelogic',
    name: 'CoreLogic',
    whatTheyTrack:
      'Rental payment history, tenant screening data, eviction records, and property/transaction data used in mortgage and tenant screening.',
    whyItMatters:
      'Errors in CoreLogic tenant files cause rental denials; mortgage servicers also pull CoreLogic data. Eviction-record errors are common and disputable.',
    freeze: {
      phone: '877-532-8778',
      mailName: 'CoreLogic Credco, LLC',
      mailStreet: 'Attn: Consumer Relations, P.O. Box 105124',
      mailCityStateZip: 'Atlanta, GA 30348-5124',
      note: 'Contact CoreLogic consumer relations for freeze options on tenant/screening files.',
    },
    disclosure: {
      phone: '877-532-8778',
      note: 'Free copy of your file once every 12 months under the FCRA.',
    },
    dispute: {
      mailName: 'CoreLogic Credco, LLC',
      mailStreet: 'Attn: Consumer Relations, P.O. Box 105124',
      mailCityStateZip: 'Atlanta, GA 30348-5124',
      note: 'Dispute by mail with supporting documents.',
    },
  },
];

export function bureauByKey(key: string): SpecialtyBureauDef | undefined {
  return SPECIALTY_BUREAUS.find((b) => b.key === key);
}
