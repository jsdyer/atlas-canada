# Atlas Canada

Daily RIPE Atlas traceroutes from Canadian probes, highlighting **possible
cross-border paths** using hop geolocation and exchange-prefix records.
Published at `coolcode.ca/atlas-canada/`. Geolocation can suggest a possible detour. It cannot prove a router’s physical location or a country’s share of all traffic.

## Using the tool

<!-- coolcode:guide -->
Start with the US clue on the way to Beauharnois. Select the United States box to see four public replies, then try the same destination from another probe. Its replies all have Canadian labels, but eight steps were silent. In the Mississauga example, compare the Japan label with the Vancouver router name and the 54 ms trip to the destination.
<!-- /coolcode:guide -->

- Open the [worked examples](https://coolcode.ca/atlas-canada/routes/) without JavaScript, or choose a saved test on the home page. The boxes group consecutive saved public replies by address country. Their widths have no distance or time scale. Missing steps cannot be placed in sequence from this archive.
- Select a country group to inspect its addresses and network names. Use the measurement number and probe ID to check the original RIPE Atlas evidence. **Link to this test** preserves the capture, measurement and probe in a URL fragment.
- Choose another probe to the same server, advance through the capture, or use the starting network and destination tables to filter individual tests. Each table reports its own denominator. The archive chart opens any saved run, including runs without qualifying tests.
- The percentage counts tests in this sample. A zero means no outside address label was observed among qualifying tests. No qualifying tests means the percentage is unavailable. Comparing runs requires checking changes in coverage.
- The optional probe status lookup sends a probe number to RIPE Atlas. Browsing saved results runs locally and starts no measurements.

## Checking the Japan label

The [Mississauga investigation](https://coolcode.ca/atlas-canada/routes/#mississauga) preserves the original IPinfo label. It compares that label with independent clues. For the pinned test, copy the public transit replies and final destination timings from [probe 20733](https://atlas.ripe.net/api/v2/measurements/249185741/results/?probe_ids=20733) into `web/mississauga.json`. Record the date and the public PTR answers with `dig -x ADDRESS +short`. Review the suggested city codes against the operator network map. Keep the historical snapshot dated, even when live DNS changes. The build checks saved reply order against the capture and derives medians from the recorded times. If changing the case, review the explanation, example shortcut and matching address notice. No extra live queries run in the browser.

## How a capture works

1. Picks Canadian RIPE Atlas anchors, one per city (up to `anchor_limit`), plus
   any `extra_targets`.
2. Creates one-off traceroutes from `probes_per_target` probes in `probe_country`
   to each target, in a single request, tagged `atlas-canada`.
3. Waits for them to finish (up to `max_wait_minutes`), downloads the results,
   and looks up each public hop: country and network from IPinfo Lite, exchange
   points from PeeringDB, probe networks from the Atlas probe API.
4. A completed trace is eligible when both endpoints are known Canadian. It is
   flagged when at least one public hop is located outside Canada. The stored
   `left_country` field means this flag, not a proven physical border crossing.
   Only the first responding address at each hop is represented; alternate
   replies and return paths are outside the analysis.
5. Saves `web/data/runs/<capture-id>.json`, adds it to `web/data/index.json`,
   commits, and starts the Pages workflow. If no results come back, nothing is
   saved and the published page stays as it was.

Each run spends Atlas credits on roughly *targets × probes_per_target*
traceroute results (about 90 with the defaults).

## Setup

1. **Settings → Secrets and variables → Actions → New repository secret:**

   | Secret | Required | Used for |
   | --- | --- | --- |
   | `RIPE_ATLAS_KEY` | Yes | Creating measurements. Give the key *Schedule a new measurement* and an expiry date |
   | `IPINFO_TOKEN` | Strongly recommended | Country and network of every hop. Without it only exchange points are located |
   | `PEERINGDB_API_KEY` | No | Higher PeeringDB rate limits |

2. **Settings → Actions → General → Workflow permissions → Read and write.**
3. **Settings → Pages → Source → GitHub Actions.**
4. Run **Actions → Atlas Canada · Collect → Run workflow** for the first capture
   (it takes about 10–20 minutes, mostly waiting for Atlas).

## Expand or customize

Edit `web/examples.json` to add an illustrated shortcut. Choose an archived capture ID, a measurement and a probe from its `traces` array. Supply a short label and a note that applies to that exact test. Run the offline build and browser tests below and push to main to publish the page, guide and sitemap. The build rejects missing or ambiguous examples. Review the notes if an archived classification changes.

Collection settings are in `config.json`:

| Setting | Default | Meaning |
| --- | --- | --- |
| `probe_country` | `CA` | Country the probes are chosen from, and the "home" country for detours |
| `probes_per_target` | `10` | Probes per destination (1–100) |
| `address_family` | `4` | `4` or `6` |
| `protocol` | `ICMP` | `ICMP`, `UDP` or `TCP` |
| `anchor_country`, `anchor_limit` | `CA`, `8` | Anchors used as destinations, one per city. `0` turns anchors off |
| `extra_targets` | `canada.ca` | More destinations: `{"host": "...", "label": "...", "country": "CA"}`. `country` is optional; without it the destination's country comes from IPinfo |
| `home_probe_id` | `null` | Your probe's number, pre-filled in the probe lookup |
| `max_wait_minutes`, `poll_seconds` | `25`, `30` | How long to wait for Atlas |

Example: add CIRA and a Halifax destination, and use 20 probes:

```json
"probes_per_target": 20,
"extra_targets": [
  {"host": "canada.ca", "label": "Government of Canada (canada.ca)"},
  {"host": "cira.ca", "label": "CIRA", "country": "CA"},
  {"host": "www.dal.ca", "label": "Dalhousie University", "country": "CA"}
]
```

Commit the change; the next daily run uses it. To run now, use **Atlas Canada ·
Collect → Run workflow**. A successful run commits the capture and starts
**Browser tool · Check and publish**. Earlier capture timestamps and evidence are preserved, so
captures with different targets or probe counts sit side by side; each one
records the settings it used.

An interrupted measurement status or results download gets one retry after two seconds. The collector uses the original measurement ID and never repeats the creation request. A failed or malformed results response stops publication. A successful response containing an empty list still counts as a target with no results.

**Schedule:** `.github/workflows/collect.yml` runs daily at 09:41 UTC
(`41 9 * * *`). `.github/workflows/schedule-guard.yml` keeps the schedule enabled
in this public repository. Also register `collect.yml` with the independent
Linux scheduler via `workflow_dispatch`, with an expected daily cadence. `web/data/status.json` exposes `last_success` using
the original capture time; editing the page never makes old data appear fresh.
Re-run `python3 scripts/add_schedule_guard.py --repository jsdyer/atlas-canada .github/workflows/collect.yml`
if you rename the collector.

Not included yet: on-demand "trace to my host" from the page, which needs a
server-side key (a future Cloudflare Worker).

## Development

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m http.server 8000 --directory dist
```

The collector tests use a fake network and never create real measurements.
For browser checks: `pip install -r tests/browser-requirements.txt`,
`python3 -m playwright install chromium`, then `python3 tests/browser_smoke.py`.

## Files

| Path | Purpose |
| --- | --- |
| `config.json` | Targets, probe selection and limits |
| `scripts/collect.py` | Creates measurements, analyses paths, writes captures |
| `web/data/index.json` | List of captures |
| `web/data/runs/` | One file per capture |
| `web/` | Page, styles, DOM code (`app.mjs`) and pure logic (`model.mjs`) |
| `.github/workflows/collect.yml` | Daily collection, commit and publish |
| `.github/workflows/pages.yml` | Test, build and deploy to Pages |
| `.github/workflows/schedule-guard.yml` | Keeps the schedule enabled |
| `tool.json` | Catalogue record for coolcode.ca |

## Collection maintenance

The catalogue, imported README guide, repository audit, sitemap, Cloudflare
visitor registry and Linux refresh watchdog are managed in
[jsdyer/jsdyer.github.io](https://github.com/jsdyer/jsdyer.github.io).
Follow its [tool lifecycle checklist](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md)
when changing this tool's identity, source, deployment, inputs or refresh schedule.
The independent scheduler must actually be installed on the Linux server; a
GitHub schedule guard alone cannot guarantee refreshes continue.

`python3 scripts/reanalyse.py` reassesses older captures from their existing
public measurement results and current probe metadata without spending credits.
It preserves timestamps and saved hop geolocation. Changes to this repair script
trigger the collector workflow in read-only reanalysis mode, then publish.
