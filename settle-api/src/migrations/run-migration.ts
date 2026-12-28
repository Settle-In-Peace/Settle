import 'dotenv/config';
import { MigrationInterface, QueryRunner } from 'typeorm';
import { dataSource } from '../data-source';
import { CreateUsers1700000000000 } from './1700000000000-CreateUsers';
import { UpdateUserNames1700000000001 } from './1700000000001-UpdateUserNames';
import { CreateActivities1700000000002 } from './1700000000002-CreateActivities';
import { CreateDebts1700000000003 } from './1700000000003-CreateDebts';
import { CreateProvidersAndLeads1700000000004 } from './1700000000004-CreateProvidersAndLeads';
import { FixPasskeyColumns1700000000005 } from './1700000000005-FixPasskeyColumns';
import { AddLeadQualityTier1700000000006 } from './1700000000006-AddLeadQualityTier';
import { CreateCoachingEntities1700000000007 } from './1700000000007-CreateCoachingEntities';
import { AddMatchEmailSentAtAndProviderEmailVerified1700000000008 } from './1700000000008-AddMatchEmailSentAtAndProviderEmailVerified';
import { CreateMatches1700000000007_5 } from './1700000000007-CreateMatches';
import { AddMissingUserColumns1700000000009 } from './1700000000009-AddMissingUserColumns';
import { CreateDeposits1700000000010 } from './1700000000010-CreateDeposits';
import { AddPhoneOtpColumns1700000000011 } from './1700000000011-AddPhoneOtpColumns';
import { AddNotificationPreferences1700000000012 } from './1700000000012-AddNotificationPreferences';
import { AddLeadConsentAuditColumns1700000000012 } from './1700000000012-AddLeadConsentAuditColumns';
import { CreateCrmTables1700000000013 } from './1700000000013-CreateCrmTables';
import { AddUserDeletedAt1700000000014 } from './1700000000014-AddUserDeletedAt';
import { CreateRefreshTokens1700000000015 } from './1700000000015-CreateRefreshTokens';
import { AddUserSecurityColumns1700000000016 } from './1700000000016-AddUserSecurityColumns';
import { CreateDebtSettlementCrmTables1700000000017 } from './1700000000017-CreateDebtSettlementCrmTables';
import { AddProviderStripeColumns1700000000018 } from './1700000000018-AddProviderStripeColumns';
import { AddSalesLeadColumns1700000000019 } from './1700000000019-AddSalesLeadColumns';
import { CreateCollectionTables1700000000020 } from './1700000000020-CreateCollectionTables';
import { CreateSkipTraceTables1700000000021 } from './1700000000021-CreateSkipTraceTables';
import { CreateCallLogTables1700000000022 } from './1700000000022-CreateCallLogTables';
import { CreateCreditReportTables1700000000023 } from './1700000000023-CreateCreditReportTables';
import { CreateBackgroundCheckTables1700000000024 } from './1700000000024-CreateBackgroundCheckTables';
import { AddSalesFollowUpColumns1700000000025 } from './1700000000025-AddSalesFollowUpColumns';
import { CreateDebtPortfolioTables1700000000030 } from './1700000000030-CreateDebtPortfolioTables';
import { CreatePaymentPlanTables1700000000031 } from './1700000000031-CreatePaymentPlanTables';
import { AddMyFreeScoreNowProvider1700000000032 } from './1700000000032-AddMyFreeScoreNowProvider';
import { CreateLeadVendorTables1700000000033 } from './1700000000033-CreateLeadVendorTables';
import { CreateProcessorPaymentsTable1700000000034 } from './1700000000034-CreateProcessorPaymentsTable';
import { CreateDialerCalls1700000000035 } from './1700000000035-CreateDialerCalls';
import { CreateFeedbackTables1700000000036 } from './1700000000036-CreateFeedbackTables';
import { CreateQuestionsTables1700000000037 } from './1700000000037-CreateQuestionsTables';
import { CreateAffiliateConversions1700000000038 } from './1700000000038-CreateAffiliateConversions';
import { CreateNurtureSubscribers1700000000039 } from './1700000000039-CreateNurtureSubscribers';
import { CreateReviewAsks1700000000040 } from './1700000000040-CreateReviewAsks';
import { CreateEsignSignatures1700000000041 } from './1700000000041-CreateEsignSignatures';
import { AddLeadMlScoringColumns1700000000042 } from './1700000000042-AddLeadMlScoringColumns';
import { RenameLeadPurchasedByColumn1700000000043 } from './1700000000043-RenameLeadPurchasedByColumn';
import { CreateOrgSeatTables1700000000044 } from './1700000000044-CreateOrgSeatTables';
import { BulkImportFeeder1700000000045 } from './1700000000045-BulkImportFeeder';
import { CreateWebAuthnTables1700000000046 } from './1700000000046-CreateWebAuthnTables';
import { AddOrgSkiptraceKey1700000000047 } from './1700000000047-AddOrgSkiptraceKey';
import { ProviderEnrollment1700000000048 } from './1700000000048-ProviderEnrollment';
import { AddDirectoryFields1700000000049 } from './1700000000049-AddDirectoryFields';
import { CreateSkipTraceLookups1700000000051 } from './1700000000051-CreateSkipTraceLookups';
import { CreateVoiceCalls1700000000052 } from './1700000000052-CreateVoiceCalls';
import { WidenQaQuestionStatus1700000000053 } from './1700000000053-WidenQaQuestionStatus';
import { AddQaAnswerStatus1700000000054 } from './1700000000054-AddQaAnswerStatus';
import { CreateCreditMonitoringTables1700000000055 } from './1700000000055-CreateCreditMonitoringTables';
import { AddDirectoryClickTargets1700000000056 } from './1700000000056-AddDirectoryClickTargets';
import { CreateReportImportTables1700000000057 } from './1700000000057-CreateReportImportTables';
import { CreateReferralPartnerTables1700000000058 } from './1700000000058-CreateReferralPartnerTables';
import { EnableRLSPublicTables1700000000059 } from './1700000000059-EnableRLSPublicTables';
import { AddEnrollmentState1700000000060 } from './1700000000060-AddEnrollmentState';
import { AddPhoneVerifiedAt1700000000061 } from './1700000000061-AddPhoneVerifiedAt';
import { CreateDisputeTables1700000000062 } from './1700000000062-CreateDisputeTables';
import { CreateSprintMailTables1700000000063 } from './1700000000063-CreateSprintMailTables';
import { CreateReferralMilestones1700000000064 } from './1700000000064-CreateReferralMilestones';
import { AlterEsignForAcknowledgments1700000000066 } from './1700000000066-AlterEsignForAcknowledgments';
import { CreateCorrespondenceTable1700000000069 } from './1700000000069-CreateCorrespondenceTable';
import { CreateDisputeProTable1700000000070 } from './1700000000070-CreateDisputeProTable';
import { AddDebtAccountLast41700000000071 } from './1700000000071-AddDebtAccountLast4';
import { AddDisputeItemPriority1700000000072 } from './1700000000072-AddDisputeItemPriority';
import { CreateUserGoals1700000000073 } from './1700000000073-CreateUserGoals';
import { AddImportBureauData1700000000074 } from './1700000000074-AddImportBureauData';
import { AddPersonalInfoItemType1700000000075 } from './1700000000075-AddPersonalInfoItemType';
import { AddLetterUserEdit1700000000076 } from './1700000000076-AddLetterUserEdit';
import { CreateSmsAlertTables1700000000065 } from './1700000000065-CreateSmsAlertTables';
import { CreateCloseFlowEvents1700000000077 } from './1700000000077-CreateCloseFlowEvents';
import { CreateLenderPullTables1700000000078 } from './1700000000078-CreateLenderPullTables';
import { AddUserBureauFreezes1700000000079 } from './1700000000079-AddUserBureauFreezes';
import { CreateCardOfferTables1700000000081 } from './1700000000081-CreateCardOfferTables';
import { CreateSpecialtyBureauTables1700000000082 } from './1700000000082-CreateSpecialtyBureauTables';
import { SprintMailStandalone1700000000083 } from './1700000000083-SprintMailStandalone';
import { CreateSalesRepAttribution1700000000084 } from './1700000000084-CreateSalesRepAttribution';
import { CreateConsumerReferrals1700000000085 } from './1700000000085-CreateConsumerReferrals';
import { AddPartnerMilestoneEmailThrottle1700000000086 } from './1700000000086-AddPartnerMilestoneEmailThrottle';
import { BackfillConsumerReferralCodes1700000000087 } from './1700000000087-BackfillConsumerReferralCodes';
import { CreateSettlementToolkitTables1700000000088 } from './1700000000088-CreateSettlementToolkitTables';
import { SeedSmartCreditMonitoringOffer1700000000089 } from './1700000000089-SeedSmartCreditMonitoringOffer';
import { AddOutreachLeadFields1700000000090 } from './1700000000090-AddOutreachLeadFields';
import { CreateBehavioralEmailLogs1700000000091 } from './1700000000091-CreateBehavioralEmailLogs';
import { CreateVipFundingMatchTables1700000000092 } from './1700000000092-CreateVipFundingMatchTables';
import { CreateExclusiveWaitlist1700000000093 } from './1700000000093-CreateExclusiveWaitlist';
import { CreateAdminImpersonationLogs1700000000094 } from './1700000000094-CreateAdminImpersonationLogs';
import { CreateAffiliateClicks1700000000097 } from './1700000000097-CreateAffiliateClicks';

