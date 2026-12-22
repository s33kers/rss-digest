# rss-digest

A personal RSS/Atom aggregator. It shows every configured feed in one list, newest first.

- **No dependencies.** Plain Node, with a small hand-written RSS/Atom parser.
- **No server.** An hourly GitHub Action fetches the feeds and publishes a static page to GitHub Pages.
- **Costs nothing** in a public repo.

## Add or remove feeds

Edit [`feeds.json`](feeds.json) (the pencil icon on GitHub works). Saving it starts a rebuild.

```json
[
  { "name": "Claude", "url": "https://claude.com/changelog/rss.xml" }
]
```

Tip: any GitHub project's releases have an Atom feed at `https://github.com/<owner>/<repo>/releases.atom`.

## How it works

1. `src/build.mjs` fetches all feeds in parallel. Each fetch times out after 20 s. A broken feed shows a warning on the page but doesn't stop the build.
2. Fresh items are merged with `data/feed.json`, so items stay on the page after they drop out of their feed. Duplicates are removed by link, items are sorted by date, and anything older than 90 days is dropped.
3. The build writes `data/feed.json`, which is committed only when news changed. It also writes `dist/index.html` and `dist/feed.json`, which are deployed to Pages.

The page groups items by day. You can filter by source, and items published since your last visit in that browser are marked **new**.

## One-time setup

- **Settings → Pages → Build and deployment → Source:** choose **GitHub Actions**.
- After the first push, the workflow runs. To run it again, go to the **Actions** tab, open **Build digest** and click **Run workflow**.

GitHub turns off scheduled workflows after 60 days with no repository activity. The data commit made whenever news changes normally prevents that. If it ever happens, GitHub emails you and you can turn the workflow back on from the Actions tab.

## Local use

```bash
npm test
npm run build   # then open dist/index.html
```
