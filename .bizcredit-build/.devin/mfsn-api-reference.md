# MyFreeScoreNow API reference extraction — 2026-12-03

## Extraction provenance and credential status

- Source: live vendor payload `GET https://uat-api.myfreescorenow.com/api/admin/get-Api-Details`, fetched through the documented MFSN bearer-token login using the existing oracle API-user credential. This is the same payload that powers the affiliate dashboard **APIs-Automation → API Reference** UI.
- Dashboard UI login itself is **blocked**: the oracle `MFSN_API_EMAIL` is an API identifier rather than an email address, so the browser form rejected it client-side; one real attempt with the vaulted `gmail-settle` password then failed and the portal now shows **“Invalid credentials. You have 2 attempt(s) left.”** Per the rate-limit rule, no further login attempts were made. `.devin/NEEDS_HUMAN.md` has the owner-login escalation.
- `.devin` is committed in this repo, so **no client tokens, bearer tokens, passwords, or full credential values are recorded here**.
- The API user visible through the official user-profile endpoint is active as an API user (`role_id=12`, `api_access=1`, `is_active=1`, company master id `33656`) but is a sandbox/UAT-style `API#UserTest_…` identifier. `apiKeyAccess` is null for that API user.
- Production status is **not verified**. Production `/api/auth/login` validates that `email` really is email-format and rejects the current UAT-style identifier with 422 before authentication. The dashboard production-approval indicator, production API-user credentials, production client token, production plan IDs, and commission pages still require the owner affiliate-dashboard session.

## Client token

- Production `MFSN_CLIENT_TOKEN`: **not found** (requires My Profile / affiliate dashboard access).
- Vendor FAQ says UAT uses a static generic test client token, while production uses either the enrolled member's authenticated client token or a master production affiliate token generated under **My Profile**. The token value is intentionally not copied into this committed file.
- `fetch-3B-json`, member 3B status/refresh/history, and 3B print all require `client_token` in addition to bearer authentication.

## Plan IDs and prices

### Confirmed UAT / sandbox plans (live `GET /api/auth/enrollment/plan-details/{planId}`, 2026-12-03)

| planId | trial / upfront | monthly | quarterly | halfyearly | annually | offer text |
|---|---|---:|---:|---:|---:|---|
| `B01A0001` | no trial; initial amount $39.90 | $39.90 | $107.73 (10% off $119.70) | $203.49 (15% off $239.40; 3 installments of $67.83) | $383.04 (20% off $478.80; 3 installments of $127.68) | 3-bureau scores/report now, new 3B report monthly, $39.90 membership charged |
| `B02A0001` | 7-day trial; $1 upfront activation | $29.90 after trial | $80.73 (10% off $89.70) | $152.49 (15% off $179.40) | $287.04 (20% off $358.80) | $1 upfront, then $29.90/month automatically after 7-day trial |

Vendor FAQ explicitly says **do not use `B01A0001`/`B02A0001` in production**; production uses the assigned Plan ID from the portal **My Links** page. Production plan IDs are still unknown because My Links is owner-dashboard-gated.

### Product segments

The enrollment lifecycle exists in three path segments: `member`, `credit`, and `funding`. The 1B report endpoint is documented for `credit` and `funding` (its generic/member fields in the vendor payload also point at `credit`, not a separate member report path).

## Implementation comparison — `settle-api/src/credit-bureau/providers/myfreescorenow.provider.ts`

### Exact matches confirmed

The implementation's core endpoint map matches the current vendor payload:

- `POST /api/auth/login` and `POST /api/auth/logout`
- `POST /api/auth/enrollment/{member|credit|funding}/start-enroll`
- `POST /api/auth/enrollment/{member|credit|funding}/send-link`
- `POST /api/auth/enrollment/{member|credit|funding}/validate-link`
- `POST /api/auth/enrollment/{member|credit|funding}/enroll`
- `POST /api/auth/enrollment/{member|credit|funding}/payment`
- `GET /api/auth/enrollment/plan-details/{planId}`
- `GET /api/auth/member/check-status/{email}`
- `POST /api/auth/enrollment/{credit|funding}/getOneBReport`
- `POST /api/auth/fetch-3B-json`
- `POST /api/auth/clear-ssn` (UAT only)
- `POST /api/auth/cancel-enrollment` (UAT only)

### Mismatches / verification findings

1. **SMFA `subjectType` enum is wrong in the implementation**: provider type uses `'Email' | 'Sms'`; vendor schema says supported values are `"Email"` and `"MDN"` (Mobile Directory Number).
2. **Payment `term` enum is wrong**: implementation accepts `'monthly' | 'yearly'`; vendor schema says `monthly`, `quarterly`, `halfyearly`, or `annually`. `yearly` is not documented.
3. **Payment `installment` type/requiredness mismatches**: implementation has optional string `installment?: string`; vendor schema has required boolean `installment` (`false` for standard payment).
4. **`fetch-3B-json` body encoding ambiguity**: vendor text repeatedly says `email` and `client_token` are form-data parameters, while the implementation sends JSON. A live UAT probe with a dummy member showed both JSON and form-url-encoded bodies reach credential validation rather than missing-field validation, so JSON is syntactically accepted in UAT; production should still be verified.
5. **Response normalization is not shaped like the vendor responses**:
   - 1B success is `{ success, message, scoreData: { score, generatedDate }, reportData: { inquires, publicRecords, collectionCount, chargeOffCount, totalNeagtiveItems, creditAvailable }, isEligibleJson }` — not `bureaus`/`tradelines`.
   - 3B success is `{ success, message, data: { providerViews: [{ provider, summary, revolvingAccounts, installmentAccounts, otherAccounts, inquiries, collections }] } }` — not a top-level `bureaus` array. Current `normalizeResponse()` will mostly return empty scores/tradelines unless mapping is added.
6. **Additional production-relevant 3B endpoints are absent from the provider**: status-check, refresh, check-history, and EPIC Pro print (all documented below).
7. **Vendor docs internally conflict on cleanup paths**: the FAQ text mentions `/api/auth/enrollment/member/clear-ssn` and `/api/auth/enrollment/member/clear-enrollment`, but the authoritative machine payload says `/api/auth/clear-ssn` and `/api/auth/cancel-enrollment`; the implementation matches the machine payload.
8. **`cancelEnrollment` vendor failure example inconsistently mentions `customer_token`** even though the documented request schema is `firstName`, `lastName`, `ssn`; implementation follows the request schema.
9. **Production login identifier docs conflict with observed behavior**: FAQ says pass an `API#UserTest_XXXXX` identifier in the email/username field, and UAT accepts it; production login validation currently requires a valid email address before auth.
10. `getPlanDetails(planId?)` makes the path parameter optional, but the vendor schema requires `planId` in the path. Calls without a plan id are not a documented use.
11. `MfsnNotConfiguredError` is reused when only `MFSN_CLIENT_TOKEN` is missing; its message only mentions API user/password and should be clarified operationally.

