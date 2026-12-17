// Turn wp.org API plugin objects into flat rows. Field names match the
// aryanx.in Worker route /v1/wporg/plugins so one client can read both.

/** Row fields, in CSV column order. */
export const FIELDS = [
  'slug',
  'found',
  'name',
  'version',
  'tested',
  'requires',
  'requires_php',
  'last_updated',
  'added',
  'active_installs',
  'rating',
  'num_ratings',
  'support_threads',
  'support_threads_resolved',
  'closed',
  'closed_date',
  'closed_reason',
  'homepage',
];

/** Free-text fields that get the CSV formula guard. */
export const TEXT_FIELDS = new Set(['name', 'homepage', 'version', 'tested', 'requires', 'requires_php']);

const NUMERIC = ['active_installs', 'rating', 'num_ratings', 'support_threads', 'support_threads_resolved'];

/**
 * wp.org dates look like "2026-12-08 2:29pm GMT". Returns ISO 8601 UTC or null.
 *
 * @param {string} value
 * @returns {string|null}
 */
export function parseWpDate(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{1,2}):(\d{2})\s*(am|pm))?(?:\s*GMT)?$/i);
  if (!m) {
    return null;
  }
  let hour = m[4] ? Number(m[4]) % 12 : 0;
  if (m[6] && m[6].toLowerCase() === 'pm') {
    hour += 12;
  }
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hour, m[5] ? Number(m[5]) : 0));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().replace('.000Z', 'Z');
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...' };

/** Decode the HTML entities wp.org leaves in plugin names. */
export function decodeEntities(text) {
  return String(text ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-z]+);/gi, (all, name) => ENTITIES[name.toLowerCase()] ?? all)
    .trim();
}

function version(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return null;
  }
  const v = String(value).trim();
  return v === '' || v === 'false' ? null : v;
}

/**
 * @param {object} p Plugin object from query_plugins or plugin_information.
 * @returns {object} Row with FIELDS.
 */
export function toRow(p) {
  const row = {
    slug: String(p.slug ?? ''),
    found: true,
    name: decodeEntities(p.name),
    version: version(p.version),
    tested: version(p.tested),
    requires: version(p.requires),
    requires_php: version(p.requires_php),
    last_updated: parseWpDate(p.last_updated),
    added: typeof p.added === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.added) ? p.added : null,
    closed: false,
    closed_date: null,
    closed_reason: null,
    homepage: typeof p.homepage === 'string' && p.homepage !== '' ? p.homepage : null,
  };
  for (const key of NUMERIC) {
    const n = Number(p[key]);
    row[key] = Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
  }
  return Object.fromEntries(FIELDS.map((f) => [f, row[f]]));
}

/**
 * Rows read back from a CSV snapshot: restore numbers and booleans.
 *
 * @param {object} r Row of strings.
 */
export function fromCsvRow(r) {
  const out = {};
  for (const f of FIELDS) {
    let v = r[f] ?? '';
    if (typeof v === 'string' && v.startsWith("'") && TEXT_FIELDS.has(f)) {
      v = v.slice(1);
    }
    if (NUMERIC.includes(f)) {
      out[f] = Number(v) || 0;
    } else if (f === 'found' || f === 'closed') {
      out[f] = v === 'true';
    } else {
      out[f] = v === '' ? null : v;
    }
  }
  return out;
}
