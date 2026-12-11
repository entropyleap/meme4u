export type Measure = (text: string) => number;

const CJK = /[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF\u{20000}-\u{2FA1F}]/u;
/** Punctuation that must not start a line. */
const NO_LINE_START = /^[，。、；：！？）》」』】〕〉,.;:!?)\]}%…—~～]$/u;

function tokenize(paragraph: string): string[] {
  const tokens: string[] = [];
  let word = '';
  const flush = () => {
    if (word) tokens.push(word);
    word = '';
  };
  for (const char of paragraph) {
    if (/\s/u.test(char)) {
      flush();
      const last = tokens.at(-1);
      if (last !== undefined && /^\s+$/u.test(last)) tokens[tokens.length - 1] = last + char;
      else tokens.push(char);
    } else if (CJK.test(char)) {
      flush();
      if (NO_LINE_START.test(char) && tokens.length > 0 && !/^\s+$/u.test(tokens.at(-1)!)) {
        tokens[tokens.length - 1] += char;
      } else {
        tokens.push(char);
      }
    } else if (NO_LINE_START.test(char) && !word && tokens.length > 0 && !/^\s+$/u.test(tokens.at(-1)!)) {
      tokens[tokens.length - 1] += char;
    } else {
      word += char;
    }
  }
  flush();
  return tokens;
}

function breakLongToken(token: string, maxWidth: number, measure: Measure): string[] {
  const parts: string[] = [];
  let current = '';
  for (const char of token) {
    if (current && measure(current + char) > maxWidth) {
      parts.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  if (current) parts.push(current);
  return parts;
}

/** Wrap text into lines no wider than maxWidth. Latin words break at spaces, CJK at any character. */
export function wrapText(text: string, maxWidth: number, measure: Measure): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const token of tokenize(paragraph)) {
      const isSpace = /^\s+$/u.test(token);
      if (isSpace && !line) continue;
      const candidate = line + token;
      if (measure(candidate.trimEnd()) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line.trim()) lines.push(line.trimEnd());
      line = '';
      if (isSpace) continue;
      if (measure(token) <= maxWidth) {
        line = token;
        continue;
      }
      const parts = breakLongToken(token, maxWidth, measure);
      line = parts.pop() ?? '';
      lines.push(...parts);
    }
    lines.push(line.trimEnd());
  }
  return lines;
}
