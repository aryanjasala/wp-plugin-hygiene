// Minimal RFC 4180 CSV writer and reader (enough for our own files).

const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value, { guard = false } = {}) {
  if (value === null || value === undefined) {
    return '';
  }
  let text = typeof value === 'boolean' ? (value ? 'true' : 'false') : String(value);
  // A text cell that starts like a formula is prefixed with a quote so
  // spreadsheets show it as text instead of running it.
  if (guard && FORMULA_START.test(text)) {
    text = `'${text}`;
  }
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * @param {string[]} fields
 * @param {object[]} rows
 * @param {Set<string>} [textFields] Fields that get the formula guard.
 */
export function toCsv(fields, rows, textFields = new Set()) {
  const lines = [fields.join(',')];
  for (const row of rows) {
    lines.push(fields.map((f) => cell(row[f], { guard: textFields.has(f) })).join(','));
  }
  return lines.join('\n') + '\n';
}

/**
 * Parse CSV into objects keyed by the header row. Values stay strings.
 *
 * @param {string} text
 * @returns {object[]}
 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }

  const [header, ...body] = rows;
  if (!header) {
    return [];
  }
  return body.filter((r) => r.length > 1 || r[0] !== '').map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}