type MigrationConstructor = new () => MigrationInterface;

// Keep this list ordered by the timestamp prefix in each migration filename.
const migrations: MigrationConstructor[] = [
  CreateUsers1700000000000,
  UpdateUserNames1700000000001,
  CreateActivities1700000000002,
  CreateDebts1700000000003,
  CreateProvidersAndLeads1700000000004,
  FixPasskeyColumns1700000000005,
  AddLeadQualityTier1700000000006,
  CreateCoachingEntities1700000000007,
  CreateMatches1700000000007_5,
  AddMatchEmailSentAtAndProviderEmailVerified1700000000008,
  AddMissingUserColumns1700000000009,
  CreateDeposits1700000000010,
  AddPhoneOtpColumns1700000000011,
  AddNotificationPreferences1700000000012,
  AddLeadConsentAuditColumns1700000000012,
  CreateCrmTables1700000000013,
  AddUserDeletedAt1700000000014,
  CreateRefreshTokens1700000000015,
  AddUserSecurityColumns1700000000016,
  CreateDebtSettlementCrmTables1700000000017,
  AddProviderStripeColumns1700000000018,
  AddSalesLeadColumns1700000000019,
  CreateCollectionTables1700000000020,
  CreateSkipTraceTables1700000000021,
  CreateCallLogTables1700000000022,
  CreateCreditReportTables1700000000023,
  CreateBackgroundCheckTables1700000000024,
  AddSalesFollowUpColumns1700000000025,
  CreateDebtPortfolioTables1700000000030,
  CreatePaymentPlanTables1700000000031,
  AddMyFreeScoreNowProvider1700000000032,
  CreateLeadVendorTables1700000000033,
  CreateProcessorPaymentsTable1700000000034,
  CreateDialerCalls1700000000035,
  CreateFeedbackTables1700000000036,
  CreateQuestionsTables1700000000037,
  CreateAffiliateConversions1700000000038,
  CreateNurtureSubscribers1700000000039,
  CreateReviewAsks1700000000040,
  CreateEsignSignatures1700000000041,
  AddLeadMlScoringColumns1700000000042,
  RenameLeadPurchasedByColumn1700000000043,
  CreateOrgSeatTables1700000000044,
  BulkImportFeeder1700000000045,
  CreateWebAuthnTables1700000000046,
  AddOrgSkiptraceKey1700000000047,
  ProviderEnrollment1700000000048,
  AddDirectoryFields1700000000049,
  CreateSkipTraceLookups1700000000051,
  CreateVoiceCalls1700000000052,
  WidenQaQuestionStatus1700000000053,
  AddQaAnswerStatus1700000000054,
  CreateCreditMonitoringTables1700000000055,
  AddDirectoryClickTargets1700000000056,
  CreateReportImportTables1700000000057,
  CreateReferralPartnerTables1700000000058,
  EnableRLSPublicTables1700000000059,
  AddEnrollmentState1700000000060,
  AddPhoneVerifiedAt1700000000061,
  CreateDisputeTables1700000000062,
  CreateSprintMailTables1700000000063,
  CreateReferralMilestones1700000000064,
  CreateSmsAlertTables1700000000065,
  AlterEsignForAcknowledgments1700000000066,
  CreateCorrespondenceTable1700000000069,
  CreateDisputeProTable1700000000070,
  AddDebtAccountLast41700000000071,
  AddDisputeItemPriority1700000000072,
  CreateUserGoals1700000000073,
  AddImportBureauData1700000000074,
  AddPersonalInfoItemType1700000000075,
  AddLetterUserEdit1700000000076,
  CreateCloseFlowEvents1700000000077,
  CreateLenderPullTables1700000000078,
  AddUserBureauFreezes1700000000079,
  CreateCardOfferTables1700000000081,
  CreateSpecialtyBureauTables1700000000082,
  SprintMailStandalone1700000000083,
  CreateSalesRepAttribution1700000000084,
  CreateConsumerReferrals1700000000085,
  AddPartnerMilestoneEmailThrottle1700000000086,
  BackfillConsumerReferralCodes1700000000087,
  CreateSettlementToolkitTables1700000000088,
  SeedSmartCreditMonitoringOffer1700000000089,
  AddOutreachLeadFields1700000000090,
  CreateBehavioralEmailLogs1700000000091,
  CreateVipFundingMatchTables1700000000092,
  CreateExclusiveWaitlist1700000000093,
  CreateAdminImpersonationLogs1700000000094,
  CreateAffiliateClicks1700000000097,
];