## Commission / referral terms

Dashboard commission pages could not be accessed with the API user (unauthorized for role 12) and the affiliate UI login is rate-limited. The public affiliate agreement bundled in the MFSN app says only that a sale becomes commission-eligible when the customer completes the order form, and commissions are paid monthly by the payment method selected in the affiliate dashboard. Public third-party affiliate listings (not dashboard-verified) describe the older/CJ program as about **$50 per sale**, up to **$60** for qualified publishers, with a short/one-day referral window and monthly/net-30 style payout terms; treat those as directional only until the actual dashboard commission summary is captured.

---

# Vendor endpoint reference


## Login / bearer-token mint (`oauthToken`)

The Login API is the primary authentication endpoint used to verify a users identity and establish a secure session with the MyFreeScoreNow platform. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/login` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/login` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `email` | `string` | yes | Registered email address of the user used for authentication. |
| `password` | `string` | yes | Password associated with the user account, used to verify identity during login. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "token": "string"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `USER_NOT_FOUND` | 404 | The provided credentials are invalid, please try again with correct credentials. |
| `INVALID_CREDENTIALS` | 401 | The provided credentials are invalid, please try again with correct credentials. |

## Logout (`logout`)

The Logout API securely terminates an authenticated users active session by invalidating the access token that was issued during login. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/logout` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/logout` |

### Request parameters

_No request parameters; bearer authentication only._

### Success response schema

