import 'server-only';
import type { Topic } from './deck';
import { contextualFallback } from './fallback';
import { ICEBREAKER_SYSTEM_PROMPT } from './prompt';

export type IcebreakerContextMessage = { from: string; text: string };
export type IcebreakerContext = {
  scene: string;
  interests: string[];
  messages: IcebreakerContextMessage[];
};
export type GenerationSource = 'model' | 'fallback';
export type GenerationResult = { source: GenerationSource; topics: Topic[] };

const TOTAL_DEADLINE_MS = 20_000;
const ATTEMPT_TIMEOUT_MS = 15_000;
const MAX_QUESTION_LENGTH = 160;
const QUESTION_PATTERN = /(\?|ไหม|มั้ย|หรือเปล่า|รึเปล่า|หรือยัง|รึยัง|อะไร|ยังไง|อย่างไร|ไง\s*\??$|ไร|ทำไม|ที่ไหน|ไหน|เมื่อไร|เมื่อไหร่|กี่|เท่าไร|เท่าไหร่|ใคร|บ้าง|เหรอ|หรอ|\sหรือ\s?\S)/u;
const CONTACT_PATTERN = /(https?:\/\/|www\.|@|line\s*id|\b\d{9,}\b)/iu;
const SYSTEM_WORD_PATTERN = /กำลัง(?!ใจ)|ระบบ|ค้นหา|ดำเนินการ|สำเร็จ|กรุณา|สนทนา/u;
const PRONOUN_PATTERN = /คุณ|ท่าน/u;
const DISALLOWED_ENDING_PATTERN = /ป่ะ|อ่ะ|อย่ะ|เนอะ|555|ดิ\s*\??\s*$/u;

