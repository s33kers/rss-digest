// Minimal, dependency-free RSS 2.0 / Atom parser.
// Handles what real feeds use: <item>/<entry>, CDATA, entities,
// Atom <link href>, and RFC 822 / ISO 8601 dates.

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’',
  ldquo: '“', rdquo: '”', copy: '©', reg: '®', trade: '™',
};

export function decodeEntities(str) {
  return str.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X'
        ? parseInt(code.slice(2), 16)
        : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Text content of the first <tag>...</tag> in xml, CDATA unwrapped and entities decoded.
function tagText(xml, tag) {
  const re = new RegExp(`<${escapeRe(tag)}(?:\\s[^>]*)?>([\\s\\S]*?)</${escapeRe(tag)}>`, 'i');
  const m = xml.match(re);
  if (!m) return null;
  return xmlText(m[1]);
}

function xmlText(raw) {
  // Split into CDATA sections (taken literally) and normal text (entity-decoded).
  let out = '';
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>/g;
  let last = 0;
  for (let m; (m = re.exec(raw)); last = re.lastIndex) {
    out += decodeEntities(raw.slice(last, m.index)) + m[1];
  }
  out += decodeEntities(raw.slice(last));
  return out.trim();
}

function attrs(tagSource) {
  const out = {};
  for (const m of tagSource.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    out[m[1].toLowerCase()] = decodeEntities(m[3] ?? m[4]);
  }
  return out;
}

// Atom: <link href="..." rel="alternate"/>; RSS: <link>url</link>.
function linkOf(xml) {
  const atomLinks = [...xml.matchAll(/<link\b([^>]*?)\/?>/gi)]
    .map((m) => attrs(m[1]))
    .filter((a) => a.href);
  const alt = atomLinks.find((a) => !a.rel || a.rel === 'alternate');
  if (alt) return alt.href;
  return tagText(xml, 'link') || atomLinks[0]?.href || null;
}

export function stripHtml(html) {
  // Feeds often entity-encode HTML, so tags may only appear after decoding.
  return decodeEntities(
    html
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?)])/g, '$1')
    .trim();
}

export function parseDate(str) {
  if (!str) return null;
  const t = Date.parse(str.trim());
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

function truncate(s, n) {
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  const space = cut.lastIndexOf(' ');
  return (space > n * 0.6 ? cut.slice(0, space) : cut) + '…';
}

function blocks(xml, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'gi');
  return [...xml.matchAll(re)].map((m) => m[1]);
}

/**
 * Parse an RSS 2.0, RSS 1.0 (RDF) or Atom document.
 * @returns {{ title: string|null, items: {title, link, date, summary, id}[] }}
 */
export function parseFeed(xml) {
  xml = xml.replace(/<!--[\s\S]*?-->/g, '');
  const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const rawItems = isAtom ? blocks(xml, 'entry') : blocks(xml, 'item');

  // Feed title: the first <title> before the first item.
  const firstItemAt = xml.search(isAtom ? /<entry[\s>]/i : /<item[\s>]/i);
  const head = firstItemAt === -1 ? xml : xml.slice(0, firstItemAt);
  const feedTitle = tagText(head, 'title');

  const items = rawItems.map((raw) => {
    const title = stripHtml(tagText(raw, 'title') ?? '') || '(untitled)';
    const link = linkOf(raw);
    const date = parseDate(
      tagText(raw, 'pubDate') ?? tagText(raw, 'published') ??
      tagText(raw, 'updated') ?? tagText(raw, 'dc:date')
    );
    const body = tagText(raw, 'description') ?? tagText(raw, 'summary') ??
      tagText(raw, 'content:encoded') ?? tagText(raw, 'content') ?? '';
    const summary = truncate(stripHtml(body), 280);
    const id = tagText(raw, 'guid') ?? tagText(raw, 'id') ?? link ?? title;
    return { title, link, date, summary, id };
  });

  return { title: feedTitle ? stripHtml(feedTitle) : null, items };
}
