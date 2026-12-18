// Render the merged items as one self-contained HTML page.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const safeUrl = (url) => (/^https?:\/\//i.test(url ?? '') ? url : null);

const dayLabel = (iso) => new Date(iso).toLocaleDateString('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

// Stable colour per source name.
function hue(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

function renderItem(item) {
  const href = safeUrl(item.link);
  const title = href
    ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(item.title)}</a>`
    : esc(item.title);
  const ts = Date.parse(item.date);
  return `<li class="item" data-source="${esc(item.source)}" data-ts="${ts}">
  <span class="src" style="--h:${hue(item.source)}">${esc(item.source)}</span>
  <div class="body">
    <div class="title">${title}<span class="new-badge">new</span></div>
    ${item.summary ? `<p class="summary">${esc(item.summary)}</p>` : ''}
  </div>
  <time datetime="${esc(item.date)}">${new Date(ts).toISOString().slice(11, 16)}</time>
</li>`;
}

export function renderPage({ items, feeds, generatedAt }) {
  const days = new Map();
  for (const item of items) {
    const day = item.date.slice(0, 10);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(item);
  }

  const sections = [...days].map(([day, list]) => `<section class="day">
<h2>${esc(dayLabel(day))}</h2>
<ul>${list.map(renderItem).join('\n')}</ul>
</section>`).join('\n');

  const chips = feeds.map((f) => `<button class="chip" aria-pressed="true" data-source="${esc(f.name)}" style="--h:${hue(f.name)}">${esc(f.name)}</button>`).join('');

  const failed = feeds.filter((f) => !f.ok);
  const warning = failed.length
    ? `<div class="warn">Could not update: ${failed.map((f) => `<b>${esc(f.name)}</b> (${esc(f.error)})`).join(', ')}. Showing its earlier items.</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>RSS digest</title>
<link rel="alternate" type="application/json" href="feed.json">
<style>
  :root { color-scheme: light dark; --bg:#fafaf9; --fg:#1c1917; --muted:#78716c; --line:#e7e5e4; --card:#fff; --accent:#2563eb; }
  @media (prefers-color-scheme: dark) { :root { --bg:#0c0a09; --fg:#e7e5e4; --muted:#a8a29e; --line:#292524; --card:#1c1917; --accent:#60a5fa; } }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--fg); font:15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 24px 16px 64px; }
  header { display:flex; flex-wrap:wrap; align-items:baseline; gap:8px 16px; margin-bottom: 16px; }
  h1 { font-size: 22px; margin: 0; }
  .meta { color: var(--muted); font-size: 13px; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; margin-bottom: 20px; }
  .chip { font:inherit; font-size:13px; padding:3px 10px; border-radius:999px; cursor:pointer;
    border:1px solid hsl(var(--h) 60% 50% / .5); background:hsl(var(--h) 70% 50% / .14); color:var(--fg); }
  .chip[aria-pressed="false"] { background:transparent; opacity:.5; text-decoration: line-through; }
  .warn { border:1px solid #d97706; background:#d9770619; border-radius:8px; padding:8px 12px; margin-bottom:16px; font-size:14px; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); margin: 28px 0 8px; }
  ul { list-style:none; margin:0; padding:0; background:var(--card); border:1px solid var(--line); border-radius:10px; }
  .item { display:grid; grid-template-columns: 110px 1fr auto; gap: 12px; padding: 10px 14px; border-top:1px solid var(--line); align-items: start; }
  .item:first-child { border-top: 0; }
  .item[hidden] { display:none; }
  .src { font-size:12px; padding:1px 8px; border-radius:999px; background:hsl(var(--h) 70% 50% / .14);
    border:1px solid hsl(var(--h) 60% 50% / .35); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; justify-self:start; max-width:100%; margin-top:2px; }
  .title a { color: inherit; text-decoration: none; font-weight: 550; }
  .title a:hover { color: var(--accent); text-decoration: underline; }
  .summary { margin: 2px 0 0; color: var(--muted); font-size: 13.5px; }
  time { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; margin-top: 3px; }
  .new-badge { display:none; margin-left:8px; font-size:11px; font-weight:600; color:#fff; background:var(--accent); border-radius:4px; padding:0 5px; vertical-align: 2px; }
  .item.is-new .new-badge { display:inline; }
  .day:not(:has(.item:not([hidden]))) { display:none; }
  footer { margin-top: 32px; color: var(--muted); font-size: 12px; }
  @media (max-width: 560px) { .item { grid-template-columns: 1fr auto; } .src { grid-column: 1 / -1; } }
</style>
</head>
<body>
<main>
<header>
  <h1>RSS digest</h1>
  <span class="meta">${items.length} items · updated <time datetime="${esc(generatedAt)}" id="updated">${esc(generatedAt.slice(0, 16).replace('T', ' '))} UTC</time> · <a href="feed.json">JSON</a></span>
</header>
<div class="chips">${chips}</div>
${warning}
${sections || '<p>No items yet.</p>'}
<footer>Times in UTC. "new" marks items published since your previous visit in this browser.</footer>
</main>
<script>
(() => {
  // "New since last visit", stored only in this browser.
  const KEY = 'rss-digest:lastVisit';
  const last = Number(localStorage.getItem(KEY) || 0);
  if (last) for (const el of document.querySelectorAll('.item')) if (Number(el.dataset.ts) > last) el.classList.add('is-new');
  localStorage.setItem(KEY, String(Date.now()));

  // Source filters, remembered between visits.
  const HIDDEN = 'rss-digest:hidden';
  const hidden = new Set(JSON.parse(localStorage.getItem(HIDDEN) || '[]'));
  const apply = () => {
    for (const chip of document.querySelectorAll('.chip')) chip.setAttribute('aria-pressed', String(!hidden.has(chip.dataset.source)));
    for (const el of document.querySelectorAll('.item')) el.hidden = hidden.has(el.dataset.source);
    localStorage.setItem(HIDDEN, JSON.stringify([...hidden]));
  };
  document.querySelector('.chips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    const s = chip.dataset.source;
    hidden.has(s) ? hidden.delete(s) : hidden.add(s);
    apply();
  });
  apply();
})();
</script>
</body>
</html>
`;
}
