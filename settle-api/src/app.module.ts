import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { User } from './entities/user.entity';
import { Activity } from './entities/activity.entity';
import { Debt } from './entities/debt.entity';
import { Provider } from './entities/provider.entity';
import { Lead } from './entities/lead.entity';
import { Match } from './entities/match.entity';
import { Budget } from './entities/budget.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { BudgetItem } from './entities/budget-item.entity';
import { Goal } from './entities/goal.entity';
import { CoachingSubscription } from './entities/coaching-subscription.entity';
import { CrmLead } from './entities/crm-lead.entity';
import { CrmDeal } from './entities/crm-deal.entity';
import { CrmClient } from './entities/crm-client.entity';
import { Creditor } from './entities/creditor.entity';
import { ClientEnrollment } from './entities/client-enrollment.entity';
import { Settlement } from './entities/settlement.entity';
import { TrustAccount } from './entities/trust-account.entity';
import { SettlementPayment } from './entities/settlement-payment.entity';
import { LeadRoutingRule } from './entities/lead-routing-rule.entity';
import { LeadAssignment } from './entities/lead-assignment.entity';
import { DncEntry } from './entities/dnc-entry.entity';
import { ConsentLog } from './entities/consent-log.entity';
import { CommunicationLog } from './entities/communication-log.entity';
import { CrmTask } from './entities/crm-task.entity';
import { WorkflowRule } from './entities/workflow-rule.entity';
import { WorkflowExecution } from './entities/workflow-execution.entity';
import { CrmNotification } from './entities/crm-notification.entity';
import { Milestone } from './entities/milestone.entity';
import { CrmDocument } from './entities/crm-document.entity';
import { CollectionAccount } from './entities/collection-account.entity';
import { DebtorProfile } from './entities/debtor-profile.entity';
import { CollectionNote } from './entities/collection-note.entity';
import { SkipTraceResult } from './entities/skip-trace-result.entity';
import { CallLog } from './entities/call-log.entity';
import { CreditReport } from './entities/credit-report.entity';
import { BackgroundCheck } from './entities/background-check.entity';
import { DebtPortfolio } from './entities/debt-portfolio.entity';
import { DebtPortfolioAccount } from './entities/debt-portfolio.entity';
import { PaymentPlan } from './entities/payment-plan.entity';
import { PaymentPlanPayment } from './entities/payment-plan-payment.entity';
import { DialerCall } from './dialer/dialer-call.entity';
import { LeadVendorAccount } from './entities/lead-vendor-account.entity';
import { LeadImportBatch } from './entities/lead-import-batch.entity';
import { LeadPurchase } from './entities/lead-purchase.entity';
import { ProcessorPayment } from './entities/processor-payment.entity';
import { FeatureRequest } from './feedback/feature-request.entity';
import { FeatureRequestVote } from './feedback/feature-request-vote.entity';
import { QaQuestion } from './questions/qa-question.entity';
import { QaAnswer } from './questions/qa-answer.entity';
import { AffiliateConversion } from './affiliates/affiliate-conversion.entity';
import { EsignSignature } from './entities/esign-signature.entity';
import { Org } from './seats/org.entity';
import { OrgMember } from './seats/org-member.entity';
import { Seat } from './seats/seat.entity';
import { SeatUsage } from './seats/seat-usage.entity';
import { SeatPlan } from './seats/seat-plan.entity';
import { AuthModule } from './auth/auth.module';
import { ActivitiesModule } from './activities/activities.module';
import { DebtsModule } from './debts/debts.module';
import { ReliefPathsModule } from './relief-paths/relief-paths.module';
import { ReportImportModule } from './report-import/report-import.module';
import { ReferralPartnersModule } from './referral-partners/referral-partners.module';
import { PartnerBillingModule } from './partner-billing/partner-billing.module';
import { ProvidersModule } from './providers/providers.module';
import { LeadsModule } from './leads/leads.module';
import { StripeModule } from './stripe/stripe.module';
import { SiCreditsModule } from './si-credits/si-credits.module';
import { AdminModule } from './admin/admin.module';
import { MatchingModule } from './matching/matching.module';
import { AiModule } from './ai/ai.module';
import { CollectionAiModule } from './collection-ai/collection-ai.module';
import { CoachingModule } from './coaching/coaching.module';
import { CrmModule } from './crm/crm.module';
import { BillingModule } from './billing/billing.module';
import { SalesModule } from './sales/sales.module';
import { CollectionsModule } from './collections/collections.module';
import { TelnyxWebhookModule } from './telnyx/telnyx-webhook.module';
import { ComplianceModule } from './compliance/compliance.module';
import { PortfolioModule } from './portfolio/portfolio.module';
import { PaymentPlansModule } from './payment-plans/payment-plans.module';
import { PaymentPortalModule } from './payment-portal/payment-portal.module';
import { CreditBureauModule } from './credit-bureau/credit-bureau.module';
import { CreditMonitoringModule } from './credit-monitoring/credit-monitoring.module';
import { CreditMonitorEnrollment } from './credit-monitoring/entities/credit-monitor-enrollment.entity';
import { CreditMonitorSnapshot } from './credit-monitoring/entities/credit-monitor-snapshot.entity';
import { CreditMonitorAlert } from './credit-monitoring/entities/credit-monitor-alert.entity';
import { ReportImport } from './report-import/entities/report-import.entity';
import { ReferralPartner } from './referral-partners/entities/referral-partner.entity';
import { Referral } from './referral-partners/entities/referral.entity';
import { ReferralMilestone } from './referral-partners/entities/referral-milestone.entity';
import { SalesRep } from './referral-partners/entities/sales-rep.entity';
import { RepCommission } from './referral-partners/entities/rep-commission.entity';
import { ConsumerReferralCode } from './consumer-referrals/entities/consumer-referral-code.entity';
import { ConsumerReferral } from './consumer-referrals/entities/consumer-referral.entity';
import { ConsumerReferralsModule } from './consumer-referrals/consumer-referrals.module';
import { DialerModule } from './dialer/dialer.module';
import { LeadVendorsModule } from './lead-vendors/lead-vendors.module';
import { PaymentProcessorsModule } from './payment-processors/payment-processors.module';
import { FeedbackModule } from './feedback/feedback.module';
import { QuestionsModule } from './questions/questions.module';
import { AffiliatesModule } from './affiliates/affiliates.module';
import { NurtureModule } from './nurture/nurture.module';
import { BehavioralTriggersModule } from './behavioral-triggers/behavioral-triggers.module';
import { CardOffersModule } from './card-offers/card-offers.module';
import { FundingModule } from './funding/funding.module';
import { SpecialtyBureausModule } from './specialty-bureaus/specialty-bureaus.module';
import { EsignModule } from './esign/esign.module';
import { SkiptraceModule } from './skiptrace/skiptrace.module';
import { WebAuthnModule } from './webauthn/webauthn.module';
import { GoalsModule } from './goals/goals.module';
import { SeatsModule } from './seats/seats.module';
import { DisputesModule } from './disputes/disputes.module';
import { SettlementModule } from './settlement/settlement.module';
import { CfpbModule } from './cfpb/cfpb.module';
import { SuggestionsModule } from './suggestions/suggestions.module';
import { DisputeProModule } from './dispute-pro/dispute-pro.module';
import { CorrespondenceModule } from './correspondence/correspondence.module';
import { Correspondence } from './correspondence/entities/correspondence.entity';
import { DisputeItem } from './disputes/entities/dispute-item.entity';
import { LenderPullObservation } from './lender-pulls/entities/lender-pull-observation.entity';
import { LenderPullsModule } from './lender-pulls/lender-pulls.module';
import { DisputeRound } from './disputes/entities/dispute-round.entity';
import { DisputeLetter } from './disputes/entities/dispute-letter.entity';
import { SprintMailModule } from './sprint-mail/sprint-mail.module';
import { SprintMailOrder } from './sprint-mail/entities/sprint-mail-order.entity';
import { SprintMailLetter } from './sprint-mail/entities/sprint-mail-letter.entity';
import { McpModule } from './mcp/mcp.module';
import { AcknowledgmentsModule } from './acknowledgments/acknowledgments.module';
import { SmsAlertsModule } from './sms-alerts/sms-alerts.module';
import { SmsAlertSubscription } from './sms-alerts/entities/sms-alert-subscription.entity';
import { SmsAlertLog } from './sms-alerts/entities/sms-alert-log.entity';
import { BehavioralEmailLog } from './entities/behavioral-email-log.entity';
import { getClientIp } from './utils/client-ip';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot({
      getTracker: (req) => getClientIp(req),
      throttlers: [
        {
          ttl: 60000,
          limit: 30,
        },
      ],
    }),
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL_CA
        ? { ca: process.env.DATABASE_SSL_CA }
        : { rejectUnauthorized: false },
      extra: {
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 30000,
        keepAlive: true,
        // Supabase session-mode pooler caps TOTAL client connections at
        // pool_size (15). node-pg defaults to 10 per process, which leaves
        // almost no headroom for migration runs or ops harnesses — keep this
        // process to 6 so the pooler never hard-fails new connections.
        max: 6,
      },
      entities: [
        User,
        LenderPullObservation,
        Activity,
        Debt,
        Correspondence,
        Provider,
        Lead,
        Match,
        Budget,
        BudgetItem,
        Goal,
        CoachingSubscription,
        CrmLead,
        CrmDeal,
        CrmClient,
        Creditor,
        ClientEnrollment,
        Settlement,
        TrustAccount,
        SettlementPayment,
        LeadRoutingRule,
        LeadAssignment,
        DncEntry,
        ConsentLog,
        CommunicationLog,
        CrmTask,
        WorkflowRule,
        WorkflowExecution,
        CrmNotification,
        Milestone,
        CrmDocument,
        RefreshToken,
        CollectionAccount,
        DebtorProfile,
        CollectionNote,
        SkipTraceResult,
        CallLog,
        CreditReport,
        BackgroundCheck,
        DebtPortfolio,
        DebtPortfolioAccount,
        PaymentPlan,
        PaymentPlanPayment,
        DialerCall,
        LeadVendorAccount,
        LeadImportBatch,
        LeadPurchase,
        ProcessorPayment,
        FeatureRequest,
        FeatureRequestVote,
        QaQuestion,
        QaAnswer,
        AffiliateConversion,
        EsignSignature,
        Org,
        OrgMember,
        Seat,
        SeatUsage,
        SeatPlan,
        CreditMonitorEnrollment,
        ReportImport,
        ReferralPartner,
        Referral,
        ReferralMilestone,
        SalesRep,
        RepCommission,
        ConsumerReferralCode,
        ConsumerReferral,
        CreditMonitorSnapshot,
        CreditMonitorAlert,
        DisputeItem,
        DisputeRound,
        DisputeLetter,
        SprintMailOrder,
        SprintMailLetter,
        SmsAlertSubscription,
        SmsAlertLog,
        BehavioralEmailLog,
      ],
      synchronize: false,
      logging: process.env.NODE_ENV === 'development',
      autoLoadEntities: true,
      retryAttempts: 5,
      retryDelay: 3000,
    }),
    TypeOrmModule.forFeature([
      User,
      Activity,
      Debt,
      Provider,
      Lead,
      Match,
      Budget,
      BudgetItem,
      Goal,
      CoachingSubscription,
      CrmLead,
      CrmDeal,
      CrmClient,
      Creditor,
      ClientEnrollment,
      Settlement,
      TrustAccount,
      SettlementPayment,
      LeadRoutingRule,
      LeadAssignment,
      DncEntry,
      ConsentLog,
      CommunicationLog,
      CrmTask,
      WorkflowRule,
      WorkflowExecution,
      CrmNotification,
      Milestone,
      CrmDocument,
      RefreshToken,
      CollectionAccount,
      DebtorProfile,
      CollectionNote,
      SkipTraceResult,
      CallLog,
      CreditReport,
      BackgroundCheck,
      DebtPortfolio,
      DebtPortfolioAccount,
      PaymentPlan,
      PaymentPlanPayment,
      DialerCall,
      LeadVendorAccount,
      LeadImportBatch,
      LeadPurchase,
      ProcessorPayment,
      FeatureRequest,
      FeatureRequestVote,
      QaQuestion,
      QaAnswer,
      AffiliateConversion,
      EsignSignature,
      Org,
      OrgMember,
      Seat,
      SeatUsage,
      SeatPlan,
    ]),
    AuthModule,
    ActivitiesModule,
    DebtsModule,
    ReliefPathsModule,
    ReportImportModule,
    CfpbModule,
    SuggestionsModule,
    DisputeProModule,
    CorrespondenceModule,
    ReferralPartnersModule,
    PartnerBillingModule,
    ConsumerReferralsModule,
    ProvidersModule,
    LeadsModule,
    StripeModule,
    AdminModule,
    MatchingModule,
    AiModule,
    CollectionAiModule,
    SiCreditsModule,
    CoachingModule,
    CrmModule,
    BillingModule,
    SalesModule,
    CollectionsModule,
    PortfolioModule,
    PaymentPlansModule,
    PaymentPortalModule,
    CreditBureauModule,
    CreditMonitoringModule,
    DialerModule,
    LeadVendorsModule,
    PaymentProcessorsModule,
    TelnyxWebhookModule,
    ComplianceModule,
    FeedbackModule,
    QuestionsModule,
    AffiliatesModule,
    NurtureModule,
    BehavioralTriggersModule,
    CardOffersModule,
    FundingModule,
    SpecialtyBureausModule,
    EsignModule,
    SkiptraceModule,
    WebAuthnModule,
    GoalsModule,
    SeatsModule,
    DisputesModule,
    SettlementModule,
    LenderPullsModule,
    SprintMailModule,
    SmsAlertsModule,
    McpModule,
    AcknowledgmentsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
