// Compile-time feature gates for the iOS App Store build.
//
// coaching: SI Coach chat + coaching budgets/goals are PAID digital features
// sold through Stripe web checkout. App Store guideline 3.1.1 requires digital
// content consumed in-app to be purchasable via In-App Purchase — linking out
// to web checkout alone is not compliant, and accessing externally-purchased
// digital content in-app without IAP violates the multiplatform rule.
// Gated OFF until IAP ships. Flip to true ONLY after In-App Purchase is
// implemented and verified — never before, or the build is guaranteed rejection
// bait (portfolio preflight RULE 1, written from real rejections).
export const FEATURES = {
  coaching: false,
  // Credit monitoring membership is a paid third-party subscription. Mobile
  // enrollment stays off until the purchase path is implemented compliantly;
  // users who already activated monitoring can still view/manage status here.
  creditMonitoringEnrollment: false,
} as const;