```json
{
  "success": "boolean",
  "message": "string"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `TOKEN_INVALID` | 401 | The provided credentials are invalid, please try again with correct credentials. |

## Start Enrollment (DIT) (`dit_response`)

The Start Enrollment API initiates the enrollment process by performing a Digital Identity Trust (DIT) verification. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/enrollment/member/start-enroll` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/enrollment/member/start-enroll` |
| production / credit | `https://api.myfreescorenow.com/api/auth/enrollment/credit/start-enroll` |
| UAT / credit | `https://uat-api.myfreescorenow.com/api/auth/enrollment/credit/start-enroll` |
| production / funding | `https://api.myfreescorenow.com/api/auth/enrollment/funding/start-enroll` |
| UAT / funding | `https://uat-api.myfreescorenow.com/api/auth/enrollment/funding/start-enroll` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `firstName` | `string` | yes | Applicant's first name. Only letters, spaces, apostrophes (') and hyphens (-) are allowed. |
| `middleName` | `string` | no | Applicant's middle name. Optional. |
| `lastName` | `string` | yes | Applicant's last name. Only letters, spaces, apostrophes (') and hyphens (-) are allowed. |
| `addressLine1` | `string` | yes | Primary street address. Must contain both letters and at least one number. Only letters, numbers, spaces, periods (.), commas (,), # and hyphens (-) are allowed. |
| `addressLine2` | `string` | no | Apartment, suite, unit, or other secondary address information. Optional. |
| `city` | `string` | yes | City of residence. Only letters, spaces, apostrophes (') and hyphens (-) are allowed. |
| `region` | `string` | yes | State or region code. Alphabetic characters only (for example: CA, NY, TX). |
| `postalCode` | `string` | yes | ZIP or postal code. Numeric characters only. |
| `dob` | `string` | yes | Applicant's date of birth in MM/DD/YYYY format. |
| `ssn` | `string` | yes | Social Security Number (SSN). Numeric characters only. |
| `number` | `string` | yes | 10-digit mobile phone number. Must start with a digit between 1 and 9. |
| `email` | `string` | yes | Valid email address. |
| `consentURL` | `string` | yes | Valid HTTPS or HTTP URL where the applicant has provided consent. |
| `type` | `string` | yes | Enrollment type. Alphabetic characters only. |
| `planId` | `string` | yes | Plan identifier. Only letters and numbers are allowed. |
| `password` | `string` | yes | Account password. Must be at least 8 characters long. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "correlationId": "string",
  "decision": "string"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `VALIDATION_FAILED` | 422 | One or more request parameters failed validation. Review the validation errors and submit the request again with valid values. |
| `INVALID_TOKEN` | 401 | The access token is missing, invalid, or has expired. Generate a new access token and include it in the Authorization header. |
| `INVALID_PLAN` | 422 | The provided Plan ID does not exist or is not valid. |
| `EMAIL_ALREADY_EXISTS` | 409 | The provided email address is already associated with an existing member account. |
| `SSN_ALREADY_EXISTS` | 409 | The provided Social Security Number (SSN) is already associated with an existing user. |
| `DIT_VERIFICATION_FAILED` | 422 | The Digital Identity Trust (DIT) verification request could not be completed successfully. Review the returned error details before retrying. |
| `DIT_REVIEW` | 200 | The DIT verification completed with a Review decision. The applicant requires additional verification before enrollment can continue. |
| `DIT_DENY` | 200 | The DIT verification completed with a Deny decision. The applicant is not eligible to continue the enrollment process, make sure the provided details are correct. |
| `INTERNAL_SERVER_ERROR` | 500 | An unexpected server error occurred while processing the request. Please try again later or contact support if the problem persists. |

### Vendor operational notes

- **DIT Decision:** Approve: The applicant's identity has been successfully verified and enrollment may continue. Review: Additional verification or manual review is required before enrollment can continue. Deny: Identity verification failed or fraud indicators were detected. The enrollment process should not continue.
- **Important:** This API must be called before the Send Link (SMFA), Enrollment, Payment, or any report APIs. Only applicants with an Approve decision should proceed to the next enrollment step. If the decision is Review or Deny, follow the appropriate business workflow before allowing the applicant to continue.

## SMFA Send Link (`smfa_send_response`)

The Send Link API initiates the Secure Multi-Factor Authentication (SMFA) process by sending a secure authentication link to the applicants registered mobile number or email address. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/enrollment/member/send-link` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/enrollment/member/send-link` |
| production / credit | `https://api.myfreescorenow.com/api/auth/enrollment/credit/send-link` |
| UAT / credit | `https://uat-api.myfreescorenow.com/api/auth/enrollment/credit/send-link` |
| production / funding | `https://api.myfreescorenow.com/api/auth/enrollment/funding/send-link` |
| UAT / funding | `https://uat-api.myfreescorenow.com/api/auth/enrollment/funding/send-link` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `correlationId` | `string` | yes | Unique correlation identifier returned by the Start Enrollment (DIT) API. This value is used to associate the SMFA request with the previously verified applicant. |
| `subjectIdentifier` | `string` | yes | The applicant's registered email address or mobile phone number where the SMFA authentication link will be sent. |
| `subjectType` | `string` | yes | Specifies the type of subject identifier provided. Supported values are "Email" and "MDN" (Mobile Directory Number). |
| `redirectUrl` | `string` | no | Optional URL to which the user will be redirected after successfully completing the SMFA verification. If provided, the integrating application must call the Validate Link API after the user is redirected. If omitted, the user is redirected to the default MyFreeScoreNow (MFSN) verification page, where the verification is completed automatically and no Validate Link API call is required. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "next_step": "string"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `PREVIOUS_STEPS` | 400 | Required previous steps have not been completed. Please complete all prior steps before proceeding. |
| `TOKEN_INVALID` | 401 | The provided token is invalid or expired, please enter a valid token or login again to create new. |
| `VALIDATION_FAILED` | 422 | The subjectidentifier field should match with the data that is provided while DIT verification. |

### Vendor operational notes

- **Redirect URL Behavior:** If a redirectUrl is provided in the Send Link request, the user will be redirected to the specified URL after successfully completing the SMFA verification. After the user is redirected to your application, you must call the SMFA Validate Link API to complete and validate the verification process. If a redirectUrl is not provided, the user will be redirected to the default MyFreeScoreNow (MFSN) verification page. When the default MFSN verification page is used, the SMFA verification is completed and validated automatically. In this case, the integrating application does not need to call the SMFA Validate Link API.
- **SMFA Validation:** This API only sends the secure authentication link to the applicant. If a redirectUrl is provided in the Send Link request, your application must call the Validate Link API after the user returns from the SMFA verification. The Validate Link API confirms whether the SMFA verification was completed successfully before allowing the enrollment process to continue. If a redirectUrl is not provided, the applicant is redirected to the default MyFreeScoreNow (MFSN) verification page. On the default MFSN verification page, the verification is completed and validated automatically, so the integrating application does not need to call the Validate Link API.

## SMFA Validate Link (`smfa_validate_response`)

The Validate SMFA Link API verifies the result of the Secure Multi-Factor Authentication (SMFA) after the applicant has completed the authentication process. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/enrollment/member/validate-link` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/enrollment/member/validate-link` |
| production / credit | `https://api.myfreescorenow.com/api/auth/enrollment/credit/validate-link` |
| UAT / credit | `https://uat-api.myfreescorenow.com/api/auth/enrollment/credit/validate-link` |
| production / funding | `https://api.myfreescorenow.com/api/auth/enrollment/funding/validate-link` |
| UAT / funding | `https://uat-api.myfreescorenow.com/api/auth/enrollment/funding/validate-link` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `correlationId` | `string` | yes | Users correlationId |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "path": "string"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `TOKEN_INVALID` | 401 | The provided token is invalid or expired. |
| `MISSING_PARAMETERS` | 401 | Failure message that describes, you must provide correlation id in request |
| `NOT_AUTHENTICATED` | 422 | The provided email or mobile number has been flagged with a Red or Orange risk status. |
| `PREVIOUS_STEPS` | 422 | Required previous steps have not been completed. Please complete all prior steps before proceeding. |

### Vendor operational notes

- **When Validation Is Required:** This API should only be called when a redirectUrl was provided in the Send Link API request. If no redirectUrl was provided, the applicant is redirected to the default MyFreeScoreNow (MFSN) verification page. On the default MFSN verification page, the SMFA verification is completed and validated automatically. In this scenario, the integrating application does not need to call the Validate Link API.
- **Important:** This endpoint is required only when a redirectUrl is provided in the Send Link API request. If the Send Link API does not include a redirectUrl, the SMFA verification is completed and validated automatically on the default MyFreeScoreNow (MFSN) verification page. In that case, the integrating application should not call the Validate Link API.

## Complete Enrollment (`enrollment`)

The Enrollment API completes the applicant's enrollment after all required identity verification and authentication steps have been successfully completed. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/enrollment/member/enroll` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/enrollment/member/enroll` |
| production / credit | `https://api.myfreescorenow.com/api/auth/enrollment/credit/enroll` |
| UAT / credit | `https://uat-api.myfreescorenow.com/api/auth/enrollment/credit/enroll` |
| production / funding | `https://api.myfreescorenow.com/api/auth/enrollment/funding/enroll` |
| UAT / funding | `https://uat-api.myfreescorenow.com/api/auth/enrollment/funding/enroll` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `correlationId` | `string` | yes | Users correlationId |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "next_step": "string"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `PREVIOUS_STEPS` | 400 | Required previous steps have not been completed. Please complete all prior steps before proceeding. |
| `MISSING_PARAMETERS` | 401 | Failure message that describes, you must provide correlation id in request |
| `ALREADY_ENROLLED` | 403 | The user has been already enrolled. |
| `INTERNAL_SERVER` | 500 | An unexpected error occurred on the server. Please try again later or contact support. |

### Vendor operational notes

- **Enrollment Requirements:** The applicant must have successfully completed the DIT verification process. The applicant must have successfully completed the SMFA verification process. A valid correlationId from the Start Enrollment API is required. A valid membership plan identifier (planId) must be provided. This API should be called only once all prerequisite verification steps have been completed successfully.
- **Important:** Do not call this API before DIT verification has been approved. Do not call this API until the SMFA process has been completed successfully. If any prerequisite verification fails, resolve the issue before attempting enrollment. A successful response indicates that the applicant has been successfully enrolled and their account has been created.

## Payment (`payment`)

The Payment API securely processes the applicant's payment for the selected membership plan. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/enrollment/member/payment` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/enrollment/member/payment` |
| production / credit | `https://api.myfreescorenow.com/api/auth/enrollment/credit/payment` |
| UAT / credit | `https://uat-api.myfreescorenow.com/api/auth/enrollment/credit/payment` |
| production / funding | `https://api.myfreescorenow.com/api/auth/enrollment/funding/payment` |
| UAT / funding | `https://uat-api.myfreescorenow.com/api/auth/enrollment/funding/payment` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `correlationId` | `string` | yes | Unique correlation identifier returned by the Start Enrollment API. This value associates the payment request with the previously enrolled applicant. |
| `firstName` | `string` | yes | Applicant's first name as it appears on the payment card. |
| `lastName` | `string` | yes | Applicant's last name as it appears on the payment card. |
| `cardNumber` | `string` | yes | Credit or debit card number used to process the payment. |
| `cvv` | `string` | yes | Card Verification Value (CVV/CVC). Typically a 3- or 4-digit security code printed on the payment card. |
| `billingZip` | `string` | yes | Billing ZIP or postal code associated with the payment card. Used for address verification. |
| `expiryMonth` | `integer` | yes | Expiration month of the payment card (1-12). |
| `expiryYear` | `integer` | yes | Four-digit expiration year of the payment card. |
| `term` | `string` | yes | Membership billing frequency. Supported values: monthly, quarterly, halfyearly, or annually. |
| `installment` | `boolean` | yes | Indicates whether the payment should be processed as an installment plan. Set to false for a standard payment. |

### Success response schema

```json
{
  "status": "boolean",
  "message": "string"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `CARD_DECLINED` | 400 | Card has been declined due to some reason |
| `PAYMENT_FAILED` | 400 | Payment has been failed due to some reason |
| `INTERNAL_SERVER` | 500 | Failed to retrieve the member report due to an error from the bureau. |

### Vendor operational notes

- **Important:** The applicant must be successfully enrolled before calling this API. A valid membership plan must be selected. All required payment and billing information must be provided. If the payment is declined or fails, the applicant's membership will not be activated. Sensitive payment information should always be transmitted over a secure HTTPS connection.
- **Prerequisites:** The applicant must have successfully completed enrollment. A valid access token is required. A valid membership plan must be selected. Payment should only be attempted once all required applicant and billing information has been validated.

## Plan Details (`planDetails`)

The Plan Details API retrieves detailed information about a specific membership plan using the provided Plan ID. 

**Method:** `GET`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/enrollment/plan-details/{planId}` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/enrollment/plan-details/{planId}` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `planId` | `string` | yes | Unique identifier of the membership plan whose details need to be retrieved. This value must be passed as a path parameter in the request URL. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "details": {
    "status": "boolean",
    "details": {
      "monthly": {
        "plan": "string",
        "amount": "number",
        "installments": "integer",
        "discount": "integer",
        "org_amount": "number",
        "dueDate": "string",
        "allowed": "integer",
        "monthsCount": "integer"
      },
      "quarterly": {
        "plan": "string",
        "amount": "number",
        "installments": "integer",
        "discount": "integer",
        "org_amount": "number",
        "dueDate": "string",
        "allowed": "integer",
        "monthsCount": "integer"
      },
      "halfyearly": {
        "plan": "string",
        "amount": "number",
        "installments": "integer",
        "discount": "integer",
        "org_amount": "number",
        "dueDate": "string",
        "allowed": "integer",
        "monthsCount": "integer",
        "installment_amount": "number",
        "installment_dates": [
          {
            "due": "string"
          }
        ]
      },
      "annually": {
        "plan": "string",
        "amount": "number",
        "installments": "integer",
        "discount": "integer",
        "org_amount": "number",
        "dueDate": "string",
        "allowed": "integer",
        "monthsCount": "integer",
        "installment_amount": "number",
        "installment_dates": [
          {
            "due": "string"
          }
        ]
      }
    }
  }
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `INVALID_TOKEN` | 401 | The access token is missing, invalid, or has expired. Generate a new access token and include it in the Authorization header. |
| `INVALID_PLAN` | 404 | The specified Plan ID does not exist or is not available. |
| `VALIDATION_FAILED` | 422 | The required Plan ID was not provided or is invalid. |
| `INTERNAL_SERVER_ERROR` | 500 | An unexpected server error occurred while retrieving the plan details. Please try again later. |

### Vendor operational notes

- **Important:** A valid Plan ID must be supplied in the request URL. The returned information should be displayed to the applicant before payment is initiated. The application should handle invalid or unavailable Plan IDs appropriately.
- **Prerequisites:** A valid access token is required. A valid Plan ID must be included in the request URL. This API can be called before Enrollment or Payment to display plan information.

## Check Member Status (`checkMemberStatus`)

The Member Status API retrieves the current enrollment and membership status of a member using the member's email address. 

**Method:** `GET`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/member/check-status/{email}` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/member/check-status/{email}` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `email` | `string` | yes | Email address of the member whose enrollment and membership status needs to be retrieved. This value must be passed as a path parameter in the request URL. Note: Do not include this parameter in the request payload. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "email": "string",
  "is_enrolled": "boolean",
  "current_status": "string",
  "has_credit_report": "boolean",
  "details": {
    "member_id": "integer",
    "is_active": "integer",
    "plan_id": "string",
    "enrolled_at": "string"
  }
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `INVALID_EMAIL` | 422 | The provided email address is missing or invalid. |
| `MEMBER_NOT_FOUND` | 404 | No member record was found for the provided email address. |
| `INVALID_TOKEN` | 401 | The access token is missing, invalid, or has expired. Generate a new access token and include it in the Authorization header. |
| `INTERNAL_SERVER_ERROR` | 500 | An unexpected server error occurred while retrieving the member status. Please try again later. |

## 1B Report Summary (`oneBScore`)

The OneB Report API retrieves the applicant's OneB credit report using the registered email address. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/enrollment/credit/getOneBReport` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/enrollment/credit/getOneBReport` |
| production / credit | `https://api.myfreescorenow.com/api/auth/enrollment/credit/getOneBReport` |
| UAT / credit | `https://uat-api.myfreescorenow.com/api/auth/enrollment/credit/getOneBReport` |
| production / funding | `https://api.myfreescorenow.com/api/auth/enrollment/funding/getOneBReport` |
| UAT / funding | `https://uat-api.myfreescorenow.com/api/auth/enrollment/funding/getOneBReport` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `email` | `string` | yes | Users email address used to identify and validate the request |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "scoreData": {
    "score": "integer",
    "generatedDate": "string"
  },
  "reportData": {
    "inquires": "integer",
    "publicRecords": "integer",
    "collectionCount": "integer",
    "chargeOffCount": "integer",
    "totalNeagtiveItems": "integer",
    "creditAvailable": "integer"
  },
  "isEligibleJson": "null"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `REPORT_FAILURE` | 400 | Failed to retrieve the member report due to an error from the bureau. |
| `INTERNAL_SERVER` | 500 | Failed to retrieve the member report due to an error from the bureau. |

### Vendor operational notes

- **Important:** The email address must belong to an enrolled and active member. Only authorized applications with a valid access token can retrieve the report. If no report is available for the provided email address, the API will return an appropriate error response. The returned report should be treated as sensitive information and handled securely.
- **Prerequisites:** The applicant must have successfully completed enrollment. A valid access token is required to access this endpoint. The registered email address must match an existing enrolled member. This API should only be called after the applicant has been successfully enrolled.

## 3B Report Summary (`threeBReport`)

The 3B Report API retrieves the applicant's comprehensive three-bureau (3B) credit report after the enrollment process has been successfully completed. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/fetch-3B-json` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/fetch-3B-json` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `email` | `string` | yes | User's email address used to identify and validate the request. |
| `client_token` | `string` | yes | Unique client authentication token issued by the system. Used to identify and authenticate the client making the API request. The token shown in bracket (MAPIK#<redacted>) is specific to the example email and will only work for that example account. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "data": {
    "providerViews": [
      {
        "provider": "string",
        "summary": "{'id': 'string', 'reportGenerated': 'integer', 'creditFileSecurityFreezeFlag': 'boolean', 'reportType': 'string', 'provider': 'string', 'subject': {'provider': 'string', 'currentName': {'lastName': 'string', 'firstName': 'string', 'middleName': 'null', 'suffix': 'null'}, 'aliases': 'null', 'currentAddress': {'country': {'code': 'string', 'name': 'null'}, 'line1': 'string', 'line2': 'null', 'line3': 'string', 'line4': 'string', 'line5': 'string', 'firstReportedDate': 'integer', 'lastReportedDate': 'integer', 'phone': 'null'}, 'previousAddresses': 'null', 'homePhone': 'null', 'mobilePhone': 'null', 'nationalIdentifier': 'string', 'dateOfBirth': 'null', 'dateOfDeath': 'null', 'employmentHistory': 'null'}, 'creditScore': {'score': 'integer', 'provider': 'string', 'scoreRanges': [], 'loanRiskRanges': [], 'scoreReasons': [{'code': 'string', 'description': 'string', 'creditScoreFactorEffect': 'string'}]}, 'revolvingAccounts': {'balance': {'amount': 'integer', 'currency': 'string'}, 'creditLimit': {'amount': 'integer', 'currency': 'string'}, 'available': {'amount': 'integer', 'currency': 'string'}, 'monthlyPaymentAmount': {'amount': 'integer', 'currency': 'string'}, 'debtToCreditRatio': 'integer', 'totalAccounts': 'integer', 'totalNegativeAccounts': 'integer', 'totalAccountsWithBalance': 'integer'}, 'mortgageAccounts': 'null', 'installmentAccounts': {'balance': {'amount': 'integer', 'currency': 'string'}, 'creditLimit': {'amount': 'integer', 'currency': 'string'}, 'available': {'amount': 'integer', 'currency': 'string'}, 'monthlyPaymentAmount': {'amount': 'integer', 'currency': 'string'}, 'debtToCreditRatio': 'integer', 'totalAccounts': 'integer', 'totalNegativeAccounts': 'integer', 'totalAccountsWithBalance': 'integer'}, 'otherAccounts': 'null', 'totalOpenAccounts': {'balance': {'amount': 'integer', 'currency': 'string'}, 'creditLimit': {'amount': 'integer', 'currency': 'string'}, 'available': {'amount': 'integer', 'currency': 'string'}, 'monthlyPaymentAmount': {'amount': 'integer', 'currency': 'string'}, 'debtToCreditRatio': 'integer', 'totalAccounts': 'integer', 'totalNegativeAccounts': 'integer', 'totalAccountsWithBalance': 'integer'}, 'lengthOfCreditHistoryMonths': 'integer', 'totalNegativeAccounts': 'integer', 'averageAccountAgeMonths': 'integer', 'oldestAccountOpenDate': 'integer', 'oldestAccountName': 'string', 'mostRecentAccountOpenDate': 'integer', 'mostRecentAccountName': 'string', 'totalConsumerStatements': 'integer', 'mostRecentInquiryDate': 'null', 'mostRecentInquiryName': 'null', 'totalPersonalInformation': 'integer', 'totalInquires': 'integer', 'totalPublicRecords': 'integer', 'totalCollections': 'integer', 'disputeInformation': {'contactName': 'string', 'address': {'country': {'code': 'string', 'name': 'null'}, 'line1': 'string', 'line2': 'null', 'line3': 'string', 'line4': 'string', 'line5': 'string', 'firstReportedDate': 'null', 'lastReportedDate': 'null', 'phone': 'null'}, 'phone': {'countryCode': 'string', 'areaCode': 'string', 'exchange': 'string', 'extension': 'string'}}, 'totalAccounts': 'integer', 'totalBalance': 'integer', 'totalPayment': 'integer'}|null|null",
        "revolvingAccounts": [
          {
            "provider": "string",
            "id": "string",
            "tradeIdentifier": "string",
            "accountOpen": "boolean",
            "accountName": "string",
            "psoName": "null",
            "contactInformation": {
              "contactName": "string",
              "address": {
                "country": {
                  "code": "string",
                  "name": "null"
                },
                "line1": "null",
                "line2": "null",
                "line3": "null",
                "line4": "null",
                "line5": "null",
                "firstReportedDate": "null",
                "lastReportedDate": "null",
                "phone": "null"
              },
              "phone": "null"
            },
            "accountNumber": "string",
            "accountStatus": "string",
            "paymentResponsibility": "null|string|string|string|string|string|string|string|string|string|null|string|string",
            "highCreditAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "accountType": "string",
            "creditLimitAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "termDurationMonths": "integer",
            "termFrequency": "null",
            "dateOpened": "integer",
            "balanceAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "reportedDate": "integer",
            "pastDueAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "lastPaymentDate": "null",
            "actualPayment": "null",
            "monthlyPayment": {
              "amount": "integer",
              "currency": "string"
            },
            "lastActivityDate": "null",
            "majorDelinquencyFirstReportedDate": "null",
            "monthsReviewed": "integer",
            "creditorClassification": "string",
            "activityDesignator": "string",
            "chargeOffAmount": "null",
            "deferredPaymentStartDate": "null",
            "balloonPaymentAmount": "null",
            "balloonPaymentDate": "null",
            "dateClosed": "null",
            "loanType": {
              "code": "string",
              "description": "string"
            },
            "firstDelinquencyDate": "null",
            "comments": "[{'code': 'string', 'description': 'string'}]|null|null|null|null|[{'code': 'string', 'description': 'string'}]",
            "paymentHistory": "null",
            "trendedDataHistory": {
              "name": "null",
              "trendedDataList": "null"
            },
            "isNegative": "boolean",
            "originalCreditor": "string",
            "disputeFlag": "boolean",
            "accountRating": "string",
            "isDelinquent": "boolean",
            "late30Count": "integer",
            "late60Count": "integer",
            "late90Count": "integer"
          }
        ],
        "mortgageAccounts": "null|[]|[]",
        "installmentAccounts": [
          {
            "provider": "string",
            "id": "string",
            "tradeIdentifier": "string",
            "accountOpen": "boolean",
            "accountName": "string",
            "psoName": "null",
            "contactInformation": {
              "contactName": "string",
              "address": {
                "country": {
                  "code": "string",
                  "name": "null"
                },
                "line1": "null",
                "line2": "null",
                "line3": "null",
                "line4": "null",
                "line5": "null",
                "firstReportedDate": "null",
                "lastReportedDate": "null",
                "phone": "null"
              },
              "phone": "null"
            },
            "accountNumber": "string",
            "accountStatus": "string",
            "paymentResponsibility": "string",
            "highCreditAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "accountType": "string",
            "creditLimitAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "termDurationMonths": "integer",
            "termFrequency": "null",
            "dateOpened": "integer",
            "balanceAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "reportedDate": "integer",
            "pastDueAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "lastPaymentDate": "null",
            "actualPayment": "null",
            "monthlyPayment": {
              "amount": "integer",
              "currency": "string"
            },
            "lastActivityDate": "null",
            "majorDelinquencyFirstReportedDate": "null",
            "monthsReviewed": "integer",
            "creditorClassification": "string",
            "activityDesignator": "string",
            "chargeOffAmount": "null",
            "deferredPaymentStartDate": "null",
            "balloonPaymentAmount": "null",
            "balloonPaymentDate": "null",
            "dateClosed": "null",
            "loanType": {
              "code": "string",
              "description": "string"
            },
            "firstDelinquencyDate": "null",
            "comments": "[{'code': 'string', 'description': 'string'}]|null|null",
            "paymentHistory": "null",
            "trendedDataHistory": {
              "name": "null",
              "trendedDataList": "null"
            },
            "isNegative": "boolean",
            "originalCreditor": "string",
            "disputeFlag": "boolean",
            "accountRating": "string",
            "isDelinquent": "boolean",
            "late30Count": "integer",
            "late60Count": "integer",
            "late90Count": "integer"
          }
        ],
        "otherAccounts": [],
        "inquiries": "null|[]|[]",
        "consumerStatements": "null|[]|[]",
        "publicRecords": "null",
        "collections": "null|[]|[]",
        "errorCode": "string",
        "errorDescription": [
          "string"
        ]
      }
    ],
    "id": "string",
    "reportType": "string",
    "generatedDate": "integer"
  }
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `ACCESS_TOKEN_REQUIRED` | 401 | Required access token in authorization. |
| `USER_NOT_FOUND` | 404 | The user is not enrolled yet. |
| `INTERNAL_SERVER` | 500 | An unexpected error occurred on the server. Please try again later or contact support. |

### Vendor operational notes

- **Important:** The applicant must have successfully completed enrollment before calling this API. A valid access token is required. The applicant must have an active membership. The returned credit report contains sensitive information and should be handled securely in accordance with applicable data protection and compliance requirements.
- **Prerequisites:** The applicant must have successfully completed enrollment. A valid access token is required. The applicant must have an active membership. This API should only be called for authorized users who are eligible to access their three-bureau credit report.

## Fetch 3B JSON (`fetch3BJson`)

The Fetch 3B Credit Report API retrieves the consumer's three-bureau credit report using the provided email address and client token. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/fetch-3B-json` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/fetch-3B-json` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `email` | `string` | yes | Email address of the member whose three-bureau credit report needs to be retrieved. Note: This parameter must be included in the form-data request. |
| `client_token` | `string` | yes | Client authentication token used to authorize the request to retrieve the three-bureau credit report. Note: This parameter must be included in the form-data request and should be kept secure. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "data": {
    "providerViews": [
      {
        "provider": "string",
        "summary": "{'id': 'string', 'reportGenerated': 'integer', 'creditFileSecurityFreezeFlag': 'boolean', 'reportType': 'string', 'provider': 'string', 'subject': {'provider': 'string', 'currentName': {'lastName': 'string', 'firstName': 'string', 'middleName': 'null', 'suffix': 'null'}, 'aliases': 'null', 'currentAddress': {'country': {'code': 'string', 'name': 'null'}, 'line1': 'string', 'line2': 'null', 'line3': 'string', 'line4': 'string', 'line5': 'string', 'firstReportedDate': 'integer', 'lastReportedDate': 'integer', 'phone': 'null'}, 'previousAddresses': 'null', 'homePhone': 'null', 'mobilePhone': 'null', 'nationalIdentifier': 'string', 'dateOfBirth': 'null', 'dateOfDeath': 'null', 'employmentHistory': 'null'}, 'creditScore': {'score': 'integer', 'provider': 'string', 'scoreRanges': [], 'loanRiskRanges': [], 'scoreReasons': [{'code': 'string', 'description': 'string', 'creditScoreFactorEffect': 'string'}]}, 'revolvingAccounts': {'balance': {'amount': 'integer', 'currency': 'string'}, 'creditLimit': {'amount': 'integer', 'currency': 'string'}, 'available': {'amount': 'integer', 'currency': 'string'}, 'monthlyPaymentAmount': {'amount': 'integer', 'currency': 'string'}, 'debtToCreditRatio': 'integer', 'totalAccounts': 'integer', 'totalNegativeAccounts': 'integer', 'totalAccountsWithBalance': 'integer'}, 'mortgageAccounts': 'null', 'installmentAccounts': {'balance': {'amount': 'integer', 'currency': 'string'}, 'creditLimit': {'amount': 'integer', 'currency': 'string'}, 'available': {'amount': 'integer', 'currency': 'string'}, 'monthlyPaymentAmount': {'amount': 'integer', 'currency': 'string'}, 'debtToCreditRatio': 'integer', 'totalAccounts': 'integer', 'totalNegativeAccounts': 'integer', 'totalAccountsWithBalance': 'integer'}, 'otherAccounts': 'null', 'totalOpenAccounts': {'balance': {'amount': 'integer', 'currency': 'string'}, 'creditLimit': {'amount': 'integer', 'currency': 'string'}, 'available': {'amount': 'integer', 'currency': 'string'}, 'monthlyPaymentAmount': {'amount': 'integer', 'currency': 'string'}, 'debtToCreditRatio': 'integer', 'totalAccounts': 'integer', 'totalNegativeAccounts': 'integer', 'totalAccountsWithBalance': 'integer'}, 'lengthOfCreditHistoryMonths': 'integer', 'totalNegativeAccounts': 'integer', 'averageAccountAgeMonths': 'integer', 'oldestAccountOpenDate': 'integer', 'oldestAccountName': 'string', 'mostRecentAccountOpenDate': 'integer', 'mostRecentAccountName': 'string', 'totalConsumerStatements': 'integer', 'mostRecentInquiryDate': 'null', 'mostRecentInquiryName': 'null', 'totalPersonalInformation': 'integer', 'totalInquires': 'integer', 'totalPublicRecords': 'integer', 'totalCollections': 'integer', 'disputeInformation': {'contactName': 'string', 'address': {'country': {'code': 'string', 'name': 'null'}, 'line1': 'string', 'line2': 'null', 'line3': 'string', 'line4': 'string', 'line5': 'string', 'firstReportedDate': 'null', 'lastReportedDate': 'null', 'phone': 'null'}, 'phone': {'countryCode': 'string', 'areaCode': 'string', 'exchange': 'string', 'extension': 'string'}}, 'totalAccounts': 'integer', 'totalBalance': 'integer', 'totalPayment': 'integer'}|null|null",
        "revolvingAccounts": [
          {
            "provider": "string",
            "id": "string",
            "tradeIdentifier": "string",
            "accountOpen": "boolean",
            "accountName": "string",
            "psoName": "null",
            "contactInformation": {
              "contactName": "string",
              "address": {
                "country": {
                  "code": "string",
                  "name": "null"
                },
                "line1": "null",
                "line2": "null",
                "line3": "null",
                "line4": "null",
                "line5": "null",
                "firstReportedDate": "null",
                "lastReportedDate": "null",
                "phone": "null"
              },
              "phone": "null"
            },
            "accountNumber": "string",
            "accountStatus": "string",
            "paymentResponsibility": "null|string|string|string|string|string|string|string|string|string|null|string|string",
            "highCreditAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "accountType": "string",
            "creditLimitAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "termDurationMonths": "integer",
            "termFrequency": "null",
            "dateOpened": "integer",
            "balanceAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "reportedDate": "integer",
            "pastDueAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "lastPaymentDate": "null",
            "actualPayment": "null",
            "monthlyPayment": {
              "amount": "integer",
              "currency": "string"
            },
            "lastActivityDate": "null",
            "majorDelinquencyFirstReportedDate": "null",
            "monthsReviewed": "integer",
            "creditorClassification": "string",
            "activityDesignator": "string",
            "chargeOffAmount": "null",
            "deferredPaymentStartDate": "null",
            "balloonPaymentAmount": "null",
            "balloonPaymentDate": "null",
            "dateClosed": "null",
            "loanType": {
              "code": "string",
              "description": "string"
            },
            "firstDelinquencyDate": "null",
            "comments": "[{'code': 'string', 'description': 'string'}]|null|null|null|null|[{'code': 'string', 'description': 'string'}]",
            "paymentHistory": "null",
            "trendedDataHistory": {
              "name": "null",
              "trendedDataList": "null"
            },
            "isNegative": "boolean",
            "originalCreditor": "string",
            "disputeFlag": "boolean",
            "accountRating": "string",
            "isDelinquent": "boolean",
            "late30Count": "integer",
            "late60Count": "integer",
            "late90Count": "integer"
          }
        ],
        "mortgageAccounts": "null|[]|[]",
        "installmentAccounts": [
          {
            "provider": "string",
            "id": "string",
            "tradeIdentifier": "string",
            "accountOpen": "boolean",
            "accountName": "string",
            "psoName": "null",
            "contactInformation": {
              "contactName": "string",
              "address": {
                "country": {
                  "code": "string",
                  "name": "null"
                },
                "line1": "null",
                "line2": "null",
                "line3": "null",
                "line4": "null",
                "line5": "null",
                "firstReportedDate": "null",
                "lastReportedDate": "null",
                "phone": "null"
              },
              "phone": "null"
            },
            "accountNumber": "string",
            "accountStatus": "string",
            "paymentResponsibility": "string",
            "highCreditAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "accountType": "string",
            "creditLimitAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "termDurationMonths": "integer",
            "termFrequency": "null",
            "dateOpened": "integer",
            "balanceAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "reportedDate": "integer",
            "pastDueAmount": {
              "amount": "integer",
              "currency": "string"
            },
            "lastPaymentDate": "null",
            "actualPayment": "null",
            "monthlyPayment": {
              "amount": "integer",
              "currency": "string"
            },
            "lastActivityDate": "null",
            "majorDelinquencyFirstReportedDate": "null",
            "monthsReviewed": "integer",
            "creditorClassification": "string",
            "activityDesignator": "string",
            "chargeOffAmount": "null",
            "deferredPaymentStartDate": "null",
            "balloonPaymentAmount": "null",
            "balloonPaymentDate": "null",
            "dateClosed": "null",
            "loanType": {
              "code": "string",
              "description": "string"
            },
            "firstDelinquencyDate": "null",
            "comments": "[{'code': 'string', 'description': 'string'}]|null|null",
            "paymentHistory": "null",
            "trendedDataHistory": {
              "name": "null",
              "trendedDataList": "null"
            },
            "isNegative": "boolean",
            "originalCreditor": "string",
            "disputeFlag": "boolean",
            "accountRating": "string",
            "isDelinquent": "boolean",
            "late30Count": "integer",
            "late60Count": "integer",
            "late90Count": "integer"
          }
        ],
        "otherAccounts": [],
        "inquiries": "null|[]|[]",
        "consumerStatements": "null|[]|[]",
        "publicRecords": "null",
        "collections": "null|[]|[]",
        "errorCode": "string",
        "errorDescription": [
          "string"
        ]
      }
    ],
    "id": "string",
    "reportType": "string",
    "generatedDate": "integer"
  }
}
```

_Note: vendor example malformed (Expecting property name enclosed in double quotes: line 149 column 29 (char 8535)); schema copied from duplicate 3B Report entry._

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `VALIDATION_ERROR` | 422 | The required email and client token fields were not provided in the request. |
| `INVALID_EMAIL` | 422 | The provided email address is not in a valid email format. |
| `INVALID_CREDENTIALS` | 401 | The provided email address or client token is incorrect. |
| `TOKEN_MISSING` | 401 | The access token was not provided in the request. A valid access token is required to access the API. |
| `TOKEN_INVALID` | 401 | The provided access token is invalid or has expired. The application must authenticate again and provide a valid access token. |
| `USER_NOT_FOUND` | 404 | No user was found for the provided authentication details. |
| `USER_SUSPENDED` | 403 | The user associated with the provided authentication details is suspended and cannot access the credit report. |
| `REPORT_FETCH_FAILED` | 500 | The three-bureau credit report could not be retrieved. The application should handle the failure appropriately and may retry the request when applicable. |

### Vendor operational notes

- **Important:** A valid email address must be provided. A valid client token must be provided. The email and client token must be submitted as form-data parameters. The API may return information from multiple credit reporting providers. Credit report data contains sensitive consumer information and should be handled securely. The application should not expose sensitive information such as Social Security numbers or other personally identifiable information unnecessarily. The application should handle cases where credit report information is unavailable or cannot be retrieved.

## Member 3B Status Check (`member3BStatusCheck`)

The Member 3B Report Status Check API retrieves the current status of a member's three-bureau credit report. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/member/3B/status-check` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/member/3B/status-check` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `email` | `string` | yes | Email address of the member whose three-bureau credit report status needs to be checked. Note: This parameter is used to identify the member whose report status should be retrieved. |
| `client_token` | `string` | yes | Client authentication token used to authenticate the API request and identify the authorized API user. Note: This value should be kept secure and should not be exposed publicly. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "refresh_available": "boolean",
  "last_report_date": "integer"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `VALIDATION_ERROR` | 422 | The required email and client token fields were not provided in the request. |
| `INVALID_EMAIL` | 422 | The provided email address is not in a valid email format. |
| `INVALID_CREDENTIALS` | 401 | The provided email address or client token is incorrect. |
| `TOKEN_MISSING` | 401 | The access token was not provided in the request. A valid access token is required to access the API. |
| `TOKEN_INVALID` | 401 | The provided access token is invalid or has expired. The application must authenticate again and provide a valid access token. |
| `USER_NOT_FOUND` | 404 | No user was found for the provided authentication details. |
| `USER_SUSPENDED` | 403 | The API user associated with the provided authentication details is suspended and cannot access the member report status. |
| `REPORT_FETCH_FAILED` | 500 | The member's three-bureau credit report status could not be retrieved. |

## Member 3B Refresh (`member3BRefresh`)

The Member 3B Report Refresh API refreshes the three-bureau credit report for an existing member. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/member/3B/refresh` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/member/3B/refresh` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `email` | `string` | yes | Email address of the member whose three-bureau credit report needs to be refreshed. Note: This parameter is used to identify the member whose credit report should be refreshed. |
| `client_token` | `string` | yes | Client authentication token used to authenticate the API request and identify the authorized API user. Note: This value is sensitive and should be kept secure. Do not expose the actual client token in public documentation. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "email": "string",
  "generated_at": "string"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `VALIDATION_ERROR` | 422 | The required email and client token fields were not provided in the request. |
| `INVALID_EMAIL` | 422 | The provided email address is not in a valid email format. |
| `INVALID_CREDENTIALS` | 401 | The provided email address or client token is incorrect. |
| `TOKEN_MISSING` | 401 | The access token was not provided in the request. A valid access token is required to access the API. |
| `TOKEN_INVALID` | 401 | The provided access token is invalid or has expired. The application must authenticate again and provide a valid access token. |
| `USER_NOT_FOUND` | 404 | No user was found for the provided authentication details. |
| `USER_SUSPENDED` | 403 | The API user associated with the provided authentication details is suspended and cannot perform a report refresh. |
| `REPORT_REFRESH_FAILED` | 500 | The member's three-bureau credit report could not be refreshed. |

## Member 3B History (`member3BCheckHistory`)

The Member 3B Report History API retrieves the report generation history for an existing member. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/member/3B/check-history` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/member/3B/check-history` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `email` | `string` | yes | Email address of the member whose three-bureau credit report history needs to be retrieved. Note: This parameter is used to identify the member whose report history should be retrieved. |
| `client_token` | `string` | yes | Client authentication token used to authenticate the API request and identify the authorized API user. Note: This value is sensitive and should be kept secure. Do not expose the actual client token in public documentation. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string",
  "data": [
    {
      "id": "integer",
      "report_generate_date": "string"
    }
  ]
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `VALIDATION_ERROR` | 422 | The required email and client token fields were not provided in the request. |
| `INVALID_EMAIL` | 422 | The provided email address is not in a valid email format. |
| `INVALID_CREDENTIALS` | 401 | The provided email address or client token is incorrect. |
| `TOKEN_MISSING` | 401 | The access token was not provided in the request. A valid access token is required to access the API. |
| `TOKEN_INVALID` | 401 | The provided access token is invalid or has expired. The application must authenticate again and provide a valid access token. |
| `USER_NOT_FOUND` | 404 | No user was found for the provided authentication details. |
| `USER_SUSPENDED` | 403 | The API user associated with the provided authentication details is suspended and cannot access the member report history. |
| `REPORT_HISTORY_FAILED` | 500 | The member's three-bureau credit report history could not be retrieved. |

## 3B EPIC Pro Print (`3BPrint`)

The 3B EPIC Pro Print API generates the printable version of a member's three-bureau credit report. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/3B/epicpro/print` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/3B/epicpro/print` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `email` | `string` | yes | Email address of the member whose three-bureau credit report needs to be retrieved. Note: This parameter must be included in the form-data request. |
| `client_token` | `string` | yes | Client authentication token used to authorize the request to retrieve the three-bureau credit report. Note: This parameter must be included in the form-data request and should be kept secure. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string"
}
```

