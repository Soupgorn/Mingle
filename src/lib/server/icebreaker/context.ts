import { filterMessage } from '../../filter';
import type { IcebreakerContextMessage } from './openrouter';

type RawMessage = { text: unknown; sender?: string; member_id?: string; kind?: string };

function escapePattern(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function prepareContextMessages(
  rows: RawMessage[],
  speakerFor: (row: RawMessage) => string | undefined,
  participantNames: string[],
): IcebreakerContextMessage[] {
  return rows.flatMap(row => {
    if (row.kind && row.kind !== 'text') return [];
    if (typeof row.text !== 'string') return [];
    const from = speakerFor(row);
    if (!from) return [];
    const filtered = filterMessage(row.text, 1, 500);
    if (!filtered.ok) return [];
    const redacted = participantNames.reduce((text, name) => name.trim()
      ? text.replace(new RegExp(escapePattern(name.trim()), 'giu'), '[ชื่อ]')
      : text, filtered.text).trim();
    return redacted ? [{ from, text: Array.from(redacted).slice(0, 300).join('') }] : [];
  });
}
