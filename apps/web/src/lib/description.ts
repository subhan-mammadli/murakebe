/**
 * Splits a plain-text video description into text, http(s) links and
 * timestamps. Descriptions arrive as plain text (HTML tags/entities already
 * removed server-side), and the renderer emits every token as React text or a
 * real anchor/button — never as HTML — so creator descriptions cannot inject
 * markup. URLs only ever become http(s) links.
 */
export type DescriptionToken =
  | { type: 'text'; value: string }
  | { type: 'url'; value: string; href: string }
  | { type: 'timestamp'; value: string; seconds: number };

// URLs first so timestamps inside a URL never split it; timestamps must stand
// alone (not glued to letters/digits) and use valid seconds fields.
const TOKEN_PATTERN =
  /(https?:\/\/[^\s<>"']+)|((?<![A-Za-z0-9_])\d{1,3}:[0-5]\d(?::[0-5]\d)?(?![A-Za-z0-9_]))/gi;

const TRAILING_PUNCTUATION = /[.,;:!?'"…]+$/;

/** Trailing punctuation and unbalanced closing brackets are sentence text. */
function trimUrl(raw: string): string {
  let url = raw;
  for (;;) {
    const last = url.at(-1);
    if (!last) break;
    if (TRAILING_PUNCTUATION.test(url)) {
      const trimmed = url.replace(TRAILING_PUNCTUATION, '');
      if (!trimmed) break;
      url = trimmed;
      continue;
    }
    if (last === ')' || last === ']' || last === '}') {
      const open = last === ')' ? '(' : last === ']' ? '[' : '{';
      const opened = url.split(open).length - 1;
      const closed = url.split(last).length - 1;
      if (closed > opened) {
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return url;
}

function parseTimestamp(raw: string): number | null {
  const [first, second, third, ...rest] = raw.split(':').map(Number);
  if (first == null || second == null) return null;
  const parts = third == null ? [first, second] : [first, second, third];
  if (rest.length > 0 || parts.some((part) => !Number.isInteger(part) || part < 0)) return null;
  if (third == null) return first * 60 + second;
  return first * 3600 + second * 60 + third;
}

export function tokenizeDescription(input: string): DescriptionToken[] {
  const tokens: DescriptionToken[] = [];
  if (!input) return tokens;

  let cursor = 0;
  const pattern = new RegExp(TOKEN_PATTERN.source, TOKEN_PATTERN.flags);
  let match = pattern.exec(input);
  while (match !== null) {
    const start = match.index;
    const raw = match[0];
    let consumed = 0;

    if (match[1] != null) {
      const url = trimUrl(raw);
      // A bare scheme is not a link; leave it in the text run.
      if (/^https?:\/\/./i.test(url)) {
        if (start > cursor) tokens.push({ type: 'text', value: input.slice(cursor, start) });
        tokens.push({ type: 'url', value: url, href: url });
        consumed = url.length;
      }
    } else if (match[2] != null) {
      const seconds = parseTimestamp(raw);
      if (seconds != null) {
        if (start > cursor) tokens.push({ type: 'text', value: input.slice(cursor, start) });
        tokens.push({ type: 'timestamp', value: raw, seconds });
        consumed = raw.length;
      }
    }

    if (consumed > 0) cursor = start + consumed;
    match = pattern.exec(input);
  }

  if (cursor < input.length) {
    tokens.push({ type: 'text', value: input.slice(cursor) });
  }
  return tokens;
}
