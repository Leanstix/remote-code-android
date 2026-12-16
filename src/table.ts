export type Table = { head: string[]; rows: string[][]; align: ('left' | 'center' | 'right')[];
  // For each column, the letters in its longest line and in its longest word.
  lines: number[]; words: number[] };

const trim = (line: string) => line.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1');
const part = (line: string, cell: RegExp) => [...(trim(line) + '|').matchAll(cell)].map(match => match[1].replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, '\n').trim());
// As Markdown says, every bar starts a cell unless it is escaped. Assistants also write unescaped bars in code,
// so a row with too many cells is read that way, and what is still too much stays in the last cell.
function cells(line: string, width: number) {
  let found = part(line, /((?:\\.|[^\\|]|\\)*?)\|/g);
  if (found.length > width) found = part(line, /((?:`[^`]*`|\\.|[^\\|])*?)\|/g);
  return [...Array(width).keys()].map(at => at < width - 1 ? found[at] ?? '' : found.slice(at).join(' | '));
}
const rule = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

// Parts a reply into its tables and the text around them.
export function withTables(text: string) {
  const parts: (string | Table)[] = [], lines = text.split('\n');
  let plain: string[] = [];
  for (let at = 0; at < lines.length; at++) {
    const next = lines[at + 1];
    const marks = lines[at].includes('|') && next?.includes('|') && rule.test(next) ? trim(next).split('|').map(mark => mark.trim()) : [];
    if (!marks.length || part(lines[at], /((?:\\.|[^\\|]|\\)*?)\|/g).length !== marks.length) { plain.push(lines[at]); continue; }
    const head = cells(lines[at], marks.length), rows: string[][] = [];
    for (at += 2; at < lines.length && lines[at].includes('|'); at++) rows.push(cells(lines[at], marks.length));
    at--;
    const longest = (column: number, by: RegExp) => Math.max(0, ...[head, ...rows].flatMap(row => row[column].replace(/`|\*\*/g, '').split(by)).map(piece => piece.length));
    parts.push(plain.join('\n'), { head, rows, align: marks.map(mark => mark.endsWith(':') ? mark.startsWith(':') ? 'center' : 'right' : 'left'),
      lines: marks.map((_, column) => longest(column, /\n/)), words: marks.map((_, column) => longest(column, /\s/)) });
    plain = [];
  }
  return [...parts, plain.join('\n')];
}
