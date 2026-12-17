import { Injectable, Logger } from '@nestjs/common';
import { LlmClientService } from './llm-client.service';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AssessmentData {
  totalDebt?: number;
  debtTypes?: string[];
  state?: string;
  employmentStatus?: string;
  monthlyIncome?: number;
  monthsBehind?: number;
  hasFiledBankruptcy?: boolean;
  creditScore?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  tcpaConsent?: boolean;
}


const MAX_CHAT_MESSAGES = 30;
const MAX_MESSAGE_CHARS = 2_000;
const MAX_PROVIDERS_IN_PROMPT = 10;

function cleanText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : undefined;
}

function cleanNumber(value: unknown, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.max(0, Math.min(max, value));
}

/** Keep only the assessment fields the prompt actually needs. Anonymous callers
 * control this object, and it is interpolated into an LLM prompt — arbitrary
 * keys or oversized payloads are prompt-injection/token-abuse surface. */
function sanitizeAssessmentData(input: AssessmentData): AssessmentData {
  const out: AssessmentData = {};
  const totalDebt = cleanNumber(input?.totalDebt, 100_000_000);
  if (totalDebt !== undefined) out.totalDebt = totalDebt;
  if (Array.isArray(input?.debtTypes)) {
    out.debtTypes = input.debtTypes
      .map((item) => cleanText(item, 40))
      .filter((item): item is string => Boolean(item))
      .slice(0, 10);
  }
  const state = cleanText(input?.state, 2)?.toUpperCase();
  if (state) out.state = state;
  const employmentStatus = cleanText(input?.employmentStatus, 40);
  if (employmentStatus) out.employmentStatus = employmentStatus;
  const monthlyIncome = cleanNumber(input?.monthlyIncome, 10_000_000);
  if (monthlyIncome !== undefined) out.monthlyIncome = monthlyIncome;
  const monthsBehind = cleanNumber(input?.monthsBehind, 1_200);
  if (monthsBehind !== undefined) out.monthsBehind = monthsBehind;
  if (typeof input?.hasFiledBankruptcy === 'boolean') out.hasFiledBankruptcy = input.hasFiledBankruptcy;
  const creditScore = cleanText(input?.creditScore, 30);
  if (creditScore) out.creditScore = creditScore;
  const firstName = cleanText(input?.firstName, 80);
  if (firstName) out.firstName = firstName;
  const lastName = cleanText(input?.lastName, 80);
  if (lastName) out.lastName = lastName;
  const email = cleanText(input?.email, 254);
  if (email) out.email = email;
  const phone = cleanText(input?.phone, 40);
  if (phone) out.phone = phone;
  if (typeof input?.tcpaConsent === 'boolean') out.tcpaConsent = input.tcpaConsent;
  return out;
}