function tidyQuestion(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return value
    .replace(/(?:ครับ\/ค่ะ|ค่ะ\/ครับ|ครับ\/คะ|ครับ|ค่ะ|คะ)(?=\s|[?!.…]|$)/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

export function validateQuestion(value: unknown, participantNames: string[] = []): boolean {
  const text = tidyQuestion(value);
  if (!text || Array.from(text).length > MAX_QUESTION_LENGTH) return false;

  const thaiCount = (text.match(/\p{Script=Thai}/gu) ?? []).length;
  const latinCount = (text.match(/\p{Script=Latin}/gu) ?? []).length;
  if (thaiCount < 1 || thaiCount < latinCount * 3) return false;
  if (!QUESTION_PATTERN.test(text) || CONTACT_PATTERN.test(text)) return false;
  if (SYSTEM_WORD_PATTERN.test(text) || PRONOUN_PATTERN.test(text) || DISALLOWED_ENDING_PATTERN.test(text)) return false;

  const lowered = text.toLowerCase();
  if (participantNames.some(name => name.trim().length >= 2 && lowered.includes(name.trim().toLowerCase()))) return false;
  return true;
}

function tidyTopic(raw: unknown, history: string[], participantNames: string[]): Topic | null {
  if (!raw || typeof raw !== 'object' || !('text' in raw)) return null;

  const text = tidyQuestion(raw.text);
  if (!text || !validateQuestion(text, participantNames) || history.includes(text)) return null;

  const followUps = (('followUps' in raw && Array.isArray(raw.followUps)) ? raw.followUps : [])
    .map(tidyQuestion)
    .filter((followUp): followUp is string => Boolean(followUp))
    .filter(followUp => followUp !== text && validateQuestion(followUp, participantNames) && !history.includes(followUp));
  const uniqueFollowUps = [...new Set(followUps)];
  return { text, followUps: uniqueFollowUps.slice(0, 5) };
}

function parseTopics(content: string, history: string[], participantNames: string[]): Topic[] | null {
  const unfenced = content.replace(/```(?:json)?/giu, '').trim();
  const firstBrace = unfenced.indexOf('{');
  const lastBrace = unfenced.lastIndexOf('}');
  if (firstBrace < 0 || lastBrace < firstBrace) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(unfenced.slice(firstBrace, lastBrace + 1));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || !('topics' in parsed) || !Array.isArray(parsed.topics)) return null;

  const topics: Topic[] = [];
  for (const raw of parsed.topics) {
    const topic = tidyTopic(raw, history, participantNames);
    if (topic && !topics.some(existing => existing.text === topic.text)) topics.push(topic);
    if (topics.length === 2) break;
  }
  return topics.length === 2 ? topics : null;
}

function fallback(context: IcebreakerContext, history: string[], reason: string, model: string, attempts: number, startedAt: number): GenerationResult {
  console.warn('[icebreaker-ai] fallback', {
    reason,
    model,
    attempts,
    latencyMs: Date.now() - startedAt,
    contextMessageCount: context.messages.length,
    source: 'fallback',
  });
  return { source: 'fallback', topics: contextualFallback(context.messages, context.interests, history) };
}

export async function generateTopics(
  apiKey: string | undefined,
  context: IcebreakerContext,
  history: string[],
  participantNames: string[],
): Promise<GenerationResult> {
  const model = process.env.OPENROUTER_MODEL || 'nvidia/nemotron-3.5-lightning:free';
  const startedAt = Date.now();
  if (!apiKey) return fallback(context, history, 'missing-api-key', model, 0, startedAt);

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const remainingMs = TOTAL_DEADLINE_MS - (Date.now() - startedAt);
    if (remainingMs <= 0) return fallback(context, history, 'deadline-exceeded', model, attempt - 1, startedAt);
    const timeoutMs = Math.min(ATTEMPT_TIMEOUT_MS, remainingMs);
    const attemptStartedAt = Date.now();

    let response: Response;
    try {
      response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model,
          max_tokens: 1000,
          reasoning: { enabled: false },
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: ICEBREAKER_SYSTEM_PROMPT },
            { role: 'user', content: JSON.stringify(context) },
          ],
        }),
      });
    } catch (error) {
      const timedOut = error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name);
      const reason = timedOut ? 'timeout' : 'network-error';
      console.warn('[icebreaker-ai] attempt-failed', { reason, model, attempt, latencyMs: Date.now() - attemptStartedAt });
      if (attempt < 2) continue;
      return fallback(context, history, reason, model, attempt, startedAt);
    }

    if (!response.ok) {
      const status = response.status;
      console.warn('[icebreaker-ai] attempt-failed', {
        reason: status === 401 || status === 403 ? 'provider-unauthorized' : 'provider-http-failure',
        model,
        attempt,
        status,
        latencyMs: Date.now() - attemptStartedAt,
      });
      if ((status === 401 || status === 403) || (status !== 408 && status !== 429 && status < 500) || attempt === 2) {
        return fallback(context, history, status === 401 || status === 403 ? 'provider-unauthorized' : 'provider-http-failure', model, attempt, startedAt);
      }
      continue;
    }

    let result: { choices?: Array<{ finish_reason?: string | null; message?: { content?: unknown } }> };
    try {
      result = await response.json() as typeof result;
    } catch (error) {
      const reason = error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name) ? 'timeout' : 'invalid-output';
      console.warn('[icebreaker-ai] attempt-failed', { reason, model, attempt, latencyMs: Date.now() - attemptStartedAt });
      if (attempt < 2) continue;
      return fallback(context, history, reason, model, attempt, startedAt);
    }

    const choice = result.choices?.[0];
    const content = choice?.message?.content;
    const topics = typeof content === 'string' ? parseTopics(content, history, participantNames) : null;
    if (!topics) {
      console.warn('[icebreaker-ai] attempt-failed', {
        reason: 'invalid-output',
        model,
        attempt,
        finishReason: choice?.finish_reason ?? 'unknown',
        latencyMs: Date.now() - attemptStartedAt,
      });
      if (attempt < 2) continue;
      return fallback(context, history, 'invalid-output', model, attempt, startedAt);
    }

    console.info('[icebreaker-ai] generated', {
      model,
      attempts: attempt,
      finishReason: choice?.finish_reason ?? 'unknown',
      latencyMs: Date.now() - startedAt,
      contextMessageCount: context.messages.length,
      source: 'model',
    });
    return { source: 'model', topics };
  }

  return fallback(context, history, 'generation-failed', model, 2, startedAt);
}
