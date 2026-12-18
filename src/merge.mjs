// Merge freshly fetched items with the previously stored ones.
// Keeps old items when a feed is temporarily down, and keeps history
// longer than a feed's own window (many feeds only list the last ~20 posts).

export const MAX_AGE_DAYS = 90;
export const MAX_ITEMS = 1000;

const keyOf = (item) => `${item.source}|${item.link || item.id || item.title}`;

/**
 * @param {object[]} previous items from the last run
 * @param {object[]} fresh items fetched now (each has a `source`)
 * @param {Date} now
 */
export function mergeItems(previous, fresh, now = new Date()) {
  const byKey = new Map();
  for (const item of previous) byKey.set(keyOf(item), item);
  for (const item of fresh) {
    const key = keyOf(item);
    const old = byKey.get(key);
    byKey.set(key, {
      ...item,
      // An item without a date gets the time we first saw it.
      date: item.date ?? old?.date ?? now.toISOString(),
      firstSeen: old?.firstSeen ?? now.toISOString(),
    });
  }

  const cutoff = now.getTime() - MAX_AGE_DAYS * 86_400_000;
  return [...byKey.values()]
    .filter((item) => Date.parse(item.date) >= cutoff)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || a.title.localeCompare(b.title))
    .slice(0, MAX_ITEMS);
}