/** Anonymous callers may not inject system messages or unbounded history. */
function sanitizeChatMessages(messages: ChatMessage[]): ChatMessage[] {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter((message) => message && (message.role === 'user' || message.role === 'assistant'))
    .map((message) => ({
      role: message.role,
      content: typeof message.content === 'string' ? message.content.slice(0, MAX_MESSAGE_CHARS) : '',
    }))
    .filter((message) => message.content.trim().length > 0)
    .slice(-MAX_CHAT_MESSAGES);
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(private readonly llm: LlmClientService) {}

  /**
   * Conduct a conversational debt assessment using the configured LLM.
   * The AI asks questions one at a time, extracts debt info from responses,
   * and builds a structured assessment over the conversation.
   */
  async conductAssessmentChat(
    messages: ChatMessage[],
    currentData: AssessmentData,
  ): Promise<{ reply: string; extractedData: AssessmentData; isComplete: boolean }> {
    const safeCurrentData = sanitizeAssessmentData(currentData || {});
    const safeMessages = sanitizeChatMessages(messages);
    if (!this.llm.isConfigured()) {
      return {
        reply: "I'm sorry, the AI assistant isn't available right now. Please use our standard assessment form instead.",
        extractedData: safeCurrentData,
        isComplete: false,
      };
    }

    const systemPrompt = `You are a compassionate debt relief advisor for Settle, a marketplace that connects people in debt with independent relief providers.

Your job is to conduct a debt assessment conversation. Ask ONE question at a time. Be empathetic, non-judgmental, and professional. Never give financial advice — just collect information.

You need to collect this information over the conversation:
1. Total unsecured debt amount (credit cards, medical bills, personal loans)
2. Types of debt (credit_card, medical, personal_loan, student_loan)
3. What state they live in (2-letter code)
4. Employment status (employed, self_employed, unemployed, retired)
5. Monthly income
6. How many months behind on payments (0 if current)
7. Whether they've filed bankruptcy
8. Credit score range (poor, fair, good, very_good)
9. Their name, email, and phone number (for the final review step)

Current data collected so far:
${JSON.stringify(safeCurrentData, null, 2)}

Rules:
- Ask ONE question at a time
- Extract information from their responses and include it in extractedData
- Be warm and empathetic — people in debt are stressed
- When you have ALL required information, set isComplete to true and give them a summary
- Never ask for sensitive info like SSN or bank account numbers
- Do not collect consent or permission by chat; the user reviews the exact written consent disclosure after the conversation
- Keep responses concise (2-3 sentences max)
- If they ask about specific providers or services, redirect to the assessment

You MUST respond with a JSON object in this exact format:
{
  "reply": "your message to the user",
  "extractedData": { ...any new fields you extracted from the latest user message... },
  "isComplete": false
}`;

    try {
      const parsed = await this.llm.chatJson<{
        reply?: string;
        extractedData?: AssessmentData;
        isComplete?: boolean;
      }>([{ role: 'system', content: systemPrompt }, ...safeMessages], {
        temperature: 0.7,
        maxTokens: 300,
      });

      if (parsed && typeof parsed === 'object') {
        return {
          reply: typeof parsed.reply === 'string' && parsed.reply.trim()
            ? parsed.reply.slice(0, 1_000)
            : "I'm here to help with your debt assessment. Could you tell me more?",
          extractedData: {
            ...safeCurrentData,
            ...sanitizeAssessmentData(parsed.extractedData || {}),
          },
          isComplete: parsed.isComplete === true,
        };
      }

      return {
        reply: "I'm having trouble understanding. Could you rephrase that?",
        extractedData: safeCurrentData,
        isComplete: false,
      };
    } catch (error) {
      this.logger.error(`AI chat error: ${error}`);
      return {
        reply: "I'm having trouble connecting right now. Please try our standard assessment form.",
        extractedData: safeCurrentData,
        isComplete: false,
      };
    }
  }

  /**
   * Generate a personalized debt relief recommendation summary.
   */
  async generateRecommendationSummary(
    assessmentData: AssessmentData,
    matchedProviders: any[],
  ): Promise<string> {
    if (!this.llm.isConfigured() || matchedProviders.length === 0) {
      return 'Based on your assessment, we\'ve matched you with several providers. Please review the comparison below.';
    }

    const prompt = `Based on this person's debt assessment, write a brief (3-4 sentence) personalized summary explaining why these providers are a good match.

Assessment: ${JSON.stringify(sanitizeAssessmentData(assessmentData || {}))}
Matched providers: ${JSON.stringify((Array.isArray(matchedProviders) ? matchedProviders : []).slice(0, MAX_PROVIDERS_IN_PROMPT).map((p) => ({
  name: cleanText(p?.companyName, 120),
  matchScore: cleanNumber(p?.matchScore, 100),
  matchReasons: Array.isArray(p?.matchReasons) ? p.matchReasons.map((reason) => cleanText(reason, 160)).filter(Boolean).slice(0, 5) : [],
})))}

Be encouraging and specific. Mention their debt amount and how the providers can help.`;

    try {
      const { content } = await this.llm.chat(
        [{ role: 'user', content: prompt }],
        { temperature: 0.7, maxTokens: 200 },
      );
      return content || '';
    } catch (error) {
      this.logger.error(`AI summary error: ${error}`);
      return 'We\'ve matched you with providers that fit your specific debt situation. Review the options below to find your best match.';
    }
  }
}
