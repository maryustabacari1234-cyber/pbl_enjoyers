// Reads a volunteer list exported from a form or spreadsheet.

/** UTF-8 when valid, otherwise the Central European encoding Excel often uses. */
export function decode(buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { return new TextDecoder('windows-1250').decode(buffer); }
}

/** Returns [{ line, cells }], where line is the row number a spreadsheet would show. */
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  const sep = [',', ';', '\t'].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const rows = [];
  let cells = [], cell = '', quoted = false;
  const endCell = () => { cells.push(cell.trim()); cell = ''; };
  const endRow = () => { endCell(); rows.push(cells); cells = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) endCell();
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (quoted) throw new Error('This file has an unclosed quotation mark, so it cannot be read safely');
  if (cell || cells.length) endRow();
  return rows.map((r, i) => ({ line: i + 1, cells: r })).filter(r => r.cells.some(Boolean));
}

export const plain = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export const FIELDS = { name: 'Full name', email: 'Email', phone: 'Phone', post: 'Preferred post', availability: 'Availability', notes: 'Notes' };
const WORDS = {
  email: /e ?mail/, phone: /phone|telefon|mobil/, post: /\bpost|\brol|role|position/,
  availability: /availab|disponib/, notes: /note|observ|comment|coment/, name: /\bname\b|\bnume/,
};
/** Guesses a field for each column. Only notes may be used by several columns. */
export function guessFields(headers) {
  const used = new Set();
  return headers.map(h => {
    const f = Object.keys(WORDS).find(k => WORDS[k].test(plain(h)) && !used.has(k));
    if (f && f !== 'notes') used.add(f);
    return f || '';
  });
}

export function toPeople(headers, rows, fields) {
  return rows.map(({ line, cells }) => {
    const get = f => cells[fields.indexOf(f)] || '';
    const notes = fields.map((f, i) => (f === 'notes' && cells[i] ? (WORDS.notes.test(plain(headers[i])) ? cells[i] : `${headers[i]}: ${cells[i]}`) : '')).filter(Boolean).join('\n');
    return { line, name: get('name'), email: get('email'), phone: get('phone'), post: get('post'), availability: get('availability'), notes };
  });
}
