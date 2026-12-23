// Exact TCPA disclosure text shown next to the consent checkbox. This is
// sent to the backend and stored on the lead record so there is a verifiable
// audit trail of what the consumer agreed to. If this text changes, bump both
// page versions so historical consent records remain attributable.
export const TCPA_CONSENT_LANGUAGE =
  'By checking this box, I expressly agree that Settle In Peace and its partner debt relief providers may contact me at the phone number and email I provided using automated technology, including autodialed or prerecorded calls and text messages, about debt-relief options. I understand that consent is not required to purchase goods or services, that standard message and data rates may apply, and that I may opt out at any time.';

export const ASSESSMENT_CONSENT_PAGE_VERSION = 'assessment-v2';
export const ASSESSMENT_CHAT_CONSENT_PAGE_VERSION = 'assessment-chat-v2';
