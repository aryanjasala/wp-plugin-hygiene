# wp-plugin-hygiene

Monthly health data for the WordPress.org plugin directory: how recently plugins were updated, how far their "tested up to" lags behind the current WordPress release, what PHP and WordPress versions they ask for, how many support threads get resolved, and which plugins close.

Everything comes from the public WordPress.org API. Nothing here scans plugin code, and nothing here is a security rating of any plugin.

The report built from this data lives at [aryanx.in/reports/wordpress-plugin-health](https://aryanx.in/reports/wordpress-plugin-health/).

## Get the data

Served from GitHub Pages with `Access-Control-Allow-Origin: *`:

| File | What it is |
|---|---|
| [`data/latest/summary.json`](https://aryanjasala.github.io/wp-plugin-hygiene/data/latest/summary.json) | Headline numbers and every distribution, from the newest snapshot |
| [`data/latest/plugins.csv`](https://aryanjasala.github.io/wp-plugin-hygiene/data/latest/plugins.csv) | One row per open plugin |
| [`data/latest/plugins.min.json`](https://aryanjasala.github.io/wp-plugin-hygiene/data/latest/plugins.min.json) | The same rows as a JSON array |
| [`data/index.json`](https://aryanjasala.github.io/wp-plugin-hygiene/data/index.json) | Every monthly snapshot, oldest first |
| `data/<YYYY-MM>/summary.json` | That month's summary |
| `data/<YYYY-MM>/plugins.csv.gz` | That month's rows, gzipped |
| `data/<YYYY-MM>/closed.json` | Closures found that month (from the second snapshot on) |

The repository keeps only `data/<YYYY-MM>/`. The `latest/` files and `index.json` are built from the newest month when Pages is published (`bin/build-pages.js`).

### Row fields

Same names as the `/v1/wporg/plugins` route of the aryanx.in API, so one client can read both.

| Field | Type | Notes |
|---|---|---|
| `slug` | string | Directory slug |
| `found` | bool | Always `true` in the snapshot |
| `name` | string | HTML entities decoded |
| `version` | string or null | Current stable version |
| `tested` | string or null | "Tested up to" WordPress version |
| `requires` | string or null | Minimum WordPress version |
| `requires_php` | string or null | Minimum PHP version |
| `last_updated` | ISO 8601 UTC or null | Last time the plugin's stable tag changed |
| `added` | `YYYY-MM-DD` or null | Date the plugin was added to the directory |
| `active_installs` | int | As wp.org reports it: rounded down, under 10 shows as 0 |
| `rating` | int 0 to 100 | Stars x 20 |
| `num_ratings` | int | |
| `support_threads` | int | Forum threads in the last two months |
| `support_threads_resolved` | int | Of those, marked resolved |
| `closed`, `closed_date`, `closed_reason` | | Always `false` / null here: closed plugins are listed in `closed.json` |
| `homepage` | string or null | |

In the CSV, a text cell that starts with `=`, `+`, `-` or `@` is prefixed with `'` so spreadsheets do not run it as a formula.

## summary.json

Shares are fractions from 0 to 1, rounded to 4 places. "Plugins" counts each plugin once; "installs" weights each plugin by its active installs, so `share_installs` answers "what share of installed copies".

```jsonc
{
  "schema": 1,                     // bumped on breaking changes
  "tier": "metadata",
  "snapshot": "2026-12",
  "generated_at": "2026-12-17T10:00:00Z",
  "source": { "plugins": "...", "closures": "...", "core": "...", "method": "..." },
  "licence": { "data": "CC BY 4.0", "data_url": "...", "code": "GPL-2.0-or-later", "attribution": "..." },
  "wordpress": { "latest": "7.2", "current_major": "7.2" },
  "crawl": { "reported_by_api": 83330, "pages": 334, "order": "updated", "duplicates_dropped": 5, "added_by_reread": 0, "recovered_by_lookup": 0, "plugins_in_snapshot": 83325 },

  "headline": {
    "plugins": 83325,
    "active_installs": 0,                                   // sum, a lower bound
    "updated_within_1y":   { "share_plugins": 0, "share_installs": 0 },
    "not_updated_2y":      { "plugins": 0, "share_plugins": 0, "share_installs": 0 },
    "tested_current_major":{ "share_plugins": 0, "share_installs": 0 },
    "tested_3plus_behind": { "share_plugins": 0, "share_installs": 0 },
    "fewer_than_10_installs": { "plugins": 0, "share_plugins": 0 },
    "support_resolution_overall": 0,                        // resolved / threads, all plugins
    "closed_since_previous": null                           // null on the first snapshot
  },
  "changes": null,       // vs the previous snapshot: { previous_snapshot, plugins, not_updated_2y_share_plugins, tested_current_major_share_plugins }

  // Every "buckets" array holds, in display order:
  // { "key", "label", "plugins", "share_plugins", "installs", "share_installs" }
  "installs":     [ /* lt_10, 10, 100, 1k, 10k, 100k, 1m */ ],
  "last_updated": { "bands_days": { ... }, "buckets": [ /* lt_3m, 3m_1y, 1y_2y, gt_2y */ ] },
  "tested_lag":   { "current_major": "7.2", "buckets": [ /* 0, 1, 2, 3_5, 6_10, gt_10, unknown */ ] },
  "requires_php": { "buckets": [ /* none, lt_7, 7_0_7_3, 7_4, 8_0, 8_1, 8_2, ge_8_3 */ ], "versions": { "none": 0, "5.6": 0, "7.4": 0 } },
  "requires_wp":  { "buckets": [ /* none, lt_5, 5, 6_0_6_4, 6_5_6_9, ge_7 */ ], "versions": { } },
  "support": {
    "min_threads": 5, "plugins_with_min_threads": 0, "threads_total": 0, "resolved_total": 0,
    "median_resolution": 0,
    "buckets": [ /* 0, 1_24, 25_49, 50_74, 75_99, 100: { key, label, plugins, share_plugins } */ ]
  },
  "ratings": { "rated_plugins": 0, "buckets": [ /* none, lt_2, 2_3, 3_4, 4_45, 45_5 */ ] },
  "added_per_year": { "2004": 0, "2026": 0 },
  "closures": { "available": false, "note": "..." },
  // from the second snapshot: { available: true, previous_snapshot, candidates, closed,
  //   removed_without_closure_notice, lookup_errors, by_reason: { "<reason>": { label, plugins } } }
  "most_installed_not_updated_2y": [
    { "slug": "...", "name": "...", "active_installs": 0, "last_updated": "...", "tested": "...", "url": "https://wordpress.org/plugins/<slug>/" }
  ]
}
```

## Method

1. Read the current WordPress release from `core/version-check/1.7`. The current major is its first two numbers (7.2.1 gives 7.2).
2. Page through `plugins/info/1.2/?action=query_plugins&request[browse]=updated` at 250 per page, two requests at a time, with retries and backoff. Every field this needs is returned by default; heavy fields (descriptions, icons, tags, ratings breakdown and so on) are switched off with `request[fields][<name>]=0`. Duplicates across pages are dropped by slug, and the first pages are read again at the end to pick up plugins that released while the crawl ran. A crawl that returns under 95% of the count the API reports is not published.

   Why `browse=updated`: the default and `popular` orders sort by installs. Tens of thousands of plugins tie at 0 installs and the API does not keep ties in a stable order between pages, so a full crawl in that order came back with 25% duplicates and as many plugins missing. Those two orders also leave out about 4,000 of the newest plugins. `updated` sorts by a near-unique timestamp and lists the whole open directory: the December 2026 crawl got 83,325 of the 83,330 plugins the API reported.
3. Closures: `query_plugins` lists open plugins only. Each month, slugs that were in the previous snapshot and are missing now are looked up one by one with `plugin_information`. A closed plugin answers with `error: "closed"`, a date and a reason. Open plugins the crawl missed are added back. Slugs with no answer at all are counted as removed.
4. Aggregate (`src/metadata/aggregate.js`, pure and tested).

Definitions:

- **Time since last update**: under 91 days, 91 to 364, 365 to 729, 730 or more, measured at `generated_at`.
- **Tested-up-to lag**: majors between the plugin's "tested up to" and the current major. WordPress majors run x.0 to x.9 then (x+1).0, so 6.9 to 7.0 is one major. A plugin tested with a newer version than the current one counts as current.
- **Support resolution**: resolved threads / threads, for plugins with 5 or more threads in wp.org's two-month window.

Caveats:

- `active_installs` is rounded down into wp.org's bands, so install-weighted shares lean towards big plugins and every install total is a lower bound.
- "Not updated" means the stable tag has not changed. A plugin can be finished, small and fine without updates; a date says nothing about quality or safety.
- "Tested up to" is a header the author edits by hand. Many plugins work on newer versions than they claim.
- `added_per_year` counts plugins that are still open, so older years are undercounted by everything closed since.
- Support numbers cover two months of the wp.org forum only. Many plugins support users elsewhere.

## Tiers

This repository is laid out so more tiers can be added without changing the metadata one:

- `src/metadata/` is the wp.org API tier (this one). Its summary says `"tier": "metadata"`.
- A later code tier (static checks on plugin source) would live in `src/code/` and write `data/<YYYY-MM>/code/`, with its own summary, leaving the metadata files as they are.

## Run it yourself

Node 20 or newer, no dependencies.

```sh
npm test                    # aggregation, normalisation and closure tests
node bin/snapshot.js        # crawl and write data/<YYYY-MM>/ (about 320 requests)
node bin/build-pages.js     # build _site/ with data/latest/
```

The GitHub Actions workflow runs the snapshot at 04:23 UTC on the 1st of each month (and on manual dispatch), commits it, and publishes Pages. It runs on GitHub-hosted runners only.

## Licence

- Code: GPL-2.0-or-later, see [LICENSE](LICENSE).
- Data: CC BY 4.0, see [LICENSE-DATA](LICENSE-DATA). Credit "wp-plugin-hygiene by Aryan Jasala (aryanx.in), from WordPress.org plugin directory data".

The underlying plugin metadata belongs to WordPress.org and the plugin authors. This project is not affiliated with WordPress.org.
