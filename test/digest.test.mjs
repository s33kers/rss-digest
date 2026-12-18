import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFeed, decodeEntities } from '../src/parse.mjs';
import { mergeItems } from '../src/merge.mjs';
import { renderPage } from '../src/render.mjs';

const fixture = (name) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8');

test('decodes named and numeric entities', () => {
  assert.equal(decodeEntities('a &amp; b &#8211; &#x2014; &lt;x&gt; &bogus;'), 'a & b – — <x> &bogus;');
});

test('parses RSS 2.0', () => {
  const feed = parseFeed(fixture('rss.xml'));
  assert.equal(feed.title, 'Example & Co blog');
  assert.equal(feed.items.length, 3);

  const [first, second, third] = feed.items;
  assert.equal(first.title, 'Release 2.0 is out');
  assert.equal(first.link, 'https://example.com/2-0');
  assert.equal(first.id, 'post-2');
  assert.equal(first.date, '2026-12-16T17:38:33.000Z');
  assert.equal(first.summary, 'Big & shiny release.');

  assert.equal(second.title, 'Patch 1.9.1 – fixes');
  assert.equal(second.date, '2026-12-14T07:00:00.000Z');
  assert.equal(second.summary, 'Fixed things.');
  assert.equal(second.id, 'https://example.com/1-9-1');

  assert.equal(third.date, null);
});

test('parses Atom', () => {
  const feed = parseFeed(fixture('atom.xml'));
  assert.equal(feed.title, 'Example releases');
  assert.equal(feed.items.length, 2);

  const [a, b] = feed.items;
  assert.equal(a.title, 'v3.1.0 stable');
  assert.equal(a.link, 'https://example.org/releases/v3.1.0', 'prefers rel=alternate');
  assert.equal(a.date, '2026-12-17T10:00:00.000Z');
  assert.equal(a.summary, 'New flag');

  assert.equal(b.link, 'https://example.org/releases/v3.0.0');
  assert.equal(b.date, '2026-12-01T07:30:00.000Z', 'prefers published over updated');
});

test('merges, dedupes, sorts newest first and drops old items', () => {
  const now = new Date('2026-12-18T00:00:00Z');
  const previous = [
    { source: 'A', link: 'https://a/1', title: 'old title', date: '2026-12-10T00:00:00Z', firstSeen: '2026-12-10T01:00:00Z' },
    { source: 'A', link: 'https://a/ancient', title: 'ancient', date: '2026-01-01T00:00:00Z', firstSeen: '2026-01-01T00:00:00Z' },
    { source: 'B', link: 'https://b/1', title: 'kept while B is down', date: '2026-12-12T00:00:00Z', firstSeen: '2026-12-12T00:00:00Z' },
  ];
  const fresh = [
    { source: 'A', link: 'https://a/1', title: 'new title', date: '2026-12-10T00:00:00Z' },
    { source: 'A', link: 'https://a/2', title: 'newest', date: '2026-12-17T00:00:00Z' },
    { source: 'A', link: 'https://a/3', title: 'undated', date: null },
  ];
  const items = mergeItems(previous, fresh, now);

  assert.deepEqual(items.map((i) => i.title), ['undated', 'newest', 'kept while B is down', 'new title']);
  assert.equal(items.find((i) => i.link === 'https://a/1').firstSeen, '2026-12-10T01:00:00Z');
  assert.equal(items[0].date, now.toISOString());
});

test('renders escaped HTML grouped by day and drops unsafe links', () => {
  const html = renderPage({
    generatedAt: '2026-12-18T05:00:00.000Z',
    feeds: [{ name: 'A', ok: true }, { name: 'B', ok: false, error: 'HTTP 500' }],
    items: [
      { source: 'A', title: '<script>alert(1)</script>', link: 'javascript:alert(1)', date: '2026-12-17T10:00:00.000Z', summary: '' },
      { source: 'A', title: 'Fine', link: 'https://a/2', date: '2026-12-16T10:00:00.000Z', summary: 'x' },
    ],
  });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes('javascript:alert'));
  assert.ok(html.includes('href="https://a/2"'));
  assert.ok(html.includes('Thu, 17 Dec 2026'));
  assert.ok(html.includes('Wed, 16 Dec 2026'));
  assert.ok(html.includes('Could not update: <b>B</b> (HTTP 500)'));
});