async function ensureMigrationsTable(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`
    CREATE TABLE IF NOT EXISTS "migrations" (
      "id" SERIAL PRIMARY KEY,
      "name" varchar(255) NOT NULL UNIQUE,
      "applied_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function hasMigrationBeenApplied(
  queryRunner: QueryRunner,
  migrationName: string,
): Promise<boolean> {
  const appliedMigrations: { id: number }[] = await queryRunner.query(
    'SELECT "id" FROM "migrations" WHERE "name" = $1 LIMIT 1',
    [migrationName],
  );

  return appliedMigrations.length > 0;
}

async function runMigration(): Promise<void> {
  await dataSource.initialize();
  console.log('Database connected');

  const queryRunner = dataSource.createQueryRunner();

  try {
    await queryRunner.connect();
    await ensureMigrationsTable(queryRunner);

    for (const Migration of migrations) {
      const migration = new Migration();
      const migrationName = migration.name || Migration.name;

      if (await hasMigrationBeenApplied(queryRunner, migrationName)) {
        console.log(`Skipping already applied migration: ${migrationName}`);
        continue;
      }

      console.log(`Running migration: ${migrationName}`);
      await queryRunner.startTransaction();

      try {
        await migration.up(queryRunner);
        await queryRunner.query(
          'INSERT INTO "migrations" ("name") VALUES ($1)',
          [migrationName],
        );
        await queryRunner.commitTransaction();
        console.log(`Completed migration: ${migrationName}`);
      } catch (error) {
        if (queryRunner.isTransactionActive) {
          await queryRunner.rollbackTransaction();
        }
        console.error(`Migration failed: ${migrationName}`, error);
        throw error;
      }
    }

    console.log('All migrations completed successfully');
  } finally {
    if (queryRunner.isReleased === false) {
      await queryRunner.release();
    }

    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

runMigration().catch((error) => {
  console.error('Migration runner failed:', error);
  process.exitCode = 1;
});