_Note: vendor success example appears copy-pasted from logout and is probably wrong._

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `VALIDATION_ERROR` | 422 | One or more required request parameters are missing or invalid. |
| `TOKEN_MISSING` | 401 | The access token was not provided in the request. |
| `TOKEN_INVALID` | 401 | The provided access token is invalid or has expired. |
| `USER_NOT_FOUND` | 404 | The requested user or member could not be found. |
| `USER_SUSPENDED` | 403 | The requested user is suspended and is not authorized to generate the report. |
| `REPORT_NOT_FOUND` | 404 | A three-bureau credit report could not be found for the requested member. |
| `REPORT_PRINT_FAILED` | 500 | The EPIC Pro printable credit report could not be generated. |

## Clear SSN/ITIN (UAT only) (`clearSSN`)

The Clear SSN API removes the existing Social Security Number (SSN) association from a test member in the UAT environment. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| production / member | `https://api.myfreescorenow.com/api/auth/clear-ssn` |
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/clear-ssn` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `ssn` | `string` | yes | Social Security Number |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `VALIDATION_FAILED` | 400 | The provided ssn is must be 9 digit. |
| `ACCESS_TOKEN_REQUIRED` | 401 | Required access token in authorization. |
| `SSN_NOT_FOUND` | 404 | The provided ssn is invalid. |

### Vendor operational notes

- **Important:** This API is intended for the UAT environment only. It should only be used for testing and development purposes. Do not use this endpoint in the production environment. Only call this API when an enrollment fails because the SSN is already associated with an existing test member. After the SSN has been cleared successfully, the enrollment process can be retried using the same test data.
- **Restrictions:** This endpoint is available only in the UAT environment. This API should never be used in production. It is intended solely to support repeated testing using reusable test members. Only authorized users should have access to this endpoint.

## Cancel Enrollment (UAT only) (`cancelEnrollment`)

The Cancel Enrollment API cancels enrollment data associated with a test member in the UAT environment. 

**Method:** `POST`

| environment / segment | URL |
|---|---|
| UAT / member | `https://uat-api.myfreescorenow.com/api/auth/cancel-enrollment` |

### Request parameters

| field | type | required | description |
|---|---:|---:|---|
| `firstName` | `string` | yes | First name of the test member. |
| `lastName` | `string` | yes | Last name of the test member. |
| `ssn` | `string` | yes | Social Security Number of the test member. |

### Success response schema

```json
{
  "success": "boolean",
  "message": "string"
}
```

### Failure modes

| type | HTTP | meaning |
|---|---:|---|
| `VALIDATION_FAILED` | 400 | The required customer token was not provided. |
| `ACCESS_TOKEN_REQUIRED` | 401 | Required access token in authorization. |
| `ENROLLMENT_NOT_FOUND` | 404 | The provided customer token does not have an associated enrollment. |
