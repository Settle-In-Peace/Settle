/**
 * National debt collector / debt buyer reference data for programmatic
 * collector-dispute guide pages.
 *
 * Factual provenance: collector identities, corporate parents, business models
 * and collection specializations are public record — drawn from company
 * disclosures, public regulatory filings (including public CFPB consent
 * orders), and the companies' own published materials. Public enforcement
 * actions are cited only where they are final, public, and documented.
 * This is educational reference content, not legal advice.
 */

export interface CollectorInfo {
  slug: string;
  /** Canonical consumer-facing name as it commonly appears on credit reports. */
  name: string;
  /** Other names/abbreviations consumers see on reports or letters. */
  aliases: string[];
  /** Debt buyers own the accounts they collect; agencies collect on behalf of original creditors; servicers collect for affiliated debt buyers. */
  type: 'debt-buyer' | 'collection-agency' | 'servicer';
  typeLabel: string;
  parent?: string;
  headquarters: string;
  /** Verifiable public description of the debt types they work. */
  collects: string;
  /** Unique prose: who this company is and why it's on a credit report. */
  whoTheyAre: string;
  /** Unique prose: how they typically operate and what consumers report experiencing. */
  howTheyOperate: string;
  /** Unique prose: dispute angles that specifically apply to this collector. */
  disputeAngles: string;
  /** Public enforcement action, only where final and documented. */
  enforcementNote?: {
    summary: string;
    source: string;
  };
  /** Collector-specific FAQ items (in addition to shared rights FAQs). */
  faqs: { q: string; a: string }[];
}

