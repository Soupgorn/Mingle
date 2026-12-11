type FilterResult = { ok: true; text: string } | { ok: false; error: string };

const profanity = /(?:\b(?:fuck|shit|bitch|asshole)\b|เหี้ย|ควย|เย็ด|สัส|ห่า)/giu;
const link = /(?:https?:\/\/|www\.|(?:[\p{L}\d-]+\.)+(?:com|net|org|io|th|me|dev)(?![\p{L}\d-]))/iu;

export function filterMessage(input: string, minimum = 1, maximum = 500): FilterResult {
  const text = input.trim();
  const length = Array.from(text).length;

  if (length < minimum) return { ok: false, error: minimum === 1 ? 'empty' : 'too-short' };
  if (length > maximum) return { ok: false, error: 'too-long' };
  if (link.test(text)) return { ok: false, error: 'blocked-link' };

  const normalized = text.normalize('NFKC')
    .replace(/[๐-๙]/g, digit => String(digit.charCodeAt(0) - 0x0e50))
    .replace(/[\s.\-]/g, '');
  if (/\d{9,}/.test(normalized)) return { ok: false, error: 'phone-number' };

  return { ok: true, text: text.replace(profanity, '***') };
}
