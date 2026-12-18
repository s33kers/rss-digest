// Fetch every feed in feeds.json, merge with data/feed.json, write
// data/feed.json (committed) and dist/index.html + dist/feed.json (published).

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseFeed } from './parse.mjs';
import { mergeItems } from './merge.mjs';
import { renderPage } from './render.mjs';

const root = new URL('..', import.meta.url);
const path = (p) => fileURLToPath(new URL(p, root));
const TIMEOUT_MS = 20_000;

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(path(file), 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

async function fetchFeed({ name, url }) {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      headers: {
        'user-agent': 'rss-digest/1.0',
        accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { items } = parseFeed(await res.text());
    if (items.length === 0) throw new Error('no items found (not an RSS/Atom feed?)');
    return {
      status: { name, url, ok: true, count: items.length, ms: Date.now() - started },
      items: items.map((item) => ({ ...item, source: name })),
    };
  } catch (err) {
    const error = err.name === 'TimeoutError'
      ? `timed out after ${TIMEOUT_MS / 1000}s`
      : [err.message, err.cause?.code ?? err.cause?.message].filter(Boolean).join(': ');
    return { status: { name, url, ok: false, error }, items: [] };
  }
}

async function main() {
  const feeds = await readJson('feeds.json', null);
  if (!Array.isArray(feeds) || feeds.some((f) => !f.name || !f.url)) {
    throw new Error('feeds.json must be an array of { "name": ..., "url": ... }');
  }

  const results = await Promise.all(feeds.map(fetchFeed));
  const statuses = results.map((r) => r.status);
  for (const s of statuses) {
    console.log(s.ok ? `✓ ${s.name}: ${s.count} items (${s.ms} ms)` : `✗ ${s.name}: ${s.error}`);
  }

  const previous = (await readJson('data/feed.json', { items: [] })).items;
  // Drop stored items of feeds that were removed from feeds.json.
  const names = new Set(feeds.map((f) => f.name));
  const items = mergeItems(
    previous.filter((i) => names.has(i.source)),
    results.flatMap((r) => r.items),
  );

  // data/feed.json holds only items, so it changes (and gets committed) only when news changes.
  await mkdir(path('data'), { recursive: true });
  await writeFile(path('data/feed.json'), JSON.stringify({ items }, null, 2) + '\n');

  const generatedAt = new Date().toISOString();
  await mkdir(path('dist'), { recursive: true });
  await writeFile(path('dist/feed.json'), JSON.stringify({ generatedAt, feeds: statuses, items }, null, 2));
  await writeFile(path('dist/index.html'), renderPage({ items, feeds: statuses, generatedAt }));
  console.log(`Wrote ${items.length} items.`);

  // Fail only if every feed failed: one broken feed shouldn't stop the page updating.
  if (statuses.every((s) => !s.ok)) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