export const COLLECTORS: CollectorInfo[] = [
  {
    slug: 'midland-credit-management',
    name: 'Midland Credit Management',
    aliases: ['MCM', 'Midland Credit'],
    type: 'servicer',
    typeLabel: 'Debt collection servicer (for affiliated debt buyer Midland Funding)',
    parent: 'Encore Capital Group (publicly traded, NASDAQ: ECPG)',
    headquarters: 'San Diego, California',
    collects:
      'Charged-off consumer credit card debt purchased by its affiliate Midland Funding — major bank cards, retail/store cards, and other unsecured revolving accounts.',
    whoTheyAre:
      'Midland Credit Management (MCM) is the consumer-facing collection arm of the Encore Capital Group family. When a bank or card issuer charges off an account and sells it, the buyer is often MCM\u2019s affiliate Midland Funding — and MCM is the company that sends letters, makes calls, and typically appears on your credit report. Encore Capital Group is one of the largest debt buyers in the United States, so MCM is one of the most common collection entries consumers find on their reports.',
    howTheyOperate:
      'MCM contacts consumers by mail and phone to collect on accounts Midland Funding has purchased. Because the underlying debt was bought from another creditor, the entry on your credit report usually shows a balance, an original creditor reference, and an open date that can differ from when you last paid the original lender. MCM is also known for resolving many accounts through payment arrangements, and — through its litigation channel — filing collection lawsuits in state courts when voluntary payment arrangements aren\u2019t reached.',
    disputeAngles:
      'Because MCM collects on purchased debt, the classic dispute points apply with full force: does the balance match what the original creditor charged off (purchased debt sometimes accrues interest or fees after charge-off that the original creditor never assessed)? Is the date of first delinquency reported consistently with the original tradeline — inconsistent dates can affect how long the item may remain? Is the original creditor named correctly? If you never received a validation notice, or requested validation and received only a bare account summary, that\u2019s relevant to whether the item is being reported completely. Compare the MCM entry against the original creditor\u2019s tradeline line by line — balances, dates, and statuses that contradict each other across the two entries are factual inaccuracies you can dispute.',
    faqs: [
      {
        q: 'Why are Midland Credit Management and the original bank both on my credit report?',
        a: 'That\u2019s normal for sold debt: the original creditor\u2019s tradeline shows the charge-off history, and the collector\u2019s tradeline shows the collection account. Both must still be accurate. The two entries should be consistent on key facts like the charge-off balance and the delinquency timeline — contradictions between them are disputable inaccuracies.',
      },
      {
        q: 'Should I pay Midland Credit Management?',
        a: 'That depends on your situation, and this guide can\u2019t tell you what to do. What matters factually: paying a collection does not erase accurate history from your report, though credit scoring models treat paid collections differently than unpaid ones. Before paying anything, verify the debt is yours, the amount is correct, and the account is within the statute of limitations for a lawsuit in your state.',
      },
    ],
  },
  {
    slug: 'midland-funding',
    name: 'Midland Funding',
    aliases: ['Midland Funding LLC'],
    type: 'debt-buyer',
    typeLabel: 'Debt buyer (accounts serviced by affiliate Midland Credit Management)',
    parent: 'Encore Capital Group (publicly traded, NASDAQ: ECPG)',
    headquarters: 'San Diego, California',
    collects:
      'Charged-off consumer credit card accounts purchased in bulk from major card issuers, banks, and retail credit programs.',
    whoTheyAre:
      'Midland Funding is a debt buyer: it purchases portfolios of charged-off credit card debt from banks and card issuers for a fraction of face value. It doesn\u2019t usually contact consumers directly — its affiliate Midland Credit Management services the accounts. But the name "Midland Funding" sometimes appears in court filings (it\u2019s the party that owns the debt and sues) and occasionally in credit reporting or correspondence, which is why consumers search for it.',
    howTheyOperate:
      'As the owner of purchased debt, Midland Funding is the plaintiff in a large volume of collection lawsuits filed in state courts across the country. Industry-wide, a large share of debt-buyer lawsuits end in default judgments because the consumer never responds — which is why consumer advocates universally stress that answering a summons matters, even if you believe you owe nothing. If Midland Funding sues, the case typically hinges on whether it can document the chain of assignment from the original creditor and the accuracy of the balance.',
    disputeAngles:
      'On the credit-reporting side, dispute analysis for a Midland-related entry is the same chain-of-title scrutiny that applies to all purchased debt: the collector must report accurately, and you can demand validation of the debt. Key factual questions: Is the balance the same one the original creditor charged off, or does it include post-charge-off additions? Are dates consistent with the original tradeline? Is the account even yours — purchased debt portfolios occasionally contain errors, and mixed files are a documented problem in the debt-buying industry. If you were sued and the case was dismissed or you were never served properly, but the account is reported as if you lost, that mismatch is disputable.',
    enforcementNote: {
      summary:
        'In 2015 the CFPB entered a public consent order against Encore Capital Group subsidiaries including Midland Funding and Midland Credit Management over debt-collection litigation practices, requiring consumer refunds and practice changes.',
      source: 'CFPB Consent Order, 2015 (public enforcement action)',
    },
    faqs: [
      {
        q: 'Midland Funding sued me — what happens if I ignore it?',
        a: 'Ignoring a lawsuit usually produces a default judgment, which can lead to wage garnishment or bank levies depending on your state. Responding — even a simple written answer asserting the statute of limitations or demanding proof — forces the buyer to prove its case. Consult a licensed attorney in your state; many offer free consultations for collection defense, and legal aid organizations help at no cost if you qualify.',
      },
    ],
  },
  {
    slug: 'portfolio-recovery-associates',
    name: 'Portfolio Recovery Associates',
    aliases: ['PRA', 'Portfolio Recovery'],
    type: 'debt-buyer',
    typeLabel: 'Debt buyer (collects purchased debt directly)',
    parent: 'PRA Group (publicly traded, NASDAQ: PRAA)',
    headquarters: 'Norfolk, Virginia',
    collects:
      'Charged-off consumer debt purchased in bulk: major credit cards, retail cards, auto loan deficiencies, and other unsecured consumer accounts.',
    whoTheyAre:
      'Portfolio Recovery Associates is one of the largest debt buyers in the United States. It purchases charged-off accounts from banks, credit card issuers, auto lenders, and other creditors — often years after the original charge-off — and then collects in its own name. Unlike agency collectors, PRA owns the debt, which means the balance they collect is revenue to them, not a pass-through to a bank.',
    howTheyOperate:
      'PRA contacts consumers by mail and phone and files a substantial volume of collection lawsuits. Because purchased accounts can change hands more than once and data degrades with each sale, accuracy problems — wrong balances, wrong consumers, already-settled accounts — are a recurring theme in consumer complaints about debt buyers generally. PRA reports collection accounts to the credit bureaus, so a typical consumer first discovers the company as an unfamiliar entry on a credit report.',
    disputeAngles:
      'PRA-specific dispute points start with identity and amount: is this account actually yours, and does the balance match what the original creditor charged off? Because PRA accounts are often old, check the date of first delinquency against the original creditor\u2019s tradeline — an incorrect date can wrongly extend how long the item appears on your report, and that\u2019s a factual dispute the bureaus must investigate. Also confirm the account isn\u2019t time-barred under your state\u2019s statute of limitations before making any payment or written acknowledgment, since in some states a payment can restart the litigation clock.',
    enforcementNote: {
      summary:
        'The CFPB entered public consent orders against Portfolio Recovery Associates in 2015, and in 2023 ordered the company to pay more than $24 million in consumer redress and penalties for violations including collecting on unsubstantiated and time-barred debt.',
      source: 'CFPB enforcement actions, 2015 and 2023 (public records)',
    },
    faqs: [
      {
        q: 'Can Portfolio Recovery sue me for an old credit card debt?',
        a: 'They can file suit, but whether they can win depends on your state\u2019s statute of limitations and whether they can prove the debt. Suing or threatening to sue on time-barred debt violates federal law — but the limitation defense only works if you respond and raise it. Never ignore a summons; consult a licensed attorney or legal aid office promptly.',
      },
      {
        q: 'Portfolio Recovery is reporting a debt I already settled — what do I do?',
        a: 'Reporting a settled account as still owed is a factual inaccuracy. Gather your settlement documentation (agreement, payment proof), dispute the item with each bureau reporting it in writing, and state the specific inaccuracy — the bureaus must investigate and the furnisher must correct or delete information it cannot verify as accurate.',
      },
    ],
  },
  {
    slug: 'lvnv-funding',
    name: 'LVNV Funding',
    aliases: ['LVNV', 'LVNV Funding LLC'],
    type: 'debt-buyer',
    typeLabel: 'Debt buyer (accounts serviced by affiliate Resurgent Capital Services)',
    parent: 'Sherman Financial Group (privately held)',
    headquarters: 'Greenville, South Carolina (parent company)',
    collects:
      'Charged-off consumer credit card debt purchased from card issuers and banks, plus other unsecured consumer accounts.',
    whoTheyAre:
      'LVNV Funding is a debt buyer in the Sherman Financial Group family of companies. It purchases charged-off credit card accounts and other consumer debt from original creditors. Like Midland, LVNV doesn\u2019t usually collect directly — accounts are serviced by its affiliate Resurgent Capital Services — so consumers often see either or both names in letters and credit report entries.',
    howTheyOperate:
      'LVNV-owned accounts typically appear on credit reports as collection tradelines, sometimes showing both the LVNV name and a reference to the original creditor. Collection activity — letters, calls, and in some cases lawsuits filed in the debt buyer\u2019s name — is handled through servicers and collection law firms. The accounts are frequently old by the time consumers notice them, because purchased debt often surfaces on reports years after the original charge-off.',
    disputeAngles:
      'The age of LVNV accounts makes date accuracy the central dispute issue. The date of first delinquency controls how long a collection can stay on your report (generally seven years under FCRA §605, measured from that date) — if the LVNV entry shows dates inconsistent with the original creditor\u2019s records, that\u2019s a factual error worth disputing. Balance verification matters too: purchased accounts sometimes accrue interest after charge-off, and whether that interest was properly part of the purchased obligation is a fair factual question. And because Sherman-family accounts are sometimes resold, confirm the entity reporting the debt actually still owns it — duplicate reporting of the same debt by two different collectors is a documented, disputable error.',
    faqs: [
      {
        q: 'Both LVNV Funding and Resurgent appear on my credit report — is that legal?',
        a: 'It can be, but it deserves scrutiny. Sometimes one is the owner and the other the servicer of the same account, and only one should be reporting a balance. Duplicate reporting of the same debt — two tradelines, two balances — is an inaccuracy you can dispute in writing with the bureaus.',
      },
    ],
  },
  {
    slug: 'resurgent-capital-services',
    name: 'Resurgent Capital Services',
    aliases: ['Resurgent', 'RCS'],
    type: 'servicer',
    typeLabel: 'Debt collection servicer (for affiliated debt buyers including LVNV Funding)',
    parent: 'Sherman Financial Group (privately held)',
    headquarters: 'Cincinnati, Ohio',
    collects:
      'Charged-off consumer credit card debt owned by affiliated debt buyers such as LVNV Funding.',
    whoTheyAre:
      'Resurgent Capital Services is the servicing and collection operation of the Sherman Financial Group family. When LVNV Funding or a related entity buys a portfolio of charged-off debt, Resurgent is typically the company consumers actually deal with — it sends the letters, answers the phones, and often furnishes the credit-bureau data. Seeing "Resurgent" on a credit report almost always means your charged-off account was sold to an affiliated debt buyer.',
    howTheyOperate:
      'Resurgent operates like a large third-party collector: validation letters, phone campaigns, payment arrangements, settlement offers, and credit-bureau furnishing. Because it services purchased debt, the accounts it works are by definition old enough to have been charged off by the original lender — often several years old.',
    disputeAngles:
      'When Resurgent is the furnisher, focus the dispute analysis on what a servicer can and cannot verify. Servicers of purchased debt work from account data received at the time of sale — sometimes little more than a spreadsheet row. If you dispute an item as inaccurate and the investigation consists only of the servicer confirming its own spreadsheet matches itself, the question of what verification actually occurred is exactly what follow-up method-of-verification requests exist for. As with all purchased debt: check dates against the original tradeline, check the balance against the charge-off amount, and check for duplicate reporting by affiliated entities.',
    faqs: [
      {
        q: 'Resurgent says I owe LVNV Funding — which company do I deal with?',
        a: 'For practical purposes, Resurgent — it services the account and handles validation, disputes, and payment arrangements. For legal purposes the owner is the entity that would sue. Either way, everything you send should be in writing, and keep copies of everything.',
      },
    ],
  },
  {
    slug: 'cavalry-portfolio-services',
    name: 'Cavalry Portfolio Services',
    aliases: ['Cavalry SPV', 'Cavalry'],
    type: 'debt-buyer',
    typeLabel: 'Debt buyer',
    headquarters: 'Phoenix, Arizona area',
    collects:
      'Charged-off consumer credit card debt purchased from major card issuers and banks.',
    whoTheyAre:
      'Cavalry Portfolio Services is a debt buyer that purchases charged-off credit card accounts from card issuers. Consumers most often encounter the Cavalry name in two places: as a collection tradeline on a credit report, or as the plaintiff in a collection lawsuit — Cavalry is one of the more litigation-active debt buyers, filing suits directly or through collection attorneys under entity names like Cavalry SPV I, LLC.',
    howTheyOperate:
      'Cavalry purchases portfolios and then works accounts through letters, calls, credit reporting, and litigation. The litigation angle defines most consumers\u2019 experience: many people first learn they owe Cavalry when they\u2019re served with a lawsuit. Like other debt buyers, its proof in court depends on documentation received from the original creditor at sale — account statements, cardmember agreements, and bills of sale establishing the chain of assignment.',
    disputeAngles:
      'For credit-report disputes, the standard purchased-debt analysis applies: balance accuracy versus the original charge-off, date consistency across tradelines, and ownership verification. One Cavalry-specific wrinkle: because the company is litigation-active, consumers sometimes discover that a lawsuit judgment (or a dismissed lawsuit) doesn\u2019t match what\u2019s being reported. If a case against you was dismissed, vacated, or settled, but the credit entry doesn\u2019t reflect the actual outcome, that\u2019s a concrete factual inaccuracy — document the court record and dispute with specifics. If you were never properly served in a case that produced a default judgment, that\u2019s a legal issue for an attorney, not just a credit dispute.',
    faqs: [
      {
        q: 'Cavalry SPV I sued me — is that the same company as Cavalry Portfolio Services?',
        a: 'They\u2019re related entities in the same corporate family — SPV stands for "special purpose vehicle," a legal entity that holds purchased portfolios. For you the practical point is the same: a debt buyer is suing, and you should respond to the summons and consult a licensed attorney rather than ignore it.',
      },
    ],
  },
  {
    slug: 'jefferson-capital-systems',
    name: 'Jefferson Capital Systems',
    aliases: ['Jefferson Capital', 'JCS'],
    type: 'debt-buyer',
    typeLabel: 'Debt buyer',
    headquarters: 'St. Cloud, Minnesota',
    collects:
      'Charged-off consumer debt including credit cards, telecommunications accounts, and other unsecured consumer obligations — plus bankruptcy-chapter-13 related account purchasing.',
    whoTheyAre:
      'Jefferson Capital Systems is a Minnesota-based debt buyer with a long operating history in the charged-off consumer debt market. It buys portfolios of credit card debt, telecom accounts, and other consumer obligations — and is also known in the industry for purchasing accounts involved in Chapter 13 bankruptcy proceedings. Consumers usually discover the company as an unexpected collection entry on a credit report.',
    howTheyOperate:
      'Jefferson Capital collects purchased debt through letters, calls, credit-bureau furnishing, and payment arrangements. Because it purchases diverse debt types, the accounts on consumer reports range from credit cards to old phone and utility bills. Telecom-originated debt has its own quirk: final bills after service cancellation are a classic source of billing disputes, so Jefferson Capital entries sometimes trace back to a final-bill fight the consumer thought they\u2019d won years earlier.',
    disputeAngles:
      'The debt-type diversity matters for disputes. For telecom-originated accounts, the underlying question is often factual: was the final bill correct, were returned-equipment credits applied, was service actually cancelled on the date claimed? Those are factual inaccuracies you can document and dispute. For all Jefferson Capital entries, check whether the original creditor is correctly identified — a misidentified creditor is itself an inaccuracy — and confirm the account isn\u2019t duplicated elsewhere on your report under a different collector\u2019s name, since portfolios are sometimes resold.',
    faqs: [
      {
        q: 'Jefferson Capital is collecting on a debt from a bankruptcy — is that right?',
        a: 'It depends on facts only you and your bankruptcy records establish: debts discharged in bankruptcy generally cannot be collected afterward, and attempting to collect a discharged debt can violate the bankruptcy discharge injunction. If your debt was discharged, gather your discharge paperwork and consult your bankruptcy attorney — this is beyond a credit dispute.',
      },
    ],
  },
  {
    slug: 'credit-collection-services',
    name: 'Credit Collection Services',
    aliases: ['CCS', 'Credit Collection Svcs'],
    type: 'collection-agency',
    typeLabel: 'Third-party collection agency',
    parent: 'The CCS Companies',
    headquarters: 'Norwood, Massachusetts',
    collects:
      'Consumer accounts placed by original creditors — telecommunications, cable/utilities, healthcare, insurance, banking, and retail credit.',
    whoTheyAre:
      'Credit Collection Services (CCS) is one of the largest third-party collection agencies in the United States. Unlike debt buyers, CCS generally collects on behalf of original creditors — the creditor still owns the account, and CCS works it under contract. That distinction matters: when you see CCS on your credit report, the underlying creditor is usually still in the picture, and paying or settling sometimes runs through the original creditor\u2019s own policies.',
    howTheyOperate:
      'CCS handles high-volume consumer collections for some of the country\u2019s biggest service providers — phone, cable, internet, insurance, and healthcare accounts are its bread and butter. A large share of CCS-placed accounts are relatively small final bills: cancelled services, final utility statements, insurance premium balances, medical copays. Those small-balance service debts are also the category most often rooted in billing disputes — the consumer cancelled, returned equipment, or never received a final bill.',
    disputeAngles:
      'Service-industry debt is fertile ground for factual disputes because the underlying bills are frequently wrong. Equipment-return credits never applied, services billed after cancellation, early-termination charges the consumer never agreed to — if the underlying bill was inaccurate, reporting it as an accurate collection is inaccurate reporting. Pull your records of the original account before accepting the collection as valid: cancellation confirmations, equipment return receipts, final statements. If the creditor itself corrected the bill after placement but CCS is still reporting the uncorrected amount, the entry is factually wrong and disputable. Also confirm medical entries comply with the bureaus\u2019 current medical-debt reporting policies, which have changed significantly in recent years.',
    faqs: [
      {
        q: 'CCS is collecting a small final bill from a cable or phone company — should I even bother disputing?',
        a: 'Small balances are exactly where billing errors concentrate, and they cost the same credit-report damage as large ones. If the bill is wrong — equipment credits, cancellation dates, services never received — documenting that is usually straightforward, and inaccurate items are precisely what the FCRA dispute process exists for.',
      },
    ],
  },
  {
    slug: 'enhanced-recovery-company',
    name: 'Enhanced Recovery Company',
    aliases: ['ERC', 'Enhanced Recovery'],
    type: 'collection-agency',
    typeLabel: 'Third-party collection agency',
    headquarters: 'Jacksonville, Florida',
    collects:
      'Consumer accounts for telecommunications, cable and internet providers, utilities, and subscription services — often final bills after service cancellation.',
    whoTheyAre:
      'Enhanced Recovery Company (ERC) is a large third-party collection agency best known for collecting on behalf of telecommunications, cable, and utility companies. If you cancelled phone, internet, or cable service and later found an unfamiliar collection on your credit report, there\u2019s a reasonable chance it\u2019s ERC working a final bill on behalf of the service provider.',
    howTheyOperate:
      'ERC works accounts placed by original creditors — it doesn\u2019t own the debt. The typical ERC account follows a predictable life cycle: consumer cancels service, a final bill is generated (sometimes including equipment charges, early termination fees, or a final month\u2019s billing the consumer disputes), the bill goes unpaid, and it\u2019s placed with ERC for collection and credit reporting. Because these accounts originate in billing events consumers often contested at the time, a large share of ERC entries trace back to a disagreement the consumer never formally documented.',
    disputeAngles:
      'The dispute analysis for ERC entries is really a dispute analysis of the original final bill. Equipment non-return charges are the classic example — if you returned the equipment and have any proof (a receipt, a tracking number, even a confirmation email), a balance built on unreturned-equipment charges is factually wrong. Early termination fees are contestable facts too if your contract term had ended. For all ERC accounts: the creditor still owns the debt, so you can often verify the facts directly with the service provider\u2019s own records — and if the provider\u2019s records contradict what\u2019s reported, you have documented proof of inaccurate furnishing. Dates matter as always: verify the delinquency timeline matches when the final bill actually became delinquent.',
    faqs: [
      {
        q: 'ERC is collecting for a phone or cable bill I disputed with the company years ago — do I have any recourse?',
        a: 'Yes. A collection entry must accurately reflect a real obligation. If the underlying bill was incorrect and you can document why — cancellation records, equipment returns, billing statements — dispute the entry in writing with each bureau, state the specific inaccuracy, and include your documentation. The bureau must investigate and the furnisher must correct or delete information it can\u2019t verify as accurate.',
      },
    ],
  },
  {
    slug: 'transworld-systems',
    name: 'Transworld Systems',
    aliases: ['TSI', 'Transworld'],
    type: 'collection-agency',
    typeLabel: 'Third-party collection agency',
    headquarters: 'United States (national footprint)',
    collects:
      'Consumer and commercial accounts placed by healthcare providers, financial services companies, government entities, educational institutions, and small businesses.',
    whoTheyAre:
      'Transworld Systems (TSI) is one of the oldest and largest third-party collection organizations in the United States, handling accounts across an unusually wide range of industries — healthcare, banking, government, education, and small business. Because its client base is so broad, a Transworld entry on a credit report can trace back to almost anything: an unpaid medical bill, a bank charge-off, a tuition balance, even a government-related fee.',
    howTheyOperate:
      'As a third-party agency, Transworld collects on behalf of client creditors rather than owning the debt. Its healthcare and education placements are significant — medical collections and tuition balances are among the most contested consumer debt categories, frequently involving insurance processing errors, billing mistakes, or financial-aid adjustments the consumer never sees.',
    disputeAngles:
      'Match your dispute analysis to the debt type. Medical-origin accounts: the first factual question is whether insurance was billed and processed correctly — a balance that insurance later paid, or that should never have been patient responsibility, is not an accurate collection. Verify the entry against the bureaus\u2019 medical-debt reporting rules, which restrict reporting of certain medical collections. Education-related balances: check whether financial aid, disbursements, or withdrawal adjustments changed the actual obligation. Whatever the type, the third-party structure means the original creditor still holds the records — request validation in writing, and if the facts don\u2019t check out, dispute with specifics and documentation rather than form letters.',
    faqs: [
      {
        q: 'Transworld is collecting a medical bill my insurance was supposed to cover — what now?',
        a: 'Two parallel actions: first, get the insurance claim re-processed with your insurer and the provider — if the balance was a processing error, the provider can correct or recall the collection. Second, dispute the credit-report entry in writing explaining the specific factual error, and attach the insurance documentation. Collections based on insurance-processing mistakes are classic inaccurate reporting.',
      },
    ],
  },
  {
    slug: 'allied-interstate',
    name: 'Allied Interstate',
    aliases: ['Allied Interstate LLC'],
    type: 'collection-agency',
    typeLabel: 'Third-party collection agency',
    headquarters: 'United States (national operations)',
    collects:
      'Consumer accounts placed by financial services companies, telecommunications providers, healthcare organizations, and retail creditors.',
    whoTheyAre:
      'Allied Interstate is a long-running third-party collection agency that works accounts on behalf of banks, card issuers, telecom providers, and healthcare organizations. Consumers encounter the name on caller ID, in collection letters, and as collection tradelines on credit reports.',
    howTheyOperate:
      'Allied works high-volume first-party and third-party collection programs. Because its accounts come directly from original creditors rather than portfolio purchases, the chain of title is usually cleaner than with debt buyers — but the underlying billing disputes common to telecom and healthcare debt still apply.',
    disputeAngles:
      'For Allied entries, the leverage point is the original creditor relationship: because the creditor still owns the account, you can frequently reconcile the facts with the creditor\u2019s own billing department and then hold the credit reporting to that documented reality. If the creditor\u2019s records show a different balance, a payment never credited, or an account you closed in good standing, any contradictory reporting is a factual inaccuracy. As always: dispute in writing, be specific about what is wrong, include documentation, and keep copies.',
    faqs: [
      {
        q: 'Allied Interstate keeps calling about a debt I don\u2019t recognize — what are my rights?',
        a: 'Within five days of first contact a collector must generally send a validation notice with the amount, the creditor\u2019s name, and your dispute rights. You have the right to request validation in writing, and to demand in writing that they stop contacting you — though stopping contact doesn\u2019t erase a legitimate debt or prevent credit reporting or a lawsuit.',
      },
    ],
  },
  {
    slug: 'convergent-outsourcing',
    name: 'Convergent Outsourcing',
    aliases: ['Convergent'],
    type: 'collection-agency',
    typeLabel: 'Third-party collection agency',
    headquarters: 'Renton, Washington area',
    collects:
      'Consumer accounts for telecommunications, cable and internet providers, healthcare, financial services, and utilities.',
    whoTheyAre:
      'Convergent Outsourcing is a large third-party collection agency handling consumer accounts for major service providers — especially telecommunications and cable companies — as well as healthcare and financial services clients. Like ERC and CCS, a large share of its consumer accounts are final-bill service debts rather than traditional credit card charge-offs.',
    howTheyOperate:
      'Convergent works accounts placed by creditor clients through letters, calls, and credit-bureau furnishing. Service-provider debt dominates, so the typical consumer story is a cancelled phone, internet, or cable account followed by a final bill the consumer never received or disputed — then a collection entry months later.',
    disputeAngles:
      'The service-debt playbook applies: equipment charges, post-cancellation billing, and early termination fees are factual questions with documentary answers. Pull your cancellation and equipment-return records first. One additional Convergent-relevant check: confirm the entry isn\u2019t past the seven-year credit-reporting limit measured from the original delinquency — old service debts are sometimes placed for collection years after the fact, and a misreported or re-aged date is a concrete disputable inaccuracy.',
    faqs: [
      {
        q: 'How long can Convergent report a collection on my credit report?',
        a: 'Under FCRA §605, collection accounts generally can\u2019t be reported more than seven years (plus 180 days) after the date of first delinquency on the original account — regardless of when it was placed with the collector or whether it changes hands. If the dates on the entry don\u2019t match reality, that\u2019s a factual dispute the bureaus must investigate.',
      },
    ],
  },
  {
    slug: 'ic-system',
    name: 'IC System',
    aliases: ['I.C. System', 'ICSystem'],
    type: 'collection-agency',
    typeLabel: 'Third-party collection agency',
    headquarters: 'St. Paul, Minnesota',
    collects:
      'Consumer accounts for healthcare providers, utilities, telecommunications, small businesses, and financial services.',
    whoTheyAre:
      'IC System is a family-owned collection agency headquartered in St. Paul, Minnesota, operating since 1938 — one of the longest-running collection firms in the country. It collects on behalf of healthcare providers, utilities, telecom companies, small businesses, and financial institutions, so an IC System entry can trace back to anything from a medical copay to a small-business invoice.',
    howTheyOperate:
      'As a third-party agency, IC System works accounts placed by client creditors. Healthcare and small-balance service accounts make up a significant share of its consumer-facing volume — categories where billing errors, insurance issues, and service disputes are common root causes.',
    disputeAngles:
      'Given the healthcare-heavy mix, check medical-origin entries against the bureaus\u2019 medical-debt reporting policies and against your insurance explanation of benefits — a balance insurance should have covered is not accurate consumer debt. For utility and service accounts, final-bill accuracy is the factual battleground. Because the original creditor still owns these accounts, validation requests and direct reconciliation with the creditor\u2019s records are often effective at surfacing the real facts, and anything the records contradict is disputable.',
    faqs: [
      {
        q: 'Can a medical collection from IC System appear on my credit report?',
        a: 'Medical-debt credit reporting has tightened significantly: the nationwide bureaus have removed paid medical collections and medical collections under a small-balance threshold, and restricted reporting timing. If a medical entry appears that violates those policies — or that your insurance actually covered — you have a concrete factual basis to dispute it.',
      },
    ],
  },
  {
    slug: 'afni',
    name: 'AFNI',
    aliases: ['Afni Inc', 'AFNI Collections'],
    type: 'collection-agency',
    typeLabel: 'Third-party collection agency',
    headquarters: 'Bloomington, Illinois',
    collects:
      'Consumer accounts for telecommunications, cable, satellite, and subscription service providers — plus insurance and healthcare receivables.',
    whoTheyAre:
      'AFNI is a collection agency headquartered in Bloomington, Illinois, in operation since the 1930s, best known for collecting on behalf of major telecommunications, cable, and satellite providers. If you had a final bill fight with a phone, internet, or TV provider, AFNI is one of the agencies that bill may have landed with.',
    howTheyOperate:
      'AFNI works creditor-placed accounts through mail, phone, and credit reporting. Telecom final bills dominate its consumer volume — equipment charges, early termination fees, and final billing cycles are the recurring substance of the accounts it works.',
    disputeAngles:
      'Telecom final bills are among the most error-prone consumer debts that exist: unreturned-equipment charges assessed on equipment that was returned, services billed after documented cancellation, and promotional pricing that never applied. AFNI entries should be checked against whatever documentation you have from the original provider. A specific, documented factual dispute — "this balance includes a $X equipment charge, and here is the return receipt" — is exactly the kind of dispute the FCRA process is built for, and vague template disputes are not.',
    faqs: [
      {
        q: 'The original cable company says my account is clear but AFNI is still collecting — what do I do?',
        a: 'Get the creditor\u2019s confirmation in writing (a zero-balance statement or account-closure letter), then dispute the credit entry with each bureau in writing and include it. A collection the creditor itself says isn\u2019t owed is inaccurate reporting, full stop — and if it persists after a documented dispute, that\u2019s a strong basis for a CFPB complaint and possibly a consultation with a consumer attorney.',
      },
    ],
  },
  {
    slug: 'diversified-consultants',
    name: 'Diversified Consultants',
    aliases: ['DCI', 'Diversified Consultants Inc'],
    type: 'collection-agency',
    typeLabel: 'Third-party collection agency',
    headquarters: 'Jacksonville, Florida',
    collects:
      'Telecommunications, cable, and utility accounts — including wireless final bills and equipment-related balances.',
    whoTheyAre:
      'Diversified Consultants (DCI) is a Jacksonville, Florida-based collection agency with deep specialization in telecommunications debt — particularly wireless carrier accounts. Consumers typically find DCI on credit reports after a dispute or non-payment involving a cell phone carrier final bill, equipment installment plan, or early termination charge.',
    howTheyOperate:
      'DCI works creditor-placed telecom accounts through standard collection channels — letters, calls, credit reporting. Wireless debt has a structure unique among consumer bills: the "debt" is often an equipment installment plan balance for the phone itself, which becomes due in full when service is cancelled, or early termination charges layered on top of final service billing.',
    disputeAngles:
      'Wireless-account math is the dispute surface. Equipment installment balances: if you traded in or returned the device, credits may never have posted — and if the device balance was accelerated at cancellation, whether the acceleration matched your agreement is a factual question. Early termination fees depend entirely on contract facts. Porting disputes — accounts billed after the number was transferred to another carrier — are another classic. These are all documentable factual questions, and any mismatch between what your carrier records show and what\u2019s reported is a specific, disputable inaccuracy.',
    faqs: [
      {
        q: 'DCI says I owe the remaining balance on my phone after I switched carriers — is that real?',
        a: 'Often yes — equipment installment agreements typically accelerate the remaining device balance when service ends — but the exact math is a factual question. Pull your original installment agreement and final carrier bill, verify trade-in credits and payments posted correctly, and dispute anything the documents contradict.',
      },
    ],
  },
];

export function getCollectorBySlug(slug: string): CollectorInfo | undefined {
  return COLLECTORS.find((c) => c.slug === slug);
}

export function getAllCollectorSlugs(): string[] {
  return COLLECTORS.map((c) => c.slug);
}
