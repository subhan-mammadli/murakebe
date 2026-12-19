/**
 * Turns HTML-ish creator descriptions into readable plain text: `<br>` and
 * block tags become line breaks, remaining tags are dropped, and common HTML
 * entities are decoded once. It never renders HTML, so callers can display the
 * result as text safely.
 */
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  times: '×',
};

const BLOCK_TAGS =
  /<\s*\/?\s*(?:p|div|li|ul|ol|dl|dt|dd|h[1-6]|blockquote|section|article|header|footer|tr|td|th|table)\b[^>]*>/gi;
const LINE_BREAK = /<\s*br\s*\/?\s*>/gi;
const ANY_TAG = /<[^>]*>/g;
const NUMERIC_ENTITY = /&#(\d{1,7});/g;
const HEX_ENTITY = /&#x([0-9a-f]{1,6});/gi;
const NAMED_ENTITY = /&([a-z][a-z0-9]{1,31});/gi;

function codePoint(value: number): string {
  if (!Number.isInteger(value) || value <= 0 || value > 0x10ffff) return '';
  if (value >= 0xd800 && value <= 0xdfff) return '';
  return String.fromCodePoint(value);
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(NUMERIC_ENTITY, (match, digits: string) => {
      const decoded = codePoint(Number(digits));
      return decoded || match;
    })
    .replace(HEX_ENTITY, (match, digits: string) => {
      const decoded = codePoint(Number.parseInt(digits, 16));
      return decoded || match;
    })
    .replace(NAMED_ENTITY, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

export function cleanDescription(input: string | null | undefined): string {
  if (typeof input !== 'string' || input.length === 0) return '';
  let value = input.replace(/\r\n?/g, '\n');
  value = value.replace(LINE_BREAK, '\n');
  value = value.replace(BLOCK_TAGS, '\n');
  value = value.replace(ANY_TAG, '');
  value = decodeHtmlEntities(value);
  value = value
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n');
  return value.replace(/\n{3,}/g, '\n\n').trim();
}
